import { useState, type RefCallback } from 'react'
import { BookOpenText, Camera, Ellipsis, MessageCircle, SettingsIcon, X } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useAppStore } from '@/lib/store/app'
import { useChatStore } from '@/lib/store/chat'
import { useKnowledgeStore } from '@/lib/store/knowledge'
import { useSolutionStore } from '@/lib/store/solution'
import { hasBuiltinKnowledgeApi } from '@/lib/utils'
import { ChoiceLauncher } from './ChoiceWindow'
import { ConversationHistory } from './ConversationHistory'
import {
  BUILTIN_FRONTEND_KNOWLEDGE_PROFILE_ID,
  type AssistantMode
} from '../../../preload/contracts'

const NO_PROFILE_VALUE = '__none__'

export function AppHeader({
  chatScreenshotControlsRef
}: {
  chatScreenshotControlsRef: RefCallback<HTMLDivElement>
}) {
  const navigate = useNavigate()
  const { ignoreMouse, assistantMode, setAssistantMode } = useAppStore()
  const { snapshot, setSnapshot, setErrorMessage } = useKnowledgeStore()
  const hasVisionContext = useSolutionStore((state) =>
    Boolean(state.screenshotData || state.solutionChunks.length || state.isLoading)
  )
  const hasChatContext = useChatStore((state) => Boolean(state.messages.length || state.isLoading))
  const [pendingKnowledgeValue, setPendingKnowledgeValue] = useState<string | undefined>(undefined)
  const [moreOpen, setMoreOpen] = useState(false)

  const changeMode = (mode: AssistantMode) => {
    setAssistantMode(mode)
    void window.api.updateAppState({ assistantMode: mode })
  }

  const applyKnowledgeSelection = async (value: string) => {
    const targetUsesBuiltin = value !== NO_PROFILE_VALUE
    const targetProfileId =
      value === NO_PROFILE_VALUE || value === BUILTIN_FRONTEND_KNOWLEDGE_PROFILE_ID ? null : value
    let latestSnapshot = useKnowledgeStore.getState().snapshot

    if (latestSnapshot.activeProfileId !== targetProfileId) {
      const profileResult = await window.api.activateKnowledgeProfile(targetProfileId)
      if (!profileResult.ok) {
        setErrorMessage(profileResult.error)
        return
      }
      latestSnapshot = profileResult.data
    }

    if (latestSnapshot.builtinFrontendKnowledgeEnabled !== targetUsesBuiltin) {
      if (!hasBuiltinKnowledgeApi()) {
        setErrorMessage('知识库接口尚未加载，请完全退出并重新启动应用后再试')
        return
      }
      const builtinResult = await window.api.setBuiltinKnowledgeEnabled(targetUsesBuiltin)
      if (!builtinResult.ok) {
        setErrorMessage(builtinResult.error)
        return
      }
      latestSnapshot = builtinResult.data
    }

    setSnapshot(latestSnapshot)
  }

  const requestProfileChange = (value: string) => {
    const targetProfileId =
      value === NO_PROFILE_VALUE || value === BUILTIN_FRONTEND_KNOWLEDGE_PROFILE_ID ? null : value
    const targetUsesBuiltin = value !== NO_PROFILE_VALUE
    if (
      targetProfileId === snapshot.activeProfileId &&
      targetUsesBuiltin === snapshot.builtinFrontendKnowledgeEnabled
    ) {
      return
    }
    if (hasVisionContext || hasChatContext) {
      setPendingKnowledgeValue(value)
      return
    }
    void applyKnowledgeSelection(value)
  }

  const selectedKnowledgeValue =
    snapshot.activeProfileId ??
    (snapshot.builtinFrontendKnowledgeEnabled
      ? BUILTIN_FRONTEND_KNOWLEDGE_PROFILE_ID
      : NO_PROFILE_VALUE)

  const inScreenshotMode = assistantMode === 'screenshot'
  const modeLabel = inScreenshotMode ? '文字对话' : '截图解题'
  const ModeIcon = inScreenshotMode ? MessageCircle : Camera

  return (
    <div
      id="app-header"
      data-mode={assistantMode}
      className="coder-header relative flex flex-nowrap items-center gap-1.5 px-2 text-white"
    >
      {inScreenshotMode && <ChoiceLauncher />}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="actions mode-switch h-7 gap-1.5 px-2 text-xs"
        onClick={() => changeMode(inScreenshotMode ? 'chat' : 'screenshot')}
        aria-label={modeLabel}
      >
        <ModeIcon className="size-3.5" />
        <span>{modeLabel}</span>
      </Button>

      {!inScreenshotMode && (
        <div className="actions chat-screenshot-controls" ref={chatScreenshotControlsRef} />
      )}

      <div
        className={`actions ml-auto flex shrink-0 items-center ${ignoreMouse ? 'pointer-events-none' : ''}`}
      >
        <div className="conversation-controls header-secondary flex items-center">
          <ConversationHistory />
        </div>
        <Popover open={moreOpen} onOpenChange={setMoreOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="header-secondary size-8 cursor-pointer hover:opacity-50"
              aria-label="更多"
            >
              <Ellipsis className="size-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" aria-label="更多操作" className="w-56 space-y-2 p-2">
            <Select
              value={selectedKnowledgeValue}
              onValueChange={(value) => {
                setMoreOpen(false)
                requestProfileChange(value)
              }}
            >
              <SelectTrigger size="sm" className="w-full" aria-label="当前知识库模式">
                <SelectValue placeholder="未启用岗位" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={BUILTIN_FRONTEND_KNOWLEDGE_PROFILE_ID}>前端通用知识</SelectItem>
                <SelectItem value={NO_PROFILE_VALUE}>不使用知识库</SelectItem>
                {snapshot.profiles.map((profile) => (
                  <SelectItem key={profile.id} value={profile.id}>
                    {profile.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full justify-start"
              onClick={() => navigate('/knowledge')}
            >
              <BookOpenText className="size-4" />
              岗位知识库
            </Button>
          </PopoverContent>
        </Popover>
        <Button
          variant="ghost"
          size="icon"
          className="header-essential size-8 cursor-pointer hover:opacity-50"
          onClick={() => navigate('/settings')}
          aria-label="设置"
        >
          <SettingsIcon className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="header-essential size-8 cursor-pointer hover:opacity-50 hover:text-red-500"
          onClick={() => window.close()}
          aria-label="关闭"
        >
          <X className="size-4" />
        </Button>
      </div>

      <Dialog
        open={pendingKnowledgeValue !== undefined}
        onOpenChange={(open) => !open && setPendingKnowledgeValue(undefined)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>切换当前岗位</DialogTitle>
            <DialogDescription>
              切换知识库模式会停止当前生成，并清空截图解题和文字对话上下文，避免不同资料混用。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingKnowledgeValue(undefined)}>
              取消
            </Button>
            <Button
              onClick={() => {
                const value = pendingKnowledgeValue
                setPendingKnowledgeValue(undefined)
                if (value !== undefined) void applyKnowledgeSelection(value)
              }}
            >
              切换并清空
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
