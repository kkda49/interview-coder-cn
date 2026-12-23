import type { ModelListResult } from '../preload/contracts'

function dashScopeCatalogUrl(wsUrl: string): URL | null {
  if (!URL.canParse(wsUrl)) return null
  const url = new URL(wsUrl)
  const officialHost =
    /^(?:dashscope(?:-intl|-us)?|[a-z0-9-]+\.(?:cn-beijing|ap-southeast-1|cn-hongkong|ap-northeast-1|eu-central-1)\.maas)\.aliyuncs\.com$/
  if (
    url.protocol !== 'wss:' ||
    !officialHost.test(url.hostname) ||
    url.username ||
    url.password ||
    url.port
  ) {
    return null
  }
  const result = new URL(`https://${url.hostname}/api/v1/models`)
  result.searchParams.set('capabilities', 'Realtime-ASR')
  result.searchParams.set('page_size', '50')
  return result
}

// The current WebSocket implementation uses run-task and 16 kHz PCM.
// Some other realtime ASR models use a different protocol or require 8 kHz.
function supportsCurrentAudioProtocol(id: string): boolean {
  return /^(fun-asr-realtime|paraformer-realtime-v2|qwen-audio-3\.[01]-asr-flash-streaming)(?:$|-\d{4}-)/.test(
    id
  )
}

export async function listDashScopeAsrModels(
  wsUrl: string,
  apiKey: string
): Promise<ModelListResult> {
  if (typeof wsUrl !== 'string' || typeof apiKey !== 'string') {
    return { ok: false, error: '百炼语音配置无效' }
  }
  if (!apiKey.trim()) return { ok: false, error: '请先填写百炼语音 API Key' }
  const url = dashScopeCatalogUrl(wsUrl.trim())
  if (!url) {
    return { ok: false, error: '此 WebSocket 地址不支持在线获取，请选择预设或手动添加模型' }
  }

  const signal = AbortSignal.timeout(15000)
  const models = new Set<string>()
  let processed = 0
  try {
    for (let page = 1; page <= 32; page++) {
      url.searchParams.set('page_no', String(page))
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${apiKey.trim()}` },
        redirect: 'error',
        signal
      })
      if (!response.ok) {
        await response.body?.cancel()
        return {
          ok: false,
          error: `获取模型列表失败（HTTP ${response.status}），请检查百炼 API Key 和地域`
        }
      }
      const body = await response.json()
      const { models: rows, total } = body?.output ?? {}
      if (body?.success === false || !Array.isArray(rows)) {
        return { ok: false, error: '百炼未返回模型列表，请选择预设或手动添加' }
      }
      for (const row of rows) {
        const id = typeof row?.model === 'string' ? row.model.trim() : ''
        if (supportsCurrentAudioProtocol(id)) models.add(id)
      }
      processed += rows.length
      if (!rows.length || (typeof total === 'number' ? processed >= total : rows.length < 50)) {
        return models.size
          ? { ok: true, models: [...models] }
          : { ok: false, error: '当前列表没有兼容的实时转录模型，请选择预设或手动添加' }
      }
    }
    return { ok: false, error: '百炼模型列表分页异常，请重试或手动添加' }
  } catch {
    return {
      ok: false,
      error: signal.aborted ? '获取百炼模型列表超时' : '未能获取百炼模型列表，请检查网络或地址'
    }
  }
}
