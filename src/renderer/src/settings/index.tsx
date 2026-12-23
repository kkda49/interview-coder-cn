import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { version } from '../../../../package.json'
import {
  ArrowLeft,
  BookOpenText,
  HelpCircle,
  SquareTerminal,
  Palette,
  Shield,
  Bot,
  MessageCircle,
  Eye,
  EyeOff,
  Keyboard,
  FolderOpen,
  Mic,
  Plus,
  RotateCcw,
  X
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import {
  useSettingsStore,
  PRESET_SCENE_PROMPTS,
  OPACITY_MIN,
  OPACITY_MAX,
  OPACITY_STEP,
  type ApiProtocol,
  type ChatProvider,
  type TranscriptionAudioSource,
  type TranscriptionProvider
} from '@/lib/store/settings'
import {
  AUTO_REPLY_DELAY_MAX_MS,
  AUTO_REPLY_DELAY_STEP_MS,
  DEEPSEEK_API_BASE_URL,
  DEEPSEEK_DEFAULT_MODEL,
  DEEPSEEK_MODELS
} from '../../../preload/contracts'
import { isMac } from '@/lib/utils/env'
import { ApiBaseUrlInput } from './ApiBaseUrlInput'
import { ApiProfileSwitcher } from './ApiProfileSwitcher'
import { activeProfile } from '@/lib/api-profiles'
import { SelectModel } from './SelectModel'
import { CodexLogin } from './CodexLogin'
import { TestTranscriptionConnection, TranscriptionModelSelect } from './TranscriptionModelSelect'
import { ThinkingEffortSlider } from './ThinkingEffortSlider'
import { ModelDiagnostics } from './ModelDiagnostics'
import { ReaderPreferences } from './ReaderPreferences'
import { chooseLocalFiles } from '@/lib/local-file-picker'
import { CustomShortcuts, ResetDefaultShortcuts } from './CustomShortcuts'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

export default function SettingsPage() {
  const {
    opacity,
    choiceBackgroundOpacity,
    contentProtectionEnabled,
    showOverlayToolbar,
    toolbarHoverDelay,
    choiceHoverDelay,
    apiProfiles,
    screenshotProvider,
    apiProtocol,
    apiBaseURL,
    apiKey,
    model,
    modelThinkingLevels,
    apiBaseURLHistory,
    chatProvider,
    chatApiProtocol,
    chatApiBaseURL,
    chatApiKey,
    chatModel,
    chatModelThinkingLevels,
    chatApiBaseURLHistory,
    chatCustomModels,
    chatSystemPrompt,
    scenes,
    activeSceneId,
    screenshotAutoSave,
    screenshotDir,
    transcriptionAudioSource,
    transcriptionAutoReply,
    transcriptionAutoReplyDelayMs,
    transcriptionProvider,
    dashscopeApiKey,
    dashscopeAsrWsUrl,
    volcengineAsrApiKey,
    volcengineAsrWsUrl,
    audioInputDeviceId,
    audioOutputDeviceId,
    hideDockIcon,
    updateSetting,
    rememberApiBaseURL,
    removeApiBaseURLHistory,
    setActiveScene,
    updateScenePrompt,
    addScene,
    removeScene
  } = useSettingsStore()
  const [showApiKey, setShowApiKey] = useState(false)
  const [showChatApiKey, setShowChatApiKey] = useState(false)
  const [showDashscopeApiKey, setShowDashscopeApiKey] = useState(false)
  const [showVolcengineApiKey, setShowVolcengineApiKey] = useState(false)
  const [addSceneOpen, setAddSceneOpen] = useState(false)
  const [newSceneName, setNewSceneName] = useState('')
  const [sceneToDelete, setSceneToDelete] = useState<string | null>(null)

  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([])

  const activeScene = scenes.find((s) => s.id === activeSceneId)
  const deletingScene = scenes.find((s) => s.id === sceneToDelete)
  const screenshotModelId = model.trim()
  const chatModelId = chatModel.trim()
  const asrProfile = activeProfile(apiProfiles, 'transcription')
  const maskTranscriptionKeys = () => {
    setShowDashscopeApiKey(false)
    setShowVolcengineApiKey(false)
  }
  const screenshotThinkingLevel = modelThinkingLevels[screenshotModelId] ?? 'auto'
  const chatThinkingLevel = chatModelThinkingLevels[chatModelId] ?? 'auto'
  const screenshotConnection = { apiProtocol, apiBaseURL, apiKey }
  const chatConnection = {
    apiProtocol: chatProvider === 'deepseek' ? ('chat-completions' as const) : chatApiProtocol,
    apiBaseURL: chatProvider === 'deepseek' ? DEEPSEEK_API_BASE_URL : chatApiBaseURL,
    apiKey: chatApiKey
  }

  const [previewOpacity, setPreviewOpacity] = useState(false)
  const [choiceOpacityDraft, setChoiceOpacityDraft] = useState<string | null>(null)
  useEffect(() => {
    if (!previewOpacity) return
    document.body.style.opacity = opacity.toString()
    return () => {
      document.body.style.opacity = ''
    }
  }, [previewOpacity, opacity])

  useEffect(() => {
    const loadDevices = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices()
        const needsPermission = devices.every((d) => !d.label)
        if (needsPermission) {
          await navigator.mediaDevices.getUserMedia({ audio: true, video: false })
        }
        const refreshed = await navigator.mediaDevices.enumerateDevices()
        setAudioDevices(refreshed)
      } catch (err) {
        console.error('Failed to enumerate audio devices:', err)
      }
    }
    loadDevices()
  }, [])

  const handleAddScene = () => {
    const name = newSceneName.trim()
    if (!name) return
    addScene(name)
    setNewSceneName('')
    setAddSceneOpen(false)
  }

  const handleResetScenePrompt = () => {
    if (!activeScene?.isPreset) return
    updateScenePrompt(activeScene.id, PRESET_SCENE_PROMPTS[activeScene.id] ?? '')
  }

  return (
    <>
      {/* Header */}
      <div id="app-header" className="flex items-center">
        <div className="actions">
          <Button variant="ghost" asChild size="icon" className="w-12 mr-2 rounded-none">
            <Link to="/">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
        </div>
        <h1>设置</h1>
        <span className="ml-2 text-xs text-neutral-600">v{version}</span>
        <div className="actions ml-auto flex items-center pr-2">
          <Button variant="ghost" asChild size="icon" className="size-8">
            <Link to="/knowledge" aria-label="岗位知识库">
              <BookOpenText className="size-4" />
            </Link>
          </Button>
          <Button variant="ghost" asChild size="icon" className="size-8">
            <Link to="/help" aria-label="帮助">
              <HelpCircle className="size-4" />
            </Link>
          </Button>
        </div>
      </div>

      {/* Settings Content */}
      <div id="app-content" className="settings-content flex flex-col gap-4 p-8">
        <ReaderPreferences />
        {/* Screenshot model settings */}
        <div className="bg-gray-300/80 rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center">
            <Bot className="h-5 w-5 mr-2" />
            截图模型
          </h2>
          <ApiProfileSwitcher target="screenshot" onSwitch={() => setShowApiKey(false)} />

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label htmlFor="screenshot-provider" className="text-sm font-medium">
                服务商
              </label>
              <Select
                value={screenshotProvider}
                onValueChange={(value) => {
                  setShowApiKey(false)
                  updateSetting('screenshotProvider', value === 'codex' ? 'codex' : 'api')
                }}
              >
                <SelectTrigger id="screenshot-provider" className="w-60 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="api">API Key</SelectItem>
                  <SelectItem value="codex">使用 ChatGPT 登录（Codex）</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {screenshotProvider === 'codex' ? (
              <CodexLogin target="screenshot" />
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <label htmlFor="api-protocol" className="text-sm font-medium">
                    API 协议
                  </label>
                  <Select
                    value={apiProtocol}
                    onValueChange={(value) => updateSetting('apiProtocol', value as ApiProtocol)}
                  >
                    <SelectTrigger id="api-protocol" className="w-60 bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="chat-completions">Chat Completions</SelectItem>
                      <SelectItem value="messages">Messages</SelectItem>
                      <SelectItem value="responses">Responses（Codex）</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="api-base-url" className="text-sm font-medium">
                    API Base URL
                    <span className="ml-2 text-xs font-light">
                      {apiProtocol === 'responses'
                        ? '填写 Codex 中配置的域名根地址'
                        : '如硅基流动为 https://api.siliconflow.cn/v1'}
                    </span>
                  </label>
                  <ApiBaseUrlInput
                    id="api-base-url"
                    value={apiBaseURL}
                    history={apiBaseURLHistory}
                    onChange={(value) => updateSetting('apiBaseURL', value)}
                    onCommit={(value) => rememberApiBaseURL('screenshot', value)}
                    onRemoveHistory={(value) => removeApiBaseURLHistory('screenshot', value)}
                    placeholder={
                      apiProtocol === 'responses'
                        ? 'https://api.example.com'
                        : 'https://api.example.com/v1'
                    }
                  />
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="api-key" className="text-sm font-medium">
                    API Key
                  </label>
                  <div className="flex items-center w-60">
                    <input
                      id="api-key"
                      type={showApiKey ? 'text' : 'password'}
                      value={apiKey}
                      onChange={(e) => updateSetting('apiKey', e.target.value)}
                      onBlur={(e) => updateSetting('apiKey', e.target.value.trim())}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-l-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="输入 API Key"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setShowApiKey(!showApiKey)}
                      className="border border-l-0 rounded-l-none rounded-r-md h-9 w-9 hover:border-none"
                      aria-label={showApiKey ? '隐藏 API Key' : '显示 API Key'}
                    >
                      {showApiKey ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-medium">模型</label>
                  <SelectModel
                    key={activeProfile(apiProfiles, 'screenshot')}
                    connection={screenshotConnection}
                    value={model}
                    onChange={(val) => updateSetting('model', val)}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium">思考等级</label>
                  <ThinkingEffortSlider
                    model={screenshotModelId}
                    value={screenshotThinkingLevel}
                    disabled={!screenshotModelId}
                    onChange={(value) =>
                      updateSetting('modelThinkingLevels', {
                        ...modelThinkingLevels,
                        [screenshotModelId]: value
                      })
                    }
                  />
                </div>
              </>
            )}
          </div>
        </div>
        {screenshotProvider !== 'codex' && (
          <ModelDiagnostics
            key={'screenshot-' + activeProfile(apiProfiles, 'screenshot')}
            connection={{
              ...screenshotConnection,
              model,
              thinkingLevel: screenshotThinkingLevel
            }}
          />
        )}
        {/* Text chat model settings */}
        <div className="bg-gray-300/80 rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center">
            <MessageCircle className="h-5 w-5 mr-2" />
            文字对话模型
          </h2>
          <ApiProfileSwitcher target="chat" onSwitch={() => setShowChatApiKey(false)} />

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label htmlFor="chat-provider" className="text-sm font-medium">
                服务商
              </label>
              <Select
                value={chatProvider}
                onValueChange={(value) => {
                  const provider = value as ChatProvider
                  updateSetting('chatProvider', provider)
                  if (provider === 'deepseek') {
                    updateSetting('chatApiProtocol', 'chat-completions')
                    if (!chatModel.trim()) {
                      updateSetting('chatModel', DEEPSEEK_DEFAULT_MODEL)
                    }
                  }
                }}
              >
                <SelectTrigger id="chat-provider" className="w-60 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="deepseek">DeepSeek</SelectItem>
                  <SelectItem value="custom">自定义 OpenAI 兼容服务</SelectItem>
                  <SelectItem value="codex">使用 ChatGPT 登录（Codex）</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {chatProvider === 'codex' ? (
              <CodexLogin target="chat" key={activeProfile(apiProfiles, 'chat')} />
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <label htmlFor="chat-api-protocol" className="text-sm font-medium">
                    API 协议
                  </label>
                  <Select
                    value={chatProvider === 'deepseek' ? 'chat-completions' : chatApiProtocol}
                    disabled={chatProvider === 'deepseek'}
                    onValueChange={(value) =>
                      updateSetting('chatApiProtocol', value as ApiProtocol)
                    }
                  >
                    <SelectTrigger id="chat-api-protocol" className="w-60 bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="chat-completions">Chat Completions</SelectItem>
                      <SelectItem value="messages">Messages</SelectItem>
                      <SelectItem value="responses">Responses（Codex）</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="chat-api-base-url" className="text-sm font-medium">
                    API Base URL
                  </label>
                  <ApiBaseUrlInput
                    id="chat-api-base-url"
                    disabled={chatProvider === 'deepseek'}
                    value={chatProvider === 'deepseek' ? DEEPSEEK_API_BASE_URL : chatApiBaseURL}
                    history={chatApiBaseURLHistory}
                    onChange={(value) => updateSetting('chatApiBaseURL', value)}
                    onCommit={(value) => rememberApiBaseURL('chat', value)}
                    onRemoveHistory={(value) => removeApiBaseURLHistory('chat', value)}
                    placeholder={
                      chatApiProtocol === 'responses'
                        ? 'https://api.example.com'
                        : 'https://api.example.com/v1'
                    }
                  />
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="chat-api-key" className="text-sm font-medium">
                    API Key
                  </label>
                  <div className="flex items-center w-60">
                    <input
                      id="chat-api-key"
                      type={showChatApiKey ? 'text' : 'password'}
                      value={chatApiKey}
                      onChange={(e) => updateSetting('chatApiKey', e.target.value)}
                      onBlur={(e) => updateSetting('chatApiKey', e.target.value.trim())}
                      className="flex-1 min-w-0 px-3 py-2 border border-gray-300 rounded-l-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="输入对话模型 API Key"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setShowChatApiKey(!showChatApiKey)}
                      className="border border-l-0 rounded-l-none rounded-r-md h-9 w-9 hover:border-none"
                      aria-label={showChatApiKey ? '隐藏对话 API Key' : '显示对话 API Key'}
                    >
                      {showChatApiKey ? (
                        <Eye className="h-4 w-4" />
                      ) : (
                        <EyeOff className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-medium">模型</label>
                  <SelectModel
                    key={activeProfile(apiProfiles, 'chat')}
                    connection={chatConnection}
                    value={chatModel}
                    onChange={(value) => updateSetting('chatModel', value)}
                    presetModels={DEEPSEEK_MODELS.map((value) => ({ value, label: value }))}
                    customModelValues={chatCustomModels}
                    onCustomModelsChange={(models) => updateSetting('chatCustomModels', models)}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium">思考等级</label>
                  <ThinkingEffortSlider
                    model={chatModelId}
                    value={chatThinkingLevel}
                    disabled={!chatModelId}
                    onChange={(value) =>
                      updateSetting('chatModelThinkingLevels', {
                        ...chatModelThinkingLevels,
                        [chatModelId]: value
                      })
                    }
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="chat-system-prompt" className="text-sm font-medium">
                系统提示词
              </label>
              <Textarea
                id="chat-system-prompt"
                value={chatSystemPrompt}
                onChange={(e) => updateSetting('chatSystemPrompt', e.target.value)}
                className="mt-2 w-full min-h-24 max-h-64 bg-white"
                rows={4}
              />
            </div>
          </div>
        </div>
        {chatProvider !== 'codex' && (
          <ModelDiagnostics
            key={'chat-' + activeProfile(apiProfiles, 'chat')}
            connection={{
              ...chatConnection,
              model: chatModel,
              thinkingLevel: chatThinkingLevel
            }}
          />
        )}
        {/* Transcription Settings */}
        <div className="bg-gray-300/80 rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center">
            <Mic className="h-5 w-5 mr-2" />
            语音转录
          </h2>
          <ApiProfileSwitcher target="transcription" onSwitch={maskTranscriptionKeys} />

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <label htmlFor="transcription-audio-source" className="min-w-0 text-sm font-medium">
                <span className="block">音频来源</span>
                <span className="block text-xs font-normal text-gray-600">
                  可同时识别你的麦克风和系统回环声音
                </span>
              </label>
              <Select
                value={transcriptionAudioSource}
                onValueChange={(value) =>
                  updateSetting('transcriptionAudioSource', value as TranscriptionAudioSource)
                }
              >
                <SelectTrigger id="transcription-audio-source" className="w-60 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="system">系统音频（默认）</SelectItem>
                  <SelectItem value="microphone">仅麦克风</SelectItem>
                  <SelectItem value="mixed">麦克风 + 系统音频</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-md border border-gray-400/50 bg-white/40 px-3 py-2.5">
              <label htmlFor="transcription-auto-reply" className="min-w-0 text-sm font-medium">
                <span className="block">语音自动回答</span>
                <span className="mt-0.5 block text-xs font-normal text-gray-600">
                  文字对话中检测到句末或停顿后自动发送；关闭时仍可手动发送转写
                </span>
              </label>
              <Switch
                id="transcription-auto-reply"
                checked={transcriptionAutoReply}
                onCheckedChange={(checked) => updateSetting('transcriptionAutoReply', checked)}
                aria-label="语音自动回答"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">自动回答灵敏度</p>
                <p className="text-xs text-gray-600">
                  {transcriptionAutoReply
                    ? '转写断句后等待多久再发送。等得越短，触发越快。'
                    : '开启语音自动回答后生效。'}
                </p>
              </div>
              <div className="flex w-60 items-center gap-3">
                <Slider
                  min={0}
                  max={AUTO_REPLY_DELAY_MAX_MS}
                  step={AUTO_REPLY_DELAY_STEP_MS}
                  value={[transcriptionAutoReplyDelayMs]}
                  aria-label="自动回答灵敏度"
                  aria-valuetext={
                    transcriptionAutoReplyDelayMs
                      ? `等待 ${(transcriptionAutoReplyDelayMs / 1000).toFixed(1)} 秒`
                      : '立即发送'
                  }
                  onValueChange={([delay]) => updateSetting('transcriptionAutoReplyDelayMs', delay)}
                  className="min-w-0 flex-1"
                />
                <span className="w-16 shrink-0 text-right text-xs tabular-nums">
                  {transcriptionAutoReplyDelayMs
                    ? `${(transcriptionAutoReplyDelayMs / 1000).toFixed(1)} 秒`
                    : '立即'}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label htmlFor="transcription-provider" className="text-sm font-medium">
                语音服务商
              </label>
              <Select
                value={transcriptionProvider}
                onValueChange={(value) => {
                  maskTranscriptionKeys()
                  updateSetting('transcriptionProvider', value as TranscriptionProvider)
                }}
              >
                <SelectTrigger id="transcription-provider" className="w-60 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="dashscope">阿里云百炼</SelectItem>
                  <SelectItem value="volcengine">火山引擎豆包</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {transcriptionProvider === 'dashscope' ? (
              <>
                <div className="flex items-center justify-between">
                  <label htmlFor="dashscope-api-key" className="text-sm font-medium">
                    百炼平台 API Key
                    <a
                      href="https://bailian.console.aliyun.com/cn-beijing?tab=model#/api-key"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-2 text-xs font-light text-blue-700 hover:underline"
                    >
                      获取 Key
                    </a>
                  </label>
                  <div className="flex w-60 items-center">
                    <input
                      id="dashscope-api-key"
                      type={showDashscopeApiKey ? 'text' : 'password'}
                      value={dashscopeApiKey}
                      onChange={(e) => updateSetting('dashscopeApiKey', e.target.value)}
                      onBlur={(e) => updateSetting('dashscopeApiKey', e.target.value.trim())}
                      className="min-w-0 flex-1 px-3 py-2 border border-gray-300 rounded-l-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="输入百炼平台 API Key"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setShowDashscopeApiKey(!showDashscopeApiKey)}
                      className="border border-l-0 rounded-l-none rounded-r-md h-9 w-9 hover:border-none"
                      aria-label={showDashscopeApiKey ? '隐藏百炼 API Key' : '显示百炼 API Key'}
                    >
                      {showDashscopeApiKey ? (
                        <Eye className="h-4 w-4" />
                      ) : (
                        <EyeOff className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>

                <TranscriptionModelSelect key={asrProfile} kind="dashscope" />

                <div className="flex items-center justify-between">
                  <label htmlFor="dashscope-asr-ws-url" className="text-sm font-medium">
                    WebSocket 地址
                  </label>
                  <input
                    id="dashscope-asr-ws-url"
                    type="text"
                    value={dashscopeAsrWsUrl}
                    onChange={(e) => updateSetting('dashscopeAsrWsUrl', e.target.value)}
                    onBlur={(e) => updateSetting('dashscopeAsrWsUrl', e.target.value.trim())}
                    className="w-60 px-3 py-2 border border-gray-300 rounded-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="wss://dashscope.aliyuncs.com/..."
                  />
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <label htmlFor="volcengine-asr-api-key" className="text-sm font-medium">
                    豆包语音 API Key
                    <a
                      href="https://console.volcengine.com/speech/new/setting/apikeys?projectName=default"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-2 text-xs font-light text-blue-700 hover:underline"
                    >
                      获取 Key
                    </a>
                  </label>
                  <div className="flex w-60 items-center">
                    <input
                      id="volcengine-asr-api-key"
                      type={showVolcengineApiKey ? 'text' : 'password'}
                      value={volcengineAsrApiKey}
                      onChange={(e) => updateSetting('volcengineAsrApiKey', e.target.value)}
                      onBlur={(e) => updateSetting('volcengineAsrApiKey', e.target.value.trim())}
                      className="min-w-0 flex-1 px-3 py-2 border border-gray-300 rounded-l-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="输入豆包语音 API Key"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setShowVolcengineApiKey(!showVolcengineApiKey)}
                      className="border border-l-0 rounded-l-none rounded-r-md h-9 w-9 hover:border-none"
                      aria-label={showVolcengineApiKey ? '隐藏豆包 API Key' : '显示豆包 API Key'}
                    >
                      {showVolcengineApiKey ? (
                        <Eye className="h-4 w-4" />
                      ) : (
                        <EyeOff className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>

                <TranscriptionModelSelect key={`model-${asrProfile}`} kind="volcengine" />
                <TranscriptionModelSelect
                  key={`resource-${asrProfile}`}
                  kind="volcengine-resource"
                />

                <div className="flex items-center justify-between">
                  <label htmlFor="volcengine-asr-ws-url" className="text-sm font-medium">
                    WebSocket 地址
                  </label>
                  <input
                    id="volcengine-asr-ws-url"
                    type="text"
                    value={volcengineAsrWsUrl}
                    onChange={(e) => updateSetting('volcengineAsrWsUrl', e.target.value)}
                    onBlur={(e) => updateSetting('volcengineAsrWsUrl', e.target.value.trim())}
                    className="w-60 px-3 py-2 border border-gray-300 rounded-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="wss://openspeech.bytedance.com/..."
                  />
                </div>
              </>
            )}

            <TestTranscriptionConnection key={`${asrProfile}-${transcriptionProvider}`} />

            <div className="flex flex-wrap items-center justify-between gap-4">
              <label className="min-w-0 text-sm font-medium">
                音频输入设备
                <span className="block text-xs font-normal text-gray-600">
                  {transcriptionAudioSource === 'system'
                    ? '系统音频模式不使用麦克风设备'
                    : '选择麦克风；留空使用系统默认麦克风'}
                </span>
              </label>
              <Select
                value={audioInputDeviceId || 'default'}
                disabled={transcriptionAudioSource === 'system'}
                onValueChange={(val) =>
                  updateSetting('audioInputDeviceId', val === 'default' ? '' : val)
                }
              >
                <SelectTrigger className="w-60 bg-white">
                  <SelectValue placeholder="系统默认麦克风" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">系统默认麦克风</SelectItem>
                  {audioDevices
                    .filter((d) => d.kind === 'audioinput')
                    .map((d) => (
                      <SelectItem key={d.deviceId} value={d.deviceId}>
                        {d.label || d.deviceId}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">
                音频输出设备
                <span className="ml-2 text-xs font-light">用于转录时的监听输出</span>
              </label>
              <Select
                value={audioOutputDeviceId || 'default'}
                onValueChange={(val) =>
                  updateSetting('audioOutputDeviceId', val === 'default' ? '' : val)
                }
              >
                <SelectTrigger className="w-60 bg-white">
                  <SelectValue placeholder="默认设备" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">默认设备</SelectItem>
                  {audioDevices
                    .filter((d) => d.kind === 'audiooutput')
                    .map((d) => (
                      <SelectItem key={d.deviceId} value={d.deviceId}>
                        {d.label || d.deviceId}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <div className="bg-gray-300/80 rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center">
            <SquareTerminal className="h-5 w-5 mr-2" />
            解题设置
          </h2>

          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">
                使用场景
                <span className="ml-2 text-xs font-light">
                  选择场景后可编辑对应的系统提示词，修改会自动保存；也可新增自己的场景
                </span>
              </label>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                {scenes.map((scene) => (
                  <div
                    key={scene.id}
                    className={cn(
                      'group flex items-center rounded-full border text-sm transition-colors cursor-pointer select-none',
                      scene.id === activeSceneId
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-white border-gray-300 hover:border-blue-400'
                    )}
                    onClick={() => setActiveScene(scene.id)}
                  >
                    <span className={cn('py-1 pl-3', scene.isPreset ? 'pr-3' : 'pr-1')}>
                      {scene.name}
                    </span>
                    {!scene.isPreset && (
                      <button
                        className="mr-1.5 p-0.5 rounded-full opacity-60 hover:opacity-100 hover:bg-black/10"
                        data-tooltip="删除该场景"
                        onClick={(e) => {
                          e.stopPropagation()
                          setSceneToDelete(scene.id)
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                <button
                  className="flex items-center gap-1 rounded-full border border-dashed border-gray-400 bg-transparent px-3 py-1 text-sm text-gray-600 hover:border-blue-500 hover:text-blue-600 transition-colors"
                  onClick={() => setAddSceneOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  新增场景
                </button>
              </div>
            </div>

            {activeScene && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-sm font-medium">
                    系统提示词
                    <span className="ml-2 text-xs font-light">「{activeScene.name}」场景</span>
                  </label>
                  {activeScene.isPreset && (
                    <button
                      className="flex items-center gap-1 text-xs text-gray-600 hover:text-gray-900 transition-colors"
                      data-tooltip="恢复该场景的默认提示词"
                      onClick={handleResetScenePrompt}
                    >
                      <RotateCcw className="h-3 w-3" />
                      恢复默认
                    </button>
                  )}
                </div>
                <Textarea
                  value={activeScene.prompt}
                  onChange={(e) => updateScenePrompt(activeScene.id, e.target.value)}
                  placeholder="请输入该场景的系统提示词, 示例: 你是一个解题助手, 请根据「截图」和「语音转录内容」给出相关回答。"
                  className="w-full min-h-24 max-h-100 bg-white"
                  rows={6}
                />
              </div>
            )}
          </div>
        </div>

        {/* Add scene dialog */}
        <Dialog open={addSceneOpen} onOpenChange={setAddSceneOpen}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>新增场景</DialogTitle>
              <DialogDescription>创建后可为该场景编写专属的系统提示词</DialogDescription>
            </DialogHeader>
            <Input
              value={newSceneName}
              onChange={(e) => setNewSceneName(e.target.value)}
              placeholder="场景名称，如：数学考试"
              maxLength={20}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddScene()
              }}
            />
            <DialogFooter>
              <Button variant="outline" onClick={() => setAddSceneOpen(false)}>
                取消
              </Button>
              <Button onClick={handleAddScene} disabled={!newSceneName.trim()}>
                创建
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete scene confirm dialog */}
        <Dialog open={!!sceneToDelete} onOpenChange={(open) => !open && setSceneToDelete(null)}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>删除场景</DialogTitle>
              <DialogDescription>
                确定删除场景「{deletingScene?.name}」吗？其提示词内容将一并删除，且无法恢复。
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setSceneToDelete(null)}>
                取消
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  if (sceneToDelete) removeScene(sceneToDelete)
                  setSceneToDelete(null)
                }}
              >
                删除
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Appearance Settings */}
        <div className="bg-gray-300/80 rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center">
            <Palette className="h-5 w-5 mr-2" />
            外观设置
          </h2>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">
                主窗口不透明度 {Math.round(opacity * 100)}%
                <span className="ml-2 text-xs font-light">拖动预览，松开后设置页恢复清晰</span>
              </label>
              <div className="w-60 flex items-center gap-2">
                <span className="text-xs whitespace-nowrap">透明</span>
                <Slider
                  aria-label="主窗口不透明度"
                  min={OPACITY_MIN}
                  max={OPACITY_MAX}
                  step={OPACITY_STEP}
                  value={[opacity]}
                  onPointerDownCapture={() => setPreviewOpacity(true)}
                  onLostPointerCapture={() => setPreviewOpacity(false)}
                  onPointerCancel={() => setPreviewOpacity(false)}
                  onPointerUp={() => setPreviewOpacity(false)}
                  onValueChange={([value]) => updateSetting('opacity', value)}
                />
                <span className="text-xs whitespace-nowrap">不透明</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div id="choice-opacity-label" className="text-sm font-medium">
                  选项小窗背景不透明度
                </div>
                <p className="mt-1 text-xs font-light leading-5">
                  输入 1 到 100 的整数，按回车或点击其他位置保存。快捷键只临时调节背景。
                </p>
              </div>
              <div className="flex w-60 shrink-0 items-center gap-2">
                <span className="text-xs whitespace-nowrap">透明</span>
                <Slider
                  aria-labelledby="choice-opacity-label"
                  min={OPACITY_MIN}
                  max={OPACITY_MAX}
                  step={OPACITY_STEP}
                  value={[choiceBackgroundOpacity]}
                  onValueChange={([value]) => {
                    setChoiceOpacityDraft(null)
                    updateSetting('choiceBackgroundOpacity', value)
                  }}
                />
                <label className="flex shrink-0 items-center gap-1 text-sm">
                  <input
                    aria-label="选项小窗背景不透明度百分比"
                    type="number"
                    min={OPACITY_MIN * 100}
                    max={OPACITY_MAX * 100}
                    step={1}
                    className="w-16 rounded-md border border-gray-300 bg-white px-1.5 py-1 text-right tabular-nums"
                    value={choiceOpacityDraft ?? Math.round(choiceBackgroundOpacity * 100)}
                    onFocus={(event) => event.currentTarget.select()}
                    onChange={(event) => setChoiceOpacityDraft(event.currentTarget.value)}
                    onBlur={(event) => {
                      const percent = event.currentTarget.valueAsNumber
                      if (Number.isFinite(percent)) {
                        const value = Math.max(
                          OPACITY_MIN,
                          Math.min(OPACITY_MAX, Math.round(percent) / 100)
                        )
                        updateSetting('choiceBackgroundOpacity', value)
                      }
                      setChoiceOpacityDraft(null)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.currentTarget.blur()
                      if (event.key === 'Escape') setChoiceOpacityDraft(null)
                    }}
                  />
                  %
                </label>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div id="choice-delay-label" className="text-sm font-medium">
                  选项小窗悬停时间
                </div>
                <p className="mt-1 text-xs font-light leading-5">
                  左半边悬停截新题，右半边悬停追加本题图片。每次截图后请移出小窗再移入。
                  <br />
                  每次会将小窗所在屏幕的整张截图发送给截图模型，追加时会带上本题之前的截图。
                  {screenshotAutoSave && '已开启截图自动保存。'}
                  <br />
                  右键点字母或按 Esc 返回主窗口。
                </p>
              </div>
              <div
                role="group"
                aria-labelledby="choice-delay-label"
                className="flex w-60 shrink-0 gap-1 rounded-md border bg-white p-1"
              >
                {[200, 400, 800].map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    aria-pressed={choiceHoverDelay === ms}
                    className="flex-1 rounded py-1 text-xs hover:bg-neutral-100 aria-pressed:bg-neutral-800 aria-pressed:text-white"
                    onClick={() => updateSetting('choiceHoverDelay', ms)}
                  >
                    {ms / 1000} 秒
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">
                悬浮工具条
                <span className="ml-2 text-xs font-light">
                  在主窗口上方显示一排按钮，可用鼠标点击替代快捷键操作，详见帮助中心
                </span>
              </label>
              <Switch
                className="scale-y-90"
                checked={showOverlayToolbar}
                onCheckedChange={(checked) => updateSetting('showOverlayToolbar', checked)}
              />
            </div>

            {showOverlayToolbar && (
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">
                  悬停触发
                  <span className="ml-2 text-xs font-light">
                    鼠标在按钮上停留指定时间即触发，无需点击；停留过程中按钮下方有进度条
                  </span>
                </label>
                <Select
                  value={String(toolbarHoverDelay)}
                  onValueChange={(val) => updateSetting('toolbarHoverDelay', Number(val))}
                >
                  <SelectTrigger className="w-60 bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">关闭（仅点击触发）</SelectItem>
                    <SelectItem value="500">停留 0.5 秒</SelectItem>
                    <SelectItem value="1000">停留 1 秒</SelectItem>
                    <SelectItem value="2000">停留 2 秒</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        </div>

        {/* Shortcuts Settings */}
        <div className="bg-gray-300/80 rounded-lg p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex shrink-0 items-center text-lg font-semibold">
              <Keyboard className="h-5 w-5 mr-2" />
              快捷键设置
            </h2>
            <ResetDefaultShortcuts />
          </div>
          <CustomShortcuts />
        </div>

        {/* Screenshot Save Settings */}
        <div className="bg-gray-300/80 rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center">
            <FolderOpen className="h-5 w-5 mr-2" />
            保存截图
          </h2>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">
                保存截图到本地
                <span className="ml-2 text-xs font-light">
                  开启后，每次截图都会自动保存到指定目录
                </span>
              </label>
              <Switch
                className="scale-y-90"
                checked={screenshotAutoSave}
                onCheckedChange={(checked) => updateSetting('screenshotAutoSave', checked)}
              />
            </div>
            {screenshotAutoSave && (
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">
                  保存目录
                  <span className="ml-2 text-xs font-light">
                    可点击右侧内容重新选择保存目录（选择弹窗可能被本窗口遮挡）
                  </span>
                </label>
                <button
                  className="text-xs text-gray-600 max-w-48 truncate hover:text-gray-900 cursor-pointer transition-colors"
                  data-tooltip="点击选择保存目录"
                  onClick={async () => {
                    const [dir] = await chooseLocalFiles({
                      title: '选择截图保存目录',
                      mode: 'directory',
                      extensions: [],
                      multiple: false
                    })
                    if (dir) updateSetting('screenshotDir', dir)
                  }}
                >
                  {screenshotDir || '默认: 图片/桌面多模态AI助手'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Privacy Settings */}
        <div className="bg-gray-300/80 rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center">
            <Shield className="h-5 w-5 mr-2" />
            隐私设置
          </h2>

          <div className="space-y-4">
            <p className="text-sm">
              截图、语音转录、文字对话和临时附件会发送给您配置的 AI
              服务。开启自动回答后，最终语音转录会自动发送到文字模型；混合音频会同时采集麦克风和系统回环声音。
              用户知识库原件与索引保存在本机；启用知识库后，仅将本次命中的参考片段随问题发送给 AI
              服务，内置前端资料包不会写入用户文档目录。
            </p>
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">
                隐身模式
                <span className="ml-2 text-xs font-light">
                  开启后，录屏或会议软件捕获到的窗口内容为空白
                </span>
              </label>
              <Switch
                className="scale-y-90"
                checked={contentProtectionEnabled}
                onCheckedChange={(checked) => updateSetting('contentProtectionEnabled', checked)}
              />
            </div>
            {isMac && (
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">
                  隐藏 Dock 图标
                  <span className="ml-2 text-xs font-light">
                    开启后不在程序坞和 Cmd+Tab 切换器中显示，仅可通过快捷键唤起窗口
                  </span>
                </label>
                <Switch
                  className="scale-y-90"
                  checked={hideDockIcon}
                  onCheckedChange={(checked) => updateSetting('hideDockIcon', checked)}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
