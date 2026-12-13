import type {
  MonitorWallpaperConfig,
  PersistedDisplayInfo,
  PersistedRect,
  WallpaperPlaybackMode,
  WallpaperPositionMode,
  WallpaperRenderStyle,
  WallpaperScaleMode,
  WallpaperStoreState,
} from '../store'

export type Rect = PersistedRect

export interface ElectronDisplayLike {
  id: number | string
  label?: string
  bounds: Rect
  workArea?: Rect
  scaleFactor: number
  rotation?: number
  internal?: boolean
}

export interface DisplayDescriptor {
  id: string
  stableKey: string
  index: number
  label: string
  resolutionLabel: string
  dipBounds: Rect
  physicalBounds: Rect
  scaleFactor: number
  rotation: number
  aspectRatio: number
  isPrimary: boolean
  internal: boolean
}

export const DEFAULT_MONITOR_CONFIG: MonitorWallpaperConfig = {
  sourceType: 'none',
  filePath: null,
  sceneId: null,
  renderStyle: 'native',
  isPlaying: true,
  loop: true,
  muted: true,
  volume: 0.5,
  playbackRate: 1,
  scaleMode: 'cover',
  position: 'center',
  asciiConfig: null,
  restartNonce: 0,
}

export function createDefaultMonitorConfig(
  overrides?: Partial<MonitorWallpaperConfig>,
): MonitorWallpaperConfig {
  return {
    ...DEFAULT_MONITOR_CONFIG,
    ...overrides,
    volume: clampNumber(overrides?.volume ?? DEFAULT_MONITOR_CONFIG.volume, 0, 1),
    playbackRate: clampNumber(overrides?.playbackRate ?? DEFAULT_MONITOR_CONFIG.playbackRate, 0.25, 2),
  }
}

export function createDefaultWallpaperStoreState(): WallpaperStoreState {
  return {
    enabled: false,
    mode: 'independent',
    shared: createDefaultMonitorConfig(),
    monitors: {},
    lastKnownDisplays: [],
    dynamicElementEnabled: false,
    latitude: null,
    longitude: null,
  }
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.max(min, Math.min(max, value))
}

function sanitizeScaleMode(raw: unknown): WallpaperScaleMode {
  return raw === 'contain' || raw === 'fill' || raw === 'cover' ? raw : 'cover'
}

function sanitizePositionMode(raw: unknown): WallpaperPositionMode {
  return raw === 'top' || raw === 'bottom' || raw === 'left' || raw === 'right' || raw === 'center'
    ? raw
    : 'center'
}

function sanitizeRenderStyle(raw: unknown): WallpaperRenderStyle {
  return raw === 'ascii' ? 'ascii' : 'native'
}

