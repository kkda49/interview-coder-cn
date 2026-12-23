import { useSettingsStore, type Settings } from './store/settings'
import {
  DEFAULT_DASHSCOPE_ASR_MODEL,
  DEFAULT_CODEX_MODEL_SELECTION,
  DEFAULT_DASHSCOPE_ASR_WS_URL,
  DEFAULT_VOLCENGINE_ASR_MODEL,
  DEFAULT_VOLCENGINE_ASR_RESOURCE_ID,
  DEFAULT_VOLCENGINE_ASR_WS_URL,
  type TranscriptionSettings
} from '../../../preload/contracts'

export type ApiTarget = 'screenshot' | 'chat' | 'transcription'
type ChatConnection = Pick<
  Settings,
  'apiProtocol' | 'apiBaseURL' | 'apiKey' | 'model' | 'modelThinkingLevels'
> & {
  chatProvider?: Settings['chatProvider']
  screenshotProvider?: Settings['screenshotProvider']
  codexModel?: Settings['screenshotCodexModel']
}
type Connection = ChatConnection | TranscriptionSettings

// Only inactive profiles need a snapshot. The live fields remain the single source
// of truth for the editor, model diagnostics and the existing settings IPC.
type Profile = { name: string; saved: Connection | null }
export type ApiProfiles = Partial<Record<ApiTarget, Profile[]>>
const original: Profile[] = [{ name: '默认', saved: null }]

export function profilesFor(profiles: ApiProfiles, target: ApiTarget) {
  return profiles[target] ?? original
}

export function activeProfile(profiles: ApiProfiles, target: ApiTarget) {
  return profilesFor(profiles, target).find((p) => p.saved === null)!.name
}

function snapshot(s: Settings, target: ApiTarget): Connection {
  if (target === 'transcription') {
    return {
      transcriptionProvider: s.transcriptionProvider,
      dashscopeApiKey: s.dashscopeApiKey,
      dashscopeAsrModel: s.dashscopeAsrModel,
      dashscopeAsrWsUrl: s.dashscopeAsrWsUrl,
      volcengineAsrApiKey: s.volcengineAsrApiKey,
      volcengineAsrModel: s.volcengineAsrModel,
      volcengineAsrResourceId: s.volcengineAsrResourceId,
      volcengineAsrWsUrl: s.volcengineAsrWsUrl
    }
  }
  if (target === 'chat') {
    return {
      chatProvider: s.chatProvider,
      codexModel: s.chatCodexModel,
      apiProtocol: s.chatApiProtocol,
      apiBaseURL: s.chatApiBaseURL,
      apiKey: s.chatApiKey,
      model: s.chatModel,
      modelThinkingLevels: s.chatModelThinkingLevels
    }
  }
  const { screenshotProvider, apiProtocol, apiBaseURL, apiKey, model, modelThinkingLevels } = s
  return {
    screenshotProvider,
    codexModel: s.screenshotCodexModel,
    apiProtocol,
    apiBaseURL,
    apiKey,
    model,
    modelThinkingLevels
  }
}

function restore(target: ApiTarget, connection: Connection): Partial<Settings> {
  if ('transcriptionProvider' in connection) {
    return target === 'transcription' ? connection : {}
  }
  if (target === 'transcription') return {}
  const { apiProtocol, apiBaseURL, apiKey, model, modelThinkingLevels } = connection
  return target === 'screenshot'
    ? {
        screenshotProvider: connection.screenshotProvider ?? 'api',
        screenshotCodexModel: connection.codexModel ?? DEFAULT_CODEX_MODEL_SELECTION,
        apiProtocol,
        apiBaseURL,
        apiKey,
        model,
        modelThinkingLevels
      }
    : {
        chatProvider: connection.chatProvider ?? 'custom',
        chatCodexModel: connection.codexModel ?? DEFAULT_CODEX_MODEL_SELECTION,
        chatApiProtocol: apiProtocol,
        chatApiBaseURL: apiBaseURL,
        chatApiKey: apiKey,
        chatModel: model,
        chatModelThinkingLevels: modelThinkingLevels
      }
}

function newConnection(state: Settings, target: ApiTarget): Connection {
  if (target === 'transcription') {
    return {
      transcriptionProvider: state.transcriptionProvider,
      dashscopeApiKey: '',
      dashscopeAsrModel: DEFAULT_DASHSCOPE_ASR_MODEL,
      dashscopeAsrWsUrl: DEFAULT_DASHSCOPE_ASR_WS_URL,
      volcengineAsrApiKey: '',
      volcengineAsrModel: DEFAULT_VOLCENGINE_ASR_MODEL,
      volcengineAsrResourceId: DEFAULT_VOLCENGINE_ASR_RESOURCE_ID,
      volcengineAsrWsUrl: DEFAULT_VOLCENGINE_ASR_WS_URL
    }
  }
  return {
    apiProtocol: 'chat-completions',
    apiBaseURL: '',
    apiKey: '',
    model: '',
    modelThinkingLevels: {}
  }
}

type Action = { type: 'add' | 'rename' | 'select'; name: string } | { type: 'delete' }

export function changeProfile(target: ApiTarget, action: Action) {
  useSettingsStore.setState((state) => {
    const profiles = profilesFor(state.apiProfiles, target)
    const update = (next: Profile[]) => ({ apiProfiles: { ...state.apiProfiles, [target]: next } })
    const current = profiles.find((p) => p.saved === null)
    if (!current) return state
    if (action.type === 'add' || action.type === 'rename') {
      const name = action.name.trim()
      if (!name || profiles.some((p) => p.name === name)) return state
      if (action.type === 'rename') {
        return update(profiles.map((p) => (p === current ? { ...p, name } : p)))
      }
      const saved = snapshot(state, target)
      return {
        ...update([
          ...profiles.map((p) => (p === current ? { ...p, saved } : p)),
          { name, saved: null }
        ]),
        ...restore(target, newConnection(state, target))
      }
    }
    const next = profiles.find((p) =>
      action.type === 'delete' ? p !== current : p.name === action.name
    )
    if (!next?.saved) return state
    const saved = snapshot(state, target)
    const remaining = action.type === 'delete' ? profiles.filter((p) => p !== current) : profiles
    return {
      ...update(
        remaining.map((p) => {
          if (p === next) return { ...p, saved: null }
          return p === current ? { ...p, saved } : p
        })
      ),
      ...restore(target, next.saved)
    }
  })
}
