import { ipcMain, screen, type BrowserWindow, type Rectangle, type Size } from 'electron'
import { getScreenshotConfigurationError, getSolutionStream } from './ai'
import { takeScreenshot } from './take-screenshot'
import { saveScreenshotToDisk } from './save-screenshot'
import { state } from './state'

export type ChoiceAction =
  | 'takeScreenshot'
  | 'appendScreenshot'
  | 'stopSolutionStream'
  | 'cancelHover'

let activeWindow: BrowserWindow | undefined

export function routeChoiceAction(action: ChoiceAction): boolean {
  if (!activeWindow || activeWindow.isDestroyed()) return false
  if (action === 'takeScreenshot' || action === 'appendScreenshot') {
    if (!activeWindow.isVisible() || activeWindow.getOpacity() === 0) return true
  }
  activeWindow.webContents.send('choice-action', action)
  return true
}

export function attachChoiceMode(win: BrowserWindow): () => Size {
  let previous: Rectangle | undefined
  let request: AbortController | undefined
  let maximized = false
  let images: string[] = []
  let previousIgnoreMouse = false

  // On Windows, setResizable(true) re-adds WS_CAPTION and WS_THICKFRAME
  // to the transparent window. Block manual resizing without changing styles.
  if (process.platform === 'win32') {
    win.on('will-resize', (event) => {
      if (previous) event.preventDefault()
    })
  }

  function cancelRequest() {
    request?.abort()
    request = undefined
  }

  function restore() {
    cancelRequest()
    images = []
    activeWindow = undefined
    if (!previous || win.isDestroyed()) return
    state.ignoreMouse = previousIgnoreMouse
    win.setIgnoreMouseEvents(previousIgnoreMouse)
    if (process.platform !== 'win32') win.setResizable(true)
    win.setBounds(previous)
    if (maximized) win.maximize()
    previous = undefined
  }

  ipcMain.handle('setChoiceMode', (event, enabled: boolean) => {
    if (event.sender !== win.webContents) return
    if (!enabled) return restore()
    if (previous) return
    activeWindow = win
    previousIgnoreMouse = state.ignoreMouse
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

  ipcMain.handle('cancelChoice', (event) => {
    if (event.sender === win.webContents) cancelRequest()
  })

  ipcMain.handle('captureChoice', async (event, prompt: string, append: boolean) => {
    if (
      event.sender !== win.webContents ||
      !previous ||
      request ||
      !win.isVisible() ||
      win.getOpacity() === 0 ||
      getScreenshotConfigurationError()
    )
      return null

    const current = new AbortController()
    request = current
    const timeout = setTimeout(() => current.abort(), 60000)
    try {
      const image = await takeScreenshot(screen.getDisplayMatching(win.getBounds()))
      if (!image || current.signal.aborted) return null
      void saveScreenshotToDisk(image)
      // Only explicitly appended screenshots share context. Leave the main conversation alone.
      images = append ? [...images, image] : [image]
      const stream = getSolutionStream(
        [
          {
            role: 'user',
            content: [
              { type: 'text', text: '请选择正确选项。' },
              ...images.map((image) => ({ type: 'image' as const, image }))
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
    activeWindow = undefined
    cancelRequest()
    ipcMain.removeHandler('setChoiceMode')
    ipcMain.removeHandler('cancelChoice')
    ipcMain.removeHandler('captureChoice')
  })

  return () => {
    const { width, height } = previous ?? win.getNormalBounds()
    return { width, height }
  }
}
