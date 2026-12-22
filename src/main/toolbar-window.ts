import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, BrowserWindow, screen } from 'electron'
import { is } from '@electron-toolkit/utils'
import appConfig from '../../app.config.json'

const DEFAULT_TOOLBAR_WIDTH = 520
const MIN_TOOLBAR_WIDTH = 48
const TOOLBAR_HEIGHT = 52
const TOOLBAR_INSET = 4

let toolbarWindow: BrowserWindow | null = null
let ownerWindow: BrowserWindow | null = null
/** Whether the renderer wants the toolbar on screen (main page + enabled in settings) */
let isToolbarWanted = false
let toolbarOpacity = appConfig.interface.windowOpacity

function readToolbarWidth(path: string): number {
  try {
    const { width } = JSON.parse(readFileSync(path, 'utf8'))
    if (Number.isInteger(width) && width >= MIN_TOOLBAR_WIDTH) return width
  } catch {
    // Use the default on first launch or if the file is invalid.
  }
  return DEFAULT_TOOLBAR_WIDTH
}

/**
 * Click-through alternative to the global shortcuts: a small always-on-top
 * window of buttons, glued above the main window and hidden along with it.
 */
export function createToolbarWindow(parent: BrowserWindow): void {
  const widthPath = join(app.getPath('userData'), 'toolbar-width.json')
  const workArea = screen.getDisplayMatching(parent.getBounds()).workArea
  let savedWidth = readToolbarWidth(widthPath)
  toolbarWindow = new BrowserWindow({
    width: Math.max(MIN_TOOLBAR_WIDTH, Math.min(savedWidth, workArea.width)),
    height: TOOLBAR_HEIGHT,
    minWidth: MIN_TOOLBAR_WIDTH,
    minHeight: TOOLBAR_HEIGHT,
    maxHeight: TOOLBAR_HEIGHT,
    frame: false,
    maximizable: false,
    title: '',
    transparent: true,
    hasShadow: false,
    // Clicking a button must never pull focus away from what the user is doing
    focusable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    parent,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })
  ownerWindow = parent
  toolbarWindow.on('page-title-updated', (event) => {
    event.preventDefault()
    toolbarWindow?.setTitle('')
  })

  toolbarWindow.setMenuBarVisibility(false)
  toolbarWindow.setOpacity(toolbarOpacity)
  toolbarWindow.setAlwaysOnTop(true, 'screen-saver', 2)
  toolbarWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  toolbarWindow.setContentProtection(true)

  const saveToolbarWidth = () => {
    if (!toolbarWindow || toolbarWindow.isDestroyed()) return
    const [width] = toolbarWindow.getSize()
    if (width === savedWidth) return
    try {
      writeFileSync(`${widthPath}.tmp`, JSON.stringify({ width }), 'utf8')
      renameSync(`${widthPath}.tmp`, widthPath)
      savedWidth = width
    } catch (error) {
      console.warn('Could not save the toolbar width:', error)
    }
  }
  toolbarWindow.on('resized', () => {
    saveToolbarWidth()
    syncToolbarPosition()
  })
  parent.on('close', saveToolbarWidth)

  let resizing = false
  const syncToolbarPositionUnlessResizing = () => {
    if (!resizing) syncToolbarPosition()
  }
  parent.on('will-resize', (event) => {
    if (!event.defaultPrevented) resizing = true
  })
  parent.on('resized', () => {
    resizing = false
    syncToolbarPosition()
  })
  parent.on('move', syncToolbarPositionUnlessResizing)
  parent.on('resize', syncToolbarPositionUnlessResizing)
  parent.on('show', showToolbar)
  parent.on('hide', hideToolbar)
  parent.on('closed', () => {
    if (toolbarWindow && !toolbarWindow.isDestroyed()) toolbarWindow.close()
    toolbarWindow = null
    ownerWindow = null
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    toolbarWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#/toolbar`)
  } else {
    toolbarWindow.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'toolbar' })
  }
}

/** Park the toolbar right above the main window, kept inside the current display */
function syncToolbarPosition(): void {
  if (!toolbarWindow || toolbarWindow.isDestroyed()) return
  if (!ownerWindow || ownerWindow.isDestroyed()) return

  const mainBounds = ownerWindow.getBounds()
  const workArea = screen.getDisplayMatching(mainBounds).workArea
  const [width] = toolbarWindow.getSize()
  const x = Math.max(workArea.x, Math.min(mainBounds.x, workArea.x + workArea.width - width))
  const y = Math.max(workArea.y, mainBounds.y - TOOLBAR_HEIGHT - TOOLBAR_INSET)
  const [currentX, currentY] = toolbarWindow.getPosition()
  if (x !== currentX || y !== currentY) toolbarWindow.setPosition(x, y)
}

/** Show the toolbar only if the renderer asked for it and the main window is on screen */
export function showToolbar(): void {
  if (!isToolbarWanted) return
  if (!toolbarWindow || toolbarWindow.isDestroyed()) return
  if (!ownerWindow || ownerWindow.isDestroyed() || !ownerWindow.isVisible()) return

  syncToolbarPosition()
  if (!toolbarWindow.isVisible()) toolbarWindow.showInactive()
}

export function hideToolbar(): void {
  if (!toolbarWindow || toolbarWindow.isDestroyed()) return
  toolbarWindow.hide()
}

/**
 * The renderer owns whether the toolbar belongs on screen (main page + the
 * `showOverlayToolbar` setting); main only decides when it can actually show.
 */
export function setToolbarWanted(wanted: boolean): void {
  isToolbarWanted = wanted
  if (wanted) {
    showToolbar()
  } else {
    hideToolbar()
  }
}

/**
 * Keep the toolbar as translucent as the main window. The main window applies
 * opacity to its body via CSS; the toolbar is nothing but that bar, so the same
 * value is applied to the whole window (no-op on Linux).
 */
export function setToolbarOpacity(opacity: number): void {
  toolbarOpacity = opacity
  if (!toolbarWindow || toolbarWindow.isDestroyed()) return
  toolbarWindow.setOpacity(opacity)
}

export function setToolbarContentProtection(enabled: boolean): void {
  if (!toolbarWindow || toolbarWindow.isDestroyed()) return
  toolbarWindow.setContentProtection(enabled)
}

/**
 * The toolbar lives in its own renderer, so it never sees the settings store
 * updates made in the main window; push the ones it needs over IPC instead.
 */
export function syncToolbarSettings(hoverDelay: number): void {
  if (!toolbarWindow || toolbarWindow.isDestroyed()) return
  toolbarWindow.webContents.send('sync-toolbar-settings', { hoverDelay })
}

/** Reclaim the top spot alongside the main window, without ever revealing a hidden toolbar */
export function reassertToolbarTopMost(level: number, aggressive: boolean): void {
  if (!toolbarWindow || toolbarWindow.isDestroyed() || !toolbarWindow.isVisible()) return
  toolbarWindow.setAlwaysOnTop(true, 'screen-saver', level)
  if (aggressive) toolbarWindow.moveTop()
}
