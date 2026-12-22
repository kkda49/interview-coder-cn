import { afterEach, describe, expect, it, vi } from 'vitest'
import { listModels } from './model-list'

const config = {
  apiBaseURL: 'https://provider.invalid/proxy/v1/',
  apiKey: 'test-only',
  apiProtocol: 'chat-completions' as const
}

afterEach(() => vi.unstubAllGlobals())

describe('listModels', () => {
  it.each(['chat-completions', 'responses', 'messages'] as const)(
    'uses the configured prefix, authentication and cursor for %s',
    async (apiProtocol) => {
      const fetch = vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ data: [{ id: 'A' }, null, { id: ' ' }], has_more: true, last_id: 'a/b' })
        )
        .mockResolvedValueOnce(Response.json({ data: [{ id: 'A' }, { id: ' B ' }] }))
      vi.stubGlobal('fetch', fetch)
      expect(await listModels({ ...config, apiProtocol })).toEqual({ ok: true, models: ['A', 'B'] })
      const messages = apiProtocol === 'messages'
      const headers = messages
        ? { 'x-api-key': 'test-only', 'anthropic-version': '2023-06-01' }
        : { Authorization: 'Bearer test-only' }
      expect(fetch).toHaveBeenCalledTimes(2)
      expect(fetch.mock.calls[0][1]).toMatchObject({ headers, redirect: 'manual' })
      expect(fetch.mock.calls[1][0].href).toBe(
        config.apiBaseURL + 'models?' + (messages ? 'after_id' : 'after') + '=a%2Fb'
      )
    }
  )

  it('falls back from a root URL to v1 on the same origin', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', async (url: URL) => {
      urls.push(url.href)
      return urls.length === 1
        ? new Response('', { status: 404 })
        : Response.json({ models: ['model-a'] })
    })
    expect(await listModels({ ...config, apiBaseURL: 'https://provider.invalid' })).toEqual({
      ok: true,
      models: ['model-a']
    })
    expect(urls).toEqual(['https://provider.invalid/models', 'https://provider.invalid/v1/models'])
  })

  it.each([302, 401, 403, 429, 500])(
    'does not follow or echo error responses (%i)',
    async (status) => {
      const fetch = vi.fn().mockResolvedValue(
        new Response(config.apiKey, {
          status,
          headers: { Location: 'https://elsewhere.invalid/' }
        })
      )
      vi.stubGlobal('fetch', fetch)
      const result = await listModels(config)
      expect(result).toMatchObject({ ok: false, error: expect.stringContaining(String(status)) })
      expect(JSON.stringify(result)).not.toContain(config.apiKey)
      expect(fetch).toHaveBeenCalledTimes(1)
    }
  )

  it('rejects invalid URLs and missing keys before fetching', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    expect((await listModels({ ...config, apiKey: ' ' })).ok).toBe(false)
    expect((await listModels({ ...config, apiBaseURL: 'file:///test' })).ok).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('stops on repeated cursors, empty lists or malformed results', async () => {
    const page = { data: [{ id: 'A' }], has_more: true, last_id: 'A' }
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json(page))
      .mockResolvedValueOnce(Response.json(page))
      .mockResolvedValueOnce(Response.json({ data: [] }))
      .mockResolvedValueOnce(new Response('<html>'))
    vi.stubGlobal('fetch', fetch)
    for (let i = 0; i < 3; i++) expect((await listModels(config)).ok).toBe(false)
    expect(fetch).toHaveBeenCalledTimes(4)
  })
})
