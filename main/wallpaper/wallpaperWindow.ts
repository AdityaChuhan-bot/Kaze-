import fs from 'fs'
import path from 'path'
import { BrowserWindow, screen } from 'electron'
import {
  attachBehindIcons,
  isAttachSuccess,
  repositionAttachedWallpaper,
  type AttachOutcome,
  type AttachResult,
} from './desktopInterop'
import { setActiveMediaFile, stopMediaServer } from './mediaServer'
import {
  computeVirtualDesktopGeometry,
  rectsEqual,
  type Rect,
  type VirtualDesktopGeometry,
} from './virtualDesktop'
import { checkAndApplyFullscreenState, onFullscreenChange, startFullscreenWatch } from '../fullscreen'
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

/**
 * Independent single-window desktop wallpaper layer spanning the entire Windows
 * virtual desktop across all connected displays. Completely decoupled from the
 * Dynamic Island (notch) windows.
 */
let wallpaperWin: BrowserWindow | null = null
let isAttached = false
let lastDipBounds: Rect | null = null
let lastPhysicalBounds: Rect | null = null
let syncDebounceTimer: ReturnType<typeof setTimeout> | null = null
let pendingSyncOp: Promise<void> = Promise.resolve()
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

function getCurrentVirtualDesktop(): VirtualDesktopGeometry {
  const displays = screen.getAllDisplays()
  return computeVirtualDesktopGeometry(displays, (display) =>
    screen.dipToScreenRect(null, display.bounds),
  )
}

function logGeometry(reason: string, geometry: VirtualDesktopGeometry) {
  console.info(
    `[wallpaper] ${reason} — displays (${geometry.displays.length}):`,
    geometry.displays.map((d) => ({
      id: d.id,
      label: d.label,
      scaleFactor: d.scaleFactor,
      dipBounds: d.dipBounds,
      physicalBounds: d.physicalBounds,
    })),
  )
  console.info('[wallpaper] virtual desktop rect:', {
    dipBounds: geometry.dipBounds,
    physicalBounds: geometry.physicalBounds,
  })
}

function logAttachOutcome(op: 'attach' | 'reposition', outcome: AttachOutcome) {
  console.info(`[wallpaper] desktop ${op} result:`, {
    status: outcome.status,
    success: isAttachSuccess(outcome.status),
    mode: isAttachSuccess(outcome.status) ? outcome.status : null,
    parentHwnd: outcome.parentHwnd ?? null,
    parentRect: outcome.parentRect ?? null,
    virtualScreenRect: outcome.virtualScreenRect ?? null,
    requestedPhysical: outcome.requestedPhysical ?? null,
    clientOffset: outcome.clientOffset ?? null,
    actualRect: outcome.actualRect ?? null,
    detail: outcome.detail ?? null,
  })
}

function sendToWallpaper(channel: string, payload: unknown) {
  if (wallpaperWin && !wallpaperWin.isDestroyed()) {
    wallpaperWin.webContents.send(channel, payload)
  }
}

function broadcastState() {
  const payload = getWallpaperState()
  sendToWallpaper('wallpaper:configChanged', payload)
  // The Dynamic Island's Wallpaper tile only acts as a control panel subscriber.
  for (const [, win] of notchWindows()) {
    if (!win.isDestroyed()) win.webContents.send('wallpaper:configChanged', payload)
  }
}

function applyAttachOutcome(win: BrowserWindow, op: 'attach' | 'reposition', outcome: AttachOutcome) {
  logAttachOutcome(op, outcome)

  if (win.isDestroyed() || !enabled || win !== wallpaperWin) return

  if (isAttachSuccess(outcome.status)) {
    isAttached = true
    runtimeAttachMode = outcome.status
    runtimeAttachError = null
    runtimeStatus = runtimeMediaError ? 'error' : 'active'
    broadcastState()
    return
  }

  isAttached = false
  runtimeAttachMode = null
  runtimeAttachError =
    outcome.detail ?? `Could not attach wallpaper behind desktop icons (${outcome.status})`
  runtimeStatus = 'degraded'
  console.warn(`[wallpaper] desktop ${op} failed (${outcome.status}): ${runtimeAttachError}`)
  win.setAlwaysOnTop(false)
  broadcastState()
}

