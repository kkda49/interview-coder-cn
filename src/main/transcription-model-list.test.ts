import { afterEach, describe, expect, it, vi } from 'vitest'
import { listDashScopeAsrModels } from './transcription-model-list'

afterEach(() => vi.unstubAllGlobals())

describe('DashScope realtime ASR model list', () => {
  it('uses the regional catalog, paginates and keeps only models matching the audio protocol', async () => {
    const fetch = vi.fn()
    fetch
      .mockResolvedValueOnce(
        Response.json({
          success: true,
          output: {
            total: 4,
            models: [
              { model: 'fun-asr-realtime-2026-02-28' },
              { model: 'fun-asr-flash-8k-realtime' }
            ]
          }
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          success: true,
          output: {
            total: 4,
            models: [{ model: 'qwen3-asr-flash-realtime' }, { model: 'paraformer-realtime-v2' }]
          }
        })
      )
    vi.stubGlobal('fetch', fetch)

    expect(
      await listDashScopeAsrModels(
        'wss://my-workspace.cn-beijing.maas.aliyuncs.com/api-ws/v1/inference/',
        'test-key'
      )
    ).toEqual({
      ok: true,
      models: ['fun-asr-realtime-2026-02-28', 'paraformer-realtime-v2']
    })
    expect(fetch).toHaveBeenCalledTimes(2)
    const url = fetch.mock.calls[1][0] as URL
    expect(url.origin + url.pathname).toBe(
      'https://my-workspace.cn-beijing.maas.aliyuncs.com/api/v1/models'
    )
    expect(url.searchParams.get('capabilities')).toBe('Realtime-ASR')
    expect(url.searchParams.get('page_no')).toBe('2')
    expect(fetch.mock.calls[1][1]).toMatchObject({
      headers: { Authorization: 'Bearer test-key' },
      redirect: 'error'
    })
  })

  it('does not send a key to an unrecognized host', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    expect(
      await listDashScopeAsrModels(
        'wss://dashscope.aliyuncs.com.invalid/api-ws/v1/inference/',
        'test-key'
      )
    ).toMatchObject({ ok: false })
    expect(fetch).not.toHaveBeenCalled()
  })
})
