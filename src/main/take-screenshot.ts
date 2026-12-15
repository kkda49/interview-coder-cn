import { desktopCapturer, screen } from 'electron'

export async function takeScreenshot(display?: Electron.Display): Promise<string | void> {
  const mainWindow = global.mainWindow
  if (!mainWindow || mainWindow.isDestroyed()) return

  const { width, height } = (display ?? screen.getPrimaryDisplay()).size
  const startedAt = performance.now()

  try {
    const sourcesStartedAt = performance.now()
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width, height }
    })
    const sourceReadyAt = performance.now()
    const source =
      display && sources.length > 1
        ? sources.find((item) => item.display_id === String(display.id))
        : sources[0]
    const thumbnail = source?.thumbnail
    if (!thumbnail || thumbnail.isEmpty()) return

    const screenshot = thumbnail.toPNG()
    const encodedAt = performance.now()
    const base64Data = screenshot.toString('base64')
    const finishedAt = performance.now()
    const actualSize = thumbnail.getSize()
    console.info(
      `[AI timing] screenshot sources=${Math.round(sourceReadyAt - sourcesStartedAt)}ms ` +
        `encode=${Math.round(encodedAt - sourceReadyAt)}ms ` +
        `base64=${Math.round(finishedAt - encodedAt)}ms ` +
        `total=${Math.round(finishedAt - startedAt)}ms ` +
        `dimensions=${actualSize.width}x${actualSize.height} ` +
        `pngBytes=${screenshot.byteLength}`
    )
    return base64Data
  } catch (error) {
    console.error('Error taking screenshot:', error)
  }
}
