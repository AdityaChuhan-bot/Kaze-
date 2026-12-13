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
import { pruneMediaFiles, registerMediaFile, stopMediaServer } from './mediaServer'
import {
  computeDisplayDescriptors,
  createDefaultMonitorConfig,
  monitorRectOverlapsDisplay,
  normalizeWallpaperStoreState,
  reconcileDisplayAssignments,
  rectsEqual,
  resolveEffectiveMonitorConfig,
  sanitizeMonitorConfig,
  type DisplayDescriptor,
  type Rect,
} from './displayRegistry'
import { checkAndApplyFullscreenState, onFullscreenChange, startFullscreenWatch } from '../fullscreen'
import { notchWindows } from '../display'
import {
  readStore,
  writeStore,
  type MonitorWallpaperConfig,
  type WallpaperPlaybackMode,
  type WallpaperStoreState,
} from '../store'

const isProd = process.env.NODE_ENV === 'production'

export type WallpaperRuntimeStatus = 'idle' | 'starting' | 'active' | 'degraded' | 'error'
export type MonitorControlAction = 'play' | 'pause' | 'toggle' | 'restart' | 'clear'
export type AllMonitorControlAction = 'play' | 'pause' | 'restart'

export interface ResolvedDisplayWallpaperState {
  display: DisplayDescriptor
  /** Persisted independent config for this display (retained even in Duplicate mode). */
  assignedConfig: MonitorWallpaperConfig
  /** Effective config currently rendered on this display (takes mode into account). */
  effectiveConfig: MonitorWallpaperConfig
  mediaUrl: string | null
  status: WallpaperRuntimeStatus
  attachMode: 'raised-ok' | 'classic-ok' | null
  error: string | null
  pausedByFullscreen: boolean
  syncEpoch: number
}

export interface WallpaperSystemState {
  enabled: boolean
  mode: WallpaperPlaybackMode
  shared: MonitorWallpaperConfig
  sharedMediaUrl: string | null
  sharedMediaError: string | null
  displays: ResolvedDisplayWallpaperState[]
  /** Persisted assignments for displays that are currently disconnected. */
  offlineMonitors: Array<{
    id: string
    label: string
    resolutionLabel: string
    config: MonitorWallpaperConfig
  }>
  dynamicElementEnabled: boolean
  latitude: number | null
  longitude: number | null
  status: WallpaperRuntimeStatus
  error: string | null
  syncEpoch: number
}

export interface DisplayWallpaperPayload {
  displayId: string
  enabled: boolean
  mode: WallpaperPlaybackMode
  config: MonitorWallpaperConfig
  mediaUrl: string | null
  mediaError: string | null
  paused: boolean
  syncEpoch: number
  dynamicElementEnabled: boolean
  latitude: number | null
  longitude: number | null
  display: DisplayDescriptor | null
}

interface MonitorWindowEntry {
  displayId: string
  descriptor: DisplayDescriptor
  win: BrowserWindow
  isAttached: boolean
  attachMode: 'raised-ok' | 'classic-ok' | null
  attachError: string | null
  mediaError: string | null
  status: WallpaperRuntimeStatus
  pausedByFullscreen: boolean
  lastDipBounds: Rect
  lastPhysicalBounds: Rect
}

/**
 * Per-monitor independent wallpaper window manager.
 *
 * Maintains strictly ONE BrowserWindow per connected physical display, each with
 * its own renderer process/tree and independent <video>/<img>/<canvas> lifecycle.
 * Completely independent from Dynamic Island (`notchWindows`).
 */
const monitorWindows = new Map<string, MonitorWindowEntry>()
const resolvedMediaCache = new Map<string, { url: string | null; error: string | null }>()

let enabled = false
let syncDebounceTimer: ReturnType<typeof setTimeout> | null = null
let pendingDesktopOp: Promise<void> = Promise.resolve()
let unsubscribeFullscreen: (() => void) | null = null
let duplicateSyncEpoch = Date.now()
let screenListenersBound = false

