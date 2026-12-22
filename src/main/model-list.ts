import type { ModelListInput, ModelListResult } from '../preload/contracts'

function modelId(item: unknown): string {
  const id = item && typeof item === 'object' && 'id' in item ? item.id : item
  return typeof id === 'string' ? id.trim() : ''
}

export async function listModels(input: ModelListInput): Promise<ModelListResult> {
  const key = input.apiKey.trim()
  if (!key) return { ok: false, error: '请先填写 API Key' }
  const address = input.apiBaseURL.trim()
  if (!URL.canParse(address)) return { ok: false, error: '请填写完整的 API Base URL' }
  const url = new URL(address)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    return { ok: false, error: '请使用不含账号密码的 HTTP 或 HTTPS 地址' }
  }
  const messages = input.apiProtocol === 'messages'
  const headers: Record<string, string> = messages
    ? { 'x-api-key': key, 'anthropic-version': '2023-06-01' }
    : { Authorization: `Bearer ${key}` }
  const base = url.pathname
    .replace(/\/+$/, '')
    .replace(/\/(chat\/completions|responses|messages|models)$/, '')
  url.pathname = base + '/models'
  const signal = AbortSignal.timeout(15000)
  const models = new Set<string>()
  const cursors = new Set<string>()
  try {
    for (let page = 0; page < 32; page++) {
      const response = await fetch(url, { headers, signal, redirect: 'manual' })
      // A root URL may expose /models directly or use the versioned API.
      if (
        !base &&
        page === 0 &&
        (response.status === 404 ||
          response.status === 405 ||
          (response.ok && response.headers.get('content-type')?.includes('text/html')))
      ) {
        await response.body?.cancel()
        url.pathname = '/v1/models'
        continue
      }
      if (!response.ok) {
        await response.body?.cancel()
        const hint = [401, 403].includes(response.status)
          ? '请检查 API Key 和访问权限'
          : response.status === 429
            ? '请求过于频繁，请稍后重试'
            : '请检查接口地址，或手动添加模型'
        return { ok: false, error: `获取模型失败（HTTP ${response.status}），${hint}` }
      }
      const body = await response.json()
      const entries = Array.isArray(body) ? body : (body?.data ?? body?.models)
      if (!Array.isArray(entries)) return { ok: false, error: '接口未返回模型列表，请手动添加' }
      for (const item of entries) {
        const id = modelId(item)
        if (id) models.add(id)
      }
      if (body.has_more !== true) {
        return models.size
          ? { ok: true, models: [...models] }
          : { ok: false, error: '当前接口未返回可用模型，请检查权限或手动添加' }
      }
      const cursor = modelId(body.last_id)
      if (!cursor || cursors.has(cursor)) break
      cursors.add(cursor)
      url.searchParams.set(messages ? 'after_id' : 'after', cursor)
    }
    return { ok: false, error: '模型列表分页异常，请手动添加模型' }
  } catch (error) {
    if (signal.aborted) return { ok: false, error: '获取模型超时，请稍后重试' }
    return {
      ok: false,
      error:
        error instanceof SyntaxError
          ? '接口返回格式不正确，请检查地址或手动添加模型'
          : '无法连接模型接口，请检查网络和 API Base URL'
    }
  }
}
