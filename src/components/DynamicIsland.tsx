import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  Camera,
  EyeOff,
  Film,
  Gauge,
  Maximize2,
  Minimize2,
  Palette,
  Pause,
  Play,
  Plus,
  Repeat,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BuiltInSceneId,
  CharsetId,
  ColorFilterId,
  EngineStats,
  PerformancePreset,
  UploadedVideoItem,
  WallpaperConfig,
} from '../types/wallpaper';
import { BUILTIN_SCENES, SCENE_MAP } from '../engine/scenes';
import { CHARSETS, COLOR_FILTERS } from '../engine/charsets';

export interface IslandAlert {
  title: string;
  subtitle?: string;
  accent?: string;
}

interface DynamicIslandProps {
  config: WallpaperConfig;
  stats: EngineStats;
  videos: UploadedVideoItem[];
  activeVideo: UploadedVideoItem | null;
  videoProgress: { current: number; duration: number };
  isExpanded: boolean;
  isFullscreen: boolean;
  isDraggingFile: boolean;
  liveAlert: IslandAlert | null;
  onToggleExpand: () => void;
  onCollapse: () => void;
  onUpdateConfig: (patch: Partial<WallpaperConfig>) => void;
  onSelectScene: (id: BuiltInSceneId) => void;
  onSelectVideo: (id: string) => void;
  onPrevSource: () => void;
  onNextSource: () => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onDeleteVideo: (id: string) => void;
  onSeekVideo: (seconds: number) => void;
  onToggleFullscreen: () => void;
  onCaptureSnapshot: () => void;
  onShowAlert: (alert: IslandAlert) => void;
}

// Bouncy Apple Dynamic Island spring physics
const APPLE_SPRING = {
  type: 'spring' as const,
  stiffness: 390,
  damping: 30,
  mass: 0.78,
};

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function MotionSpectrum({
  playing,
  accent,
  size = 'sm',
}: {
  playing: boolean;
  accent: string;
  size?: 'sm' | 'md';
}) {
  const heightClass = size === 'md' ? 'h-4' : 'h-3';
  const barW = size === 'md' ? 'w-[2.5px]' : 'w-[2px]';

  return (
    <motion.div
      layoutId="island-spectrum"
      transition={APPLE_SPRING}
      className={`flex items-center gap-[2.5px] ${heightClass} shrink-0`}
      aria-hidden="true"
    >
      {(['island-wave-1', 'island-wave-2', 'island-wave-3', 'island-wave-4'] as const).map(
        (cls, idx) => (
          <span
            key={cls}
            className={`${barW} h-full rounded-full origin-center transition-opacity duration-200 ${
              playing ? cls : 'opacity-40'
            }`}
            style={{
              backgroundColor: accent,
              transform: playing ? undefined : `scaleY(${idx % 2 === 0 ? 0.28 : 0.42})`,
            }}
          />
        ),
      )}
    </motion.div>
  );
}