function resolvePreloadPath(): string {
  const direct = path.join(import.meta.dirname, 'preload.js')
  if (fs.existsSync(direct)) return direct
  return path.join(import.meta.dirname, '..', 'preload.js')
}

function getConnectedDescriptors(): DisplayDescriptor[] {
  const all = screen.getAllDisplays()
  const primary = screen.getPrimaryDisplay()
  return computeDisplayDescriptors(all, primary?.id ?? null, (display) =>
    screen.dipToScreenRect(null, display.bounds),
  )
}

function getPersistedState(descriptors?: DisplayDescriptor[]): WallpaperStoreState {
  const store = readStore()
  const primaryId = descriptors?.find((d) => d.isPrimary)?.id ?? descriptors?.[0]?.id
  return normalizeWallpaperStoreState(store.wallpaper, primaryId)
}

function persistState(next: WallpaperStoreState) {
  const store = readStore()
  writeStore({ ...store, wallpaper: next })
}

function enqueueDesktopOp(task: () => Promise<void>) {
  pendingDesktopOp = pendingDesktopOp.then(task).catch((error) => {
    console.error('[wallpaper] desktop sync operation failed:', error)
  })
}

function logAttachOutcome(display: DisplayDescriptor, op: 'attach' | 'reposition', outcome: AttachOutcome) {
  console.info(`[wallpaper] display ${display.id} (${display.label}) ${op}:`, {
    dipBounds: display.dipBounds,
    physicalBounds: display.physicalBounds,
    scaleFactor: display.scaleFactor,
    rotation: display.rotation,
    status: outcome.status,
    success: isAttachSuccess(outcome.status),
    parentHwnd: outcome.parentHwnd ?? null,
    parentRect: outcome.parentRect ?? null,
    requestedPhysical: outcome.requestedPhysical ?? null,
    clientOffset: outcome.clientOffset ?? null,
    actualRect: outcome.actualRect ?? null,
    detail: outcome.detail ?? null,
  })
}

async function resolveAllReferencedMedia(state: WallpaperStoreState, descriptors: DisplayDescriptor[]) {
  const paths = new Set<string>()

  if (state.shared.filePath && (state.shared.sourceType === 'video' || state.shared.sourceType === 'image')) {
    paths.add(state.shared.filePath)
  }

  for (const descriptor of descriptors) {
    const assigned = state.monitors[descriptor.id]
    if (assigned?.filePath && (assigned.sourceType === 'video' || assigned.sourceType === 'image')) {
      paths.add(assigned.filePath)
    }
    const effective = resolveEffectiveMonitorConfig(state, descriptor.id)
    if (effective.filePath && (effective.sourceType === 'video' || effective.sourceType === 'image')) {
      paths.add(effective.filePath)
    }
  }

  pruneMediaFiles(paths)

  // Drop stale cache entries no longer referenced.
  for (const cachedPath of Array.from(resolvedMediaCache.keys())) {
    if (!paths.has(cachedPath)) {
      resolvedMediaCache.delete(cachedPath)
    }
  }

  await Promise.all(
    Array.from(paths).map(async (filePath) => {
      const result = await registerMediaFile(filePath)
      resolvedMediaCache.set(filePath, result)
    }),
  )
}

function lookupMedia(config: MonitorWallpaperConfig): { url: string | null; error: string | null } {
  if (!config.filePath || (config.sourceType !== 'video' && config.sourceType !== 'image')) {
    return { url: null, error: null }
  }
  return resolvedMediaCache.get(config.filePath) ?? { url: null, error: null }
}

function buildDisplayPayload(
  state: WallpaperStoreState,
  descriptor: DisplayDescriptor | null,
  displayId: string,
): DisplayWallpaperPayload {
  const effective = resolveEffectiveMonitorConfig(state, displayId)
  const media = lookupMedia(effective)
  const entry = monitorWindows.get(displayId)
  return {
    displayId,
    enabled: state.enabled,
    mode: state.mode,
    config: effective,
    mediaUrl: media.url,
    mediaError: media.error,
    paused: Boolean(entry?.pausedByFullscreen),
    syncEpoch: duplicateSyncEpoch,
    dynamicElementEnabled: state.dynamicElementEnabled,
    latitude: state.latitude,
    longitude: state.longitude,
    display: descriptor,
  }
}

