import { useLayoutEffect, type RefObject } from 'react'
import { useSolutionStore } from '@/lib/store/solution'
import appConfig from '../../../../app.config.json'

interface FitOptions {
  enabled: boolean
  readerFontSize: number
  readerLineHeight: number
  isLoading: boolean
}

type ElementRef = RefObject<HTMLDivElement | null>

export function useAnswerFit(
  contentRef: ElementRef,
  answerRef: ElementRef,
  { enabled, readerFontSize, readerLineHeight, isLoading }: FitOptions
) {
  useLayoutEffect(() => {
    const content = contentRef.current
    const answer = answerRef.current
    if (!content || !answer || !enabled) return

    let lastHeight = -1
    let frame = 0
    const fit = (reset: boolean) => {
      if (!content.clientHeight || !answer.offsetHeight) return
      const available = content.clientHeight - parseFloat(getComputedStyle(content).paddingTop) - 6
      if (reset) {
        answer.classList.remove('compact')
        answer.style.removeProperty('--reader-font-size')
      }

      // During streaming, only tighten the layout when another line no longer fits.
      if (answer.offsetHeight > available) {
        answer.classList.add('compact')
        let size = parseInt(answer.style.getPropertyValue('--reader-font-size')) || readerFontSize
        while (answer.offsetHeight > available && size > appConfig.interface.fontSizeMin) {
          answer.style.setProperty('--reader-font-size', `${--size}px`)
        }
      }
      lastHeight = answer.offsetHeight
      const fittedFontSize = parseInt(answer.style.getPropertyValue('--reader-font-size')) || null
      if (useSolutionStore.getState().fittedFontSize !== fittedFontSize) {
        useSolutionStore.setState({ fittedFontSize })
      }
    }

    const observer = new ResizeObserver((entries) => {
      const resized = entries.some((entry) => entry.target === content)
      if (!resized && answer.offsetHeight === lastHeight) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => fit(resized || !isLoading))
    })
    observer.observe(content)
    observer.observe(answer)
    fit(true)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      answer.classList.remove('compact')
      answer.style.removeProperty('--reader-font-size')
    }
  }, [contentRef, answerRef, enabled, readerFontSize, readerLineHeight, isLoading])
}
