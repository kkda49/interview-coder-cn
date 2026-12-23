import { on } from 'node:events'
import { mkdir } from 'node:fs/promises'
import { delimiter, join } from 'node:path'
import { app, ipcMain, session, shell } from 'electron'
import type { ModelMessage } from 'ai'
import {
  THINKING_LEVELS,
  type CodexLoginStatus,
  type CodexModelOption,
  type CodexModelSelection,
  type CodexModelsResult,
  type CodexQuotaResult
} from '../preload/contracts'
import {
  codexExecutableCandidates,
  localCodexAccountStatus,
  windowsDesktopCodex
} from './codex-executable'
import { parseCodexQuota } from './codex-quota'
import { CodexRpc, type CodexNotification } from './codex-rpc'

class CodexStartupError extends Error {}
let runtime: ReturnType<typeof desktopRuntime> | undefined
let activeRpc: CodexRpc | undefined
let initialAccountCheck = false
let loginId: string | undefined
let loginMessage: string | undefined
let signedIn = false
let modelCatalog: { models: Map<string, CodexModelOption>; defaultId?: string } | undefined
let modelListRequest: Promise<CodexModelsResult> | undefined

async function inheritSystemProxy(env: NodeJS.ProcessEnv) {
  if (
    Object.entries(env).some(([key, value]) => /^(https|all)_proxy$/i.test(key) && value?.trim())
  ) {
    return
  }

  // Shell shortcuts may start without the proxy variables set in the user's terminal.
  const route = await session.defaultSession.resolveProxy('https://chatgpt.com/').catch(() => '')
  const [kind, address] = route.split(';', 1)[0].trim().split(/\s+/)
  if (!address || !['PROXY', 'HTTP', 'HTTPS'].includes(kind)) return

  // Chromium exposes only the selected tunnel endpoint. Leave explicit proxy settings in place.
  const proxy = `${kind === 'HTTPS' ? 'https' : 'http'}://${address}`
  env.HTTPS_PROXY = proxy
  if (!Object.entries(env).some(([key, value]) => /^http_proxy$/i.test(key) && value?.trim())) {
    env.HTTP_PROXY = proxy
  }
}

async function desktopRuntime() {
  const root = join(app.getPath('userData'), 'codex-account')
  const workspace = join(root, 'workspace')
  const codexHome = join(root, 'runtime')
  await Promise.all([mkdir(workspace, { recursive: true }), mkdir(codexHome, { recursive: true })])
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) =>
      /^(path|pathext|systemroot|windir|comspec|localappdata|appdata|programfiles|userprofile|home|homedrive|homepath|temp|tmp|lang|lc_.*|https?_proxy|all_proxy|no_proxy)$/i.test(
        key
      )
    )
  )
  env.CODEX_HOME = codexHome
  await inheritSystemProxy(env)
  if (process.platform === 'win32' && env.APPDATA) {
    // Include the directory used by npm's global Windows install.
    env.Path = [env.Path ?? env.PATH ?? '', join(env.APPDATA, 'npm')].join(delimiter)
    delete env.PATH
  }
  const args = [
    'app-server',
    '--listen',
    'stdio://',
    '-c',
    'forced_login_method="chatgpt"',
    '-c',
    'cli_auth_credentials_store="auto"',
    '-c',
    'web_search="disabled"',
    '--disable',
    'shell_tool',
    '--disable',
    'unified_exec',
    '--disable',
    'plugins',
    '--disable',
    'multi_agent',
    '--disable',
    'code_mode'
  ]
  let sawExecutable = false
  let accessDenied = false
  let timedOut = false
  async function launch(binary: string) {
    let client: CodexRpc | undefined
    try {
      client = new CodexRpc(binary, args, workspace, env)
      await client.initialize(6500)
      return { rpc: client, executable: binary }
    } catch (error) {
      client?.close()
      const code = (error as NodeJS.ErrnoException)?.code
      sawExecutable ||= code !== 'ENOENT'
      accessDenied ||= code === 'EACCES' || code === 'EPERM'
      timedOut ||= error instanceof Error && error.message.includes('超时')
      return undefined
    }
  }
  let chosen: Awaited<ReturnType<typeof launch>>
  for (const binary of codexExecutableCandidates()) {
    chosen = await launch(binary)
    if (chosen) break
  }
  if (!chosen) {
    const desktop = await windowsDesktopCodex()
    if (desktop) chosen = await launch(desktop)
  }
  if (!chosen) {
    if (!sawExecutable) throw new CodexStartupError('未找到 Codex CLI。请安装官方 Codex 后重试。')
    if (accessDenied) {
      throw new CodexStartupError('Windows 阻止了 Codex CLI 启动。请检查执行权限后重试。')
    }
    if (timedOut) throw new CodexStartupError('已找到 Codex CLI，但启动超时。请重试。')
    throw new CodexStartupError('已找到 Codex CLI，但本地服务启动失败。请更新官方 Codex 后重试。')
  }
  const { rpc, executable } = chosen
  activeRpc = rpc
  rpc.ended.signal.addEventListener(
    'abort',
    () => {
      activeRpc = undefined
      initialAccountCheck = false
      runtime = undefined
      loginId = undefined
      signedIn = false
      modelCatalog = undefined
      clearCodexChatThread()
    },
    { once: true }
  )
  rpc.on('notification', (event: CodexNotification) => {
    if (event.method !== 'account/login/completed') return
    const result = event.params as { loginId?: string; success?: boolean } | undefined
    if (!loginId || result?.loginId !== loginId) return
    loginId = undefined
    if (result?.success) {
      void readCodexStatus()
    } else {
      loginMessage = '登录没有完成，请重试。'
    }
  })
  return { rpc, workspace, env, executable }
}