export function getDisplayWallpaperPayload(displayId: string): DisplayWallpaperPayload {
  const descriptors = getConnectedDescriptors()
  const state = getPersistedState(descriptors)
  const descriptor = descriptors.find((d) => d.id === displayId) ?? null
  return buildDisplayPayload(state, descriptor, displayId)
}

export function getWallpaperState(): WallpaperSystemState {
  const descriptors = getConnectedDescriptors()
  const state = getPersistedState(descriptors)
  const connectedIds = new Set(descriptors.map((d) => d.id))
  const sharedMedia = lookupMedia(state.shared)

  const displays: ResolvedDisplayWallpaperState[] = descriptors.map((descriptor) => {
    const assigned = state.monitors[descriptor.id]
      ? sanitizeMonitorConfig(state.monitors[descriptor.id])
      : createDefaultMonitorConfig()
    const effective = resolveEffectiveMonitorConfig(state, descriptor.id)
    const media = lookupMedia(effective)
    const entry = monitorWindows.get(descriptor.id)

    let status: WallpaperRuntimeStatus = 'idle'
    let error: string | null = null

    if (state.enabled) {
      if (media.error) {
        status = 'error'
        error = media.error
      } else if (entry?.mediaError) {
        status = 'error'
        error = entry.mediaError
      } else if (entry?.attachError) {
        status = entry.status === 'error' ? 'error' : 'degraded'
        error = entry.attachError
      } else if (entry) {
        status = entry.status
      } else {
        status = 'starting'
      }
    }

    return {
      display: descriptor,
      assignedConfig: assigned,
      effectiveConfig: effective,
      mediaUrl: media.url,
      status,
      attachMode: entry?.attachMode ?? null,
      error,
      pausedByFullscreen: Boolean(entry?.pausedByFullscreen),
      syncEpoch: duplicateSyncEpoch,
    }
  })

  const offlineMonitors = Object.entries(state.monitors)
    .filter(([id]) => !connectedIds.has(id))
    .map(([id, cfg]) => {
      const known = state.lastKnownDisplays.find((d) => d.id === id)
      const scalePct = known ? Math.round(known.scaleFactor * 100) : 100
      const resLabel = known
        ? scalePct !== 100
          ? `${known.physicalBounds.width}×${known.physicalBounds.height} (${scalePct}%)`
          : `${known.physicalBounds.width}×${known.physicalBounds.height}`
        : 'Offline'
      return {
        id,
        label: known?.label ?? `Monitor ${id}`,
        resolutionLabel: resLabel,
        config: sanitizeMonitorConfig(cfg),
      }
    })

  // Aggregate status for compact UI badges.
  let overallStatus: WallpaperRuntimeStatus = 'idle'
  let overallError: string | null = null
  if (state.enabled) {
    const errored = displays.find((d) => d.status === 'error')
    const degraded = displays.find((d) => d.status === 'degraded')
    const starting = displays.find((d) => d.status === 'starting')
    if (errored) {
      overallStatus = 'error'
      overallError = errored.error
    } else if (degraded) {
      overallStatus = 'degraded'
      overallError = degraded.error
    } else if (starting) {
      overallStatus = 'starting'
    } else {
      overallStatus = 'active'
    }
  }

  return {
    enabled: state.enabled,
    mode: state.mode,
    shared: state.shared,
    sharedMediaUrl: sharedMedia.url,
    sharedMediaError: sharedMedia.error,
    displays,
    offlineMonitors,
    dynamicElementEnabled: state.dynamicElementEnabled,
    latitude: state.latitude,
    longitude: state.longitude,
    status: overallStatus,
    error: overallError,
    syncEpoch: duplicateSyncEpoch,
  }
}

