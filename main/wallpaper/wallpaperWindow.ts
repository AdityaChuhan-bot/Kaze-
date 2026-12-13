import path from 'path'
import { BrowserWindow, screen } from 'electron'
import { attachBehindIcons } from './desktopInterop'
import { onFullscreenChange, startFullscreenWatch, stopFullscreenWatch } from '../fullscreen'
import { readStore, writeStore } from '../store'

const isProd = process.env.NODE_ENV === 'production'

/** One wallpaper window per display, keyed by display id -- mirrors the
 *  pattern main/display.ts already uses for notch windows. */
const windows = new Map<string, BrowserWindow>()
let unsubscribeFullscreen: (() => void) | null = null
let enabled = false

function createWallpaperWindow(bounds: Electron.Rectangle, displayId: string): BrowserWindow {
  const win = new BrowserWindow({
    ...bounds,
    title: 'DeskNotchWallpaper',
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    show: false,
    backgroundColor: '#000000',
    type: 'toolbar', // never on the taskbar / Alt+Tab, same reasoning as the notch window
    webPreferences: {
      preload: path.join(import.meta.dirname, '..', 'preload.js'),
    },
  })

  // The wallpaper doesn't need mouse input -- let clicks, right-click menu
  // and icon drags fall straight through to the real desktop underneath it.
  win.setIgnoreMouseEvents(true)

  const query = `?display=${encodeURIComponent(displayId)}`
  if (isProd) {
    void win.loadURL(`app://./wallpaper${query}`)
  } else {
    const port = process.argv[2]
    void win.loadURL(`http://localhost:${port}/wallpaper${query}`)
  }

  win.once('ready-to-show', async () => {
    win.showInactive()
    const result = await attachBehindIcons(win)
    if (result !== 'ok') {
      // Explorer's internals didn't match what we expect on this Windows
      // build. Degraded fallback: keep it, but pinned to the very back of
      // the z-order rather than sitting on top of the user's other windows.
      console.warn(`[wallpaper] attachBehindIcons failed (${result}); falling back to bottom-of-z-order`)
      win.setAlwaysOnTop(false)
    }
  })

  return win
}

function syncWallpaperWindows() {
  if (!enabled) return
  const displays = screen.getAllDisplays()
  const targetIds = new Set(displays.map((d) => String(d.id)))

  for (const [id, win] of windows) {
    if (!targetIds.has(id) && !win.isDestroyed()) {
      windows.delete(id)
      win.destroy()
    }
  }

  for (const display of displays) {
    const id = String(display.id)
    const { x, y, width, height } = display.bounds // full bounds, under the taskbar too -- a real wallpaper
    const bounds = { x, y, width, height }
    let win = windows.get(id)
    if (!win || win.isDestroyed()) {
      win = createWallpaperWindow(bounds, id)
      windows.set(id, win)
    } else {
      const current = win.getBounds()
      if (current.x !== x || current.y !== y || current.width !== width || current.height !== height) {
        win.setBounds(bounds)
      }
    }
  }
}

function broadcast(channel: string, payload: unknown) {
  for (const win of windows.values()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }
}

export function startWallpaper() {
  if (enabled) return
  enabled = true
  syncWallpaperWindows()

  screen.on('display-added', syncWallpaperWindows)
  screen.on('display-removed', syncWallpaperWindows)
  screen.on('display-metrics-changed', syncWallpaperWindows)

  startFullscreenWatch()
  unsubscribeFullscreen = onFullscreenChange((state) => {
    // Pause everywhere on lock (nothing is visible to render for anyway).
    // Pause only the display a fullscreen app is actually on, same targeting
    // logic the notch uses for its own hide/tuck decisions.
    if (state.isLocked) {
      broadcast('wallpaper:pause', { reason: 'locked' })
      return
    }
    const displays = screen.getAllDisplays()
    for (const [id, win] of windows) {
      if (win.isDestroyed()) continue
      const display = displays.find((d) => String(d.id) === id)
      let onDisplay = false
      if (display && state.isFullscreen) {
        const { x, y, width, height } = display.bounds
        const [l, t, r, b] = state.monitor
        onDisplay = l < x + width && r > x && t < y + height && b > y
      }
      win.webContents.send(onDisplay ? 'wallpaper:pause' : 'wallpaper:resume', { reason: 'fullscreen' })
    }
  })
}

export function stopWallpaper() {
  if (!enabled) return
  enabled = false

  screen.removeListener('display-added', syncWallpaperWindows)
  screen.removeListener('display-removed', syncWallpaperWindows)
  screen.removeListener('display-metrics-changed', syncWallpaperWindows)

  unsubscribeFullscreen?.()
  unsubscribeFullscreen = null
  stopFullscreenWatch() // only actually stops once no other subscriber needs it

  for (const win of windows.values()) {
    if (!win.isDestroyed()) win.destroy()
  }
  windows.clear()
}

/** Pushes a config patch to every wallpaper window and persists it. Called
 *  from ipc/wallpaper.ts whenever the user changes a setting from the
 *  Wallpaper tile in the notch. */
export function setWallpaperConfig(patch: Record<string, unknown>) {
  const store = readStore()
  const current = store.wallpaper ?? {
    enabled: false,
    config: null,
    activeFilePath: null,
    dynamicElementEnabled: true,
    latitude: null,
    longitude: null,
  }
  const next = { ...current, ...patch }
  writeStore({ ...store, wallpaper: next })
  broadcast('wallpaper:configChanged', next)

  if (typeof patch.enabled === 'boolean') {
    if (patch.enabled) startWallpaper()
    else stopWallpaper()
  }
  return next
}

export function getWallpaperState() {
  return (
    readStore().wallpaper ?? {
      enabled: false,
      config: null,
      activeFilePath: null,
      dynamicElementEnabled: true,
      latitude: null,
      longitude: null,
    }
  )
}

/** Called once at app startup: resumes the wallpaper if it was on last time. */
export function initWallpaperFromStore() {
  const state = getWallpaperState()
  if (state.enabled) startWallpaper()
}