function getRuntime() {
  runtime ??= desktopRuntime().catch((error) => {
    runtime = undefined
    signedIn = false
    throw error
  })
  return runtime
}

async function readCodexStatus(): Promise<CodexLoginStatus> {
  try {
    const { rpc, executable, workspace, env } = await getRuntime()
    let plan: string | undefined
    try {
      const { account } = await rpc.request<{
        account: { type: string; planType?: string } | null
      }>('account/read', { refreshToken: false }, 6000)
      signedIn = account?.type === 'chatgpt'
      plan = account?.planType
    } catch {
      const localStatus = await localCodexAccountStatus(executable, workspace, env)
      if (!localStatus || rpc !== activeRpc) throw new Error('Codex account status unavailable')
      signedIn = localStatus === 'signed-in'
    }
    if (signedIn) {
      loginId = undefined
      if (!modelCatalog) void readCodexModels()
      return { state: 'signed-in', plan }
    }
    return loginId ? { state: 'signing-in' } : { state: 'signed-out', message: loginMessage }
  } catch (error) {
    signedIn = false
    return {
      state: 'unavailable',
      message:
        error instanceof CodexStartupError
          ? error.message
          : '暂时无法确认 Codex 登录状态，请检查网络后重试。'
    }
  }
}

async function readCodexQuota(): Promise<CodexQuotaResult> {
  if (!signedIn) return { ok: false, error: '请先使用 ChatGPT 登录。' }
  try {
    const { rpc } = await getRuntime()
    const result = await rpc.request<unknown>('account/rateLimits/read', undefined, 10000)
    if (!signedIn || rpc !== activeRpc) return { ok: false, error: '登录状态已变化，请重新刷新。' }
    return { ok: true, limits: parseCodexQuota(result) }
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes('超时')
        ? '读取 Codex 额度超时，请检查网络后刷新。'
        : '暂时无法获取 Codex 额度，请稍后刷新。'
    return { ok: false, error: message }
  }
}

type ModelListPage = {
  data: {
    id: string
    model?: string
    displayName?: string
    isDefault?: boolean
    hidden?: boolean
    inputModalities?: string[]
    supportedReasoningEfforts?: { reasoningEffort: string }[]
  }[]
  nextCursor?: string | null
}

function readCodexModels(): Promise<CodexModelsResult> {
  modelListRequest ??= fetchCodexModels().finally(() => {
    modelListRequest = undefined
  })
  return modelListRequest
}

async function fetchCodexModels(): Promise<CodexModelsResult> {
  if (!signedIn) return { ok: false, error: '请先使用 ChatGPT 登录。' }
  try {
    const { rpc } = await getRuntime()
    const models = new Map<string, CodexModelOption>()
    let defaultId: string | undefined
    const cursors = new Set<string>()
    let cursor: string | undefined
    do {
      const page: ModelListPage = await rpc.request(
        'model/list',
        { limit: 100, includeHidden: false, cursor },
        10000
      )
      if (!signedIn || rpc !== activeRpc)
        return { ok: false, error: '登录状态已变化，请重新获取。' }
      for (const model of page.data) {
        const id = model.model || model.id
        if (
          !id ||
          model.hidden ||
          (model.inputModalities && !model.inputModalities.includes('text'))
        ) {
          continue
        }
        models.set(id, {
          id,
          name: model.displayName || id,
          supportsImages: model.inputModalities?.includes('image') ?? true,
          efforts: THINKING_LEVELS.filter((level) =>
            model.supportedReasoningEfforts?.some(
              ({ reasoningEffort }) => reasoningEffort === level
            )
          )
        })
        if (model.isDefault) defaultId = id
      }
      cursor = page.nextCursor || undefined
      if (cursor) {
        if (cursors.has(cursor)) throw new Error('Repeated Codex model list cursor')
        cursors.add(cursor)
      }
    } while (cursor)
    modelCatalog = { models, defaultId }
    return { ok: true, models: [...models.values()] }
  } catch {
    return { ok: false, error: '暂时无法获取 Codex 模型，请重试。' }
  }
}