function sendDisplayUpdate(displayId: string, state: WallpaperStoreState, descriptor: DisplayDescriptor) {
  const entry = monitorWindows.get(displayId)
  if (!entry || entry.win.isDestroyed()) return
  const payload = buildDisplayPayload(state, descriptor, displayId)
  entry.win.webContents.send('wallpaper:displayState', payload)
}

function broadcastState(targetDisplayIds?: string[]) {
  const descriptors = getConnectedDescriptors()
  const state = getPersistedState(descriptors)
  const targetSet = targetDisplayIds ? new Set(targetDisplayIds) : null

  for (const descriptor of descriptors) {
    if (targetSet && !targetSet.has(descriptor.id)) continue
    sendDisplayUpdate(descriptor.id, state, descriptor)
  }

  const systemState = getWallpaperState()
  for (const [, win] of notchWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('wallpaper:configChanged', systemState)
    }
  }
}

function applyAttachOutcome(
  entry: MonitorWindowEntry,
  op: 'attach' | 'reposition',
  outcome: AttachOutcome,
) {
  logAttachOutcome(entry.descriptor, op, outcome)

  if (entry.win.isDestroyed() || !enabled || monitorWindows.get(entry.displayId) !== entry) return

  if (isAttachSuccess(outcome.status)) {
    entry.isAttached = true
    entry.attachMode = outcome.status
    entry.attachError = null
    entry.status = entry.mediaError ? 'error' : 'active'
    broadcastState([entry.displayId])
    return
  }

  entry.isAttached = false
  entry.attachMode = null
  entry.attachError =
    outcome.detail ?? `Could not attach wallpaper behind desktop icons (${outcome.status})`
  entry.status = 'degraded'
  console.warn(
    `[wallpaper] display ${entry.displayId} desktop ${op} failed (${outcome.status}): ${entry.attachError}`,
  )
  entry.win.setAlwaysOnTop(false)
  broadcastState([entry.displayId])
}

async function attachMonitorWindow(entry: MonitorWindowEntry) {
  if (entry.win.isDestroyed() || !enabled || monitorWindows.get(entry.displayId) !== entry) return
  const outcome = await attachBehindIcons(entry.win, entry.descriptor.physicalBounds)
  applyAttachOutcome(entry, 'attach', outcome)
  if (!entry.win.isDestroyed() && monitorWindows.get(entry.displayId) === entry) {
    entry.lastDipBounds = { ...entry.descriptor.dipBounds }
    entry.lastPhysicalBounds = { ...entry.descriptor.physicalBounds }
    entry.win.webContents.send('wallpaper:displayBoundsChanged', entry.descriptor)
  }
}

async function repositionMonitorWindow(entry: MonitorWindowEntry, nextDescriptor: DisplayDescriptor) {
  if (entry.win.isDestroyed() || !enabled || monitorWindows.get(entry.displayId) !== entry) return

  const dipChanged = !rectsEqual(entry.lastDipBounds, nextDescriptor.dipBounds)
  const physicalChanged = !rectsEqual(entry.lastPhysicalBounds, nextDescriptor.physicalBounds)
  entry.descriptor = nextDescriptor

  if (!dipChanged && !physicalChanged && entry.isAttached) return

  // When already reparented into Win32 Progman/WorkerW, Win32 Reposition is the single source of truth.
  if (!entry.isAttached || process.platform !== 'win32') {
    try {
      entry.win.setBounds(nextDescriptor.dipBounds, false)
    } catch (error) {
      console.warn(`[wallpaper] display ${entry.displayId} setBounds warning:`, error)
    }
  }

  if (entry.isAttached) {
    const repositioned = await repositionAttachedWallpaper(entry.win, nextDescriptor.physicalBounds)
    if (repositioned.status === 'not-attached') {
      console.warn(`[wallpaper] display ${entry.displayId} detached from desktop host; re-attaching once`)
      const reattached = await attachBehindIcons(entry.win, nextDescriptor.physicalBounds)
      applyAttachOutcome(entry, 'attach', reattached)
    } else {
      applyAttachOutcome(entry, 'reposition', repositioned)
    }
  } else {
    const attached = await attachBehindIcons(entry.win, nextDescriptor.physicalBounds)
    applyAttachOutcome(entry, 'attach', attached)
  }

  if (!entry.win.isDestroyed() && monitorWindows.get(entry.displayId) === entry) {
    entry.lastDipBounds = { ...nextDescriptor.dipBounds }
    entry.lastPhysicalBounds = { ...nextDescriptor.physicalBounds }
    entry.win.webContents.send('wallpaper:displayBoundsChanged', nextDescriptor)
  }
}

