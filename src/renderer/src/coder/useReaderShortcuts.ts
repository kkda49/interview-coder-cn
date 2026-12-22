import { useEffect } from 'react'
import { useSettingsStore } from '@/lib/store/settings'
import { useAppStore } from '@/lib/store/app'
import { useSolutionStore } from '@/lib/store/solution'
import appConfig from '../../../../app.config.json'

function adjustFontSize(delta: number, showScreenshots: boolean) {
  const { readerFontSize, updateSetting } = useSettingsStore.getState()
  const { fontSizeMin, fontSizeMax } = appConfig.interface
  let size = readerFontSize
  if (showScreenshots && useAppStore.getState().assistantMode === 'screenshot') {
    size = useSolutionStore.getState().fittedFontSize ?? size
    useSolutionStore.setState({ autoFit: false, fittedFontSize: null })
  }
  updateSetting('readerFontSize', Math.min(fontSizeMax, Math.max(fontSizeMin, size + delta)))
}

export function useReaderShortcuts(showScreenshots: boolean) {
  useEffect(
    () =>
      window.api.onReaderAction((action) => {
        if (action === 'increaseFontSize')
          adjustFontSize(appConfig.interface.fontSizeStep, showScreenshots)
        if (action === 'decreaseFontSize')
          adjustFontSize(-appConfig.interface.fontSizeStep, showScreenshots)
        if (showScreenshots && action === 'toggleScreenshots') {
          const { updateSetting, screenshotsCollapsed } = useSettingsStore.getState()
          updateSetting('screenshotsCollapsed', !screenshotsCollapsed)
        }
      }),
    [showScreenshots]
  )
  return (delta: number) => adjustFontSize(delta, showScreenshots)
}
