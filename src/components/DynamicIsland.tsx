import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  BatteryLow,
  Check,
  Film,
  Gauge,
  Mic,
  Paperclip,
  Pause,
  Play,
  Search,
  SkipBack,
  SlidersHorizontal,
  Sparkles,
  Square,
  Timer,
  X,
} from 'lucide-react';
import {
  BatteryStatus,
  BuiltInSceneId,
  EngineStats,
  FileShelfItem,
  IslandAlert,
  LiveActivityId,
  TimerState,
  UploadedImageItem,
  UploadedVideoItem,
  WallpaperConfig,
} from '../types/wallpaper';
import { SCENE_MAP } from '../engine/scenes';
import { ControlTabId, ControlTabs } from './island/ControlTabs';
import { MagneticDropTray } from './island/FileShelf';
import { formatDuration, SpectrumBars, VoiceWaveBars } from './island/LiveActivities';
import { SpotlightDrawer } from './island/SpotlightDrawer';

interface DynamicIslandProps {
  config: WallpaperConfig;
  stats: EngineStats;
  videos: UploadedVideoItem[];
  images: UploadedImageItem[];
  activeVideo: UploadedVideoItem | null;
  activeImage: UploadedImageItem | null;
  externalMediaTitle: string | null;
  videoProgress: { current: number; duration: number };
  isExpanded: boolean;
  isSpotlightOpen: boolean;
  isFullscreen: boolean;
  isDraggingFile: boolean;
  liveAlert: IslandAlert | null;
  timer: TimerState;
  voiceRecording: boolean;
  voiceDurationSec: number;
  voiceLevels: [number, number, number, number];
  battery: BatteryStatus;
  shelfItems: FileShelfItem[];
  onToggleExpand: () => void;
  onCollapseAll: () => void;
  onOpenSpotlight: () => void;
  onDismissAlert: () => void;
  onUpdateConfig: (patch: Partial<WallpaperConfig>) => void;
  onSelectScene: (id: BuiltInSceneId) => void;
  onSelectVideo: (id: string) => void;
  onSelectImage: (id: string) => void;
  onDeleteVideo: (id: string) => void;
  onDeleteImage: (id: string) => void;
  onPrevSource: () => void;
  onNextSource: () => void;
  onUploadWallpaperFiles: (files: FileList | File[]) => void;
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
  onCopyText: (text: string, label?: string) => void;
  onPlayShelfWallpaper: (item: FileShelfItem) => void;
}