function createMonitorWallpaperWindow(descriptor: DisplayDescriptor): MonitorWindowEntry {
  const { x, y, width, height } = descriptor.dipBounds

  const win = new BrowserWindow({
    x,
    y,
    width: Math.max(1, width),
    height: Math.max(1, height),
    title: `DeskNotchWallpaper-${descriptor.id}`,
    frame: false,
    // Keep resizable=true so Windows never clamps bounds on high-DPI or portrait displays.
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

  win.setMaximumSize(0, 0)
  // Pass mouse clicks, right-click menus, and desktop icon selection straight through.
  win.setIgnoreMouseEvents(true)

  const entry: MonitorWindowEntry = {
    displayId: descriptor.id,
    descriptor,
    win,
    isAttached: false,
    attachMode: null,
    attachError: null,
    mediaError: null,
    status: 'starting',
    pausedByFullscreen: false,
    lastDipBounds: { ...descriptor.dipBounds },
    lastPhysicalBounds: { ...descriptor.physicalBounds },
  }

  const query = `displayId=${encodeURIComponent(descriptor.id)}`
  const targetUrl = isProd
    ? `app://./wallpaper/?${query}`
    : `http://localhost:${process.argv[2]}/wallpaper?${query}`

  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    if (errorCode === -3) return
    console.error(`[wallpaper] display ${descriptor.id} did-fail-load (${errorCode}) ${validatedURL}: ${errorDescription}`)
    entry.attachError = `Wallpaper view failed to load: ${errorDescription}`
    entry.status = 'error'
    broadcastState([descriptor.id])
  })

  win.webContents.on('render-process-gone', (_event, details) => {
    console.error(`[wallpaper] display ${descriptor.id} renderer crashed:`, details.reason)
    entry.attachError = `Wallpaper renderer stopped (${details.reason})`
    entry.status = 'error'
    entry.isAttached = false
    broadcastState([descriptor.id])
  })

  win.once('ready-to-show', () => {
    if (win.isDestroyed() || !enabled || monitorWindows.get(descriptor.id) !== entry) return
    win.showInactive()
    enqueueDesktopOp(() => attachMonitorWindow(entry))
  })

  win.on('closed', () => {
    if (monitorWindows.get(descriptor.id) === entry) {
      monitorWindows.delete(descriptor.id)
    }
  })

  void win.loadURL(targetUrl).catch((error: unknown) => {
    console.error(`[wallpaper] display ${descriptor.id} loadURL failed:`, error)
    entry.attachError = `Could not load wallpaper page: ${error instanceof Error ? error.message : String(error)}`
    entry.status = 'error'
    broadcastState([descriptor.id])
  })

  return entry
}

