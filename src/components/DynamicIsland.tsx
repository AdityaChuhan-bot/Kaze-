import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  ChevronDown,
  EyeOff,
  Film,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Repeat,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Trash2,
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

export type IslandTab = 'scenes' | 'video' | 'tune';

interface DynamicIslandProps {
  config: WallpaperConfig;
  stats: EngineStats;
  videos: UploadedVideoItem[];
  activeVideo: UploadedVideoItem | null;
  videoProgress: { current: number; duration: number };
  isExpanded: boolean;
  activeTab: IslandTab;
  isFullscreen: boolean;
  isDraggingFile: boolean;
  liveNotice: string | null;
  onToggleExpand: () => void;
  onCollapse: () => void;
  onSelectTab: (tab: IslandTab) => void;
  onUpdateConfig: (patch: Partial<WallpaperConfig>) => void;
  onSelectScene: (id: BuiltInSceneId) => void;
  onSelectVideo: (id: string) => void;
  onNextSource: () => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onDeleteVideo: (id: string) => void;
  onSeekVideo: (seconds: number) => void;
  onToggleFullscreen: () => void;
  onCaptureSnapshot: () => void;
}

const ISLAND_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.85,
};

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DynamicIsland({
  config,
  stats,
  videos,
  activeVideo,
  videoProgress,
  isExpanded,
  activeTab,
  isFullscreen,
  isDraggingFile,
  liveNotice,
  onToggleExpand,
  onCollapse,
  onSelectTab,
  onUpdateConfig,
  onSelectScene,
  onSelectVideo,
  onNextSource,
  onUploadFiles,
  onDeleteVideo,
  onSeekVideo,
  onToggleFullscreen,
  onCaptureSnapshot,
}: DynamicIslandProps) {
  const [sceneFilter, setSceneFilter] = useState<'all' | 'anime' | 'minimal'>('all');
  const [zenHoverWake, setZenHoverWake] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const islandRef = useRef<HTMLDivElement | null>(null);

  // Close expanded island on outside click
  useEffect(() => {
    if (!isExpanded) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (islandRef.current && !islandRef.current.contains(e.target as Node)) {
        onCollapse();
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [isExpanded, onCollapse]);

  // Wake Zen whisper notch when mouse nears top center of desktop
  useEffect(() => {
    if (!config.zenMode) {
      setZenHoverWake(false);
      return;
    }
    const handleMove = (e: PointerEvent) => {
      if (e.clientY <= 86) {
        setZenHoverWake(true);
      } else if (!isExpanded && e.clientY > 120) {
        setZenHoverWake(false);
      }
    };
    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleMove);
  }, [config.zenMode, isExpanded]);

  const activeSceneMeta =
    config.activeSource.type === 'scene' ? SCENE_MAP[config.activeSource.id] : null;
  const activeTitle = activeSceneMeta
    ? activeSceneMeta.name
    : activeVideo
      ? activeVideo.name.replace(/\.[^/.]+$/, '')
      : 'Custom Video';
  const activeAccent = activeSceneMeta ? activeSceneMeta.accent : '#38bdf8';

  const filteredScenes = BUILTIN_SCENES.filter((s) =>
    sceneFilter === 'all' ? true : s.category === sceneFilter,
  );

  const isZenSleeping = config.zenMode && !isExpanded && !zenHoverWake && !isDraggingFile && !liveNotice;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onUploadFiles(e.target.files);
      e.target.value = '';
    }
  };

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

      <div className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center px-3 pt-3.5">
        <motion.div
          ref={islandRef}
          layout
          transition={ISLAND_SPRING}
          style={{
            borderRadius: isExpanded ? 28 : 9999,
          }}
          className={`pointer-events-auto relative overflow-hidden bg-[#0a0a0d]/95 backdrop-blur-2xl border border-white/[0.11] shadow-[0_20px_56px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.08)] text-zinc-100 ${
            isExpanded
              ? 'w-[min(580px,calc(100vw-24px))]'
              : isDraggingFile
                ? 'w-[340px]'
                : isZenSleeping
                  ? 'w-[124px]'
                  : 'w-auto min-w-[292px] max-w-[460px]'
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
            {/* STATE 1: DRAG-AND-DROP VIDEO MORPH */}
            {isDraggingFile ? (
              <motion.div
                key="drop-state"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.16 }}
                className="flex items-center justify-center gap-3 px-5 py-3"
              >
                <Upload className="h-4 w-4 text-sky-400 shrink-0" />
                <span className="text-sm font-medium text-white whitespace-nowrap">
                  Drop video to render in ASCII
                </span>
              </motion.div>
            ) : isZenSleeping ? (
              /* STATE 2: ZEN WHISPER NOTCH */
              <motion.button
                key="zen-notch"
                type="button"
                onClick={onToggleExpand}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                aria-label="Open Dynamic Island"
                className="group flex h-[14px] w-full items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                <span className="h-[3px] w-10 rounded-full bg-white/25 transition-colors group-hover:bg-white/55" />
              </motion.button>
            ) : !isExpanded ? (
              /* STATE 3: COMPACT DYNAMIC ISLAND */
              <motion.div
                key="compact-island"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="flex h-[42px] items-center justify-between gap-3 px-3.5"
              >
                {/* Left clickable expand region */}
                <button
                  type="button"
                  onClick={onToggleExpand}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-full py-1"
                  aria-expanded={false}
                  aria-label="Expand Dynamic Island controls"
                >
                  {/* Animated minimal glyph bars */}
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/[0.06] border border-white/[0.08]"
                    aria-hidden="true"
                  >
                    {config.activeSource.type === 'video' ? (
                      <Film className="h-3.5 w-3.5 text-sky-300" />
                    ) : (
                      <span
                        className="font-mono-tabular text-[11px] font-semibold leading-none"
                        style={{ color: activeAccent }}
                      >
                        {config.isPlaying ? '≈' : '·'}
                      </span>
                    )}
                  </span>

                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-[13px] font-medium text-zinc-100 max-w-[155px]">
                      {liveNotice ?? activeTitle}
                    </span>
                    {!liveNotice && (
                      <span className="hidden sm:inline font-mono-tabular text-[11px] text-zinc-400 whitespace-nowrap shrink-0">
                        {config.isPlaying ? `${stats.fps || (config.performance === 'eco' ? 30 : 60)} fps` : 'Paused'}
                      </span>
                    )}
                  </div>
                </button>

                {/* Right compact micro-controls */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ isPlaying: !config.isPlaying })}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.1] hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                    title={config.isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                    aria-label={config.isPlaying ? 'Pause wallpaper' : 'Play wallpaper'}
                  >
                    {config.isPlaying ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onNextSource}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.1] hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                    title="Next wallpaper (Right Arrow)"
                    aria-label="Next wallpaper"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={onToggleExpand}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.1] hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                    title="Open Studio Controls (Tab)"
                    aria-label="Open Studio Controls"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.div>
            ) : (
              /* STATE 4: EXPANDED DYNAMIC ISLAND STUDIO */
              <motion.div
                key="expanded-island"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="flex flex-col p-4"
              >
                {/* Header row inside island */}
                <div className="flex items-center justify-between gap-4 pb-3.5 border-b border-white/[0.08]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="text-[15px] font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
                      Kaze
                    </span>
                    <span className="text-zinc-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="truncate text-[13px] text-zinc-400 max-w-[160px]">
                      {activeTitle}
                    </span>
                  </div>

                  {/* Segmented Tab Switcher */}
                  <div className="flex items-center gap-1 rounded-xl bg-white/[0.06] p-1 shrink-0">
                    {(
                      [
                        { id: 'scenes', label: 'Scenes', icon: Sparkles },
                        { id: 'video', label: 'Video', icon: Film },
                        { id: 'tune', label: 'Tune', icon: SlidersHorizontal },
                      ] as const
                    ).map(({ id, label, icon: Icon }) => {
                      const active = activeTab === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSelectTab(id)}
                          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                            active
                              ? 'bg-white text-zinc-950'
                              : 'text-zinc-400 hover:text-zinc-100'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={onCollapse}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.09] hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                    title="Collapse (Esc)"
                    aria-label="Collapse Dynamic Island"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* BODY CONTENT BY TAB */}
                <div className="py-3.5">
                  {activeTab === 'scenes' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 rounded-lg bg-white/[0.05] p-0.5">
                          {(
                            [
                              { id: 'all', label: 'All Landscapes' },
                              { id: 'anime', label: 'Anime' },
                              { id: 'minimal', label: 'Minimalist' },
                            ] as const
                          ).map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setSceneFilter(item.id)}
                              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                sceneFilter === item.id
                                  ? 'bg-white/[0.14] text-white'
                                  : 'text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>Upload Video</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {filteredScenes.map((scene) => {
                          const selected =
                            config.activeSource.type === 'scene' &&
                            config.activeSource.id === scene.id;

                          return (
                            <button
                              key={scene.id}
                              type="button"
                              onClick={() => onSelectScene(scene.id)}
                              className={`group flex flex-col overflow-hidden rounded-2xl text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 ${
                                selected
                                  ? 'bg-white/[0.11] ring-1 ring-white/50'
                                  : 'bg-white/[0.04] hover:bg-white/[0.08] ring-1 ring-white/[0.06]'
                              }`}
                            >
                              {/* Miniature ASCII gradient preview */}
                              <div
                                className="flex h-[68px] w-full flex-col justify-center px-2.5 font-mono-tabular text-[10px] leading-[1.25] tracking-wider select-none"
                                style={{ background: scene.previewGradient }}
                              >
                                {scene.previewAscii.map((line, i) => (
                                  <div
                                    key={i}
                                    className="truncate text-white/85"
                                    style={{
                                      color: i === 0 || i === 3 ? scene.accent : 'rgba(255,255,255,0.82)',
                                    }}
                                  >
                                    {line}
                                  </div>
                                ))}
                              </div>

                              <div className="px-3 py-2.5">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="truncate text-[13px] font-medium text-zinc-100">
                                    {scene.name}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[11px] text-zinc-400 truncate">
                                  {scene.category === 'anime' ? 'Anime' : 'Minimalist'}
                                  {' · '}
                                  {scene.subtitle.split(',')[0]}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {activeTab === 'video' && (
                    <div className="space-y-3.5">
                      {/* Drop / Upload CTA */}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex w-full items-center justify-between gap-4 rounded-2xl border border-dashed border-white/[0.18] bg-white/[0.03] px-4 py-3.5 text-left hover:bg-white/[0.07] hover:border-white/[0.3] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] text-zinc-200">
                            <Upload className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[13px] font-medium text-zinc-100">
                              Upload or drop video wallpaper
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              MP4, WebM, MOV · Sampled locally at low resolution for 60 fps playback
                            </div>
                          </div>
                        </div>
                        <span className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-zinc-950 whitespace-nowrap shrink-0">
                          Choose File
                        </span>
                      </button>

                      {/* Active Video Playback Controls */}
                      {activeVideo && config.activeSource.type === 'video' && (
                        <div className="space-y-2.5 rounded-2xl bg-white/[0.04] p-3.5 border border-white/[0.06]">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate text-[13px] font-medium text-white">
                                {activeVideo.name}
                              </div>
                              <div className="font-mono-tabular text-[11px] text-zinc-400">
                                {activeVideo.width > 0
                                  ? `${activeVideo.width}×${activeVideo.height}`
                                  : 'Local clip'}
                                {' · '}
                                {formatSize(activeVideo.sizeBytes)}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateConfig({ videoMuted: !config.videoMuted })
                                }
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/[0.09] hover:text-white transition-colors cursor-pointer"
                                title={config.videoMuted ? 'Unmute audio' : 'Mute audio'}
                                aria-label={config.videoMuted ? 'Unmute video' : 'Mute video'}
                              >
                                {config.videoMuted ? (
                                  <VolumeX className="h-4 w-4" />
                                ) : (
                                  <Volume2 className="h-4 w-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateConfig({ videoLoop: !config.videoLoop })
                                }
                                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                                  config.videoLoop
                                    ? 'bg-white/[0.14] text-white'
                                    : 'text-zinc-400 hover:bg-white/[0.08]'
                                }`}
                                title="Loop playback"
                                aria-label="Toggle video loop"
                              >
                                <Repeat className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const rates = [0.5, 1, 1.5];
                                  const next =
                                    rates[
                                      (rates.indexOf(config.videoPlaybackRate) + 1) %
                                        rates.length
                                    ];
                                  onUpdateConfig({ videoPlaybackRate: next });
                                }}
                                className="h-8 rounded-lg px-2 font-mono-tabular text-xs text-zinc-300 hover:bg-white/[0.09] hover:text-white transition-colors cursor-pointer"
                                title="Playback speed"
                              >
                                {config.videoPlaybackRate}×
                              </button>
                            </div>
                          </div>

                          {/* Scrubber */}
                          <div className="flex items-center gap-3">
                            <span className="font-mono-tabular text-[11px] text-zinc-400 w-9">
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
                              aria-label="Seek video position"
                            />
                            <span className="font-mono-tabular text-[11px] text-zinc-400 w-9 text-right">
                              {formatTime(videoProgress.duration || activeVideo.duration)}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Session Video Library */}
                      {videos.length > 0 ? (
                        <div className="space-y-1.5 max-h-[152px] overflow-y-auto island-scroll pr-1">
                          {videos.map((clip) => {
                            const selected =
                              config.activeSource.type === 'video' &&
                              config.activeSource.id === clip.id;
                            return (
                              <div
                                key={clip.id}
                                className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 transition-colors ${
                                  selected
                                    ? 'bg-white/[0.11] text-white'
                                    : 'bg-white/[0.03] text-zinc-300 hover:bg-white/[0.06]'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => onSelectVideo(clip.id)}
                                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                                >
                                  <Film className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                                  <span className="truncate text-xs font-medium">
                                    {clip.name}
                                  </span>
                                  <span className="font-mono-tabular text-[11px] text-zinc-500 whitespace-nowrap shrink-0">
                                    {formatTime(clip.duration)} · {formatSize(clip.sizeBytes)}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteVideo(clip.id)}
                                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-white/[0.08] hover:text-rose-400 transition-colors cursor-pointer"
                                  aria-label={`Remove ${clip.name}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="py-3 text-center text-xs text-zinc-500">
                          No uploaded videos yet. Drop any anime loop or landscape clip anywhere on screen.
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'tune' && (
                    <div className="space-y-4">
                      {/* Performance Profile for Low-End PCs */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-zinc-300">
                            Performance Profile
                          </span>
                          <span className="font-mono-tabular text-[11px] text-zinc-500">
                            Auto-pauses when tab is hidden
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-white/[0.05] p-1">
                          {(
                            [
                              { id: 'eco', label: 'Eco', detail: '30 fps · Low CPU' },
                              { id: 'balanced', label: 'Balanced', detail: '60 fps · Optimal' },
                              { id: 'ultra', label: 'Ultra', detail: '60 fps · Fine Grid' },
                            ] as { id: PerformancePreset; label: string; detail: string }[]
                          ).map((preset) => {
                            const active = config.performance === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => onUpdateConfig({ performance: preset.id })}
                                className={`rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-white text-zinc-950'
                                    : 'text-zinc-300 hover:bg-white/[0.06]'
                                }`}
                              >
                                <div className="text-xs font-semibold leading-tight">
                                  {preset.label}
                                </div>
                                <div
                                  className={`text-[10px] leading-tight mt-0.5 ${
                                    active ? 'text-zinc-600' : 'text-zinc-500'
                                  }`}
                                >
                                  {preset.detail}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Character Set */}
                      <div className="space-y-1.5">
                        <span className="text-xs font-medium text-zinc-300">
                          ASCII Character Set
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {(Object.keys(CHARSETS) as CharsetId[]).map((cid) => {
                            const spec = CHARSETS[cid];
                            const active = config.charset === cid;
                            return (
                              <button
                                key={cid}
                                type="button"
                                onClick={() => onUpdateConfig({ charset: cid })}
                                className={`rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-white/[0.14] text-white ring-1 ring-white/40'
                                    : 'bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200'
                                }`}
                              >
                                <div className="text-xs font-medium whitespace-nowrap">
                                  {spec.label}
                                </div>
                                <div className="font-mono-tabular text-[10px] text-zinc-500 mt-0.5 truncate">
                                  {spec.sample}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Color Grading */}
                      <div className="space-y-1.5">
                        <span className="text-xs font-medium text-zinc-300">
                          Color Palette
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(Object.keys(COLOR_FILTERS) as ColorFilterId[])
                            .filter((fid) =>
                              config.activeSource.type === 'video'
                                ? fid !== 'scene'
                                : fid !== 'original',
                            )
                            .map((fid) => {
                              const filter = COLOR_FILTERS[fid];
                              const active = config.colorFilter === fid;
                              return (
                                <button
                                  key={fid}
                                  type="button"
                                  onClick={() => onUpdateConfig({ colorFilter: fid })}
                                  className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                    active
                                      ? 'bg-white/[0.15] text-white ring-1 ring-white/40'
                                      : 'bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200'
                                  }`}
                                >
                                  <span
                                    className="h-3 w-3 rounded-full shrink-0 border border-white/20"
                                    style={{ background: filter.swatch }}
                                    aria-hidden="true"
                                  />
                                  <span>{filter.label}</span>
                                </button>
                              );
                            })}
                        </div>
                      </div>

                      {/* Precision Sliders */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-0.5">
                        <label className="space-y-1.5 block">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-zinc-400">Cell Size</span>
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

                        <label className="space-y-1.5 block">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-zinc-400">Motion Speed</span>
                            <span className="font-mono-tabular text-zinc-200">
                              {config.speed.toFixed(2)}×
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

                        <label className="space-y-1.5 block">
                          <div className="flex items-center justify-between text-xs">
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

                      {/* Toggles + Measured Engine Efficiency */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/[0.07]">
                        <div className="flex items-center gap-4">
                          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={config.parallax}
                              onChange={(e) =>
                                onUpdateConfig({ parallax: e.target.checked })
                              }
                              className="h-3.5 w-3.5 rounded accent-white cursor-pointer"
                            />
                            <span>Mouse Parallax</span>
                          </label>

                          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={config.showClock}
                              onChange={(e) =>
                                onUpdateConfig({ showClock: e.target.checked })
                              }
                              className="h-3.5 w-3.5 rounded accent-white cursor-pointer"
                            />
                            <span>Desktop Clock</span>
                          </label>
                        </div>

                        {/* Real measured engine efficiency (unboxed tabular text) */}
                        <div className="font-mono-tabular text-[11px] text-zinc-400">
                          {stats.fps} fps · {stats.renderMs.toFixed(1)} ms · {stats.cols}×{stats.rows} · {stats.skippedPercent}% skipped
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom Action Strip */}
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/[0.08]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateConfig({ isPlaying: !config.isPlaying })}
                      className="flex items-center gap-1.5 rounded-xl bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.14] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {config.isPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          <span>Play</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateConfig({ zenMode: !config.zenMode })
                      }
                      className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        config.zenMode
                          ? 'bg-white text-zinc-950'
                          : 'bg-white/[0.05] text-zinc-300 hover:bg-white/[0.11]'
                      }`}
                      title="Auto-hide Dynamic Island into a top notch (H)"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>{config.zenMode ? 'Auto-Hide On' : 'Auto-Hide'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onCaptureSnapshot}
                      className="flex items-center gap-1.5 rounded-xl bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.11] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                      title="Save current ASCII frame as PNG"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>Snapshot</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleFullscreen}
                      className="flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-zinc-950 hover:bg-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
                      title="Fullscreen desktop wallpaper mode (F)"
                    >
                      {isFullscreen ? (
                        <>
                          <Minimize2 className="h-3.5 w-3.5" />
                          <span>Exit Fullscreen</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-3.5 w-3.5" />
                          <span>Fullscreen</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </>
  );
}