/** Concave macOS MacBook Pro display cutout ear fillet */
function NotchEar({ side, fill }: { side: 'left' | 'right'; fill: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none absolute top-0 ${
        side === 'left' ? '-left-[15px]' : '-right-[15px] -scale-x-100'
      }`}
    >
      <path d="M16 0H0C8.837 0 16 7.163 16 16V0Z" fill={fill} />
    </svg>
  );
}

export function DynamicIsland({
  config,
  stats,
  videos,
  images,
  activeVideo,
  activeImage,
  externalMediaTitle,
  videoProgress,
  isExpanded,
  isSpotlightOpen,
  isFullscreen,
  isDraggingFile,
  liveAlert,
  timer,
  voiceRecording,
  voiceDurationSec,
  voiceLevels,
  battery,
  shelfItems,
  onToggleExpand,
  onCollapseAll,
  onOpenSpotlight,
  onDismissAlert,
  onUpdateConfig,
  onSelectScene,
  onSelectVideo,
  onSelectImage,
  onDeleteVideo,
  onDeleteImage,
  onPrevSource,
  onNextSource,
  onUploadWallpaperFiles,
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
  onCopyText,
  onPlayShelfWallpaper,
}: DynamicIslandProps) {
  const [tab, setTab] = useState<ControlTabId>('activity');
  const [isPeeking, setIsPeeking] = useState(false);
  const [isIdleDimmed, setIsIdleDimmed] = useState(false);
  const [activeActivity, setActiveActivity] = useState<LiveActivityId>('media');
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  const islandRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const gestureRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    pointerType: string;
    swiped: boolean;
  }>({ active: false, startX: 0, startY: 0, pointerType: 'mouse', swiped: false });

  // Concurrent Live Activities stack
  const activityStack = useMemo<LiveActivityId[]>(() => {
    const list: LiveActivityId[] = ['media'];
    if (timer.running || (timer.mode === 'stopwatch' && timer.elapsedSec > 0)) list.push('timer');
    if (voiceRecording) list.push('voice');
    if (shelfItems.length > 0) list.push('shelf');
    return list;
  }, [timer.running, timer.mode, timer.elapsedSec, voiceRecording, shelfItems.length]);

  useEffect(() => {
    if (voiceRecording) setActiveActivity('voice');
  }, [voiceRecording]);

  useEffect(() => {
    if (!activityStack.includes(activeActivity)) setActiveActivity('media');
  }, [activityStack, activeActivity]);

  useEffect(() => {
    if (isExpanded || isSpotlightOpen) setIsPeeking(false);
  }, [isExpanded, isSpotlightOpen]);

  // 4-second inactivity auto-dim
  useEffect(() => {
    if (
      !config.idleAutoDim ||
      isExpanded ||
      isSpotlightOpen ||
      isPeeking ||
      isDraggingFile ||
      liveAlert
    ) {
      setIsIdleDimmed(false);
      return;
    }
    let id = window.setTimeout(() => setIsIdleDimmed(true), 4000);
    const wake = () => {
      setIsIdleDimmed(false);
      window.clearTimeout(id);
      id = window.setTimeout(() => setIsIdleDimmed(true), 4000);
    };
    window.addEventListener('pointermove', wake, { passive: true });
    window.addEventListener('pointerdown', wake, { passive: true });
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
    };
  }, [config.idleAutoDim, isExpanded, isSpotlightOpen, isPeeking, isDraggingFile, liveAlert]);

  // Outside click / tap collapses open drawers & touch peek
  useEffect(() => {
    if (!isExpanded && !isSpotlightOpen && !isPeeking) return;
    const onOutside = (e: PointerEvent) => {
      if (islandRef.current && !islandRef.current.contains(e.target as Node)) {
        setIsPeeking(false);
        if (isExpanded || isSpotlightOpen) onCollapseAll();
      }
    };
    window.addEventListener('pointerdown', onOutside);
    return () => window.removeEventListener('pointerdown', onOutside);
  }, [isExpanded, isSpotlightOpen, isPeeking, onCollapseAll]);

  const activeScene =
    config.activeSource.type === 'scene' ? SCENE_MAP[config.activeSource.id] : null;
  const activeTitle = externalMediaTitle
    ? externalMediaTitle
    : activeScene
      ? activeScene.name
      : activeVideo
        ? activeVideo.name.replace(/\.[^/.]+$/, '')
        : activeImage
          ? activeImage.name.replace(/\.[^/.]+$/, '')
          : 'Media';
  const activeAccent = activeScene ? activeScene.accent : '#38bdf8';
  const activeGradient = activeScene
    ? activeScene.previewGradient
    : 'linear-gradient(135deg, #0c192c 0%, #1d4ed8 55%, #0284c7 100%)';

  const fps = config.isPlaying ? stats.fps || (config.performance === 'eco' ? 30 : 60) : 0;
  const isDocked = config.notchStyle === 'docked';

  const mode: 'drop' | 'spotlight' | 'expanded' | 'alert' | 'peek' | 'idle' = isDraggingFile
    ? 'drop'
    : isSpotlightOpen
      ? 'spotlight'
      : isExpanded
        ? 'expanded'
        : liveAlert
          ? 'alert'
          : isPeeking
            ? 'peek'
            : 'idle';

  const isTucked = config.zenMode && mode === 'idle';
  const opacity = isTucked ? 0.58 : mode === 'idle' && isIdleDimmed ? 0.35 : 1;

  const skinClass =
    config.islandSkin === 'oled'
      ? isDocked
        ? 'island-surface-oled-docked'
        : 'island-surface-oled'
      : isDocked
        ? 'island-surface-glass-docked'
        : 'island-surface-glass';

  const earFill = config.islandSkin === 'oled' ? '#050507' : 'rgba(18, 18, 24, 0.62)';

  const borderRadius = isDocked
    ? mode === 'expanded' || mode === 'spotlight' || mode === 'drop'
      ? '0px 0px 26px 26px'
      : '0px 0px 20px 20px'
    : mode === 'expanded' || mode === 'spotlight'
      ? '26px'
      : mode === 'drop'
        ? '24px'
        : '9999px';

  // Unified mouse + touch gesture handlers (Horizontal Swipe + Vertical Pull-Down)
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode === 'expanded' || mode === 'spotlight' || mode === 'drop') return;
    gestureRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      pointerType: e.pointerType || 'mouse',
      swiped: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      setDragOffset({
        x: Math.max(-28, Math.min(28, dx * 0.45)),
        y: Math.max(-6, Math.min(26, dy * 0.45)),
      });
    }
  };

  const finishGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active) return;
    g.active = false;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    setDragOffset({ x: 0, y: 0 });

    // Vertical pull-down -> Spotlight Drawer
    if (dy > 32 && Math.abs(dy) > Math.abs(dx)) {
      g.swiped = true;
      onOpenSpotlight();
      return;
    }

    // Horizontal swipe -> Swipe-to-Hide alert OR cycle Live Activities
    if (Math.abs(dx) > 36 && Math.abs(dx) >= Math.abs(dy)) {
      g.swiped = true;
      if (mode === 'alert') {
        onDismissAlert();
      } else if (activityStack.length > 1) {
        const idx = activityStack.indexOf(activeActivity);
        const dir = dx < 0 ? 1 : -1;
        setActiveActivity(activityStack[(idx + dir + activityStack.length) % activityStack.length]);
      } else {
        if (dx < 0) onNextSource();
        else onPrevSource();
      }
    }
  };

  const handleIdleTap = () => {
    if (gestureRef.current.swiped) {
      gestureRef.current.swiped = false;
      return;
    }
    if (gestureRef.current.pointerType === 'touch') {
      setIsPeeking(true);
    } else {
      onToggleExpand();
    }
  };

  const renderAlertIcon = () => {
    const cls = 'h-3.5 w-3.5 shrink-0';
    if (!liveAlert) return null;
    if (liveAlert.kind === 'charging')
      return <BatteryCharging className={`${cls} text-emerald-400`} />;
    if (liveAlert.kind === 'low-battery')
      return <BatteryLow className={`${cls} text-amber-400`} />;
    if (liveAlert.kind === 'eco')
      return <Gauge className={cls} style={{ color: liveAlert.accent ?? '#34d399' }} />;
    if (liveAlert.kind === 'video')
      return <Film className={cls} style={{ color: liveAlert.accent ?? '#38bdf8' }} />;
    if (liveAlert.kind === 'timer')
      return <Timer className={cls} style={{ color: liveAlert.accent ?? '#fbbf24' }} />;
    if (liveAlert.kind === 'voice')
      return <Mic className={cls} style={{ color: liveAlert.accent ?? '#fb923c' }} />;
    if (liveAlert.kind === 'scene')
      return <Sparkles className={cls} style={{ color: liveAlert.accent ?? activeAccent }} />;
    return <Check className={cls} style={{ color: liveAlert.accent ?? '#f4f4f5' }} />;
  };

  const translateY = isTucked ? -19 : dragOffset.y;

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/ogg,video/*,image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            onUploadWallpaperFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Strictly pointer-events-none outer wrapper so clicks pass through to wallpaper */}
      <div
        className={`pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center px-3 ${
          isDocked ? 'pt-0' : 'pt-3'
        }`}
      >
        <div ref={islandRef} className="pointer-events-none flex items-start gap-2">
          {/* PRIMARY HARDWARE DYNAMIC ISLAND */}
          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishGesture}
            onPointerCancel={finishGesture}
            onPointerEnter={(e) => {
              if (e.pointerType !== 'touch' && mode === 'idle') setIsPeeking(true);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType !== 'touch') setIsPeeking(false);
            }}
            style={{
              opacity,
              transform: `translate3d(${dragOffset.x}px, ${translateY}px, 0)`,
              borderRadius,
            }}
            className={`pointer-events-auto relative island-motion select-none text-zinc-100 touch-none ${skinClass}`}
          >
            {isDocked && (
              <>
                <NotchEar side="left" fill={earFill} />
                <NotchEar side="right" fill={earFill} />
              </>
            )}

            {/* MAGNETIC DRAG-AND-DROP SPLIT TRAY */}
            {mode === 'drop' && (
              <MagneticDropTray
                onDropWallpaper={onUploadWallpaperFiles}
                onDropShelf={onPinFiles}
              />
            )}

            {/* PULL-DOWN SPOTLIGHT DRAWER */}
            {mode === 'spotlight' && (
              <SpotlightDrawer
                config={config}
                onClose={onCollapseAll}
                onSelectScene={onSelectScene}
                onUpdateConfig={onUpdateConfig}
                onToggleFullscreen={onToggleFullscreen}
                onStartTimerPreset={onStartTimerPreset}
                onToggleVoiceMemo={onToggleVoiceMemo}
                onCopyResult={(val) => onCopyText(val, `Copied ${val}`)}
              />
            )}

            {/* LIVE ACTIVITY MICRO-ALERT (Swipe horizontally to hide) */}
            {mode === 'alert' && liveAlert && (
              <div
                key={`alert-${liveAlert.id}`}
                className="island-enter flex h-[40px] min-w-[184px] max-w-[330px] items-center justify-between gap-2.5 px-3.5"
              >
                <button
                  type="button"
                  onClick={onToggleExpand}
                  className="flex min-w-0 items-center gap-2 text-left cursor-pointer focus-visible:outline-none"
                >
                  {renderAlertIcon()}
                  <div className="min-w-0 leading-tight">
                    <div className="truncate text-[12px] font-medium text-white">
                      {liveAlert.label}
                    </div>
                    {liveAlert.sublabel && (
                      <div className="truncate text-[10px] text-zinc-400">
                        {liveAlert.sublabel}
                      </div>
                    )}
                  </div>
                </button>
                {liveAlert.actionLabel && liveAlert.onAction && (
                  <button
                    type="button"
                    onClick={() => {
                      liveAlert.onAction?.();
                      onDismissAlert();
                    }}
                    className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[10.5px] font-semibold text-zinc-950 hover:bg-amber-300 shrink-0 cursor-pointer"
                  >
                    {liveAlert.actionLabel}
                  </button>
                )}
              </div>
            )}

            {/* STATE 1: AMBIENT IDLE PILL (~172px x 34px) + Multi-Stack Activity Switcher */}
            {mode === 'idle' && (
              <button
                key={`idle-${activeActivity}`}
                type="button"
                onClick={handleIdleTap}
                aria-label="Open Dynamic Island"
                className="island-enter flex h-[34px] min-w-[172px] max-w-[224px] items-center justify-between gap-2.5 px-3 cursor-pointer focus-visible:outline-none"
              >
                {activeActivity === 'timer' ? (
                  <>
                    <Timer className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                    <span className="font-mono-tabular text-[12px] font-medium text-amber-100">
                      {timer.mode === 'timer'
                        ? formatDuration(timer.remainingSec)
                        : formatDuration(timer.elapsedSec)}
                    </span>
                    <span className="text-[10px] text-zinc-400 shrink-0">
                      {timer.mode === 'timer' ? 'Focus' : 'Lap'}
                    </span>
                  </>
                ) : activeActivity === 'voice' ? (
                  <>
                    <Mic className="h-3.5 w-3.5 text-orange-400 shrink-0" />
                    <span className="font-mono-tabular text-[12px] font-medium text-orange-100">
                      {formatDuration(voiceDurationSec)}
                    </span>
                    <VoiceWaveBars levels={voiceLevels} active={voiceRecording} />
                  </>
                ) : activeActivity === 'shelf' ? (
                  <>
                    <Paperclip className="h-3.5 w-3.5 text-violet-300 shrink-0" />
                    <span className="truncate text-[12px] font-medium text-zinc-100">
                      Shelf · {shelfItems.length} pinned
                    </span>
                    <span className="tabular-nums text-[10.5px] text-zinc-400 shrink-0">
                      {fps}
                    </span>
                  </>
                ) : (
                  <>
                    <SpectrumBars playing={config.isPlaying} color={activeAccent} />
                    <span className="truncate text-[12px] font-medium tracking-[-0.01em] text-zinc-100">
                      {activeTitle}
                    </span>
                    <span className="tabular-nums text-[11px] font-medium text-zinc-400 shrink-0">
                      {config.isPlaying ? fps : 'II'}
                    </span>
                  </>
                )}

                {activityStack.length > 1 && (
                  <span className="flex items-center gap-[3px] shrink-0" aria-hidden="true">
                    {activityStack.map((id) => (
                      <span
                        key={id}
                        className={`h-1 w-1 rounded-full ${
                          id === activeActivity ? 'bg-white' : 'bg-white/30'
                        }`}
                      />
                    ))}
                  </span>
                )}
              </button>
            )}

            {/* STATE 2: QUICK-PEEK BAR (~330px x 42px) */}
            {mode === 'peek' && (
              <div
                key="peek"
                className="island-enter flex h-[42px] w-[min(330px,calc(100vw-24px))] items-center justify-between gap-2 px-3"
              >
                <button
                  type="button"
                  onClick={onToggleExpand}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer focus-visible:outline-none"
                >
                  <SpectrumBars playing={config.isPlaying} color={activeAccent} />
                  <span className="truncate text-[12.5px] font-medium text-white">
                    {activeTitle}
                  </span>
                  <span className="tabular-nums text-[11px] text-zinc-400 shrink-0">
                    {config.isPlaying ? `${fps} fps` : 'Paused'}
                  </span>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={onPrevSource}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-white/12 hover:text-white active:scale-95 transition-transform cursor-pointer"
                    title="Previous scene (←)"
                    aria-label="Previous scene"
                  >
                    <SkipBack className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ isPlaying: !config.isPlaying })}
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-zinc-950 hover:bg-zinc-200 active:scale-95 transition-transform cursor-pointer"
                    title={config.isPlaying ? 'Pause (Space)' : 'Play (Space)'}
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
                    onClick={onOpenSpotlight}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-white/12 hover:text-white active:scale-95 transition-transform cursor-pointer"
                    title="Spotlight Search (/ or Pull Down)"
                    aria-label="Open Spotlight Search"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleExpand}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-white/12 hover:text-white active:scale-95 transition-transform cursor-pointer"
                    title="Expand Control Center (Tab)"
                    aria-label="Expand Control Center"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* STATE 3: UNIFIED CONTROL CENTER (~380px wide, 4 segmented tabs) */}
            {mode === 'expanded' && (
              <div
                key="expanded"
                className="island-enter w-[min(380px,calc(100vw-24px))] p-3.5"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
                  <div className="flex items-center gap-0.5 rounded-full bg-white/[0.07] p-0.5">
                    {(['activity', 'scenes', 'ascii', 'system'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTab(t)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                          tab === t ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        {t === 'ascii' ? 'ASCII' : t}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={onOpenSpotlight}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.07] text-zinc-300 hover:bg-white/[0.15] hover:text-white cursor-pointer"
                      title="Spotlight Search (/)"
                      aria-label="Spotlight Search"
                    >
                      <Search className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onCollapseAll}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.07] text-zinc-300 hover:bg-white/[0.15] hover:text-white cursor-pointer"
                      title="Close (Esc)"
                      aria-label="Collapse Dynamic Island"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <ControlTabs
                  tab={tab}
                  config={config}
                  stats={stats}
                  activeTitle={activeTitle}
                  activeAccent={activeAccent}
                  activeGradient={activeGradient}
                  videos={videos}
                  images={images}
                  activeVideo={activeVideo}
                  videoProgress={videoProgress}
                  timer={timer}
                  voiceRecording={voiceRecording}
                  voiceDurationSec={voiceDurationSec}
                  voiceLevels={voiceLevels}
                  battery={battery}
                  shelfItems={shelfItems}
                  isFullscreen={isFullscreen}
                  onBrowseMedia={() => fileInputRef.current?.click()}
                  onUpdateConfig={onUpdateConfig}
                  onSelectScene={onSelectScene}
                  onSelectVideo={onSelectVideo}
                  onSelectImage={onSelectImage}
                  onDeleteVideo={onDeleteVideo}
                  onDeleteImage={onDeleteImage}
                  onPrevSource={onPrevSource}
                  onNextSource={onNextSource}
                  onSeekVideo={onSeekVideo}
                  onToggleFullscreen={onToggleFullscreen}
                  onCaptureSnapshot={onCaptureSnapshot}
                  onShowAlert={onShowAlert}
                  onStartTimerPreset={onStartTimerPreset}
                  onToggleTimerRunning={onToggleTimerRunning}
                  onResetTimer={onResetTimer}
                  onSwitchTimerMode={onSwitchTimerMode}
                  onToggleVoiceMemo={onToggleVoiceMemo}
                  onPinFiles={onPinFiles}
                  onPinSnippet={onPinSnippet}
                  onRemoveShelfItem={onRemoveShelfItem}
                  onCopySnippet={(txt) => onCopyText(txt, 'Copied snippet')}
                  onPlayShelfWallpaper={onPlayShelfWallpaper}
                />
              </div>
            )}
          </div>

          {/* MACOS 27 PRIVACY CAPSULE (Active Microphone Indicator beside the Island) */}
          {voiceRecording && !isDocked && (
            <button
              type="button"
              onClick={onToggleVoiceMemo}
              title="Microphone active — click to stop recording & save .webm"
              aria-label="Stop microphone recording"
              className={`pointer-events-auto island-capsule-enter flex h-[34px] items-center gap-1.5 rounded-full px-2.5 text-orange-400 cursor-pointer ${skinClass}`}
            >
              <span className="h-2 w-2 rounded-full bg-orange-400 shadow-[0_0_8px_rgba(251,146,60,0.85)]" />
              <Mic className="h-3.5 w-3.5" />
              <Square className="h-2 w-2 fill-current text-orange-300" />
            </button>
          )}
        </div>
      </div>
    </>
  );
}