async function syncDisplayWindowsNow() {
  const descriptors = getConnectedDescriptors()
  const currentState = getPersistedState(descriptors)
  const reconciled = reconcileDisplayAssignments(currentState, descriptors)
  const state = reconciled.state
  if (reconciled.changed) {
    persistState(state)
  }

  await resolveAllReferencedMedia(state, descriptors)

  if (!enabled) {
    broadcastState()
    return
  }

  const connectedIds = new Set(descriptors.map((d) => d.id))

  // 1. Destroy orphaned windows for disconnected displays (preserving their persisted config!).
  for (const [displayId, entry] of Array.from(monitorWindows.entries())) {
    if (!connectedIds.has(displayId)) {
      console.info(`[wallpaper] display ${displayId} disconnected; closing orphaned wallpaper window`)
      monitorWindows.delete(displayId)
      if (!entry.win.isDestroyed()) {
        entry.win.destroy()
      }
    }
  }

  // 2. Create windows for new displays and reposition existing ones whose bounds/DPI changed.
  for (const descriptor of descriptors) {
    const existing = monitorWindows.get(descriptor.id)
    if (!existing || existing.win.isDestroyed()) {
      console.info(`[wallpaper] creating independent wallpaper window for display ${descriptor.id} (${descriptor.label})`, {
        dipBounds: descriptor.dipBounds,
        physicalBounds: descriptor.physicalBounds,
        scaleFactor: descriptor.scaleFactor,
        rotation: descriptor.rotation,
      })
      const created = createMonitorWallpaperWindow(descriptor)
      monitorWindows.set(descriptor.id, created)
    } else {
      enqueueDesktopOp(() => repositionMonitorWindow(existing, descriptor))
    }
  }

  broadcastState()
}

function scheduleDisplaySync() {
  if (syncDebounceTimer) clearTimeout(syncDebounceTimer)
  syncDebounceTimer = setTimeout(() => {
    syncDebounceTimer = null
    void syncDisplayWindowsNow()
  }, 180)
}

function bindScreenListenersOnce() {
  if (screenListenersBound) return
  screenListenersBound = true
  screen.on('display-added', scheduleDisplaySync)
  screen.on('display-removed', scheduleDisplaySync)
  screen.on('display-metrics-changed', scheduleDisplaySync)
}

export function startWallpaper() {
  if (enabled) return
  enabled = true
  duplicateSyncEpoch = Date.now()
  bindScreenListenersOnce()

  void syncDisplayWindowsNow()

  startFullscreenWatch()
  unsubscribeFullscreen = onFullscreenChange((fsState) => {
    const descriptors = getConnectedDescriptors()
    const persisted = getPersistedState(descriptors)

    for (const [displayId, entry] of monitorWindows.entries()) {
      if (entry.win.isDestroyed()) continue

      const shouldPause =
        fsState.isLocked ||
        (fsState.isFullscreen && monitorRectOverlapsDisplay(fsState.monitor, entry.descriptor))

      if (entry.pausedByFullscreen !== shouldPause) {
        entry.pausedByFullscreen = shouldPause
        const descriptor = descriptors.find((d) => d.id === displayId) ?? entry.descriptor
        sendDisplayUpdate(displayId, persisted, descriptor)
      }
    }
  })
}

export function stopWallpaper() {
  if (syncDebounceTimer) {
    clearTimeout(syncDebounceTimer)
    syncDebounceTimer = null
  }

  if (!enabled) {
    stopMediaServer()
    resolvedMediaCache.clear()
    return
  }

  enabled = false
  unsubscribeFullscreen?.()
  unsubscribeFullscreen = null
  // Re-evaluate shared fullscreen watcher instead of killing it so Dynamic Island keeps working.
  checkAndApplyFullscreenState()

  for (const entry of monitorWindows.values()) {
    if (!entry.win.isDestroyed()) {
      entry.win.destroy()
    }
  }
  monitorWindows.clear()
  stopMediaServer()
  resolvedMediaCache.clear()
  broadcastState()
}

export async function setWallpaperEnabled(nextEnabled: boolean): Promise<WallpaperSystemState> {
  const descriptors = getConnectedDescriptors()
  const current = getPersistedState(descriptors)
  const next: WallpaperStoreState = { ...current, enabled: nextEnabled }
  persistState(next)

  if (nextEnabled) {
    await resolveAllReferencedMedia(next, descriptors)
    if (!enabled) startWallpaper()
    else broadcastState()
  } else {
    stopWallpaper()
  }

  return getWallpaperState()
}