function enqueueDesktopOp(task: () => Promise<void>) {
  pendingSyncOp = pendingSyncOp.then(task).catch((error) => {
    console.error('[wallpaper] desktop sync operation failed:', error)
  })
}

async function attachSingleWindow(win: BrowserWindow, geometry: VirtualDesktopGeometry) {
  if (win.isDestroyed() || !enabled || win !== wallpaperWin) return
  logGeometry('initial-attach', geometry)
  const outcome = await attachBehindIcons(win, geometry.physicalBounds)
  applyAttachOutcome(win, 'attach', outcome)
  if (!win.isDestroyed() && win === wallpaperWin) {
    lastDipBounds = geometry.dipBounds
    lastPhysicalBounds = geometry.physicalBounds
    sendToWallpaper('wallpaper:displayBoundsChanged', geometry)
  }
}

async function syncExistingWindowBounds(win: BrowserWindow, geometry: VirtualDesktopGeometry) {
  if (win.isDestroyed() || !enabled || win !== wallpaperWin) return

  const dipChanged = !lastDipBounds || !rectsEqual(lastDipBounds, geometry.dipBounds)
  const physicalChanged = !lastPhysicalBounds || !rectsEqual(lastPhysicalBounds, geometry.physicalBounds)
  if (!dipChanged && !physicalChanged && isAttached) return

  logGeometry('display-metrics-update', geometry)

  // Only call Electron setBounds when not yet reparented under Win32 Progman/WorkerW;
  // once WS_CHILD is set, Win32 Reposition applies exact parent-relative coordinates.
  if (!isAttached || process.platform !== 'win32') {
    try {
      win.setBounds(geometry.dipBounds, false)
    } catch (error) {
      console.warn('[wallpaper] setBounds warning:', error)
    }
  }

  if (isAttached) {
    const repositioned = await repositionAttachedWallpaper(win, geometry.physicalBounds)
    if (repositioned.status === 'not-attached') {
      // Explorer may have restarted and cleared our parent; attach once to recover.
      console.warn('[wallpaper] window detached from desktop host; re-attaching once')
      const reattached = await attachBehindIcons(win, geometry.physicalBounds)
      applyAttachOutcome(win, 'attach', reattached)
    } else {
      applyAttachOutcome(win, 'reposition', repositioned)
    }
  } else {
    const attached = await attachBehindIcons(win, geometry.physicalBounds)
    applyAttachOutcome(win, 'attach', attached)
  }

  if (!win.isDestroyed() && win === wallpaperWin) {
    lastDipBounds = geometry.dipBounds
    lastPhysicalBounds = geometry.physicalBounds
    sendToWallpaper('wallpaper:displayBoundsChanged', geometry)
  }
}

