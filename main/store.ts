/**
 * The app's persisted state: one JSON file in userData.
 *
 * Only the reading and writing lives here. Features that happen to persist
 * something import `readStore`/`writeStore` rather than adding themselves to
 * this file.
 */
import { app } from 'electron'
import { randomUUID } from 'crypto'
import fs from 'fs'
import path from 'path'

export type WallpaperPlaybackMode = 'independent' | 'duplicate'
export type WallpaperScaleMode = 'cover' | 'contain' | 'fill'
export type WallpaperPositionMode = 'center' | 'top' | 'bottom' | 'left' | 'right'
export type WallpaperRenderStyle = 'native' | 'ascii'

export interface PersistedRect {
  x: number
  y: number
  width: number
  height: number
}

export interface PersistedDisplayInfo {
  id: string
  stableKey: string
  label: string
  bounds: PersistedRect
  physicalBounds: PersistedRect
  scaleFactor: number
  rotation: number
  isPrimary: boolean
}

export interface MonitorWallpaperConfig {
  /** 'none' shows an empty idle state until media or a scene is assigned. */
  sourceType: 'none' | 'video' | 'image' | 'scene'
  /** Absolute file path for video/image sources. */
  filePath: string | null
  /** Built-in ASCII scene id when sourceType === 'scene'. */
  sceneId: string | null
  /** 'native' uses GPU-accelerated <video>/<img>; 'ascii' renders via AsciiRenderer. */
  renderStyle: WallpaperRenderStyle
  isPlaying: boolean
  loop: boolean
  muted: boolean
  /** Audio volume 0..1 when unmuted. */
  volume: number
  playbackRate: number
  scaleMode: WallpaperScaleMode
  position: WallpaperPositionMode
  /** Optional per-display framing overrides used only while in Duplicate mode. */
  duplicateScaleMode?: WallpaperScaleMode | null
  duplicatePosition?: WallpaperPositionMode | null
  /** Optional ASCII renderer overrides when using built-in scenes or ASCII filter. */
  asciiConfig?: Record<string, unknown> | null
  /** Monotonically incremented on explicit Restart actions so renderer seeks to 0. */
  restartNonce?: number
}

/** Persisted multi-monitor live-wallpaper state stored in desknotch-store.json. */
export interface WallpaperStoreState {
  enabled: boolean
  mode: WallpaperPlaybackMode
  /** Shared source & settings used when mode === 'duplicate'. */
  shared: MonitorWallpaperConfig
  /** Per-monitor assignments keyed by stable display id (retained when disconnected). */
  monitors: Record<string, MonitorWallpaperConfig>
  /** Last known display topology so offline monitor assignments remain recognizable. */
  lastKnownDisplays: PersistedDisplayInfo[]
  dynamicElementEnabled: boolean
  latitude: number | null
  longitude: number | null
  /** Legacy fields kept optional for seamless migration from earlier releases. */
  config?: Record<string, unknown> | null
  activeFilePath?: string | null
}

export interface StoreShape {
  todos: unknown[]
  settings: Record<string, unknown>
  /** The user's chosen photo, held as a data URL so the renderer can show it
   *  without filesystem access and it survives the original file moving. */
  photo: string | null
  /** File paths pinned to the shelf (dropped or saved captures). */
  shelf: string[]
  /** File paths the user has explicitly pinned in the desk. */
  pins: string[]
  /** Completed focus-timer sessions, kept for up to 90 days. */
  focusLog: unknown[]
  /** Reminders set from the companion: { id, at, message }. */
  reminders: unknown[]
  /** Whether the user let deskNotch read Claude Code's and Codex's logins to
   *  fetch plan limits (ipc/limits.ts). null: not asked yet. */
  aiConsent: boolean | null
  /** Live-wallpaper (ASCII/video desktop background) settings; null until the
   *  user turns the feature on for the first time. */
  wallpaper: WallpaperStoreState | null
}

const defaults: StoreShape = {
  todos: [],
  settings: {},
  photo: null,
  shelf: [],
  pins: [],
  focusLog: [],
  reminders: [],
  aiConsent: null,
  wallpaper: null,
}

/** A first launch starts with a short list that shows what the card does, instead of an empty one. */
const welcomeTasks = () =>
  ['Tap this circle to tick it off', 'Add your own with +', 'Drop a file on the notch to park it'].map((label) => ({
    id: randomUUID(),
    label,
    done: false,
  }))

let cache: StoreShape | null = null

const file = () => path.join(app.getPath('userData'), 'desknotch-store.json')

export const readStore = (): StoreShape => {
  if (cache) return cache

  let loaded: StoreShape
  try {
    loaded = { ...defaults, ...JSON.parse(fs.readFileSync(file(), 'utf8')) }
  } catch (error) {
    // Missing or corrupt: start clean rather than failing to launch. Only a
    // missing file is a first launch; a corrupt one has no business re-seeding.
    loaded = { ...defaults, ...((error as NodeJS.ErrnoException).code === 'ENOENT' ? { todos: welcomeTasks() } : {}) }
  }

  cache = loaded
  return loaded
}

/** Writes are synchronous — the file is tiny, and losing a task to a
 *  half-finished write is worse than the few milliseconds. */
export const writeStore = (data: StoreShape) => {
  cache = data
  try {
    fs.writeFileSync(file(), JSON.stringify(data, null, 2), 'utf8')
  } catch (error) {
    console.error('[store] write failed:', error)
  }
}