export async function setWallpaperMode(mode: WallpaperPlaybackMode): Promise<WallpaperSystemState> {
  const descriptors = getConnectedDescriptors()
  const current = getPersistedState(descriptors)
  const modeChanged = current.mode !== mode
  const next: WallpaperStoreState = { ...current, mode }

  // When switching to Duplicate mode with no shared media yet, seed shared from primary monitor if it has media.
  if (mode === 'duplicate' && next.shared.sourceType === 'none') {
    const primary = descriptors.find((d) => d.isPrimary) ?? descriptors[0]
    const primaryCfg = primary ? next.monitors[primary.id] : null
    if (primaryCfg && primaryCfg.sourceType !== 'none') {
      next.shared = sanitizeMonitorConfig(primaryCfg)
    }
  }

  if (mode === 'duplicate' && modeChanged) {
    duplicateSyncEpoch = Date.now()
  }

  persistState(next)
  await resolveAllReferencedMedia(next, descriptors)
  if (next.enabled && !enabled) startWallpaper()
  else broadcastState()
  return getWallpaperState()
}

export async function setMonitorWallpaperConfig(
  displayId: string,
  patch: Partial<MonitorWallpaperConfig>,
): Promise<WallpaperSystemState> {
  const descriptors = getConnectedDescriptors()
  const current = getPersistedState(descriptors)
  const existing = current.monitors[displayId] ?? createDefaultMonitorConfig()
  const updated = sanitizeMonitorConfig({ ...existing, ...patch }, existing)

  const entry = monitorWindows.get(displayId)
  if (entry && patch.filePath !== undefined && patch.filePath !== existing.filePath) {
    entry.mediaError = null
  }

  const next: WallpaperStoreState = {
    ...current,
    monitors: {
      ...current.monitors,
      [displayId]: updated,
    },
  }

  persistState(next)
  await resolveAllReferencedMedia(next, descriptors)
  if (next.enabled && !enabled) startWallpaper()
  else broadcastState([displayId])
  return getWallpaperState()
}

export async function setSharedWallpaperConfig(
  patch: Partial<MonitorWallpaperConfig>,
): Promise<WallpaperSystemState> {
  const descriptors = getConnectedDescriptors()
  const current = getPersistedState(descriptors)
  const updated = sanitizeMonitorConfig({ ...current.shared, ...patch }, current.shared)

  if (
    patch.filePath !== undefined &&
    patch.filePath !== current.shared.filePath
  ) {
    duplicateSyncEpoch = Date.now()
    for (const entry of monitorWindows.values()) {
      entry.mediaError = null
    }
  }

  const next: WallpaperStoreState = {
    ...current,
    shared: updated,
  }

  persistState(next)
  await resolveAllReferencedMedia(next, descriptors)
  if (next.enabled && !enabled) startWallpaper()
  else broadcastState()
  return getWallpaperState()
}

export async function controlMonitorWallpaper(
  displayId: string,
  action: MonitorControlAction,
): Promise<WallpaperSystemState> {
  const descriptors = getConnectedDescriptors()
  const current = getPersistedState(descriptors)

  if (current.mode === 'duplicate') {
    const shared = current.shared
    if (action === 'clear') {
      return setSharedWallpaperConfig({ sourceType: 'none', filePath: null, sceneId: null })
    }
    if (action === 'restart') {
      duplicateSyncEpoch = Date.now()
      return setSharedWallpaperConfig({
        isPlaying: true,
        restartNonce: (shared.restartNonce ?? 0) + 1,
      })
    }
    const nextPlaying = action === 'play' ? true : action === 'pause' ? false : !shared.isPlaying
    return setSharedWallpaperConfig({ isPlaying: nextPlaying })
  }

  const existing = current.monitors[displayId] ?? createDefaultMonitorConfig()
  if (action === 'clear') {
    return setMonitorWallpaperConfig(displayId, { sourceType: 'none', filePath: null, sceneId: null })
  }
  if (action === 'restart') {
    return setMonitorWallpaperConfig(displayId, {
      isPlaying: true,
      restartNonce: (existing.restartNonce ?? 0) + 1,
    })
  }
  const nextPlaying = action === 'play' ? true : action === 'pause' ? false : !existing.isPlaying
  return setMonitorWallpaperConfig(displayId, { isPlaying: nextPlaying })
}

