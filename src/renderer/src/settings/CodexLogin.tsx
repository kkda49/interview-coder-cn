import { useEffect } from 'react'
import { create } from 'zustand'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useSettingsStore } from '@/lib/store/settings'
import type {
  AssistantMode,
  CodexLoginStatus,
  CodexModelsResult,
  CodexQuotaResult,
  CodexQuotaWindow
} from '../../../preload/contracts'
import { ThinkingEffortSlider } from './ThinkingEffortSlider'

const useCodexLoginState = create<{
  status?: CodexLoginStatus
  quota?: CodexQuotaResult
  quotaLoading: boolean
  models?: CodexModelsResult
  modelsLoading: boolean
  busy: boolean
  error: string
}>(() => ({ busy: false, quotaLoading: false, modelsLoading: false, error: '' }))
let revision = 0
let checking = false

async function refresh() {
  if (checking || useCodexLoginState.getState().busy) return
  checking = true
  const request = revision
  try {
    const status = await window.api.getCodexLoginStatus()
    if (request === revision) {
      if (status.state !== 'signed-in') {
        revision++
        useCodexLoginState.setState({
          status,
          quota: undefined,
          quotaLoading: false,
          models: undefined,
          modelsLoading: false,
          error: ''
        })
      } else {
        useCodexLoginState.setState({ status, error: '' })
      }
    }
  } catch {
    if (request === revision) useCodexLoginState.setState({ error: '无法读取 Codex 登录状态' })
  } finally {
    checking = false
  }
}

async function refreshQuota() {
  const { status, quotaLoading, busy } = useCodexLoginState.getState()
  if (status?.state !== 'signed-in' || quotaLoading || busy) return
  const request = revision
  useCodexLoginState.setState({ quotaLoading: true })
  try {
    const quota = await window.api.getCodexQuota()
    if (request === revision) useCodexLoginState.setState({ quota })
  } catch {
    if (request === revision) {
      useCodexLoginState.setState({
        quota: { ok: false, error: '暂时无法获取 Codex 额度，请稍后刷新。' }
      })
    }
  } finally {
    if (request === revision) useCodexLoginState.setState({ quotaLoading: false })
  }
}

async function refreshModels() {
  const { status, modelsLoading, busy } = useCodexLoginState.getState()
  if (status?.state !== 'signed-in' || modelsLoading || busy) return
  const request = revision
  useCodexLoginState.setState({ modelsLoading: true })
  try {
    const models = await window.api.getCodexModels()
    if (request === revision) useCodexLoginState.setState({ models })
  } catch {
    if (request === revision) {
      useCodexLoginState.setState({
        models: { ok: false, error: '暂时无法获取 Codex 模型，请重试。' }
      })
    }
  } finally {
    if (request === revision) useCodexLoginState.setState({ modelsLoading: false })
  }
}

async function run(action: () => Promise<CodexLoginStatus>) {
  if (useCodexLoginState.getState().busy) return
  revision++
  useCodexLoginState.setState({
    busy: true,
    error: '',
    quota: undefined,
    quotaLoading: false,
    models: undefined,
    modelsLoading: false
  })
  try {
    useCodexLoginState.setState({ status: await action() })
  } catch {
    useCodexLoginState.setState({ error: 'Codex 操作失败，请重试' })
  } finally {
    useCodexLoginState.setState({ busy: false })
  }
}

const resetFormat = new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
})
const percentFormat = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 })

function periodLabel(minutes: number | null, index: number) {
  if (minutes === 10080) return '每周额度'
  if (!minutes) return index === 0 ? '主要额度' : '次要额度'
  if (minutes % 1440 === 0) return `${minutes / 1440} 天额度`
  if (minutes % 60 === 0) return `${minutes / 60} 小时额度`
  return `${minutes} 分钟额度`
}

function quotaLine(window: CodexQuotaWindow, index: number) {
  const remaining = `剩余 ${percentFormat.format(100 - window.usedPercent)}%`
  const reset = window.resetsAt ? ` · ${resetFormat.format(window.resetsAt * 1000)} 重置` : ''
  return `${periodLabel(window.durationMinutes, index)} ${remaining}${reset}`
}

