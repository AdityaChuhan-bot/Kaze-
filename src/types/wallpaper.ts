export type SceneCategory = 'anime' | 'minimal' | 'video';

export type BuiltInSceneId =
  | 'sakura-dusk'
  | 'midnight-express'
  | 'neon-rain'
  | 'karesansui-waves'
  | 'alpine-fog'
  | 'dune-wind';

export type CharsetId = 'classic' | 'minimal' | 'blocks' | 'katakana';

export type PerformancePreset = 'eco' | 'balanced' | 'ultra';

export type ColorFilterId =
  | 'scene'
  | 'original'
  | 'monochrome'
  | 'sakura'
  | 'matrix'
  | 'amber';

export interface SceneMeta {
  id: BuiltInSceneId;
  name: string;
  subtitle: string;
  category: 'anime' | 'minimal';
  accent: string;
  previewGradient: string;
  previewAscii: string[];
  palette: string[]; // 16 entries: index 0 is background color, 1..15 are foreground colors
}

export interface UploadedVideoItem {
  id: string;
  name: string;
  url: string;
  sizeBytes: number;
  duration: number;
  width: number;
  height: number;
  addedAt: number;
}

export interface UploadedImageItem {
  id: string;
  name: string;
  url: string;
  sizeBytes: number;
  addedAt: number;
}

export interface FileShelfItem {
  id: string;
  name: string;
  kind: 'file' | 'text';
  mimeType: string;
  sizeBytes: number;
  url?: string;
  textContent?: string;
  nativePath?: string;
  addedAt: number;
}

export type IslandSkin = 'glass' | 'oled';
export type NotchStyle = 'floating' | 'docked';

export type ActiveSource =
  | { type: 'scene'; id: BuiltInSceneId }
  | { type: 'video'; id: string }
  | { type: 'image'; id: string };

export interface WallpaperConfig {
  activeSource: ActiveSource;
  charset: CharsetId;
  performance: PerformancePreset;
  colorFilter: ColorFilterId;
  cellSize: number; // 8 to 20 px font height
  contrast: number; // 0.6 to 1.8
  brightness: number; // -0.3 to 0.3
  speed: number; // 0.25 to 2.0
  parallax: boolean;
  isPlaying: boolean;
  zenMode: boolean;
  idleAutoDim: boolean;
  islandSkin: IslandSkin;
  notchStyle: NotchStyle;
  showClock: boolean;
  videoMuted: boolean;
  videoLoop: boolean;
  videoPlaybackRate: number;
}

export interface EngineStats {
  fps: number;
  renderMs: number;
  cols: number;
  rows: number;
  skippedPercent: number;
  pausedByHidden: boolean;
}

export interface TimerState {
  mode: 'timer' | 'stopwatch';
  running: boolean;
  remainingSec: number;
  presetSec: number;
  elapsedSec: number;
}

export interface BatteryStatus {
  supported: boolean;
  level: number; // 0..100
  charging: boolean;
}

export type LiveActivityId = 'media' | 'timer' | 'voice' | 'shelf';

export interface IslandAlert {
  id: number;
  label: string;
  sublabel?: string;
  kind: 'scene' | 'eco' | 'video' | 'charging' | 'low-battery' | 'timer' | 'voice' | 'system';
  accent?: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** Optional Electron desktop preload bridge when packaged as a Windows .exe */
export interface ElectronPowerEvent {
  charging: boolean;
  level: number; // 0..100
}

export interface ElectronMediaMetadata {
  title: string;
  artist?: string;
  playing?: boolean;
}

export interface KazeElectronAPI {
  onPowerStatus?: (cb: (status: ElectronPowerEvent) => void) => () => void;
  onMediaMetadata?: (cb: (meta: ElectronMediaMetadata) => void) => () => void;
  getNativeFilePath?: (file: File) => string | undefined;
}

declare global {
  interface Window {
    electronAPI?: KazeElectronAPI;
  }
}