export async function controlAllWallpapers(
  action: AllMonitorControlAction,
): Promise<WallpaperSystemState> {
  const descriptors = getConnectedDescriptors()
  const current = getPersistedState(descriptors)

  if (current.mode === 'duplicate') {
    if (action === 'restart') {
      duplicateSyncEpoch = Date.now()
      return setSharedWallpaperConfig({
        isPlaying: true,
        restartNonce: (current.shared.restartNonce ?? 0) + 1,
      })
    }
    return setSharedWallpaperConfig({ isPlaying: action === 'play' })
  }

  const nextMonitors: Record<string, MonitorWallpaperConfig> = { ...current.monitors }
  for (const descriptor of descriptors) {
    const existing = nextMonitors[descriptor.id] ?? createDefaultMonitorConfig()
    if (action === 'restart') {
      nextMonitors[descriptor.id] = {
        ...existing,
        isPlaying: true,
        restartNonce: (existing.restartNonce ?? 0) + 1,
      }
    } else {
      nextMonitors[descriptor.id] = {
        ...existing,
        isPlaying: action === 'play',
      }
    }
  }

  const next: WallpaperStoreState = { ...current, monitors: nextMonitors }
  persistState(next)
  broadcastState()
  return getWallpaperState()
}

/** Backwards-compatible patch handler (supports global tint settings & legacy enabled/config toggles). */
export async function setWallpaperConfig(patch: Record<string, unknown>): Promise<WallpaperSystemState> {
  const descriptors = getConnectedDescriptors()
  const current = getPersistedState(descriptors)

  const next: WallpaperStoreState = {
    ...current,
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
    mode:
      patch.mode === 'duplicate' || patch.mode === 'independent' ? patch.mode : current.mode,
    dynamicElementEnabled:
      typeof patch.dynamicElementEnabled === 'boolean'
        ? patch.dynamicElementEnabled
        : current.dynamicElementEnabled,
    latitude:
      patch.latitude === null || typeof patch.latitude === 'number'
        ? (patch.latitude as number | null)
        : current.latitude,
    longitude:
      patch.longitude === null || typeof patch.longitude === 'number'
        ? (patch.longitude as number | null)
        : current.longitude,
  }

  persistState(next)
  await resolveAllReferencedMedia(next, descriptors)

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

export function reportWallpaperMediaStatus(
  displayId: string | null,
  ok: boolean,
  error?: string | null,
) {
  const targets =
    displayId && monitorWindows.has(displayId)
      ? [monitorWindows.get(displayId)!]
      : Array.from(monitorWindows.values())

  for (const entry of targets) {
    if (ok) {
      entry.mediaError = null
      if (enabled && !entry.attachError && entry.attachMode) {
        entry.status = 'active'
      }
    } else {
      entry.mediaError = error || 'Failed to render selected wallpaper media'
      entry.status = 'error'
    }
  }
  broadcastState(displayId ? [displayId] : undefined)
}

/** Called once at app startup: reconciles displays, resolves media, and restores active wallpapers. */
export async function initWallpaperFromStore() {
  bindScreenListenersOnce()
  const descriptors = getConnectedDescriptors()
  const current = getPersistedState(descriptors)
  const reconciled = reconcileDisplayAssignments(current, descriptors)
  const state = reconciled.state
  if (reconciled.changed) {
    persistState(state)
  }

  await resolveAllReferencedMedia(state, descriptors)

  if (state.enabled) {
    startWallpaper()
  } else {
    broadcastState()
  }
}

export type { AttachResult }