/** Authentic macOS concave notch fillet curves for Docked Notch mode */
function NotchEar({ side }: { side: 'left' | 'right' }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none absolute top-0 ${
        side === 'left' ? '-left-[17px]' : '-right-[17px] -scale-x-100'
      }`}
    >
      <path d="M18 0H0C9.941 0 18 8.059 18 18V0Z" fill="#000000" />
    </svg>
  );
}

export function DynamicIsland({
  config,
  stats,
  videos,
  activeVideo,
  videoProgress,
  isExpanded,
  isFullscreen,
  isDraggingFile,
  liveAlert,
  onToggleExpand,
  onCollapse,
  onUpdateConfig,
  onSelectScene,
  onSelectVideo,
  onPrevSource,
  onNextSource,
  onUploadFiles,
  onDeleteVideo,
  onSeekVideo,
  onToggleFullscreen,
  onCaptureSnapshot,
  onShowAlert,
}: DynamicIslandProps) {
  const [isHovering, setIsHovering] = useState(false);
  const [showTuneDrawer, setShowTuneDrawer] = useState(false);
  const [zenHoverWake, setZenHoverWake] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Collapse when clicking outside expanded island
  useEffect(() => {
    if (!isExpanded) {
      setShowTuneDrawer(false);
      return;
    }
    const handleOutside = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onCollapse();
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => window.removeEventListener('pointerdown', handleOutside);
  }, [isExpanded, onCollapse]);

  // Wake Zen auto-hide notch when cursor moves near top of screen
  useEffect(() => {
    if (!config.zenMode) {
      setZenHoverWake(false);
      return;
    }
    const onMove = (e: PointerEvent) => {
      if (e.clientY <= 84) {
        setZenHoverWake(true);
      } else if (!isExpanded && e.clientY > 130) {
        setZenHoverWake(false);
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [config.zenMode, isExpanded]);

  const activeScene =
    config.activeSource.type === 'scene' ? SCENE_MAP[config.activeSource.id] : null;
  const activeTitle = activeScene
    ? activeScene.name
    : activeVideo
      ? activeVideo.name.replace(/\.[^/.]+$/, '')
      : 'Custom Video';
  const activeCategoryLabel = activeScene
    ? activeScene.category === 'anime'
      ? 'Anime Landscape'
      : 'Minimalist Landscape'
    : 'Local Video';
  const activeAccent = activeScene ? activeScene.accent : '#38bdf8';
  const activeGradient = activeScene
    ? activeScene.previewGradient
    : 'linear-gradient(135deg, #0c192c 0%, #1d4ed8 55%, #0284c7 100%)';

  const isDocked = config.notchStyle === 'docked';
  const isZenSleeping =
    config.zenMode && !isExpanded && !zenHoverWake && !isDraggingFile && !liveAlert;

  // Determine the single visual morph mode
  const islandState: 'drop' | 'zen' | 'expanded' | 'alert' | 'peek' | 'idle' = isDraggingFile
    ? 'drop'
    : isZenSleeping
      ? 'zen'
      : isExpanded
        ? 'expanded'
        : liveAlert
          ? 'alert'
          : isHovering
            ? 'peek'
            : 'idle';

  const showDetachedBubble =
    !isDocked && (islandState === 'idle' || islandState === 'peek') && !isDraggingFile;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onUploadFiles(e.target.files);
      e.target.value = '';
    }
  };

  const cyclePerformance = () => {
    const order: PerformancePreset[] = ['eco', 'balanced', 'ultra'];
    const next = order[(order.indexOf(config.performance) + 1) % order.length];
    onUpdateConfig({ performance: next });
    const desc =
      next === 'eco'
        ? '30 fps · Low CPU'
        : next === 'balanced'
          ? '60 fps · Optimal'
          : '60 fps · Fine Grid';
    onShowAlert({
      title: `${next[0].toUpperCase()}${next.slice(1)} Mode`,
      subtitle: desc,
      accent: next === 'eco' ? '#34d399' : '#60a5fa',
    });
  };

  const cycleCharset = () => {
    const order: CharsetId[] = ['classic', 'minimal', 'blocks', 'katakana'];
    const next = order[(order.indexOf(config.charset) + 1) % order.length];
    onUpdateConfig({ charset: next });
    onShowAlert({
      title: CHARSETS[next].label,
      subtitle: CHARSETS[next].sample,
      accent: activeAccent,
    });
  };

  const cycleColorFilter = () => {
    const order: ColorFilterId[] =
      config.activeSource.type === 'video'
        ? ['original', 'monochrome', 'amber', 'sakura', 'slate']
        : ['scene', 'monochrome', 'amber', 'sakura', 'slate'];
    const idx = order.indexOf(config.colorFilter);
    const next = order[(idx + 1) % order.length];
    onUpdateConfig({ colorFilter: next });
    onShowAlert({
      title: COLOR_FILTERS[next].label,
      subtitle: 'Color palette updated',
      accent: activeAccent,
    });
  };

  const perfShort =
    config.performance === 'eco'
      ? 'Eco 30'
      : config.performance === 'balanced'
        ? '60 fps'
        : 'Ultra';

  const borderRadiusValue = isDocked
    ? islandState === 'expanded'
      ? '0px 0px 34px 34px'
      : islandState === 'drop'
        ? '0px 0px 30px 30px'
        : islandState === 'zen'
          ? '0px 0px 10px 10px'
          : '0px 0px 22px 22px'
    : islandState === 'expanded'
      ? '38px'
      : islandState === 'drop'
        ? '32px'
        : '9999px';

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/ogg,video/*"
        multiple
        className="hidden"
        onChange={handleFileChange}
      />

      <LayoutGroup id="apple-dynamic-island">
        <div
          className={`pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center px-3 ${
            isDocked ? 'pt-0' : 'pt-3.5'
          }`}
        >
          <div
            ref={containerRef}
            className="pointer-events-auto relative flex items-center gap-2"
            onMouseEnter={() => setIsHovering(true)}
            onMouseLeave={() => setIsHovering(false)}
          >
            {/* PRIMARY PURE-BLACK APPLE DYNAMIC ISLAND */}
            <motion.div
              layout
              transition={APPLE_SPRING}
              style={{ borderRadius: borderRadiusValue }}
              className={`relative bg-black text-white select-none ${
                isDocked
                  ? 'shadow-[0_18px_46px_rgba(0,0,0,0.82)]'
                  : 'shadow-[0_14px_42px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.09)]'
              } ${
                islandState === 'expanded'
                  ? 'w-[min(472px,calc(100vw-24px))]'
                  : islandState === 'drop'
                    ? 'w-[348px]'
                    : islandState === 'alert'
                      ? 'min-w-[264px] max-w-[356px]'
                      : islandState === 'peek'
                        ? 'w-[336px]'
                        : islandState === 'zen'
                          ? 'w-[116px]'
                          : 'w-[184px]'
              }`}
            >
              {/* Authentic macOS concave notch ears when in Docked mode */}
              {isDocked && (
                <>
                  <NotchEar side="left" />
                  <NotchEar side="right" />
                </>
              )}

              <div
                style={{ borderRadius: borderRadiusValue }}
                className="w-full overflow-hidden"
              >

              {/* 1. MAGNETIC FILE DROP TRAY (NotchNook / AirDrop style) */}
              {islandState === 'drop' && (
                <motion.div
                  key="drop-tray"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.16 }}
                  className="flex flex-col items-center justify-center gap-2.5 px-6 py-7 text-center"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sky-500/15 ring-1 ring-sky-400/40 text-sky-400">
                    <Upload className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-[14px] font-semibold tracking-tight text-white">
                      Drop Video Into Island
                    </div>
                    <div className="mt-0.5 text-[12px] text-zinc-400">
                      MP4, WebM, or MOV · Renders locally at 60 fps
                    </div>
                  </div>
                </motion.div>
              )}

              {/* 2. ZEN AUTO-HIDE WHISPER BAR */}
              {islandState === 'zen' && (
                <button
                  type="button"
                  onClick={onToggleExpand}
                  aria-label="Open Dynamic Island"
                  className="flex h-[12px] w-full items-center justify-center cursor-pointer focus-visible:outline-none"
                >
                  <span className="h-[3px] w-9 rounded-full bg-white/25" />
                </button>
              )}

              {/* 3. IDLE COMPACT APPLE PILL (Pure minimal hardware silhouette) */}
              {islandState === 'idle' && (
                <button
                  type="button"
                  onClick={onToggleExpand}
                  aria-label="Expand Dynamic Island"
                  className="flex h-[36px] w-full items-center justify-between px-2.5 cursor-pointer focus-visible:outline-none"
                >
                  {/* Miniature shared-element scene artwork */}
                  <motion.div
                    layoutId="island-artwork"
                    transition={APPLE_SPRING}
                    className="flex h-[22px] w-[22px] shrink-0 items-center justify-center overflow-hidden rounded-full ring-1 ring-white/15"
                    style={{ background: activeGradient }}
                  >
                    {config.activeSource.type === 'video' ? (
                      <Film className="h-2.5 w-2.5 text-white/90" />
                    ) : (
                      <span
                        className="font-mono-tabular text-[9px] font-semibold leading-none"
                        style={{ color: activeAccent }}
                      >
                        {activeScene?.previewAscii[0]?.trim().charAt(0) ?? '≈'}
                      </span>
                    )}
                  </motion.div>

                  {/* Quiet dark hardware camera-pill center gap with subtle fps */}
                  <span className="font-mono-tabular text-[11px] font-medium text-zinc-400 tracking-tight">
                    {config.isPlaying
                      ? `${stats.fps || (config.performance === 'eco' ? 30 : 60)} fps`
                      : 'Paused'}
                  </span>

                  {/* Shared-element live waveform */}
                  <MotionSpectrum playing={config.isPlaying} accent={activeAccent} size="sm" />
                </button>
              )}

              {/* 4. HOVER PEEK PILL (Liquid expansion on hover — zero click needed to skip/pause) */}
              {islandState === 'peek' && (
                <div className="flex h-[46px] w-full items-center justify-between gap-2.5 px-3">
                  <button
                    type="button"
                    onClick={onToggleExpand}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none"
                  >
                    <motion.div
                      layoutId="island-artwork"
                      transition={APPLE_SPRING}
                      className="flex h-[28px] w-[28px] shrink-0 items-center justify-center overflow-hidden rounded-lg ring-1 ring-white/15"
                      style={{ background: activeGradient }}
                    >
                      {config.activeSource.type === 'video' ? (
                        <Film className="h-3.5 w-3.5 text-white" />
                      ) : (
                        <span
                          className="font-mono-tabular text-[10px] font-semibold"
                          style={{ color: activeAccent }}
                        >
                          ≈
                        </span>
                      )}
                    </motion.div>

                    <div className="min-w-0 leading-tight">
                      <div className="truncate text-[13px] font-semibold text-white">
                        {activeTitle}
                      </div>
                      <div className="font-mono-tabular text-[10px] text-zinc-400">
                        {stats.fps || (config.performance === 'eco' ? 30 : 60)} fps · {stats.renderMs.toFixed(1)} ms
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={onPrevSource}
                      className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-white/12 hover:text-white transition-colors cursor-pointer"
                      aria-label="Previous wallpaper"
                    >
                      <SkipBack className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateConfig({ isPlaying: !config.isPlaying })}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-black hover:bg-zinc-200 transition-colors cursor-pointer"
                      aria-label={config.isPlaying ? 'Pause' : 'Play'}
                    >
                      {config.isPlaying ? (
                        <Pause className="h-3 w-3 fill-current" />
                      ) : (
                        <Play className="h-3 w-3 fill-current translate-x-[0.5px]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onNextSource}
                      className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-white/12 hover:text-white transition-colors cursor-pointer"
                      aria-label="Next wallpaper"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <MotionSpectrum playing={config.isPlaying} accent={activeAccent} size="sm" />
                </div>
              )}

              {/* 5. APPLE LIVE ACTIVITY ALERT MORPH */}
              {islandState === 'alert' && liveAlert && (
                <button
                  type="button"
                  onClick={onToggleExpand}
                  className="flex h-[50px] w-full items-center justify-between gap-3.5 px-3.5 text-left cursor-pointer focus-visible:outline-none"
                >
                  <motion.div
                    layoutId="island-artwork"
                    transition={APPLE_SPRING}
                    className="flex h-[32px] w-[32px] shrink-0 items-center justify-center overflow-hidden rounded-full ring-1 ring-white/15"
                    style={{ background: activeGradient }}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: liveAlert.accent ?? activeAccent }}
                    />
                  </motion.div>

                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="truncate text-[13px] font-semibold text-white">
                      {liveAlert.title}
                    </div>
                    {liveAlert.subtitle && (
                      <div className="truncate text-[11px] text-zinc-400 mt-0.5">
                        {liveAlert.subtitle}
                      </div>
                    )}
                  </div>

                  <MotionSpectrum
                    playing={config.isPlaying}
                    accent={liveAlert.accent ?? activeAccent}
                    size="sm"
                  />
                </button>
              )}

              {/* 6. EXPANDED APPLE DYNAMIC ISLAND (Now Playing + Visual Shelf + Quick Tiles) */}
              {islandState === 'expanded' && (
                <motion.div
                  key="expanded-body"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.18, delay: 0.04 }}
                  className="flex flex-col px-5 pt-4.5 pb-4"
                >
                  {/* NOW PLAYING HERO ROW */}
                  <div className="flex items-center gap-3.5">
                    <motion.div
                      layoutId="island-artwork"
                      transition={APPLE_SPRING}
                      className="flex h-[52px] w-[52px] shrink-0 flex-col items-center justify-center overflow-hidden rounded-2xl ring-1 ring-white/15 font-mono-tabular text-[8px] leading-[1.2] px-1"
                      style={{ background: activeGradient }}
                    >
                      {config.activeSource.type === 'video' ? (
                        <Film className="h-5 w-5 text-white/95" />
                      ) : (
                        activeScene?.previewAscii.slice(0, 3).map((line, i) => (
                          <div
                            key={i}
                            className="truncate w-full text-center"
                            style={{
                              color: i === 0 ? activeAccent : 'rgba(255,255,255,0.88)',
                            }}
                          >
                            {line}
                          </div>
                        ))
                      )}
                    </motion.div>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-semibold tracking-tight text-white">
                        {activeTitle}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-zinc-400">
                        <span className="truncate">{activeCategoryLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular whitespace-nowrap shrink-0">
                          {stats.fps || (config.performance === 'eco' ? 30 : 60)} fps
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular whitespace-nowrap shrink-0">
                          {stats.renderMs.toFixed(1)} ms
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <MotionSpectrum
                        playing={config.isPlaying}
                        accent={activeAccent}
                        size="md"
                      />
                      <button
                        type="button"
                        onClick={onCollapse}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-zinc-400 hover:bg-white/18 hover:text-white transition-colors cursor-pointer"
                        aria-label="Collapse Dynamic Island"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* INLINE VIDEO SCRUBBER (Appears seamlessly like Apple Music scrubber when playing video) */}
                  {activeVideo && config.activeSource.type === 'video' && (
                    <div className="mt-3.5 space-y-1.5">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-tabular text-[10px] text-zinc-400 w-8">
                          {formatTime(videoProgress.current)}
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0.1, videoProgress.duration || activeVideo.duration || 1)}
                          step={0.1}
                          value={Math.min(
                            videoProgress.current,
                            videoProgress.duration || activeVideo.duration || 1,
                          )}
                          onChange={(e) => onSeekVideo(Number(e.target.value))}
                          className="island-slider flex-1"
                          aria-label="Seek video timeline"
                        />
                        <span className="font-mono-tabular text-[10px] text-zinc-400 w-8 text-right">
                          {formatTime(videoProgress.duration || activeVideo.duration)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-zinc-400 px-0.5">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onUpdateConfig({ videoMuted: !config.videoMuted })}
                            className="flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
                          >
                            {config.videoMuted ? (
                              <VolumeX className="h-3.5 w-3.5" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" />
                            )}
                            <span>{config.videoMuted ? 'Muted' : 'Sound'}</span>
                          </button>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => onUpdateConfig({ videoLoop: !config.videoLoop })}
                            className={`flex items-center gap-1 transition-colors cursor-pointer ${
                              config.videoLoop ? 'text-white' : 'hover:text-white'
                            }`}
                          >
                            <Repeat className="h-3 w-3" />
                            <span>{config.videoLoop ? 'Loop On' : 'Loop Off'}</span>
                          </button>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => {
                              const rates = [0.5, 1, 1.5];
                              const next =
                                rates[(rates.indexOf(config.videoPlaybackRate) + 1) % rates.length];
                              onUpdateConfig({ videoPlaybackRate: next });
                            }}
                            className="font-mono-tabular hover:text-white transition-colors cursor-pointer"
                          >
                            {config.videoPlaybackRate}×
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteVideo(activeVideo.id)}
                          className="flex items-center gap-1 text-zinc-500 hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* APPLE MEDIA TRANSPORT CONTROLS */}
                  <div className="mt-4 flex items-center justify-between px-1">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex h-9 items-center gap-1.5 rounded-full bg-white/[0.09] px-3 text-[12px] font-medium text-zinc-200 hover:bg-white/[0.16] hover:text-white transition-colors cursor-pointer"
                      title="Upload video (MP4, WebM, MOV)"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Video</span>
                    </button>

                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={onPrevSource}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                        aria-label="Previous wallpaper"
                      >
                        <SkipBack className="h-4.5 w-4.5 fill-current" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateConfig({ isPlaying: !config.isPlaying })}
                        className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-black hover:scale-[1.04] active:scale-95 transition-transform cursor-pointer"
                        aria-label={config.isPlaying ? 'Pause' : 'Play'}
                      >
                        {config.isPlaying ? (
                          <Pause className="h-4.5 w-4.5 fill-current" />
                        ) : (
                          <Play className="h-4.5 w-4.5 fill-current translate-x-[1px]" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={onNextSource}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                        aria-label="Next wallpaper"
                      >
                        <SkipForward className="h-4.5 w-4.5 fill-current" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={onToggleFullscreen}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.09] text-zinc-200 hover:bg-white/[0.16] hover:text-white transition-colors cursor-pointer"
                      title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen Wallpaper (F)'}
                      aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                    >
                      {isFullscreen ? (
                        <Minimize2 className="h-4 w-4" />
                      ) : (
                        <Maximize2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  {/* HORIZONTAL VISUAL WALLPAPER DOCK STRIP */}
                  <div className="mt-4 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {BUILTIN_SCENES.map((scene) => {
                      const selected =
                        config.activeSource.type === 'scene' &&
                        config.activeSource.id === scene.id;
                      return (
                        <button
                          key={scene.id}
                          type="button"
                          onClick={() => onSelectScene(scene.id)}
                          className={`group relative flex h-[54px] w-[72px] shrink-0 flex-col justify-between overflow-hidden rounded-2xl p-1.5 text-left transition-all cursor-pointer ${
                            selected
                              ? 'ring-2 ring-white scale-[1.02]'
                              : 'ring-1 ring-white/10 opacity-75 hover:opacity-100'
                          }`}
                          style={{ background: scene.previewGradient }}
                          title={`${scene.name} — ${scene.subtitle}`}
                        >
                          <div
                            className="font-mono-tabular text-[8px] leading-[1.15] truncate opacity-85"
                            style={{ color: scene.accent }}
                          >
                            {scene.previewAscii[1]}
                          </div>
                          <div className="truncate text-[10px] font-semibold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                            {scene.name.split(' ')[0]}
                          </div>
                        </button>
                      );
                    })}

                    {/* Uploaded Video Clips inline in the Dock Strip */}
                    {videos.map((clip) => {
                      const selected =
                        config.activeSource.type === 'video' &&
                        config.activeSource.id === clip.id;
                      return (
                        <button
                          key={clip.id}
                          type="button"
                          onClick={() => onSelectVideo(clip.id)}
                          className={`flex h-[54px] w-[72px] shrink-0 flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-sky-950 to-slate-900 p-1.5 text-left transition-all cursor-pointer ${
                            selected
                              ? 'ring-2 ring-sky-400 scale-[1.02]'
                              : 'ring-1 ring-white/12 opacity-80 hover:opacity-100'
                          }`}
                          title={clip.name}
                        >
                          <Film className="h-3.5 w-3.5 text-sky-300" />
                          <div className="truncate text-[10px] font-semibold text-white">
                            {clip.name.replace(/\.[^/.]+$/, '')}
                          </div>
                        </button>
                      );
                    })}

                    {/* Quick + Video Upload Tile */}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex h-[54px] w-[62px] shrink-0 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-white/20 bg-white/[0.04] text-zinc-400 hover:border-white/40 hover:bg-white/[0.09] hover:text-white transition-colors cursor-pointer"
                      title="Upload custom video"
                    >
                      <Plus className="h-4 w-4" />
                      <span className="text-[9px] font-medium">Upload</span>
                    </button>
                  </div>

                  {/* APPLE CONTROL-CENTER QUICK TILES */}
                  <div className="mt-3.5 grid grid-cols-6 gap-1.5">
                    <button
                      type="button"
                      onClick={cyclePerformance}
                      className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2 transition-colors cursor-pointer ${
                        config.performance === 'eco'
                          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30'
                          : 'bg-white/[0.08] text-zinc-300 hover:bg-white/[0.14] hover:text-white'
                      }`}
                      title="Cycle Eco 30fps / Balanced 60fps / Ultra"
                    >
                      <Gauge className="h-3.5 w-3.5" />
                      <span className="text-[10px] font-medium whitespace-nowrap">
                        {perfShort}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={cycleCharset}
                      className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-white/[0.08] py-2 text-zinc-300 hover:bg-white/[0.14] hover:text-white transition-colors cursor-pointer"
                      title="Cycle ASCII character set"
                    >
                      <Type className="h-3.5 w-3.5" />
                      <span className="text-[10px] font-medium whitespace-nowrap">
                        {CHARSETS[config.charset].label.split(' ')[0]}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={cycleColorFilter}
                      className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-white/[0.08] py-2 text-zinc-300 hover:bg-white/[0.14] hover:text-white transition-colors cursor-pointer"
                      title="Cycle color palette"
                    >
                      <Palette className="h-3.5 w-3.5" />
                      <span className="text-[10px] font-medium whitespace-nowrap">
                        {COLOR_FILTERS[config.colorFilter].label.split(' ')[0]}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowTuneDrawer((prev) => !prev)}
                      className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2 transition-colors cursor-pointer ${
                        showTuneDrawer
                          ? 'bg-white text-black'
                          : 'bg-white/[0.08] text-zinc-300 hover:bg-white/[0.14] hover:text-white'
                      }`}
                      title="Fine-tune density, speed, contrast & notch style"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span className="text-[10px] font-medium whitespace-nowrap">Tune</span>
                    </button>

                    <button
                      type="button"
                      onClick={onCaptureSnapshot}
                      className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-white/[0.08] py-2 text-zinc-300 hover:bg-white/[0.14] hover:text-white transition-colors cursor-pointer"
                      title="Save PNG snapshot"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span className="text-[10px] font-medium whitespace-nowrap">Snap</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdateConfig({ zenMode: !config.zenMode })}
                      className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2 transition-colors cursor-pointer ${
                        config.zenMode
                          ? 'bg-white text-black'
                          : 'bg-white/[0.08] text-zinc-300 hover:bg-white/[0.14] hover:text-white'
                      }`}
                      title="Auto-hide island (H)"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      <span className="text-[10px] font-medium whitespace-nowrap">
                        {config.zenMode ? 'Hidden' : 'Hide'}
                      </span>
                    </button>
                  </div>

                  {/* OPTIONAL INLINE FINE-TUNE DRAWER (Opens smoothly inside the black island) */}
                  <AnimatePresence initial={false}>
                    {showTuneDrawer && (
                      <motion.div
                        key="tune-drawer"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="mt-3.5 space-y-3 border-t border-white/10 pt-3.5">
                          <div className="grid grid-cols-3 gap-3">
                            <label className="block space-y-1">
                              <div className="flex justify-between text-[11px]">
                                <span className="text-zinc-400">Density</span>
                                <span className="font-mono-tabular text-zinc-200">
                                  {config.cellSize}px
                                </span>
                              </div>
                              <input
                                type="range"
                                min={9}
                                max={19}
                                step={1}
                                value={config.cellSize}
                                onChange={(e) =>
                                  onUpdateConfig({ cellSize: Number(e.target.value) })
                                }
                                className="island-slider w-full"
                              />
                            </label>

                            <label className="block space-y-1">
                              <div className="flex justify-between text-[11px]">
                                <span className="text-zinc-400">Speed</span>
                                <span className="font-mono-tabular text-zinc-200">
                                  {config.speed.toFixed(1)}×
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0.25}
                                max={2.0}
                                step={0.05}
                                value={config.speed}
                                onChange={(e) =>
                                  onUpdateConfig({ speed: Number(e.target.value) })
                                }
                                className="island-slider w-full"
                              />
                            </label>

                            <label className="block space-y-1">
                              <div className="flex justify-between text-[11px]">
                                <span className="text-zinc-400">Contrast</span>
                                <span className="font-mono-tabular text-zinc-200">
                                  {Math.round(config.contrast * 100)}%
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0.65}
                                max={1.65}
                                step={0.05}
                                value={config.contrast}
                                onChange={(e) =>
                                  onUpdateConfig({ contrast: Number(e.target.value) })
                                }
                                className="island-slider w-full"
                              />
                            </label>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateConfig({
                                    notchStyle:
                                      config.notchStyle === 'floating' ? 'docked' : 'floating',
                                  })
                                }
                                className="rounded-full bg-white/10 px-2.5 py-1 font-medium text-zinc-200 hover:bg-white/18 transition-colors cursor-pointer"
                              >
                                {config.notchStyle === 'floating'
                                  ? 'Style: Floating Island'
                                  : 'Style: MacBook Notch'}
                              </button>

                              <button
                                type="button"
                                onClick={() => onUpdateConfig({ parallax: !config.parallax })}
                                className={`rounded-full px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                                  config.parallax
                                    ? 'bg-white text-black'
                                    : 'bg-white/10 text-zinc-400 hover:text-white'
                                }`}
                              >
                                Parallax
                              </button>

                              <button
                                type="button"
                                onClick={() => onUpdateConfig({ showClock: !config.showClock })}
                                className={`rounded-full px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                                  config.showClock
                                    ? 'bg-white text-black'
                                    : 'bg-white/10 text-zinc-400 hover:text-white'
                                }`}
                              >
                                Clock
                              </button>
                            </div>

                            <span className="font-mono-tabular text-[10px] text-zinc-500">
                              {stats.cols}×{stats.rows} · {stats.skippedPercent}% saved
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
              </div>
            </motion.div>

            {/* APPLE SIGNATURE DETACHED CIRCULAR SATELLITE BUBBLE (Dual-Activity Split) */}
            <AnimatePresence>
              {showDetachedBubble && (
                <motion.button
                  key="detached-bubble"
                  type="button"
                  layout
                  initial={{ opacity: 0, scale: 0.4, x: -20 }}
                  animate={{ opacity: 1, scale: 1, x: 0 }}
                  exit={{ opacity: 0, scale: 0.4, x: -20 }}
                  transition={APPLE_SPRING}
                  onClick={() => onUpdateConfig({ isPlaying: !config.isPlaying })}
                  title={config.isPlaying ? 'Pause wallpaper (Space)' : 'Resume wallpaper (Space)'}
                  aria-label={config.isPlaying ? 'Pause wallpaper' : 'Resume wallpaper'}
                  className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full bg-black text-zinc-200 shadow-[0_12px_32px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.09)] hover:text-white hover:scale-105 active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                >
                  {config.isPlaying ? (
                    <Pause className="h-3.5 w-3.5 fill-current" />
                  ) : (
                    <Play className="h-3.5 w-3.5 fill-current translate-x-[0.5px]" />
                  )}
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </div>
      </LayoutGroup>
    </>
  );
}
