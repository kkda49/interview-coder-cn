import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { ModelListInput, ModelListResult } from '../../../preload/contracts'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ChevronsUpDown, Check, Download, LoaderCircle, Plus, X } from 'lucide-react'
import { useSettingsStore } from '@/lib/store/settings'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'

const defaultModels = [
  { value: 'Qwen/Qwen3-VL-32B-Instruct', label: 'Qwen/Qwen3-VL-32B-Instruct' },
  { value: 'Qwen/Qwen3-VL-8B-Thinking', label: 'Qwen/Qwen3-VL-8B-Thinking' },
  { value: 'zai-org/GLM-4.5V', label: 'zai-org/GLM-4.5V' },
  { value: 'gpt-5-mini', label: 'gpt-5-mini' },
  { value: 'gpt-5.5', label: 'gpt-5.5' }
]

export function SelectModel({
  connection,
  value,
  onChange,
  disabled,
  className,
  presetModels = defaultModels,
  customModelValues,
  onCustomModelsChange,
  loadModels,
  showAddButton = false,
  id
}: {
  connection?: ModelListInput
  value?: string
  onChange?: (value: string) => void
  disabled?: boolean
  className?: string
  presetModels?: { value: string; label: string }[]
  customModelValues?: string[]
  onCustomModelsChange?: (models: string[]) => void
  loadModels?: () => Promise<ModelListResult>
  showAddButton?: boolean
  id?: string
}) {
  const [open, setOpen] = useState(false)
  const [searchValue, setSearchValue] = useState('')
  const [remoteModels, setRemoteModels] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const request = useRef(0)
  const { customModels: storedCustomModels, updateSetting } = useSettingsStore()
  const customModels = customModelValues ?? storedCustomModels

  // Drop stale responses when a connection is edited or another profile is selected.
  useEffect(() => {
    setRemoteModels([])
    setLoading(false)
    return () => {
      request.current++
    }
  }, [connection?.apiBaseURL, connection?.apiKey, connection?.apiProtocol, loadModels])

  const fetchModels = async () => {
    const list = loadModels ?? (connection && (() => window.api.listModels(connection)))
    if (!list || loading) return
    if (connection && (!connection.apiBaseURL.trim() || !connection.apiKey.trim())) {
      toast.error('请先填写 API Base URL 和 API Key')
      return
    }
    const id = ++request.current
    setLoading(true)
    try {
      const result = await list()
      if (id !== request.current) return
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      setRemoteModels(result.models)
      setSearchValue('')
      setOpen(true)
    } catch {
      if (id === request.current) toast.error('获取模型列表失败，请稍后重试或手动添加')
    } finally {
      if (id === request.current) setLoading(false)
    }
  }

  const models = useMemo(() => {
    const customItems = customModels.map((m) => ({ value: m, label: m, isCustom: true }))
    const defaultItems = presetModels.map((m) => ({ ...m, isCustom: false }))
    const ids = new Set(remoteModels)
    return [...customItems, ...defaultItems].filter((item) => !ids.has(item.value))
  }, [customModels, presetModels, remoteModels])

  const updateCustomModels = (models: string[]) => {
    if (onCustomModelsChange) {
      onCustomModelsChange(models)
    } else {
      updateSetting('customModels', models)
    }
  }

  const addCustomModel = (newModel: string) => {
    const newValue = newModel.trim()
    if (!newValue) return
    const exists = remoteModels.includes(newValue) || models.some((m) => m.value === newValue)
    if (exists) {
      onChange?.(newValue)
      setOpen(false)
      setSearchValue('')
      return
    }
    updateCustomModels([...customModels, newValue])
    onChange?.(newValue)
    setSearchValue('')
    setOpen(false)
  }

  const deleteCustomModel = (val: string) => {
    updateCustomModels(customModels.filter((m) => m !== val))
    if (value === val) {
      onChange?.('')
    }
  }

  const query = searchValue.trim().toLowerCase()
  const filtered = models.filter((m) => m.label.toLowerCase().includes(query))
  const matches = remoteModels.filter((id) => id.toLowerCase().includes(query))
  const showCreate =
    query &&
    !matches.some((id) => id.toLowerCase() === query) &&
    !filtered.some((m) => m.label.toLowerCase() === query)
  const select = (id: string) => {
    onChange?.(id)
    setSearchValue('')
    setOpen(false)
  }

  const picker = (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn('w-60 justify-between', className)}
        >
          <span className="truncate">
            {value ? (models.find((m) => m.value === value)?.label ?? value) : '选择模型...'}
          </span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-24px)] p-0">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="搜索模型或输入完整模型 ID"
            className="h-9"
            value={searchValue}
            onValueChange={setSearchValue}
          />
          <CommandList className="max-h-[min(300px,calc(var(--radix-popover-content-available-height)-48px))]">
            <CommandEmpty>未找到结果</CommandEmpty>
            {matches.length > 0 && (
              <CommandGroup heading={`当前接口 · ${matches.length} 个模型`}>
                {matches.map((id) => (
                  <CommandItem key={id} value={id} onSelect={() => select(id)}>
                    <span className="break-all">{id}</span>
                    {value === id && <Check className="ml-auto" />}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            <CommandGroup
              heading={remoteModels.length && filtered.length ? '手动添加和预设' : undefined}
            >
              {filtered.map((m) => (
                <div key={m.value} className="group flex">
                  <CommandItem value={m.value} onSelect={() => select(m.value)} className="flex-1">
                    <span className="break-all">{m.label}</span>
                    <Check
                      className={cn('ml-auto', value === m.value ? 'opacity-100' : 'opacity-0')}
                    />
                  </CommandItem>
                  {m.isCustom && (
                    <div className="hidden group-hover:flex">
                      <button
                        className="text-gray-400 hover:text-red-500 cursor-pointer"
                        onClick={() => deleteCustomModel(m.value)}
                      >
                        <X className="h-6 w-6" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {showCreate && (
                <CommandItem
                  value={`create-${searchValue}`}
                  onSelect={() => addCustomModel(searchValue)}
                  className="!text-blue-600"
                >
                  <Plus className="mr-2 h-4 w-4" />
                  手动添加 “{searchValue}”
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )

  if (!connection && !loadModels && !showAddButton) return picker
  return (
    <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
      {(connection || loadModels) && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loading || disabled}
          onClick={() => void fetchModels()}
        >
          {loading ? <LoaderCircle className="animate-spin" /> : <Download />}
          {loading ? '获取中…' : '获取模型列表'}
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled}
        onClick={() => {
          setSearchValue('')
          setOpen(true)
        }}
      >
        <Plus />
        手动添加
      </Button>
      {picker}
    </div>
  )
}