async function beginLogin(): Promise<CodexLoginStatus> {
  try {
    const { rpc } = await getRuntime()
    if (loginId) return { state: 'signing-in' }
    loginMessage = undefined
    const result = await rpc.request<{ authUrl: string; loginId: string }>('account/login/start', {
      type: 'chatgpt'
    })
    loginId = result.loginId
    try {
      const url = new URL(result.authUrl)
      if (url.origin !== 'https://auth.openai.com' || url.username || url.password) {
        throw new Error('Unexpected authorization URL')
      }
      await shell.openExternal(url.href)
    } catch {
      await rpc.request('account/login/cancel', { loginId: result.loginId }).catch(() => {})
      loginId = undefined
      return { state: 'signed-out', message: '无法打开 OpenAI 登录页面，请重试。' }
    }
    return { state: 'signing-in' }
  } catch (error) {
    return error instanceof CodexStartupError
      ? { state: 'unavailable', message: error.message }
      : { state: 'signed-out', message: '无法发起 Codex 登录，请重试。' }
  }
}

async function cancelLogin() {
  const active = loginId
  if (active) {
    const { rpc } = await getRuntime()
    await rpc.request('account/login/cancel', { loginId: active })
    loginId = undefined
  }
  loginMessage = undefined
  return readCodexStatus()
}

async function logout() {
  const { rpc } = await getRuntime()
  await rpc.request('account/logout')
  signedIn = false
  modelCatalog = undefined
  clearCodexChatThread()
  loginMessage = undefined
  return { state: 'signed-out' } satisfies CodexLoginStatus
}

export function hasCodexChatAccount() {
  return signedIn
}

export function refreshCodexChatAccount() {
  if (initialAccountCheck) return
  initialAccountCheck = true
  void readCodexStatus()
}

export type CodexTurnInput = { type: 'text'; text: string } | { type: 'image'; url: string }

type ThreadMode = 'chat' | 'vision'

type ChatContinuation = {
  mode: ThreadMode
  conversationId: string
  history: ModelMessage[]
  latestInput: () => CodexTurnInput[]
}

type IdleChatThread = {
  rpc: CodexRpc
  id: string
  conversationId: string
  configuration: string
  lastInputHistory: ModelMessage[]
  lastAnswer: string
  timer: ReturnType<typeof setTimeout>
}

type ThreadSlot = { generation: number; idle?: IdleChatThread }
const slots: Record<ThreadMode, ThreadSlot> = {
  chat: { generation: 0 },
  vision: { generation: 0 }
}

function unsubscribeThread(rpc: CodexRpc, threadId: string) {
  if (!rpc.ended.signal.aborted) {
    void rpc.request('thread/unsubscribe', { threadId }, 3000).catch(() => {})
  }
}

function takeIdleChatThread(slot: ThreadSlot) {
  const previous = slot.idle
  slot.idle = undefined
  if (previous) clearTimeout(previous.timer)
  return previous
}

export function clearCodexChatThread(mode?: ThreadMode) {
  if (!mode) {
    clearCodexChatThread('chat')
    clearCodexChatThread('vision')
    return
  }
  const slot = slots[mode]
  slot.generation++
  const previous = takeIdleChatThread(slot)
  if (previous) unsubscribeThread(previous.rpc, previous.id)
}

