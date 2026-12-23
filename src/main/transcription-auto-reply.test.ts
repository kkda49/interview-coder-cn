import { describe, expect, it, vi } from 'vitest'
import {
  AUTO_REPLY_MAX_BATCHES,
  AUTO_REPLY_MERGE_DELAY_MS,
  TranscriptionAutoReplyQueue
} from './transcription-auto-reply'

describe('TranscriptionAutoReplyQueue', () => {
  it('ignores punctuation-only finals without interrupting or delaying real speech', () => {
    vi.useFakeTimers()
    try {
      const ready = vi.fn()
      const queue = new TranscriptionAutoReplyQueue(ready)
      for (const text of ['。', ' …？！', '.', '，', '。\u200b']) queue.add(text, 0)
      vi.advanceTimersByTime(0)
      expect(ready).not.toHaveBeenCalled()
      expect(queue.hasPendingWork).toBe(false)
      queue.add('C++ 怎么用？', 800)
      vi.advanceTimersByTime(700)
      queue.add('。', 800)
      vi.advanceTimersByTime(100)
      expect(ready).toHaveBeenCalledTimes(1)
      expect(queue.removeFirst()).toBe('C++ 怎么用？')
      for (const text of ['是', 'TCP？', '3']) {
        queue.add(text, 0)
        vi.advanceTimersByTime(0)
        expect(queue.removeFirst()).toBe(text)
      }
    } finally {
      vi.useRealTimers()
    }
  })

  it('merges speech received within the debounce window', () => {
    vi.useFakeTimers()
    const onReady = vi.fn()
    const queue = new TranscriptionAutoReplyQueue(onReady)

    expect(queue.add('第一句', 800)).toBe(true)
    vi.advanceTimersByTime(400)
    expect(queue.add('第二句', 800)).toBe(true)
    vi.advanceTimersByTime(799)
    expect(onReady).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(onReady).toHaveBeenCalledTimes(1)
    expect(queue.peek()).toBe('第一句\n第二句')

    queue.removeFirst()
    queue.clear()
    vi.useRealTimers()
  })

  it('keeps batches ordered while the consumer is busy', () => {
    vi.useFakeTimers()
    const queue = new TranscriptionAutoReplyQueue(vi.fn())

    queue.add('先问的问题')
    vi.advanceTimersByTime(AUTO_REPLY_MERGE_DELAY_MS)
    queue.add('后问的问题')
    vi.advanceTimersByTime(AUTO_REPLY_MERGE_DELAY_MS)

    expect(queue.removeFirst()).toBe('先问的问题')
    expect(queue.removeFirst()).toBe('后问的问题')
    expect(queue.removeFirst()).toBeNull()

    queue.clear()
    vi.useRealTimers()
  })

  it('protects the queue from unbounded batches', () => {
    const queue = new TranscriptionAutoReplyQueue(vi.fn())
    for (let index = 0; index < AUTO_REPLY_MAX_BATCHES; index += 1) {
      expect(queue.add(`问题 ${index}`)).toBe(true)
      queue.flush()
    }

    expect(queue.add('超出容量的问题')).toBe(false)
  })

  it('cancels a pending merge when the conversation is cleared', () => {
    vi.useFakeTimers()
    const onReady = vi.fn()
    const queue = new TranscriptionAutoReplyQueue(onReady)

    queue.add('不会发送的问题')
    queue.clear()
    vi.advanceTimersByTime(AUTO_REPLY_MERGE_DELAY_MS)

    expect(onReady).not.toHaveBeenCalled()
    expect(queue.peek()).toBeNull()
    vi.useRealTimers()
  })

  it('uses the configured waiting time before making a question ready to send', () => {
    vi.useFakeTimers()
    try {
      const onReady = vi.fn()
      const queue = new TranscriptionAutoReplyQueue(onReady)
      queue.add('长停顿的问题', 3000)
      vi.advanceTimersByTime(2999)
      expect(onReady).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1)
      expect(queue.removeFirst()).toBe('长停顿的问题')

      queue.add('立即发送的问题', 0)
      vi.advanceTimersByTime(0)
      expect(queue.removeFirst()).toBe('立即发送的问题')
    } finally {
      vi.useRealTimers()
    }
  })
})
