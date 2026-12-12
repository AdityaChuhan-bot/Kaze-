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

export type ColorFilterId = 'scene' | 'original' | 'monochrome' | 'amber' | 'sakura' | 'slate';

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

export type NotchStyle = 'floating' | 'docked';

export interface WallpaperConfig {
  activeSource: { type: 'scene'; id: BuiltInSceneId } | { type: 'video'; id: string };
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
  showClock: boolean;
  notchStyle: NotchStyle;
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
