import {
  BatteryCharging,
  BatteryLow,
  Camera,
  Film,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BatteryStatus,
  BuiltInSceneId,
  CharsetId,
  ColorFilterId,
  EngineStats,
  FileShelfItem,
  IslandAlert,
  TimerState,
  UploadedImageItem,
  UploadedVideoItem,
  WallpaperConfig,
} from '../../types/wallpaper';
import { BUILTIN_SCENES } from '../../engine/scenes';
import { CHARSETS, COLOR_FILTERS } from '../../engine/charsets';
import { ActivityTabPanel } from './LiveActivities';

export type ControlTabId = 'activity' | 'scenes' | 'ascii' | 'system';

interface ControlTabsProps {
  tab: ControlTabId;
  config: WallpaperConfig;
  stats: EngineStats;
  activeTitle: string;
  activeAccent: string;
  activeGradient: string;
  videos: UploadedVideoItem[];
  images: UploadedImageItem[];
  activeVideo: UploadedVideoItem | null;
  videoProgress: { current: number; duration: number };
  timer: TimerState;
  voiceRecording: boolean;
  voiceDurationSec: number;
  voiceLevels: [number, number, number, number];
  battery: BatteryStatus;
  shelfItems: FileShelfItem[];
  isFullscreen: boolean;
  onBrowseMedia: () => void;
  onUpdateConfig: (patch: Partial<WallpaperConfig>) => void;
  onSelectScene: (id: BuiltInSceneId) => void;
  onSelectVideo: (id: string) => void;
  onSelectImage: (id: string) => void;
  onDeleteVideo: (id: string) => void;
  onDeleteImage: (id: string) => void;
  onPrevSource: () => void;
  onNextSource: () => void;
  onSeekVideo: (seconds: number) => void;
  onToggleFullscreen: () => void;
  onCaptureSnapshot: () => void;
  onShowAlert: (alert: Omit<IslandAlert, 'id'>) => void;
  onStartTimerPreset: (minutes: number) => void;
  onToggleTimerRunning: () => void;
  onResetTimer: () => void;
  onSwitchTimerMode: (mode: 'timer' | 'stopwatch') => void;
  onToggleVoiceMemo: () => void;
  onPinFiles: (files: FileList | File[]) => void;
  onPinSnippet: (text: string) => void;
  onRemoveShelfItem: (id: string) => void;
  onCopySnippet: (text: string) => void;
  onPlayShelfWallpaper: (item: FileShelfItem) => void;
}

