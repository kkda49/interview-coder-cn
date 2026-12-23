import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { createTranscriptionConfig, type Settings, useSettingsStore } from '@/lib/store/settings'
import { SelectModel } from './SelectModel'

const configurations = {
  dashscope: {
    id: 'dashscope-asr-model',
    setting: 'dashscopeAsrModel',
    label: '模型名称',
    presets: ['fun-asr-realtime', 'fun-asr-realtime-2026-02-28', 'paraformer-realtime-v2']
  },
  volcengine: {
    id: 'volcengine-asr-model',
    setting: 'volcengineAsrModel',
    label: '模型名称',
    presets: ['bigmodel']
  },
  'volcengine-resource': {
    id: 'volcengine-asr-resource-id',
    setting: 'volcengineAsrResourceId',
    label: '资源 ID',
    presets: [
      'volc.seedasr.sauc.duration',
      'volc.seedasr.sauc.concurrent',
      'volc.bigasr.sauc.duration'
    ]
  }
} satisfies Record<
  keyof Settings['transcriptionCustomOptions'],
  { id: string; setting: keyof Settings; label: string; presets: string[] }
>

export function TranscriptionModelSelect({ kind }: { kind: keyof typeof configurations }) {
  const field = configurations[kind]
  const selected = useSettingsStore((s) => s[field.setting])
  const options = useSettingsStore((s) => s.transcriptionCustomOptions)
  const update = useSettingsStore((s) => s.updateSetting)
  const apiKey = useSettingsStore((s) => s.dashscopeApiKey)
  const wsUrl = useSettingsStore((s) => s.dashscopeAsrWsUrl)
  const loadModels = useCallback(
    () => window.api.listDashScopeAsrModels(wsUrl, apiKey),
    [wsUrl, apiKey]
  )
  return (
    <div className="flex items-center justify-between">
      <label htmlFor={field.id} className="text-sm font-medium">
        {field.label}
      </label>
      <SelectModel
        id={field.id}
        value={selected}
        onChange={(value) => update(field.setting, value)}
        presetModels={field.presets.map((value) => ({ value, label: value }))}
        customModelValues={options[kind] ?? []}
        onCustomModelsChange={(values) =>
          update('transcriptionCustomOptions', { ...options, [kind]: values })
        }
        loadModels={kind === 'dashscope' ? loadModels : undefined}
        showAddButton
      />
    </div>
  )
}

export function TestTranscriptionConnection() {
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const request = useRef(0)

  useEffect(() => {
    return () => {
      request.current++
    }
  }, [])

  const test = async () => {
    const config = createTranscriptionConfig(useSettingsStore.getState())
    const id = ++request.current
    setLoading(true)
    setMessage('')
    let result: string
    try {
      const response = await window.api.testTranscriptionConnection(config)
      result = response.ok ? 'WebSocket 连接成功。转录效果可通过试录确认。' : response.error
    } catch {
      result = '语音服务连接测试失败'
    }
    if (request.current === id) {
      setLoading(false)
      const current = createTranscriptionConfig(useSettingsStore.getState())
      if (JSON.stringify(config) === JSON.stringify(current)) setMessage(result)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={loading}
        onClick={() => void test()}
      >
        {loading ? '连接中…' : '测试语音连接'}
      </Button>
      <span className="text-xs" role="status">
        {message || '测试地址和凭据，无需录音'}
      </span>
    </div>
  )
}
