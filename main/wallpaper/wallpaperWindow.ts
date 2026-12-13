import fs from 'fs'
import path from 'path'
import { BrowserWindow, screen, type Display } from 'electron'
import { attachBehindIcons, isAttachSuccess, type AttachResult } from './desktopInterop'
import { setActiveMediaFile, stopMediaServer } from './mediaServer'
import { onFullscreenChange, startFullscreenWatch, stopFullscreenWatch } from '../fullscreen'
import { notchWindows } from '../display'
import { readStore, writeStore, type WallpaperStoreState } from '../store'

const isProd = process.env.NODE_ENV === 'production'

export type WallpaperRuntimeStatus = 'idle' | 'starting' | 'active' | 'degraded' | 'error'

export interface WallpaperStatePayload extends WallpaperStoreState {
  mediaUrl: string | null
  status: WallpaperRuntimeStatus
  attachMode: 'raised-ok' | 'classic-ok' | null
  error: string | null
}

/** One wallpaper window per display, keyed by display id -- mirrors the
 *  pattern main/display.ts already uses for notch windows. */
const windows = new Map<string, BrowserWindow>()
let unsubscribeFullscreen: (() => void) | null = null
let enabled = false

let runtimeMediaUrl: string | null = null
let runtimeStatus: WallpaperRuntimeStatus = 'idle'
let runtimeAttachMode: 'raised-ok' | 'classic-ok' | null = null
let runtimeAttachError: string | null = null
let runtimeMediaError: string | null = null

const DEFAULT_PERSISTED: WallpaperStoreState = {
  enabled: false,
  config: null,
  activeFilePath: null,
  dynamicElementEnabled: true,
  latitude: null,
  longitude: null,
}

function resolvePreloadPath(): string {
  // In Nextron's webpack bundle, main.ts and wallpaperWindow.ts are compiled into
  // app/main.js alongside app/preload.js (matching main/main.ts and main/smtc.ts).
  const direct = path.join(import.meta.dirname, 'preload.js')
  if (fs.existsSync(direct)) return direct
  return path.join(import.meta.dirname, '..', 'preload.js')
}

function getPersistedState(): WallpaperStoreState {
  return readStore().wallpaper ?? { ...DEFAULT_PERSISTED }
}

function computeStatus(): { status: WallpaperRuntimeStatus; error: string | null } {
  const persisted = getPersistedState()
  if (!persisted.enabled) {
    return { status: 'idle', error: null }
  }
  if (runtimeMediaError) {
    return { status: 'error', error: runtimeMediaError }
  }
  if (runtimeAttachError) {
    return { status: runtimeStatus === 'error' ? 'error' : 'degraded', error: runtimeAttachError }
  }
  return { status: runtimeStatus, error: null }
}

export function getWallpaperState(): WallpaperStatePayload {
  const persisted = getPersistedState()
  const { status, error } = computeStatus()
  return {
    ...persisted,
    mediaUrl: runtimeMediaUrl,
    status,
    attachMode: runtimeAttachMode,
    error,
  }
}

function broadcastToWallpaper(channel: string, payload: unknown) {
  for (const win of windows.values()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }
}

function broadcastState() {
  const payload = getWallpaperState()
  broadcastToWallpaper('wallpaper:configChanged', payload)
  for (const [, win] of notchWindows()) {
    if (!win.isDestroyed()) win.webContents.send('wallpaper:configChanged', payload)
  }
}

async function attachWindowToDisplay(win: BrowserWindow, display: Display) {
  const outcome = await attachBehindIcons(win, display)
  if (win.isDestroyed() || !enabled) return

  if (isAttachSuccess(outcome.status)) {
    runtimeAttachMode = outcome.status
    runtimeAttachError = null
    runtimeStatus = 'active'
    broadcastState()
    return
  }

  // Surface the real attachment failure instead of silently pretending it succeeded.
  runtimeAttachMode = null
  runtimeAttachError =
    outcome.detail ?? `Could not attach wallpaper behind desktop icons (${outcome.status})`
  runtimeStatus = outcome.status === 'unsupported-platform' ? 'degraded' : 'degraded'
  console.warn(`[wallpaper] attachBehindIcons failed (${outcome.status}): ${runtimeAttachError}`)
  win.setAlwaysOnTop(false)
  broadcastState()
}