export function ControlTabs({
  tab,
  config,
  stats,
  activeTitle,
  activeAccent,
  activeGradient,
  videos,
  images,
  activeVideo,
  videoProgress,
  timer,
  voiceRecording,
  voiceDurationSec,
  voiceLevels,
  battery,
  shelfItems,
  isFullscreen,
  onBrowseMedia,
  onUpdateConfig,
  onSelectScene,
  onSelectVideo,
  onSelectImage,
  onDeleteVideo,
  onDeleteImage,
  onPrevSource,
  onNextSource,
  onSeekVideo,
  onToggleFullscreen,
  onCaptureSnapshot,
  onShowAlert,
  onStartTimerPreset,
  onToggleTimerRunning,
  onResetTimer,
  onSwitchTimerMode,
  onToggleVoiceMemo,
  onPinFiles,
  onPinSnippet,
  onRemoveShelfItem,
  onCopySnippet,
  onPlayShelfWallpaper,
}: ControlTabsProps) {
  if (tab === 'activity') {
    return (
      <ActivityTabPanel
        config={config}
        activeTitle={activeTitle}
        activeAccent={activeAccent}
        activeGradient={activeGradient}
        activeVideo={activeVideo}
        videoProgress={videoProgress}
        timer={timer}
        voiceRecording={voiceRecording}
        voiceDurationSec={voiceDurationSec}
        voiceLevels={voiceLevels}
        shelfItems={shelfItems}
        onUpdateConfig={onUpdateConfig}
        onPrevSource={onPrevSource}
        onNextSource={onNextSource}
        onSeekVideo={onSeekVideo}
        onStartTimerPreset={onStartTimerPreset}
        onToggleTimerRunning={onToggleTimerRunning}
        onResetTimer={onResetTimer}
        onSwitchTimerMode={onSwitchTimerMode}
        onToggleVoiceMemo={onToggleVoiceMemo}
        onPinFiles={onPinFiles}
        onPinSnippet={onPinSnippet}
        onRemoveShelfItem={onRemoveShelfItem}
        onCopySnippet={onCopySnippet}
        onPlayShelfWallpaper={onPlayShelfWallpaper}
      />
    );
  }

  if (tab === 'scenes') {
    return (
      <div className="pt-3 space-y-2.5">
        <div className="grid grid-cols-2 gap-1.5">
          {BUILTIN_SCENES.map((s) => {
            const active =
              config.activeSource.type === 'scene' && config.activeSource.id === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectScene(s.id)}
                className={`flex items-center gap-2 rounded-2xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-white/[0.15] ring-1 ring-white/40 text-white'
                    : 'bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300'
                }`}
              >
                <span
                  className="h-5 w-5 rounded-full shrink-0 ring-1 ring-white/15"
                  style={{ background: s.previewGradient }}
                  aria-hidden="true"
                />
                <span className="min-w-0">
                  <span className="block truncate text-[12px] font-medium leading-tight">
                    {s.name}
                  </span>
                  <span className="block text-[10px] text-zinc-400 capitalize">{s.category}</span>
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onBrowseMedia}
          className="flex w-full items-center justify-between gap-2 rounded-2xl border border-dashed border-white/20 bg-white/[0.04] px-3 py-2 text-left hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Upload className="h-3.5 w-3.5 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[12px] font-medium text-zinc-100">Upload video or image</div>
              <div className="text-[10px] text-zinc-400">MP4, WebM, MOV, PNG, JPG · ASCII live</div>
            </div>
          </div>
          <span className="rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-medium text-white shrink-0">
            Browse
          </span>
        </button>

        {(videos.length > 0 || images.length > 0) && (
          <div className="space-y-1 max-h-[112px] overflow-y-auto no-scrollbar">
            {videos.map((v) => {
              const sel = config.activeSource.type === 'video' && config.activeSource.id === v.id;
              return (
                <div
                  key={v.id}
                  className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 ${
                    sel ? 'bg-sky-500/20 text-white' : 'bg-white/[0.05] text-zinc-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectVideo(v.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                  >
                    <Film className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                    <span className="truncate text-[11.5px] font-medium">{v.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteVideo(v.id)}
                    className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                    aria-label={`Remove ${v.name}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
            {images.map((img) => {
              const sel =
                config.activeSource.type === 'image' && config.activeSource.id === img.id;
              return (
                <div
                  key={img.id}
                  className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 ${
                    sel ? 'bg-pink-500/20 text-white' : 'bg-white/[0.05] text-zinc-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectImage(img.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-pink-300 shrink-0" />
                    <span className="truncate text-[11.5px] font-medium">{img.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteImage(img.id)}
                    className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                    aria-label={`Remove ${img.name}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (tab === 'ascii') {
    const paletteList: ColorFilterId[] =
      config.activeSource.type === 'scene'
        ? ['scene', 'monochrome', 'sakura', 'matrix', 'amber']
        : ['original', 'monochrome', 'sakura', 'matrix', 'amber'];

    return (
      <div className="pt-3 space-y-3">
        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-zinc-400">Charset</span>
          <div className="grid grid-cols-4 gap-1.5">
            {(Object.keys(CHARSETS) as CharsetId[]).map((cid) => (
              <button
                key={cid}
                type="button"
                onClick={() => onUpdateConfig({ charset: cid })}
                className={`rounded-xl py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
                  config.charset === cid
                    ? 'bg-white text-zinc-950'
                    : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                }`}
              >
                {CHARSETS[cid].label.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-zinc-400">Color Palette</span>
          <div className="flex flex-wrap gap-1.5">
            {paletteList.map((pid) => {
              const f = COLOR_FILTERS[pid];
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => onUpdateConfig({ colorFilter: pid })}
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer ${
                    config.colorFilter === pid
                      ? 'bg-white text-zinc-950'
                      : 'bg-white/[0.07] text-zinc-300 hover:bg-white/[0.13]'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-black/25 shrink-0"
                    style={{ background: f.swatch }}
                    aria-hidden="true"
                  />
                  <span>{f.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-0.5">
          <label className="space-y-1.5 block">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-400">Density</span>
              <span className="tabular-nums text-zinc-200">{config.cellSize}px</span>
            </div>
            <input
              type="range"
              min={9}
              max={19}
              step={1}
              value={config.cellSize}
              onChange={(e) => onUpdateConfig({ cellSize: Number(e.target.value) })}
              className="island-slider w-full"
            />
          </label>

          <label className="space-y-1.5 block">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-400">Contrast</span>
              <span className="tabular-nums text-zinc-200">
                {Math.round(config.contrast * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.65}
              max={1.65}
              step={0.05}
              value={config.contrast}
              onChange={(e) => onUpdateConfig({ contrast: Number(e.target.value) })}
              className="island-slider w-full"
            />
          </label>
        </div>
      </div>
    );
  }

  // TAB 4: SYSTEM
  return (
    <div className="pt-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] text-zinc-300">Frame Rate</span>
        <div className="flex rounded-full bg-white/[0.07] p-0.5">
          {(
            [
              { id: 'balanced', label: '60 FPS' },
              { id: 'eco', label: 'Eco 30 FPS' },
            ] as const
          ).map((opt) => {
            const active =
              opt.id === 'eco' ? config.performance === 'eco' : config.performance !== 'eco';
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onUpdateConfig({ performance: opt.id });
                  onShowAlert({
                    label: opt.id === 'eco' ? 'Eco 30 FPS' : '60 FPS Smooth',
                    kind: 'eco',
                    accent: opt.id === 'eco' ? '#34d399' : '#60a5fa',
                  });
                }}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] text-zinc-300">Form Factor</span>
        <div className="flex rounded-full bg-white/[0.07] p-0.5">
          {(
            [
              { id: 'floating', label: 'Floating Pill' },
              { id: 'docked', label: 'Docked Notch' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onUpdateConfig({ notchStyle: opt.id })}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                config.notchStyle === opt.id
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] text-zinc-300">Surface Skin</span>
        <div className="flex rounded-full bg-white/[0.07] p-0.5">
          {(
            [
              { id: 'oled', label: 'OLED Black' },
              { id: 'glass', label: 'Liquid Glass' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onUpdateConfig({ islandSkin: opt.id })}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                config.islandSkin === opt.id
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={() => onUpdateConfig({ idleAutoDim: !config.idleAutoDim })}
          className={`rounded-xl px-2.5 py-1.5 text-center text-[11px] font-medium transition-colors cursor-pointer ${
            config.idleAutoDim ? 'bg-white/[0.15] text-white' : 'bg-white/[0.05] text-zinc-400'
          }`}
        >
          Auto-Dim
        </button>
        <button
          type="button"
          onClick={() => onUpdateConfig({ zenMode: !config.zenMode })}
          className={`rounded-xl px-2.5 py-1.5 text-center text-[11px] font-medium transition-colors cursor-pointer ${
            config.zenMode ? 'bg-white/[0.15] text-white' : 'bg-white/[0.05] text-zinc-400'
          }`}
        >
          Auto-Hide
        </button>
        <button
          type="button"
          onClick={() => onUpdateConfig({ showClock: !config.showClock })}
          className={`rounded-xl px-2.5 py-1.5 text-center text-[11px] font-medium transition-colors cursor-pointer ${
            config.showClock ? 'bg-white/[0.15] text-white' : 'bg-white/[0.05] text-zinc-400'
          }`}
        >
          Clock
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.08]">
        <div className="flex items-center gap-2 tabular-nums text-[10.5px] text-zinc-400">
          <span>
            {stats.fps} fps · {stats.renderMs.toFixed(1)} ms
          </span>
          {battery.supported && (
            <span className="flex items-center gap-0.5 text-zinc-300">
              {battery.charging ? (
                <BatteryCharging className="h-3 w-3 text-emerald-400" />
              ) : battery.level <= 20 ? (
                <BatteryLow className="h-3 w-3 text-amber-400" />
              ) : null}
              <span>{battery.level}%</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCaptureSnapshot}
            className="flex items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.16] cursor-pointer"
            title="Save PNG snapshot"
          >
            <Camera className="h-3 w-3" />
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-950 hover:bg-zinc-200 cursor-pointer"
            title="Toggle Fullscreen (F)"
          >
            {isFullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            <span>{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