export async function* streamCodexTurn(
  input: () => CodexTurnInput[],
  instructions: string,
  selection: CodexModelSelection & { preferLowEffort?: boolean },
  signal?: AbortSignal,
  continuation?: ChatContinuation
): AsyncGenerator<string> {
  const slot = continuation && slots[continuation.mode]
  const generation = slot && ++slot.generation
  const { rpc, workspace } = await getRuntime()
  signal?.throwIfAborted()
  if (!signedIn) throw new Error('请先在模型设置中使用 ChatGPT 登录')
  const openThread = async () => {
    const { thread } = await rpc.request<{ thread: { id: string } }>('thread/start', {
      cwd: workspace,
      model: selection.model || undefined,
      ephemeral: true,
      approvalPolicy: 'never',
      sandbox: 'read-only',
      developerInstructions: [
        'Respond directly to the user using the supplied text and images. Do not call tools.',
        instructions
      ]
        .filter(Boolean)
        .join('\n\n')
    })
    return thread.id
  }
  const automaticModel = selection.model || modelCatalog?.defaultId
  const supportsLow =
    automaticModel && modelCatalog?.models.get(automaticModel)?.efforts.includes('low')
  const effort =
    selection.effort !== 'auto' && selection.model
      ? selection.effort
      : selection.preferLowEffort && supportsLow
        ? 'low'
        : undefined
  const configuration = JSON.stringify([automaticModel, selection.model, effort, instructions])
  const previous = slot && generation === slot.generation ? takeIdleChatThread(slot) : undefined
  const priorAnswer = continuation?.history.at(-2)
  const reuse =
    previous &&
    continuation &&
    previous.rpc === rpc &&
    previous.conversationId === continuation.conversationId &&
    previous.configuration === configuration &&
    priorAnswer?.role === 'assistant' &&
    priorAnswer.content === previous.lastAnswer &&
    continuation.history.length === previous.lastInputHistory.length + 2 &&
    previous.lastInputHistory.every((message, index) => message === continuation.history[index])
  if (previous && !reuse) unsubscribeThread(previous.rpc, previous.id)
  let threadId = reuse ? previous.id : await openThread()
  const startTurn = (turnInput: CodexTurnInput[]) =>
    rpc.request<{ turn: { id: string } }>('turn/start', {
      threadId,
      input: turnInput,
      effort,
      sandboxPolicy: { type: 'readOnly', networkAccess: false }
    })
  const reader = new AbortController()
  let turnId: string | undefined
  let finished = false
  let completed = false
  let answer = ''
  try {
    signal?.throwIfAborted()
    const signals = [reader.signal, rpc.ended.signal, AbortSignal.timeout(180000)]
    if (signal) signals.push(signal)
    const events = on(rpc, 'notification', { signal: AbortSignal.any(signals) })
    try {
      turnId = (await startTurn(reuse ? continuation.latestInput() : input())).turn.id
    } catch (error) {
      // Only retry when the server explicitly rejected the retained thread before running a turn.
      if (
        !reuse ||
        !(error instanceof Error) ||
        !/unknown thread|(?:no|missing) thread|thread.{0,120}(?:not found|not loaded)/i.test(
          error.message
        )
      ) {
        throw error
      }
      unsubscribeThread(rpc, threadId)
      signal?.throwIfAborted()
      threadId = await openThread()
      signal?.throwIfAborted()
      turnId = (await startTurn(input())).turn.id
    }
    for await (const [event] of events as AsyncIterable<[CodexNotification]>) {
      const params = event.params as
        | {
            threadId?: string
            turnId?: string
            delta?: string
            turn?: {
              id: string
              status: string
              error?: { message?: string }
              items?: { type: string; text?: string }[]
            }
          }
        | undefined
      if (params?.threadId !== threadId) continue
      if (event.method === 'item/agentMessage/delta' && params.turnId === turnId && params.delta) {
        answer += params.delta
        yield params.delta
      }
      if (event.method === 'turn/completed' && params.turn?.id === turnId) {
        finished = true
        if (params.turn.status !== 'completed') {
          throw new Error(params.turn.error?.message || 'Codex 未能完成回答')
        }
        if (!answer) {
          const last = params.turn.items?.findLast((item) => item.type === 'agentMessage')
          if (last?.text) {
            answer = last.text
            yield last.text
          }
        }
        completed = true
        return
      }
    }
  } finally {
    reader.abort()
    if (turnId && !finished) {
      await rpc.request('turn/interrupt', { threadId, turnId }, 3000).catch(() => {})
    }
    if (
      continuation &&
      slot &&
      generation === slot.generation &&
      completed &&
      answer &&
      !signal?.aborted &&
      !rpc.ended.signal.aborted
    ) {
      const timer = setTimeout(() => clearCodexChatThread(continuation.mode), 300_000)
      timer.unref()
      slot.idle = {
        rpc,
        id: threadId,
        conversationId: continuation.conversationId,
        configuration,
        lastInputHistory: continuation.history,
        lastAnswer: answer,
        timer
      }
    } else {
      unsubscribeThread(rpc, threadId)
    }
  }
}

ipcMain.handle('codex-chat-status', readCodexStatus)
ipcMain.handle('codex-chat-models', readCodexModels)
ipcMain.handle('codex-chat-quota', readCodexQuota)
ipcMain.handle('codex-chat-login', beginLogin)
ipcMain.handle('codex-chat-cancel', cancelLogin)
ipcMain.handle('codex-chat-logout', logout)
app.on('will-quit', () => activeRpc?.close())