export function CodexLogin({ target }: { target: AssistantMode }) {
  const { status, busy, error, quota, quotaLoading, models, modelsLoading } = useCodexLoginState()
  const settingsKey = target === 'screenshot' ? 'screenshotCodexModel' : 'chatCodexModel'
  const selection = useSettingsStore((state) => state[settingsKey])
  const updateSetting = useSettingsStore((state) => state.updateSetting)
  const modelTrigger = `codex-${target}-model`
  const availableModels = models?.ok
    ? models.models.filter((model) => target !== 'screenshot' || model.supportsImages)
    : []
  const selectedModel = availableModels.find((model) => model.id === selection.model)
  const savedModelMissing = Boolean(selection.model && !selectedModel)
  const supportedLevels = [
    'auto' as const,
    ...(selectedModel?.efforts ?? []).filter((level) => level !== 'auto')
  ]
  const signingIn = status?.state === 'signing-in'
  const signedIn = status?.state === 'signed-in'

  useEffect(() => {
    void refresh()
    if (!signingIn) return
    const timer = window.setInterval(() => void refresh(), 1500)
    return () => clearInterval(timer)
  }, [signingIn])

  useEffect(() => {
    if (signedIn) {
      void refreshQuota()
      void refreshModels()
    }
  }, [signedIn, busy])

  const message =
    status?.message ??
    (status?.state === 'signed-in'
      ? `已登录 ChatGPT${status.plan ? `（${status.plan}）` : ''}`
      : signingIn
        ? '请在浏览器完成登录'
        : status
          ? '登录后使用账号的 Codex 用量'
          : '正在检查 Codex')

  return (
    <div className="space-y-2 rounded-md border border-gray-400/50 bg-white/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        {status?.state === 'signed-in' ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void run(window.api.logoutCodex)}
          >
            退出 Codex 登录
          </Button>
        ) : signingIn ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void run(window.api.cancelCodexLogin)}
          >
            取消登录
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            disabled={!status || busy}
            onClick={() => void run(window.api.startCodexLogin)}
          >
            使用 ChatGPT 登录（Codex）
          </Button>
        )}
        <span className="text-xs" role="status">
          {error || message}
        </span>
      </div>
      {signedIn && (
        <div className="space-y-1 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span>Codex 额度</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || quotaLoading}
              onClick={() => void refreshQuota()}
            >
              {quotaLoading ? '正在刷新额度' : '刷新额度'}
            </Button>
          </div>
          <div aria-live="polite">
            {quota?.ok === false && <p>{quota.error}</p>}
            {quota?.ok && !quota.limits.length && <p>当前账号暂未返回额度信息。</p>}
            {quota?.ok &&
              quota.limits.map((limit) => (
                <div key={limit.id} className="mt-1">
                  {(quota.limits.length > 1 || limit.name) && <p>{limit.name || limit.id}</p>}
                  {limit.windows.map((window, index) => (
                    <p key={index}>{quotaLine(window, index)}</p>
                  ))}
                </div>
              ))}
          </div>
        </div>
      )}
      {status?.state === 'unavailable' && (
        <a
          className="text-xs text-blue-700 hover:underline"
          href="https://learn.chatgpt.com/docs/cli"
          target="_blank"
          rel="noopener noreferrer"
        >
          安装 Codex CLI
        </a>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={modelTrigger} className="text-sm font-medium">
          模型
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!signedIn || busy || modelsLoading}
            onClick={() => void refreshModels()}
          >
            {modelsLoading ? '正在获取模型' : '获取模型列表'}
          </Button>
          <Select
            value={selection.model ? `model:${selection.model}` : 'default'}
            disabled={!signedIn || busy}
            onValueChange={(value) =>
              updateSetting(settingsKey, {
                model: value === 'default' ? '' : value.slice('model:'.length),
                effort: 'auto'
              })
            }
          >
            <SelectTrigger id={modelTrigger} className="w-60 bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">自动（Codex 默认）</SelectItem>
              {savedModelMissing && (
                <SelectItem value={`model:${selection.model}`} disabled>
                  {selection.model}
                </SelectItem>
              )}
              {availableModels.map((model) => (
                <SelectItem key={model.id} value={`model:${model.id}`}>
                  {model.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">思考等级</span>
        <ThinkingEffortSlider
          model={selection.model}
          value={selection.effort}
          supportedLevels={supportedLevels}
          disabled={!signedIn || busy || !selectedModel}
          onChange={(effort) => updateSetting(settingsKey, { ...selection, effort })}
        />
      </div>
      {target === 'chat' && (
        <p className="text-xs text-gray-600">
          思考等级为自动时，优先用模型支持的低档位，尽快开始回答。
        </p>
      )}
      {signedIn && models && (
        <p className="text-xs" role="status">
          {!models.ok
            ? models.error
            : savedModelMissing
              ? '已保存的模型当前不可选，请重新选择。'
              : !availableModels.length
                ? '当前没有可选模型。'
                : null}
        </p>
      )}
    </div>
  )
}