function createWallpaperWindow(display: Display): BrowserWindow {
  const { x, y, width, height } = display.bounds
  const displayId = String(display.id)

  const win = new BrowserWindow({
    x,
    y,
    width,
    height,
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
      preload: resolvePreloadPath(),
      backgroundThrottling: false,
    },
  })

  // The wallpaper doesn't need mouse input -- let clicks, right-click menu
  // and icon drags fall straight through to the real desktop underneath it.
  win.setIgnoreMouseEvents(true)

  const query = `?display=${encodeURIComponent(displayId)}`
  const targetUrl = isProd
    ? `app://./wallpaper/${query}`
    : `http://localhost:${process.argv[2]}/wallpaper${query}`

  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    if (errorCode === -3) return // benign aborted navigation
    console.error(`[wallpaper] did-fail-load (${errorCode}) ${validatedURL}: ${errorDescription}`)
    runtimeAttachError = `Wallpaper view failed to load: ${errorDescription}`
    runtimeStatus = 'error'
    broadcastState()
  })

  win.webContents.on('render-process-gone', (_event, details) => {
    console.error('[wallpaper] renderer crashed:', details.reason)
    runtimeAttachError = `Wallpaper renderer stopped (${details.reason})`
    runtimeStatus = 'error'
    broadcastState()
  })

  win.once('ready-to-show', () => {
    if (win.isDestroyed() || !enabled) return
    win.showInactive()
    void attachWindowToDisplay(win, display)
  })

  win.on('closed', () => {
    if (windows.get(displayId) === win) {
      windows.delete(displayId)
    }
  })

  void win.loadURL(targetUrl).catch((error: unknown) => {
    console.error('[wallpaper] loadURL failed:', error)
    runtimeAttachError = `Could not load wallpaper page: ${error instanceof Error ? error.message : String(error)}`
    runtimeStatus = 'error'
    broadcastState()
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
    let win = windows.get(id)
    if (!win || win.isDestroyed()) {
      win = createWallpaperWindow(display)
      windows.set(id, win)
    } else {
      const current = win.getBounds()
      if (current.x !== x || current.y !== y || current.width !== width || current.height !== height) {
        win.setBounds({ x, y, width, height })
        void attachWindowToDisplay(win, display)
      }
    }
  }
}

export function startWallpaper() {
  if (enabled) return
  enabled = true
  runtimeStatus = 'starting'
  runtimeAttachError = null
  broadcastState()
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
      broadcastToWallpaper('wallpaper:pause', { reason: 'locked' })
      return
    }
    const displays = screen.getAllDisplays()
    for (const [id, win] of windows) {
      if (win.isDestroyed()) continue
      const display = displays.find((d) => String(d.id) === id)
      let onDisplay = false
      if (display && state.isFullscreen) {
        const phys = screen.dipToScreenRect(win, display.bounds)
        const [l, t, r, b] = state.monitor
        onDisplay = l < phys.x + phys.width && r > phys.x && t < phys.y + phys.height && b > phys.y
      }
      win.webContents.send(onDisplay ? 'wallpaper:pause' : 'wallpaper:resume', { reason: 'fullscreen' })
    }
  })
}

export function stopWallpaper() {
  if (!enabled) {
    stopMediaServer()
    return
  }
  enabled = false
  runtimeStatus = 'idle'
  runtimeAttachMode = null
  runtimeAttachError = null
  runtimeMediaError = null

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
  stopMediaServer()
  runtimeMediaUrl = null
  broadcastState()
}

async function prepareActiveMedia(state: WallpaperStoreState) {
  const sourceType = (state.config?.activeSource as { type?: string } | undefined)?.type
  const needsFile = Boolean(state.activeFilePath) && (sourceType === 'video' || sourceType === 'image')
  if (!needsFile) {
    runtimeMediaUrl = null
    runtimeMediaError = null
    await setActiveMediaFile(null)
    return
  }
  const media = await setActiveMediaFile(state.activeFilePath)
  runtimeMediaUrl = media.url
  runtimeMediaError = media.error
}

/** Pushes a config patch to every wallpaper window and persists it. Called
 *  from ipc/wallpaper.ts whenever the user changes a setting from the
 *  Wallpaper tile in the notch. */
export async function setWallpaperConfig(patch: Record<string, unknown>): Promise<WallpaperStatePayload> {
  const store = readStore()
  const current = store.wallpaper ?? { ...DEFAULT_PERSISTED }
  const next: WallpaperStoreState = { ...current, ...patch } as WallpaperStoreState
  writeStore({ ...store, wallpaper: next })

  await prepareActiveMedia(next)

  if (typeof patch.enabled === 'boolean') {
    if (patch.enabled) {
      if (!enabled) startWallpaper()
      else broadcastState()
    } else {
      stopWallpaper()
    }
  } else if (next.enabled && !enabled) {
    startWallpaper()
  } else {
    broadcastState()
  }

  return getWallpaperState()
}

/** Called from the wallpaper renderer whenever a local video/image loads or fails. */
export function reportWallpaperMediaStatus(ok: boolean, error?: string | null) {
  if (ok) {
    runtimeMediaError = null
    if (enabled && !runtimeAttachError && runtimeAttachMode) {
      runtimeStatus = 'active'
    }
  } else {
    runtimeMediaError = error || 'Failed to render selected wallpaper media'
    runtimeStatus = 'error'
  }
  broadcastState()
}

/** Called once at app startup: resumes the wallpaper if it was on last time. */
export async function initWallpaperFromStore() {
  const state = getPersistedState()
  if (state.activeFilePath) {
    await prepareActiveMedia(state)
  }
  if (state.enabled) {
    startWallpaper()
  } else {
    broadcastState()
  }
}

export type { AttachResult }
