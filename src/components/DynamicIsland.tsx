import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  BatteryLow,
  Check,
  Clock,
  Film,
  Gauge,
  Layers,
  Mic,
  Paperclip,
  Pause,
  Pin,
  Play,
  Search,
  SkipBack,
  SkipForward,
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
import { formatDuration, VoiceWaveBars } from './island/LiveActivities';
import { SpotlightDrawer } from './island/SpotlightDrawer';

const TABS: readonly ControlTabId[] = ['activity', 'scenes', 'ascii', 'system'];
const HOVER_DWELL_MS = 250;
const HOVER_LEAVE_GRACE_MS = 300;

function getCompactClock(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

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

/** Concave macOS MacBook Pro / Dex Notch display cutout ear fillet */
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
  const [isContextMenuOpen, setIsContextMenuOpen] = useState(false);
  const [isIdleDimmed, setIsIdleDimmed] = useState(false);
  const [isIdleShrunk, setIsIdleShrunk] = useState(false);
  const [activeActivity, setActiveActivity] = useState<LiveActivityId>('media');
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [magneticOffset, setMagneticOffset] = useState({ x: 0, y: 0 });
  const [clockText, setClockText] = useState<string>(() => getCompactClock());

  const islandRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hoverEnterTimerRef = useRef<number | null>(null);
  const hoverLeaveTimerRef = useRef<number | null>(null);
  const wheelCooldownRef = useRef<number>(0);

  const gestureRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    pointerType: string;
    swiped: boolean;
    context: 'collapsed' | 'expanded';
  }>({
    active: false,
    startX: 0,
    startY: 0,
    pointerType: 'mouse',
    swiped: false,
    context: 'collapsed',
  });

  const clearHoverTimers = useCallback(() => {
    if (hoverEnterTimerRef.current !== null) {
      window.clearTimeout(hoverEnterTimerRef.current);
      hoverEnterTimerRef.current = null;
    }
    if (hoverLeaveTimerRef.current !== null) {
      window.clearTimeout(hoverLeaveTimerRef.current);
      hoverLeaveTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearHoverTimers(), [clearHoverTimers]);

  // Live compact clock update for collapsed Dex Notch status bar
  useEffect(() => {
    const id = window.setInterval(() => setClockText(getCompactClock()), 15000);
    return () => window.clearInterval(id);
  }, []);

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
    if (isExpanded || isSpotlightOpen) {
      clearHoverTimers();
      setIsPeeking(false);
      setIsContextMenuOpen(false);
      setMagneticOffset({ x: 0, y: 0 });
    }
  }, [isExpanded, isSpotlightOpen, clearHoverTimers]);

  // 4-second inactivity auto-shrink & optional auto-dim
  useEffect(() => {
    const busy =
      isExpanded ||
      isSpotlightOpen ||
      isPeeking ||
      isContextMenuOpen ||
      isDraggingFile ||
      Boolean(liveAlert) ||
      timer.running ||
      voiceRecording;

    if (busy) {
      setIsIdleDimmed(false);
      setIsIdleShrunk(false);
      return;
    }

    let id = window.setTimeout(() => {
      setIsIdleShrunk(true);
      if (config.idleAutoDim) setIsIdleDimmed(true);
    }, 4000);

    const wake = () => {
      setIsIdleShrunk(false);
      setIsIdleDimmed(false);
      window.clearTimeout(id);
      id = window.setTimeout(() => {
        setIsIdleShrunk(true);
        if (config.idleAutoDim) setIsIdleDimmed(true);
      }, 4000);
    };

    window.addEventListener('pointermove', wake, { passive: true });
    window.addEventListener('pointerdown', wake, { passive: true });
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
    };
  }, [
    config.idleAutoDim,
    isExpanded,
    isSpotlightOpen,
    isPeeking,
    isContextMenuOpen,
    isDraggingFile,
    liveAlert,
    timer.running,
    voiceRecording,
  ]);

  // Subtle magnetic pull toward cursor when hovering near top-center notch
  useEffect(() => {
    if (isExpanded || isSpotlightOpen || isDraggingFile) {
      setMagneticOffset({ x: 0, y: 0 });
      return;
    }

    const onProximityMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || gestureRef.current.active) return;
      const centerX = window.innerWidth / 2;
      const centerY = 22;
      const dx = e.clientX - centerX;
      const dy = e.clientY - centerY;

      if (Math.abs(dx) < 130 && dy >= -10 && dy < 88) {
        const strength = 1 - Math.hypot(dx / 130, dy / 88);
        setMagneticOffset({
          x: Math.max(-7, Math.min(7, dx * 0.06 * strength)),
          y: Math.max(0, Math.min(4.5, dy * 0.06 * strength)),
        });
      } else {
        setMagneticOffset((prev) => (prev.x === 0 && prev.y === 0 ? prev : { x: 0, y: 0 }));
      }
    };

    window.addEventListener('pointermove', onProximityMove, { passive: true });
    return () => window.removeEventListener('pointermove', onProximityMove);
  }, [isExpanded, isSpotlightOpen, isDraggingFile]);

  // Outside click / tap collapses open drawers, quick menu & touch peek
  useEffect(() => {
    if (!isExpanded && !isSpotlightOpen && !isPeeking && !isContextMenuOpen) return;
    const onOutside = (e: PointerEvent) => {
      if (islandRef.current && !islandRef.current.contains(e.target as Node)) {
        clearHoverTimers();
        setIsPeeking(false);
        setIsContextMenuOpen(false);
        if (isExpanded || isSpotlightOpen) onCollapseAll();
      }
    };
    window.addEventListener('pointerdown', onOutside);
    return () => window.removeEventListener('pointerdown', onOutside);
  }, [isExpanded, isSpotlightOpen, isPeeking, isContextMenuOpen, onCollapseAll, clearHoverTimers]);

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
          : 'Wallpaper';

  // Plain "Wallpaper" label in collapsed/hover pill so it never mimics a music track title
  const pillLabel = externalMediaTitle || 'Wallpaper';
  const activeAccent = activeScene ? activeScene.accent : '#38bdf8';
  const activeGradient = activeScene
    ? activeScene.previewGradient
    : 'linear-gradient(135deg, #0c192c 0%, #1d4ed8 55%, #0284c7 100%)';

  const fps = config.isPlaying ? stats.fps || (config.performance === 'eco' ? 30 : 60) : 0;
  const isDocked = config.notchStyle === 'docked';

  const mode: 'drop' | 'spotlight' | 'expanded' | 'context' | 'alert' | 'peek' | 'idle' =
    isDraggingFile
      ? 'drop'
      : isSpotlightOpen
        ? 'spotlight'
        : isExpanded
          ? 'expanded'
          : isContextMenuOpen
            ? 'context'
            : liveAlert
              ? 'alert'
              : isPeeking
                ? 'peek'
                : 'idle';

  const isTucked = config.zenMode && mode === 'idle';
  const opacity = isTucked ? 0.62 : mode === 'idle' && isIdleDimmed ? 0.42 : 1;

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

  const cycleTab = useCallback((dir: 1 | -1) => {
    setTab((prev) => {
      const idx = TABS.indexOf(prev);
      return TABS[(idx + dir + TABS.length) % TABS.length];
    });
  }, []);

  // Unified mouse + touch gesture handlers (Drag-Down Expand, Drag-Up Collapse, Horizontal Swipe Tabs/Scenes)
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode === 'spotlight' || mode === 'drop') return;
    const target = e.target as HTMLElement | null;
    // Allow interactive sliders/inputs inside expanded panel to work normally
    if (mode === 'expanded' && target?.closest('input, textarea, select')) return;

    gestureRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      pointerType: e.pointerType || 'mouse',
      swiped: false,
      context: mode === 'expanded' ? 'expanded' : 'collapsed',
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      setDragOffset({
        x: Math.max(-28, Math.min(28, dx * 0.42)),
        y:
          g.context === 'expanded'
            ? Math.max(-26, Math.min(18, dy * 0.38))
            : Math.max(-14, Math.min(28, dy * 0.45)),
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

    if (g.context === 'expanded') {
      // Drag-up on expanded panel -> collapse back to resting notch
      if (dy < -28 && Math.abs(dy) > Math.abs(dx)) {
        g.swiped = true;
        onCollapseAll();
        return;
      }
      // Pull-down further on expanded header -> Spotlight Search
      if (dy > 44 && Math.abs(dy) > Math.abs(dx)) {
        g.swiped = true;
        onOpenSpotlight();
        return;
      }
      // Horizontal swipe when expanded -> switch Activity / Scenes / ASCII / System tabs
      if (Math.abs(dx) > 42 && Math.abs(dx) >= Math.abs(dy)) {
        g.swiped = true;
        cycleTab(dx < 0 ? 1 : -1);
      }
      return;
    }

    // Collapsed / Peek gestures:
    // Drag-down -> Expand Control Center
    if (dy > 26 && Math.abs(dy) > Math.abs(dx)) {
      g.swiped = true;
      clearHoverTimers();
      setIsPeeking(false);
      setIsContextMenuOpen(false);
      onToggleExpand();
      return;
    }

    // Drag-up on peek bar -> Collapse back to idle
    if (dy < -20 && Math.abs(dy) > Math.abs(dx)) {
      g.swiped = true;
      clearHoverTimers();
      setIsPeeking(false);
      setIsContextMenuOpen(false);
      return;
    }

    // Horizontal swipe -> Dismiss alert, cycle Live Activities, or switch wallpaper scene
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

  // Scroll wheel support on the notch
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const now = Date.now();
    if (now - wheelCooldownRef.current < 240) return;

    const absX = Math.abs(e.deltaX);
    const absY = Math.abs(e.deltaY);
    if (absX < 8 && absY < 8) return;

    if (mode === 'expanded') {
      // Horizontal wheel anywhere or vertical wheel on top header switches tabs
      const target = e.target as HTMLElement | null;
      const inHeader = Boolean(target?.closest('[data-island-header="true"]'));
      if (absX > absY || inHeader) {
        e.preventDefault();
        wheelCooldownRef.current = now;
        const delta = absX >= absY ? e.deltaX : e.deltaY;
        cycleTab(delta > 0 ? 1 : -1);
      }
      return;
    }

    if (mode === 'idle' || mode === 'peek') {
      e.preventDefault();
      wheelCooldownRef.current = now;
      if (absX > absY) {
        if (e.deltaX > 0) onNextSource();
        else onPrevSource();
      } else if (activityStack.length > 1) {
        const idx = activityStack.indexOf(activeActivity);
        const dir = e.deltaY > 0 ? 1 : -1;
        setActiveActivity(activityStack[(idx + dir + activityStack.length) % activityStack.length]);
      } else {
        if (e.deltaY > 0) onNextSource();
        else onPrevSource();
      }
    }
  };

  // Hover dwell delay (250ms in, 300ms out) so accidental mouse passes don't pop open
  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if (hoverLeaveTimerRef.current !== null) {
      window.clearTimeout(hoverLeaveTimerRef.current);
      hoverLeaveTimerRef.current = null;
    }
    if (mode === 'idle' && hoverEnterTimerRef.current === null) {
      hoverEnterTimerRef.current = window.setTimeout(() => {
        hoverEnterTimerRef.current = null;
        setIsPeeking(true);
      }, HOVER_DWELL_MS);
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if (hoverEnterTimerRef.current !== null) {
      window.clearTimeout(hoverEnterTimerRef.current);
      hoverEnterTimerRef.current = null;
    }
    if (isPeeking && hoverLeaveTimerRef.current === null) {
      hoverLeaveTimerRef.current = window.setTimeout(() => {
        hoverLeaveTimerRef.current = null;
        setIsPeeking(false);
      }, HOVER_LEAVE_GRACE_MS);
    }
  };

  const handleIdleTap = () => {
    if (gestureRef.current.swiped) {
      gestureRef.current.swiped = false;
      return;
    }
    clearHoverTimers();
    setIsContextMenuOpen(false);
    if (gestureRef.current.pointerType === 'touch' && mode === 'idle') {
      setIsPeeking(true);
    } else {
      onToggleExpand();
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    clearHoverTimers();
    setIsPeeking(false);
    if (isExpanded || isSpotlightOpen) {
      onCollapseAll();
    } else {
      setIsContextMenuOpen((prev) => !prev);
    }
  };

  // Direct file drop onto closed notch -> pin to FileShelf & open Activity tab
  const handleNotchDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer?.types.includes('Files')) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const handleNotchDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault();
    e.stopPropagation();
    onPinFiles(e.dataTransfer.files);
    setTab('activity');
    if (!isExpanded) onToggleExpand();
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

  const totalX = dragOffset.x + (gestureRef.current.active ? 0 : magneticOffset.x);
  const totalY =
    (isTucked ? -16 : 0) + dragOffset.y + (gestureRef.current.active ? 0 : magneticOffset.y);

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
          {/* PRIMARY HARDWARE DYNAMIC ISLAND / DEX NOTCH */}
          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishGesture}
            onPointerCancel={finishGesture}
            onPointerEnter={handlePointerEnter}
            onPointerLeave={handlePointerLeave}
            onWheel={handleWheel}
            onContextMenu={handleContextMenu}
            onDragOver={handleNotchDragOver}
            onDrop={handleNotchDrop}
            style={{
              opacity,
              transform: `translate3d(${totalX}px, ${totalY}px, 0)`,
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

            {/* RIGHT-CLICK QUICK ACTIONS BAR */}
            {mode === 'context' && (
              <div
                key="context-menu"
                className="island-enter flex h-[40px] items-center gap-1 px-2.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    onUpdateConfig({ isPlaying: !config.isPlaying });
                    setIsContextMenuOpen(false);
                  }}
                  className="flex h-7 items-center gap-1 rounded-full bg-white text-zinc-950 px-2.5 text-[11px] font-medium hover:bg-zinc-200 cursor-pointer"
                >
                  {config.isPlaying ? <Pause className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
                  <span>{config.isPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNextSource();
                    setIsContextMenuOpen(false);
                  }}
                  className="flex h-7 items-center gap-1 rounded-full bg-white/[0.08] px-2.5 text-[11px] text-zinc-200 hover:bg-white/[0.16] cursor-pointer"
                  title="Next Wallpaper"
                >
                  <SkipForward className="h-3 w-3" />
                  <span>Next</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateConfig({ notchStyle: isDocked ? 'floating' : 'docked' });
                    setIsContextMenuOpen(false);
                  }}
                  className="flex h-7 items-center gap-1 rounded-full bg-white/[0.08] px-2.5 text-[11px] text-zinc-200 hover:bg-white/[0.16] cursor-pointer"
                  title="Toggle Docked Notch / Floating Pill"
                >
                  <Layers className="h-3 w-3" />
                  <span>{isDocked ? 'Float' : 'Dock'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsContextMenuOpen(false);
                    onToggleExpand();
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.08] text-zinc-200 hover:bg-white/[0.16] cursor-pointer"
                  title="Pin Expanded Panel"
                  aria-label="Pin Expanded Panel"
                >
                  <Pin className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsContextMenuOpen(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.12] hover:text-white cursor-pointer"
                  aria-label="Close quick menu"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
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

            {/* STATE 1: DEX NOTCH RESTING / AUTO-SHRUNK PILL + COMPACT LIVE INDICATORS */}
            {mode === 'idle' && (
              <button
                key={`idle-${activeActivity}`}
                type="button"
                onClick={handleIdleTap}
                aria-label="Open Dynamic Island"
                className={`island-enter flex items-center justify-between gap-2.5 cursor-pointer focus-visible:outline-none transition-all duration-300 ${
                  isIdleShrunk
                    ? 'h-[27px] min-w-[152px] max-w-[206px] px-2.5'
                    : 'h-[34px] min-w-[186px] max-w-[244px] px-3'
                }`}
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
                      Shelf · {shelfItems.length}
                    </span>
                    <span className="font-mono-tabular text-[10.5px] text-zinc-400 shrink-0">
                      {clockText}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: config.isPlaying ? activeAccent : '#71717a',
                          boxShadow: config.isPlaying ? `0 0 8px ${activeAccent}` : 'none',
                        }}
                      />
                      <span className="truncate text-[12px] font-medium tracking-[-0.01em] text-zinc-100">
                        {pillLabel}
                      </span>
                    </span>

                    <span className="flex items-center gap-1.5 shrink-0">
                      {!isIdleShrunk && (
                        <span className="tabular-nums text-[10.5px] font-medium text-zinc-400">
                          {config.isPlaying ? `${fps}` : 'II'}
                        </span>
                      )}
                      <span className="font-mono-tabular text-[10.5px] text-zinc-400">
                        {clockText}
                      </span>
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

            {/* STATE 2: QUICK-PEEK BAR (Opens after 250ms hover dwell) */}
            {mode === 'peek' && (
              <div
                key="peek"
                className="island-enter flex h-[42px] w-[min(336px,calc(100vw-24px))] items-center justify-between gap-2 px-3"
              >
                <button
                  type="button"
                  onClick={onToggleExpand}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer focus-visible:outline-none"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: activeAccent }} />
                  <span className="truncate text-[12.5px] font-medium text-white">
                    {pillLabel}
                  </span>
                  <span className="tabular-nums text-[11px] text-zinc-400 shrink-0">
                    {config.isPlaying ? `${fps} fps` : 'Paused'}
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1 font-mono-tabular text-[10.5px] text-zinc-500 shrink-0">
                    <Clock className="h-2.5 w-2.5" />
                    {clockText}
                  </span>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={onPrevSource}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-white/12 hover:text-white active:scale-95 transition-transform cursor-pointer"
                    title="Previous scene"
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
                    title="Pin Control Center (Tab)"
                    aria-label="Expand Control Center"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* STATE 3: UNIFIED CONTROL CENTER (4 segmented tabs, swipeable & scrollable) */}
            {mode === 'expanded' && (
              <div
                key="expanded"
                className="island-enter w-[min(380px,calc(100vw-24px))] p-3.5"
              >
                <div
                  data-island-header="true"
                  className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]"
                >
                  <div className="flex items-center gap-0.5 rounded-full bg-white/[0.07] p-0.5">
                    {TABS.map((t) => (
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
                      title="Collapse (Esc or Drag Up)"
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