function createVirtualDesktopWallpaperWindow(geometry: VirtualDesktopGeometry): BrowserWindow {
  const { x, y, width, height } = geometry.dipBounds

  const win = new BrowserWindow({
    x,
    y,
    width: Math.max(1, width),
    height: Math.max(1, height),
    title: 'DeskNotchWallpaper',
    frame: false,
    // Keep resizable=true so Windows WM_GETMINMAXINFO never clamps a
    // multi-monitor window to the primary monitor's resolution. User input
    // cannot resize it because frame=false, mouse events are ignored, and
    // Win32 strips WS_THICKFRAME on attachment.
    resizable: true,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    skipTaskbar: true,
    show: false,
    enableLargerThanScreen: true,
    backgroundColor: '#000000',
    type: 'toolbar',
    webPreferences: {
      preload: resolvePreloadPath(),
      backgroundThrottling: false,
    },
  })

  // Remove any OS max-size constraint so multi-monitor spanning never clamps.
  win.setMaximumSize(0, 0)

  // Let clicks, right-click menus, and desktop icon drags pass straight through.
  win.setIgnoreMouseEvents(true)

  const targetUrl = isProd
    ? 'app://./wallpaper/'
    : `http://localhost:${process.argv[2]}/wallpaper`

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
    isAttached = false
    broadcastState()
  })

  win.once('ready-to-show', () => {
    if (win.isDestroyed() || !enabled || win !== wallpaperWin) return
    win.showInactive()
    const latestGeometry = getCurrentVirtualDesktop()
    enqueueDesktopOp(() => attachSingleWindow(win, latestGeometry))
  })

  win.on('closed', () => {
    if (wallpaperWin === win) {
      wallpaperWin = null
      isAttached = false
      lastDipBounds = null
      lastPhysicalBounds = null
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

function syncWallpaperWindowNow() {
  if (!enabled) return
  const geometry = getCurrentVirtualDesktop()
  if (geometry.dipBounds.width <= 0 || geometry.dipBounds.height <= 0) return

  if (!wallpaperWin || wallpaperWin.isDestroyed()) {
    isAttached = false
    lastDipBounds = null
    lastPhysicalBounds = null
    wallpaperWin = createVirtualDesktopWallpaperWindow(geometry)
    return
  }

  const targetWin = wallpaperWin
  enqueueDesktopOp(() => syncExistingWindowBounds(targetWin, geometry))
}

function scheduleWallpaperSync() {
  if (!enabled) return
  if (syncDebounceTimer) clearTimeout(syncDebounceTimer)
  syncDebounceTimer = setTimeout(() => {
    syncDebounceTimer = null
    syncWallpaperWindowNow()
  }, 180)
}

export function startWallpaper() {
  if (enabled) return
  enabled = true
  runtimeStatus = 'starting'
  runtimeAttachError = null
  broadcastState()
  syncWallpaperWindowNow()

  screen.on('display-added', scheduleWallpaperSync)
  screen.on('display-removed', scheduleWallpaperSync)
  screen.on('display-metrics-changed', scheduleWallpaperSync)

  startFullscreenWatch()
  unsubscribeFullscreen = onFullscreenChange((state) => {
    if (!wallpaperWin || wallpaperWin.isDestroyed()) return
    // Always pause when the workstation is locked.
    if (state.isLocked) {
      sendToWallpaper('wallpaper:pause', { reason: 'locked' })
      return
    }
    // On multi-monitor setups, a fullscreen app on one display still leaves the
    // other monitor's desktop visible — only pause for fullscreen on single-display setups.
    const displays = screen.getAllDisplays()
    const shouldPauseForFullscreen = state.isFullscreen && displays.length <= 1
    sendToWallpaper(shouldPauseForFullscreen ? 'wallpaper:pause' : 'wallpaper:resume', {
      reason: 'fullscreen',
    })
  })
}

export function stopWallpaper() {
  if (syncDebounceTimer) {
    clearTimeout(syncDebounceTimer)
    syncDebounceTimer = null
  }

  if (!enabled) {
    stopMediaServer()
    return
  }
  enabled = false
  isAttached = false
  lastDipBounds = null
  lastPhysicalBounds = null
  runtimeStatus = 'idle'
  runtimeAttachMode = null
  runtimeAttachError = null
  runtimeMediaError = null

  screen.removeListener('display-added', scheduleWallpaperSync)
  screen.removeListener('display-removed', scheduleWallpaperSync)
  screen.removeListener('display-metrics-changed', scheduleWallpaperSync)

  unsubscribeFullscreen?.()
  unsubscribeFullscreen = null
  // Re-evaluate shared fullscreen watcher instead of killing it so Dynamic Island keeps working.
  checkAndApplyFullscreenState()

  if (wallpaperWin && !wallpaperWin.isDestroyed()) {
    wallpaperWin.destroy()
  }
  wallpaperWin = null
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

/** Pushes a config patch to the wallpaper engine and persists it independently. */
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

/** Called once at app startup: resumes the wallpaper independently if left on. */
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
