import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAnswerFit } from './useAnswerFit'
import { ArrowUp, Check, Copy, History, Image } from 'lucide-react'
import { AppStatusBar } from './AppStatusBar'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useSettingsStore } from '@/lib/store/settings'
import { createStreamBatch } from '@/lib/stream-batch'
import { useShortcutsStore } from '@/lib/store/shortcuts'
import { useSolutionStore } from '@/lib/store/solution'
import MarkdownRenderer from '@/components/MarkdownRenderer'
import ShortcutRenderer from '@/components/ShortcutRenderer'
import { KnowledgeSources } from '@/components/KnowledgeSources'
import { useKnowledgeStore } from '@/lib/store/knowledge'
import { toast } from 'sonner'

const PAGE_OVERLAP = 32

export function AppContent({
  chatScreenshotControls
}: {
  chatScreenshotControls: HTMLDivElement | null
}) {
  const {
    screenshotData,
    recentScreenshots,
    setRecentScreenshots,
    solutionChunks,
    startAnswer,
    isLoading,
    autoFit,
    errorMessage,
    setScreenshotData,
    setIsLoading,
    addSolutionChunk,
    setErrorMessage,
    clearSolution
  } = useSolutionStore()

  const [preview, setPreview] = useState<string | null>(null)
  const [answerPreview, setAnswerPreview] = useState<'current' | 'older' | null>(null)
  const [copied, setCopied] = useState(false)
  const { screenshotsCollapsed, readerFontSize, readerLineHeight } = useSettingsStore()
  const [currentAnswer = '', ...olderAnswers] = solutionChunks
  const latestScreenshot = screenshotData ?? recentScreenshots.at(-1)
  const contentRef = useRef<HTMLDivElement>(null)
  const answerRef = useRef<HTMLDivElement>(null)
  const historyRef = useRef<HTMLDivElement>(null)
  useAnswerFit(contentRef, answerRef, {
    enabled: autoFit && Boolean(currentAnswer) && !errorMessage,
    readerFontSize,
    readerLineHeight,
    isLoading
  })
  const batch = useMemo(() => createStreamBatch(addSolutionChunk), [addSolutionChunk])
  const visionContext = useKnowledgeStore((state) => state.visionContext)
  const clearVisionContext = useKnowledgeStore((state) => state.clearVisionContext)

  const copySolution = async () => {
    if (!currentAnswer.trim()) return
    try {
      await window.api.writeClipboardText(currentAnswer.trim())
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch (error) {
      toast.error(`复制回答失败：${String(error)}`)
    }
  }

  useEffect(() => {
    const resetView = () => {
      contentRef.current?.scrollTo({ top: 0, behavior: 'instant' })
      setCopied(false)
      setPreview(null)
    }
    const restore = () => {
      batch.clear()
      resetView()
      setAnswerPreview(null)
    }
    window.addEventListener('conversation-restored', restore)
    // Listen for screenshot events (latest)
    window.api.onScreenshotTaken((data: string) => {
      setScreenshotData(data)
    })

    // Listen for screenshots-updated events (gallery)
    window.api.onScreenshotsUpdated((screenshots: string[]) => {
      setRecentScreenshots(screenshots)
    })

    // New session clear (pictures + answers)
    window.api.onSolutionClear(() => {
      restore()
      clearSolution()
      setRecentScreenshots([])
      setScreenshotData(null)
      setErrorMessage(null)
      clearVisionContext()
    })

    // Listen for solution chunks
    window.api.onSolutionChunk((chunk: string) => {
      batch.push(chunk)
    })

    // AI loading
    window.api.onAiLoadingStart(() => {
      batch.flush()
      startAnswer()
      resetView()
    })
    window.api.onAiLoadingEnd(() => {
      batch.flush()
      setIsLoading(false)
    })

    // Cleanup listeners on unmount
    return () => {
      batch.clear()
      window.removeEventListener('conversation-restored', restore)
      window.api.removeScreenshotListener()
      window.api.removeScreenshotsUpdatedListener()
      window.api.removeSolutionChunkListener()
      window.api.removeAiLoadingStartListener()
      window.api.removeAiLoadingEndListener()
      window.api.removeSolutionClearListener()
    }
  }, [
    setScreenshotData,
    clearSolution,
    startAnswer,
    setIsLoading,
    addSolutionChunk,
    setErrorMessage,
    clearVisionContext,
    batch,
    setRecentScreenshots
  ])

  useEffect(() => {
    window.api.onSolutionComplete(() => {
      batch.flush()
      setIsLoading(false)
    })
    window.api.onSolutionStopped(() => {
      batch.flush()
      setIsLoading(false)
    })
    window.api.onSolutionError((message: string) => {
      batch.flush()
      setIsLoading(false)
      setErrorMessage(message)
    })
    return () => {
      window.api.removeSolutionCompleteListener()
      window.api.removeSolutionStoppedListener()
      window.api.removeSolutionErrorListener()
    }
  }, [setIsLoading, setErrorMessage, batch])

  useEffect(() => {
    const page = (direction: number) => {
      const container = contentRef.current
      if (!container) return
      container.scrollBy({
        top: direction * Math.max(1, container.clientHeight - PAGE_OVERLAP),
        behavior: 'smooth'
      })
    }
    window.api.onScrollPageUp(() => page(-1))
    window.api.onScrollPageDown(() => page(1))
    return () => {
      window.api.removeScrollPageUpListener()
      window.api.removeScrollPageDownListener()
    }
  }, [])

  const screenshotControls = (
    <AppStatusBar
      atTop={Boolean(chatScreenshotControls)}
      onFollowUp={chatScreenshotControls ? () => setAnswerPreview('current') : undefined}
    >
      <KnowledgeSources context={visionContext} className="screenshot-knowledge" />
      {latestScreenshot && (
        <button
          type="button"
          className="flex items-center gap-1.5 rounded px-1.5 py-1 text-xs hover:bg-white/10"
          aria-label="查看最新截图"
          onClick={() => setPreview(latestScreenshot)}
        >
          {screenshotsCollapsed ? (
            <Image className="size-3.5" />
          ) : (
            <img
              src={`data:image/png;base64,${latestScreenshot}`}
              alt=""
              className="h-6 w-10 rounded-sm object-contain bg-black/20"
            />
          )}
          <span className="screenshot-action-label">最新截图</span>
        </button>
      )}
      {olderAnswers.length > 0 && (
        <button
          type="button"
          className="flex items-center gap-1.5 rounded px-1.5 py-1 text-xs hover:bg-white/10"
          aria-label="之前的回答"
          onClick={() => {
            if (chatScreenshotControls) setAnswerPreview('older')
            else historyRef.current?.scrollIntoView({ block: 'start' })
          }}
        >
          <History className="size-3.5" />
          <span className="screenshot-action-label">之前的回答</span>
        </button>
      )}
      {currentAnswer.trim() && (
        <button
          type="button"
          className="inline-flex h-7 items-center gap-1.5 rounded px-1.5 text-xs hover:bg-white/10"
          onClick={() => void copySolution()}
          aria-label={copied ? '已复制回答' : '复制回答'}
          data-tooltip={copied ? '已复制回答' : '复制最新回答'}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          <span className="screenshot-action-label">{copied ? '已复制' : '复制'}</span>
        </button>
      )}
    </AppStatusBar>
  )

  return (
    <>
      <div id="app-content" ref={contentRef} className="px-6 py-4">
        {/* Error Banner */}
        {errorMessage && (
          <div className="mb-4 p-3 bg-red-500/20 border border-red-500/50 rounded-lg flex items-start gap-3">
            <svg
              className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <div className="flex-1 min-w-0">
              <p className="text-red-400 font-medium text-sm">API 调用失败</p>
              <p className="text-red-300/80 text-sm mt-0.5 break-words">{errorMessage}</p>
            </div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-red-400/80 hover:text-red-300 flex-shrink-0"
              aria-label="关闭错误提示"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
        )}

        <div className={olderAnswers.length ? 'answer-page' : undefined}>
          <div ref={answerRef} className="current-answer">
            <MarkdownRenderer>{currentAnswer}</MarkdownRenderer>
          </div>
          {isLoading && !currentAnswer && (
            <div role="status" className="text-xs text-neutral-400">
              正在生成…
            </div>
          )}
        </div>
        {!latestScreenshot && !solutionChunks.length && !errorMessage && !isLoading && (
          <ShortcutTip />
        )}
        {olderAnswers.length > 0 && (
          <div ref={historyRef} className="answer-history">
            <button
              type="button"
              className="flex items-center gap-1 text-xs text-neutral-400 hover:text-white"
              onClick={() => contentRef.current?.scrollTo({ top: 0 })}
            >
              <ArrowUp className="size-3.5" />
              回到最新回答
            </button>
            {olderAnswers.map((answer, index) => (
              <div key={olderAnswers.length - index} className="mt-3 border-t border-white/15 pt-3">
                <MarkdownRenderer>{answer}</MarkdownRenderer>
              </div>
            ))}
          </div>
        )}
      </div>
      {chatScreenshotControls
        ? createPortal(screenshotControls, chatScreenshotControls)
        : screenshotControls}
      <Dialog
        open={answerPreview !== null}
        onOpenChange={(open) => {
          if (!open) setAnswerPreview(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-4xl">
          <DialogTitle>{answerPreview === 'older' ? '之前的截图回答' : '截图追问回答'}</DialogTitle>
          {answerPreview === 'older' ? (
            olderAnswers.map((answer, index) => (
              <div key={olderAnswers.length - index} className="border-t pt-3">
                <MarkdownRenderer>{answer}</MarkdownRenderer>
              </div>
            ))
          ) : (
            <div>
              {errorMessage && <p role="alert">{errorMessage}</p>}
              {isLoading && !currentAnswer && <p role="status">正在生成…</p>}
              <MarkdownRenderer>{currentAnswer}</MarkdownRenderer>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={preview !== null}
        onOpenChange={(open) => {
          if (!open) setPreview(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-4xl">
          <DialogTitle>截图</DialogTitle>
          {preview && (
            <img
              src={`data:image/png;base64,${preview}`}
              alt="截图原图"
              className="h-auto w-full"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

function ShortcutTip() {
  const { shortcuts } = useShortcutsStore()
  return (
    <div className="flex items-center justify-center h-full text-xl text-gray-400 select-none">
      请按下快捷键
      <ShortcutRenderer
        shortcut={shortcuts.takeScreenshot.key}
        className="mx-1 font-bold text-black"
      />
      抓取屏幕进行分析
    </div>
  )
}
