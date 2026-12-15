import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Minimize2 } from 'lucide-react'
import { toast } from 'sonner'
import { CHOICE_PROMPT, useSettingsStore } from '@/lib/store/settings'
import { useSolutionStore } from '@/lib/store/solution'
import { useChatStore } from '@/lib/store/chat'
import { useTranscriptionStore } from '@/lib/store/transcription'
import { parseChoice } from '@/lib/choice'

export function ChoiceLauncher() {
  const navigate = useNavigate()

  function enterChoice() {
    const speech = useTranscriptionStore.getState()
    if (useSolutionStore.getState().isLoading || useChatStore.getState().isLoading) {
      toast.info('请先停止生成，再进入选项小窗。')
      return
    }
    if (speech.isTranscribing || speech.status === 'finishing') {
      toast.info('请先暂停语音转录，等转录结束后再进入选项小窗。')
      return
    }
    if (!useSettingsStore.getState().apiKey.trim()) {
      toast.info('请先配置截图模型。')
      navigate('/settings')
      return
    }
    navigate('/choice', { replace: true })
  }

  return (
    <button
      type="button"
      style={{ width: 'auto' }}
      className="gap-1.5 px-2 text-xs text-neutral-400 hover:text-white"
      onClick={enterChoice}
    >
      <Minimize2 className="size-3.5" />
      选项小窗
    </button>
  )
}

export function ChoiceWindow() {
  const navigate = useNavigate()
  const delay = useSettingsStore((s) => s.choiceHoverDelay)
  const fontSize = useSettingsStore((s) => s.readerFontSize)
  const [label, setLabel] = useState('?')
  const [armed, setArmed] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const pending = useRef(false)
  const ready = useRef(false)

  useEffect(() => {
    // Ignore mouseenter synthesized by Chromium when the window shrinks under the pointer.
    let disposed = false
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
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(timer.current)
      void window.api.setChoiceMode(false)
    }
  }, [navigate])

  function cancelHover() {
    window.clearTimeout(timer.current)
    setArmed(false)
  }

  function startHover() {
    if (!ready.current || pending.current) return
    setArmed(true)
    timer.current = window.setTimeout(async () => {
      pending.current = true
      setArmed(false)
      setLabel('…')
      try {
        const result = await window.api.captureChoice(CHOICE_PROMPT)
        setLabel(result === null ? '!' : parseChoice(result))
      } catch {
        setLabel('!')
      } finally {
        pending.current = false
      }
    }, delay)
  }

  return (
    <div
      className="coder-shell items-center justify-center select-none [-webkit-app-region:drag]"
      onContextMenu={(event) => {
        event.preventDefault()
        cancelHover()
        navigate('/', { replace: true })
      }}
    >
      <output
        className="relative flex h-full w-[calc(100%-10px)] items-center justify-center overflow-hidden text-center leading-none [-webkit-app-region:no-drag]"
        style={{ fontSize: label.length > 4 ? 10 : Math.min(fontSize, 20, 42 / label.length) }}
        onMouseEnter={startHover}
        onMouseLeave={cancelHover}
        onMouseDown={cancelHover}
      >
        {label.length > 4 ? (
          <span className="pointer-events-none">
            {label.slice(0, 4)}
            <br />
            {label.slice(4)}
          </span>
        ) : (
          label
        )}
        {armed && <span className="dwell-progress" style={{ animationDuration: delay + 'ms' }} />}
      </output>
    </div>
  )
}
