import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { useNavigate } from 'react-router'
import { Minimize2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { CHOICE_PROMPT, nextOpacity, useSettingsStore } from '@/lib/store/settings'
import { useSolutionStore } from '@/lib/store/solution'
import { useChatStore } from '@/lib/store/chat'
import { useTranscriptionStore } from '@/lib/store/transcription'
import { parseChoice } from '@/lib/choice'
import { useReaderShortcuts } from './useReaderShortcuts'

export function ChoiceLauncher() {
  const navigate = useNavigate()

  async function enterChoice() {
    const speech = useTranscriptionStore.getState()
    if (useSolutionStore.getState().isLoading || useChatStore.getState().isLoading) {
      toast.info('请先停止生成，再进入选项小窗。')
      return
    }
    if (speech.isTranscribing || speech.status === 'finishing') {
      toast.info('请先暂停语音转录，等转录结束后再进入选项小窗。')
      return
    }
    const settings = useSettingsStore.getState()
    if (settings.screenshotProvider === 'codex') {
      const account = await window.api.getCodexLoginStatus().catch(() => null)
      if (account?.state !== 'signed-in') {
        toast.info('请先在截图模型中使用 ChatGPT 登录。')
        navigate('/settings')
        return
      }
    } else if (!settings.apiKey.trim()) {
      toast.info('请先配置截图模型。')
      navigate('/settings')
      return
    }
    navigate('/choice', { replace: true })
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="actions choice-launcher h-7 gap-1.5 px-2 text-xs"
      aria-label="选项小窗"
      onClick={() => void enterChoice()}
    >
      <Minimize2 className="size-3.5" />
      <span>选项小窗</span>
    </Button>
  )
}

export function ChoiceWindow() {
  const navigate = useNavigate()
  const delay = useSettingsStore((s) => s.choiceHoverDelay)
  const fontSize = useSettingsStore((s) => s.readerFontSize)
  const [backgroundOpacity, setBackgroundOpacity] = useState(
    () => useSettingsStore.getState().choiceBackgroundOpacity
  )
  const [label, setLabel] = useState('?')
  const [hoverSide, setHoverSide] = useState<'left' | 'right' | null>(null)
  const waitForExit = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const pending = useRef<symbol | null>(null)
  const [loading, setLoading] = useState(false)
  const ready = useRef(false)
  useReaderShortcuts(false)

  useEffect(() => {
    window.api.onAdjustOpacity((delta) => {
      setBackgroundOpacity((current) => nextOpacity(current, delta))
    })
    return () => window.api.removeAdjustOpacityListener()
  }, [])

  const cancelHover = useCallback(() => {
    window.clearTimeout(timer.current)
    timer.current = undefined
    setHoverSide(null)
  }, [])

  const capture = useCallback(
    async (append: boolean) => {
      if (timer.current !== undefined) waitForExit.current = true
      cancelHover()
      if (pending.current) return
      const id = Symbol()
      pending.current = id
      setLoading(true)
      try {
        const result = await window.api.captureChoice(CHOICE_PROMPT, append)
        if (pending.current === id) setLabel(result === null ? '!' : parseChoice(result))
      } catch {
        if (pending.current === id) setLabel('!')
      } finally {
        if (pending.current === id) {
          pending.current = null
          setLoading(false)
        }
      }
    },
    [cancelHover]
  )

  useEffect(() => {
    // Ignore mouseenter synthesized by Chromium when the window shrinks under the pointer.
    let disposed = false
    const unsubscribe = window.api.onChoiceAction((action) => {
      if (action === 'takeScreenshot' || action === 'appendScreenshot') {
        void capture(action === 'appendScreenshot')
        return
      }
      cancelHover()
      if (action === 'stopSolutionStream' && pending.current) {
        pending.current = null
        setLoading(false)
        void window.api.cancelChoice()
      }
    })
    void window.api.setChoiceMode(true).then(() => {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!disposed) ready.current = true
        })
      )
    })
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') navigate('/', { replace: true })
    }
    window.addEventListener('keydown', onKey)
    return () => {
      disposed = true
      ready.current = false
      pending.current = null
      unsubscribe()
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(timer.current)
      void window.api.setChoiceMode(false)
    }
  }, [navigate, capture, cancelHover])

  function trackHover(event: MouseEvent<HTMLOutputElement>) {
    if (!ready.current || pending.current || waitForExit.current) return
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const side = event.clientX < left + width / 2 ? 'left' : 'right'
    if (side === hoverSide) return
    // Crossing the midpoint starts a full dwell on the new side.
    window.clearTimeout(timer.current)
    setHoverSide(side)
    timer.current = window.setTimeout(() => void capture(side === 'right'), delay)
  }

  return (
    <div
      className="coder-shell items-center justify-center select-none [-webkit-app-region:drag]"
      style={{ backgroundColor: `rgb(36 38 40 / ${backgroundOpacity})` }}
      onMouseLeave={() => {
        waitForExit.current = false
        cancelHover()
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        cancelHover()
        navigate('/', { replace: true })
      }}
    >
      <output
        className="relative flex h-full w-[calc(100%-10px)] items-center justify-center overflow-hidden text-center leading-none [-webkit-app-region:no-drag]"
        style={{ fontSize: label.length > 4 ? 10 : Math.min(fontSize, 20, 42 / label.length) }}
        onMouseEnter={trackHover}
        onMouseMove={hoverSide ? trackHover : undefined}
        onMouseLeave={cancelHover}
        onMouseDown={cancelHover}
      >
        {loading ? (
          '…'
        ) : label.length > 4 ? (
          <span className="pointer-events-none">
            {label.slice(0, 4)}
            <br />
            {label.slice(4)}
          </span>
        ) : (
          label
        )}
        {hoverSide && (
          <span
            key={hoverSide}
            className="dwell-progress"
            style={{
              left: hoverSide === 'right' ? '50%' : 0,
              width: '50%',
              animationDuration: delay + 'ms'
            }}
          />
        )}
      </output>
    </div>
  )
}
