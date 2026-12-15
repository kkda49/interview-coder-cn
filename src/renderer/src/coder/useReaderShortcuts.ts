import { useEffect } from 'react'
import { useSettingsStore } from '@/lib/store/settings'
import appConfig from '../../../../app.config.json'

function adjustFontSize(delta: number) {
  const { readerFontSize, updateSetting } = useSettingsStore.getState()
  const { fontSizeMin, fontSizeMax } = appConfig.interface
  updateSetting(
    'readerFontSize',
    Math.min(fontSizeMax, Math.max(fontSizeMin, readerFontSize + delta))
  )
}

export function useReaderShortcuts(showScreenshots: boolean) {
  useEffect(
    () =>
      window.api.onReaderAction((action) => {
        if (action === 'increaseFontSize') adjustFontSize(appConfig.interface.fontSizeStep)
        if (action === 'decreaseFontSize') adjustFontSize(-appConfig.interface.fontSizeStep)
        if (showScreenshots && action === 'toggleScreenshots') {
          const { updateSetting, screenshotsCollapsed } = useSettingsStore.getState()
          updateSetting('screenshotsCollapsed', !screenshotsCollapsed)
        }
      }),
    [showScreenshots]
  )
  return adjustFontSize
}