export function sanitizeMonitorConfig(
  raw: Partial<MonitorWallpaperConfig> | null | undefined,
  fallback: MonitorWallpaperConfig = DEFAULT_MONITOR_CONFIG,
): MonitorWallpaperConfig {
  if (!raw || typeof raw !== 'object') return { ...fallback }

  const sourceType =
    raw.sourceType === 'video' ||
    raw.sourceType === 'image' ||
    raw.sourceType === 'scene' ||
    raw.sourceType === 'none'
      ? raw.sourceType
      : fallback.sourceType

  const filePath =
    sourceType === 'video' || sourceType === 'image'
      ? typeof raw.filePath === 'string' && raw.filePath.trim()
        ? raw.filePath
        : fallback.filePath
      : null

  const sceneId =
    sourceType === 'scene'
      ? typeof raw.sceneId === 'string' && raw.sceneId.trim()
        ? raw.sceneId
        : fallback.sceneId ?? 'sakura-dusk'
      : null

  return {
    sourceType: (sourceType === 'video' || sourceType === 'image') && !filePath ? 'none' : sourceType,
    filePath,
    sceneId,
    renderStyle: sanitizeRenderStyle(raw.renderStyle ?? fallback.renderStyle),
    isPlaying: typeof raw.isPlaying === 'boolean' ? raw.isPlaying : fallback.isPlaying,
    loop: typeof raw.loop === 'boolean' ? raw.loop : fallback.loop,
    muted: typeof raw.muted === 'boolean' ? raw.muted : fallback.muted,
    volume: clampNumber(typeof raw.volume === 'number' ? raw.volume : fallback.volume, 0, 1),
    playbackRate: clampNumber(
      typeof raw.playbackRate === 'number' ? raw.playbackRate : fallback.playbackRate,
      0.25,
      2,
    ),
    scaleMode: sanitizeScaleMode(raw.scaleMode ?? fallback.scaleMode),
    position: sanitizePositionMode(raw.position ?? fallback.position),
    duplicateScaleMode:
      raw.duplicateScaleMode === null
        ? null
        : raw.duplicateScaleMode !== undefined
          ? sanitizeScaleMode(raw.duplicateScaleMode)
          : fallback.duplicateScaleMode ?? null,
    duplicatePosition:
      raw.duplicatePosition === null
        ? null
        : raw.duplicatePosition !== undefined
          ? sanitizePositionMode(raw.duplicatePosition)
          : fallback.duplicatePosition ?? null,
    asciiConfig:
      raw.asciiConfig !== undefined
        ? raw.asciiConfig && typeof raw.asciiConfig === 'object'
          ? { ...raw.asciiConfig }
          : null
        : fallback.asciiConfig ?? null,
    restartNonce:
      typeof raw.restartNonce === 'number' && Number.isFinite(raw.restartNonce)
        ? raw.restartNonce
        : fallback.restartNonce ?? 0,
  }
}

/**
 * Migrates older single-wallpaper store records into the multi-monitor schema
 * without losing any user settings or selected media file.
 */
export function normalizeWallpaperStoreState(
  raw: Partial<WallpaperStoreState> | null | undefined,
  primaryDisplayId?: string,
): WallpaperStoreState {
  const base = createDefaultWallpaperStoreState()
  if (!raw || typeof raw !== 'object') return base

  const mode: WallpaperPlaybackMode = raw.mode === 'duplicate' ? 'duplicate' : 'independent'

  // Migrate legacy single-source fields if present and no modern shared/monitors exist.
  let migratedLegacy: MonitorWallpaperConfig | null = null
  const legacySource = (raw.config as { activeSource?: { type?: string; id?: string } } | null | undefined)
    ?.activeSource
  if (raw.activeFilePath && typeof raw.activeFilePath === 'string') {
    const isVideo = /\.(mp4|m4v|webm|mkv|mov)$/i.test(raw.activeFilePath)
    migratedLegacy = createDefaultMonitorConfig({
      sourceType: isVideo ? 'video' : 'image',
      filePath: raw.activeFilePath,
      renderStyle: 'native',
      isPlaying: (raw.config as { isPlaying?: boolean } | null | undefined)?.isPlaying !== false,
      loop: (raw.config as { videoLoop?: boolean } | null | undefined)?.videoLoop !== false,
      muted: (raw.config as { videoMuted?: boolean } | null | undefined)?.videoMuted !== false,
      playbackRate:
        typeof (raw.config as { videoPlaybackRate?: number } | null | undefined)?.videoPlaybackRate === 'number'
          ? (raw.config as { videoPlaybackRate?: number }).videoPlaybackRate
          : 1,
      asciiConfig: raw.config ?? null,
    })
  } else if (legacySource?.type === 'scene' && typeof legacySource.id === 'string') {
    migratedLegacy = createDefaultMonitorConfig({
      sourceType: 'scene',
      sceneId: legacySource.id,
      renderStyle: 'ascii',
      asciiConfig: raw.config ?? null,
    })
  }

  const shared = raw.shared
    ? sanitizeMonitorConfig(raw.shared)
    : migratedLegacy
      ? { ...migratedLegacy }
      : createDefaultMonitorConfig()

  const monitors: Record<string, MonitorWallpaperConfig> = {}
  if (raw.monitors && typeof raw.monitors === 'object') {
    for (const [id, cfg] of Object.entries(raw.monitors)) {
      if (id) monitors[id] = sanitizeMonitorConfig(cfg)
    }
  } else if (migratedLegacy && primaryDisplayId) {
    monitors[primaryDisplayId] = { ...migratedLegacy }
  }

  const lastKnownDisplays = Array.isArray(raw.lastKnownDisplays) ? raw.lastKnownDisplays : []

  return {
    enabled: Boolean(raw.enabled),
    mode,
    shared,
    monitors,
    lastKnownDisplays,
    dynamicElementEnabled: Boolean(raw.dynamicElementEnabled),
    latitude: typeof raw.latitude === 'number' && Number.isFinite(raw.latitude) ? raw.latitude : null,
    longitude: typeof raw.longitude === 'number' && Number.isFinite(raw.longitude) ? raw.longitude : null,
  }
}

