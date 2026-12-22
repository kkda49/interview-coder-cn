import { useReaderShortcuts } from './useReaderShortcuts'
import { Image, Minus, Plus } from 'lucide-react'
import { useSettingsStore } from '@/lib/store/settings'
import { useAppStore } from '@/lib/store/app'
import { useSolutionStore } from '@/lib/store/solution'
import appConfig from '../../../../app.config.json'
import { ConversationHistory } from './ConversationHistory'
import { ChoiceLauncher } from './ChoiceWindow'

export function ReaderBar() {
  const { readerFontSize, screenshotsCollapsed, updateSetting } = useSettingsStore()
  const mode = useAppStore((state) => state.assistantMode)
  const fitted = useSolutionStore((state) => state.fittedFontSize)
  const size = mode === 'screenshot' ? (fitted ?? readerFontSize) : readerFontSize
  const adjust = useReaderShortcuts(true)
  return (
    <div className="reader-bar">
      {mode === 'screenshot' && <ChoiceLauncher />}
      <span className="text-xs text-neutral-400">{mode === 'chat' ? '文字对话' : '截图分析'}</span>
      <div className="ml-auto flex items-center gap-1">
        <ConversationHistory />
        {mode === 'screenshot' && (
          <button
            type="button"
            aria-label={screenshotsCollapsed ? '展开截图' : '折叠截图'}
            aria-pressed={screenshotsCollapsed}
            onClick={() => updateSetting('screenshotsCollapsed', !screenshotsCollapsed)}
          >
            <Image className="size-4" />
          </button>
        )}
        <button
          type="button"
          aria-label="减小字号"
          disabled={size === appConfig.interface.fontSizeMin}
          onClick={() => adjust(-appConfig.interface.fontSizeStep)}
        >
          <Minus className="size-4" />
        </button>
        <output className="w-10 text-center text-xs tabular-nums">{size}px</output>
        <button
          type="button"
          aria-label="增大字号"
          disabled={size === appConfig.interface.fontSizeMax}
          onClick={() => adjust(appConfig.interface.fontSizeStep)}
        >
          <Plus className="size-4" />
        </button>
      </div>
    </div>
  )
}
