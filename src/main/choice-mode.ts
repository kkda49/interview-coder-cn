import { ipcMain, screen, type BrowserWindow, type Rectangle } from 'electron'
import { getSolutionStream } from './ai'
import { settings } from './settings'
import { takeScreenshot } from './take-screenshot'
import { saveScreenshotToDisk } from './save-screenshot'

export function attachChoiceMode(win: BrowserWindow): void {
  let previous: Rectangle | undefined
  let request: AbortController | undefined
  let maximized = false

  // On Windows, setResizable(true) re-adds WS_CAPTION and WS_THICKFRAME
  // to the transparent window. Block manual resizing without changing styles.
  if (process.platform === 'win32') {
    win.on('will-resize', (event) => {
      if (previous) event.preventDefault()
    })
  }

  function restore() {
    request?.abort()
    request = undefined
    if (!previous || win.isDestroyed()) return
    if (process.platform !== 'win32') win.setResizable(true)
    win.setBounds(previous)
    if (maximized) win.maximize()
    previous = undefined
  }

  ipcMain.handle('setChoiceMode', (event, enabled: boolean) => {
    if (event.sender !== win.webContents) return
    if (!enabled) return restore()
    if (previous) return
    maximized = win.isMaximized()
    previous = win.getNormalBounds()
    if (maximized) win.unmaximize()
    const area = screen.getDisplayMatching(previous).workArea
    const width = 44
    const height = 24
    win.setBounds({
      x: Math.max(area.x, Math.min(previous.x, area.x + area.width - width)),
      y: Math.max(area.y, Math.min(previous.y, area.y + area.height - height)),
      width,
      height
    })
    if (process.platform !== 'win32') win.setResizable(false)
  })

  ipcMain.handle('captureChoice', async (event, prompt: string) => {
    if (
      event.sender !== win.webContents ||
      !previous ||
      request ||
      !win.isVisible() ||
      win.getOpacity() === 0 ||
      !settings.apiKey.trim()
    )
      return null

    const current = new AbortController()
    request = current
    const timeout = setTimeout(() => current.abort(), 60000)
    try {
      const image = await takeScreenshot(screen.getDisplayMatching(win.getBounds()))
      if (!image || current.signal.aborted) return null
      void saveScreenshotToDisk(image)
      // A single independent turn, without changing the active conversation or scene.
      const stream = getSolutionStream(
        [
          {
            role: 'user',
            content: [
              { type: 'text', text: '请选择正确选项。' },
              { type: 'image', image }
            ]
          }
        ],
        current.signal,
        undefined,
        { system: prompt }
      )
      let text = ''
      for await (const chunk of stream) text += chunk
      return current.signal.aborted || !text.trim() ? null : text
    } catch {
      return null
    } finally {
      clearTimeout(timeout)
      if (request === current) request = undefined
    }
  })

  win.webContents.on('did-start-loading', restore)
  win.on('closed', () => {
    request?.abort()
    ipcMain.removeHandler('setChoiceMode')
    ipcMain.removeHandler('captureChoice')
  })
}