export function buildStableDisplayKey(display: ElectronDisplayLike, physicalBounds: Rect): string {
  const cleanLabel = (display.label ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  const nativeLong = Math.max(physicalBounds.width, physicalBounds.height)
  const nativeShort = Math.min(physicalBounds.width, physicalBounds.height)
  const kind = display.internal ? 'internal' : 'external'
  return `${cleanLabel || 'display'}|${kind}|${nativeLong}x${nativeShort}`
}

export function computeDisplayDescriptors(
  displays: readonly ElectronDisplayLike[],
  primaryDisplayId: number | string | null,
  dipToPhysical?: (display: ElectronDisplayLike) => Rect,
): DisplayDescriptor[] {
  return displays.map((display, index) => {
    const id = String(display.id)
    const dipBounds: Rect = {
      x: Math.round(display.bounds.x),
      y: Math.round(display.bounds.y),
      width: Math.max(1, Math.round(display.bounds.width)),
      height: Math.max(1, Math.round(display.bounds.height)),
    }

    const scaleFactor =
      typeof display.scaleFactor === 'number' && display.scaleFactor > 0 ? display.scaleFactor : 1

    const rawPhysical = dipToPhysical
      ? dipToPhysical(display)
      : {
          x: Math.round(dipBounds.x * scaleFactor),
          y: Math.round(dipBounds.y * scaleFactor),
          width: Math.round(dipBounds.width * scaleFactor),
          height: Math.round(dipBounds.height * scaleFactor),
        }

    const physicalBounds: Rect = {
      x: Math.round(rawPhysical.x),
      y: Math.round(rawPhysical.y),
      width: Math.max(1, Math.round(rawPhysical.width)),
      height: Math.max(1, Math.round(rawPhysical.height)),
    }

    const isPrimary = primaryDisplayId !== null ? id === String(primaryDisplayId) : index === 0
    const baseName = display.label?.trim() || `Display ${index + 1}`
    const scalePct = Math.round(scaleFactor * 100)
    const resolutionLabel =
      scalePct !== 100
        ? `${physicalBounds.width}×${physicalBounds.height} (${scalePct}%)`
        : `${physicalBounds.width}×${physicalBounds.height}`

    return {
      id,
      stableKey: buildStableDisplayKey(display, physicalBounds),
      index,
      label: baseName,
      resolutionLabel,
      dipBounds,
      physicalBounds,
      scaleFactor,
      rotation: typeof display.rotation === 'number' ? display.rotation : 0,
      aspectRatio: Number((physicalBounds.width / Math.max(1, physicalBounds.height)).toFixed(3)),
      isPrimary,
      internal: Boolean(display.internal),
    }
  })
}

export function toPersistedDisplayInfo(descriptor: DisplayDescriptor): PersistedDisplayInfo {
  return {
    id: descriptor.id,
    stableKey: descriptor.stableKey,
    label: descriptor.label,
    bounds: { ...descriptor.dipBounds },
    physicalBounds: { ...descriptor.physicalBounds },
    scaleFactor: descriptor.scaleFactor,
    rotation: descriptor.rotation,
    isPrimary: descriptor.isPrimary,
  }
}

/**
 * Reconciles reconnected displays whose OS numeric id changed by matching
 * against `lastKnownDisplays` via `stableKey`. Never deletes offline entries.
 */
export function reconcileDisplayAssignments(
  state: WallpaperStoreState,
  connected: readonly DisplayDescriptor[],
): { state: WallpaperStoreState; changed: boolean } {
  const connectedIds = new Set(connected.map((d) => d.id))
  const nextMonitors = { ...state.monitors }
  let changed = false

  for (const display of connected) {
    if (nextMonitors[display.id]) continue

    // Look for a previously saved disconnected monitor with the exact same hardware stableKey.
    const previous = state.lastKnownDisplays.find(
      (known) =>
        known.id !== display.id &&
        known.stableKey === display.stableKey &&
        !connectedIds.has(known.id) &&
        Boolean(nextMonitors[known.id]),
    )
    if (previous) {
      nextMonitors[display.id] = { ...nextMonitors[previous.id] }
      changed = true
    }
  }

  // Merge connected displays into lastKnownDisplays while retaining offline displays.
  const knownById = new Map<string, PersistedDisplayInfo>()
  for (const known of state.lastKnownDisplays) {
    knownById.set(known.id, known)
  }
  for (const display of connected) {
    knownById.set(display.id, toPersistedDisplayInfo(display))
  }
  const nextLastKnown = Array.from(knownById.values())

  if (
    !changed &&
    nextLastKnown.length === state.lastKnownDisplays.length &&
    JSON.stringify(nextLastKnown) === JSON.stringify(state.lastKnownDisplays)
  ) {
    return { state, changed: false }
  }

  return {
    state: {
      ...state,
      monitors: nextMonitors,
      lastKnownDisplays: nextLastKnown,
    },
    changed: true,
  }
}

/**
 * Resolves the effective playback configuration for a specific display under
 * either Independent Mode or Duplicate Mode.
 *
 * In Duplicate Mode, media source and global playback settings come from `shared`,
 * while per-monitor overrides (scaleMode/position/muted/volume/isPlaying) can still
 * be honored if explicitly customized on that display, or inherited cleanly from `shared`.
 */
export function resolveEffectiveMonitorConfig(
  state: WallpaperStoreState,
  displayId: string,
): MonitorWallpaperConfig {
  const monitorEntry = state.monitors[displayId]

  if (state.mode === 'duplicate') {
    const shared = sanitizeMonitorConfig(state.shared)
    if (!monitorEntry) return shared
    return {
      ...shared,
      scaleMode: monitorEntry.duplicateScaleMode ?? shared.scaleMode,
      position: monitorEntry.duplicatePosition ?? shared.position,
      restartNonce: Math.max(shared.restartNonce ?? 0, monitorEntry.restartNonce ?? 0),
    }
  }

  return monitorEntry ? sanitizeMonitorConfig(monitorEntry) : createDefaultMonitorConfig()
}

export function rectsEqual(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

/** Checks whether a Win32 monitor rect [left, top, right, bottom] overlaps a display's bounds. */
export function monitorRectOverlapsDisplay(
  monitorRect: readonly [number, number, number, number],
  display: DisplayDescriptor,
): boolean {
  const [l, t, r, b] = monitorRect
  const phys = display.physicalBounds
  const dip = display.dipBounds
  const overlapsPhys =
    l < phys.x + phys.width && r > phys.x && t < phys.y + phys.height && b > phys.y
  const overlapsDip =
    l < dip.x + dip.width && r > dip.x && t < dip.y + dip.height && b > dip.y
  return overlapsPhys || overlapsDip
}
