import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DesktopClock } from './components/DesktopClock';
import { DynamicIsland, IslandAlert } from './components/DynamicIsland';
import { WallpaperCanvas, WallpaperCanvasHandle } from './components/WallpaperCanvas';
import { BUILTIN_SCENES, SCENE_MAP } from './engine/scenes';
import {
  BuiltInSceneId,
  EngineStats,
  UploadedVideoItem,
  WallpaperConfig,
} from './types/wallpaper';

const STORAGE_KEY = 'kaze_ascii_wallpaper_v1';

const DEFAULT_CONFIG: WallpaperConfig = {
  activeSource: { type: 'scene', id: 'sakura-dusk' },
  charset: 'classic',
  performance: 'balanced',
  colorFilter: 'scene',
  cellSize: 13,
  contrast: 1.05,
  brightness: 0,
  speed: 1.0,
  parallax: true,
  isPlaying: true,
  zenMode: false,
  showClock: false,
  notchStyle: 'floating',
  videoMuted: true,
  videoLoop: true,
  videoPlaybackRate: 1,
};

function loadSavedConfig(): WallpaperConfig {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const baseConfig: WallpaperConfig = prefersReduced
    ? { ...DEFAULT_CONFIG, speed: 0.45, parallax: false }
    : DEFAULT_CONFIG;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return baseConfig;
    const parsed = JSON.parse(raw) as Partial<WallpaperConfig>;

    const safeSource =
      parsed.activeSource &&
      parsed.activeSource.type === 'scene' &&
      SCENE_MAP[parsed.activeSource.id]
        ? parsed.activeSource
        : baseConfig.activeSource;

    const safeFilter =
      safeSource.type === 'scene' && parsed.colorFilter === 'original'
        ? 'scene'
        : parsed.colorFilter ?? baseConfig.colorFilter;

    return {
      ...baseConfig,
      ...parsed,
      activeSource: safeSource,
      colorFilter: safeFilter,
      notchStyle: parsed.notchStyle === 'docked' ? 'docked' : 'floating',
      isPlaying: true,
    };
  } catch {
    return baseConfig;
  }
}

export default function App() {
  const [config, setConfig] = useState<WallpaperConfig>(loadSavedConfig);
  const [videos, setVideos] = useState<UploadedVideoItem[]>([]);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [liveAlert, setLiveAlert] = useState<IslandAlert | null>(null);
  const [videoProgress, setVideoProgress] = useState({ current: 0, duration: 0 });
  const [stats, setStats] = useState<EngineStats>({
    fps: 60,
    renderMs: 0.8,
    cols: 120,
    rows: 48,
    skippedPercent: 0,
    pausedByHidden: false,
  });

  const canvasHandleRef = useRef<WallpaperCanvasHandle | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoNode, setVideoNode] = useState<HTMLVideoElement | null>(null);
  const alertTimerRef = useRef<number | null>(null);
  const dragCounterRef = useRef(0);

  const activeVideo = useMemo(() => {
    if (config.activeSource.type !== 'video') return null;
    return videos.find((v) => v.id === config.activeSource.id) ?? null;
  }, [config.activeSource, videos]);

  const showAlert = useCallback((alert: IslandAlert) => {
    setLiveAlert(alert);
    if (alertTimerRef.current !== null) {
      window.clearTimeout(alertTimerRef.current);
    }
    alertTimerRef.current = window.setTimeout(() => {
      setLiveAlert(null);
    }, 1850);
  }, []);

  // Persist user preferences in localStorage
  useEffect(() => {
    try {
      const toStore: WallpaperConfig = {
        ...config,
        activeSource:
          config.activeSource.type === 'scene'
            ? config.activeSource
            : DEFAULT_CONFIG.activeSource,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
    } catch {
      // Ignore storage quota errors
    }
  }, [config]);

  // Clean up object URLs on unmount
  const videosRef = useRef(videos);
  videosRef.current = videos;
  useEffect(() => {
    return () => {
      for (const clip of videosRef.current) {
        URL.revokeObjectURL(clip.url);
      }
      if (alertTimerRef.current !== null) {
        window.clearTimeout(alertTimerRef.current);
      }
    };
  }, []);

  // Sync hidden <video> playback with active clip and config
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (!activeVideo) {
      video.pause();
      if (video.src) {
        video.removeAttribute('src');
        video.load();
      }
      setVideoProgress({ current: 0, duration: 0 });
      return;
    }

    if (video.src !== activeVideo.url) {
      video.src = activeVideo.url;
      video.load();
    }

    video.muted = config.videoMuted;
    video.loop = config.videoLoop;
    video.playbackRate = config.videoPlaybackRate;

    if (config.isPlaying) {
      video.play().catch(() => {
        video.muted = true;
        video.play().catch(() => undefined);
      });
    } else {
      video.pause();
    }
  }, [
    activeVideo,
    config.isPlaying,
    config.videoMuted,
    config.videoLoop,
    config.videoPlaybackRate,
  ]);

  // Track fullscreen changes
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const updateConfig = useCallback((patch: Partial<WallpaperConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectScene = useCallback(
    (id: BuiltInSceneId) => {
      const meta = SCENE_MAP[id];
      setConfig((prev) => ({
        ...prev,
        activeSource: { type: 'scene', id },
        colorFilter: prev.colorFilter === 'original' ? 'scene' : prev.colorFilter,
        isPlaying: true,
      }));
      showAlert({
        title: meta.name,
        subtitle: meta.category === 'anime' ? 'Anime Landscape' : 'Minimalist Landscape',
        accent: meta.accent,
      });
    },
    [showAlert],
  );

  const handleSelectVideo = useCallback(
    (id: string) => {
      const target = videos.find((v) => v.id === id);
      if (!target) return;
      setConfig((prev) => ({
        ...prev,
        activeSource: { type: 'video', id },
        colorFilter: prev.colorFilter === 'scene' ? 'original' : prev.colorFilter,
        isPlaying: true,
      }));
      showAlert({
        title: target.name.replace(/\.[^/.]+$/, ''),
        subtitle: 'Custom Video · ASCII Live',
        accent: '#38bdf8',
      });
    },
    [videos, showAlert],
  );

  const handleCycleSource = useCallback(
    (direction: 1 | -1 = 1) => {
      const sources: Array<
        { type: 'scene'; id: BuiltInSceneId } | { type: 'video'; id: string }
      > = [
        ...BUILTIN_SCENES.map((s) => ({ type: 'scene' as const, id: s.id })),
        ...videos.map((v) => ({ type: 'video' as const, id: v.id })),
      ];

      const currentIdx = sources.findIndex(
        (item) =>
          item.type === config.activeSource.type && item.id === config.activeSource.id,
      );
      const nextIdx = (currentIdx + direction + sources.length) % sources.length;
      const next = sources[nextIdx];

      if (next.type === 'scene') {
        handleSelectScene(next.id);
      } else {
        handleSelectVideo(next.id);
      }
    },
    [config.activeSource, videos, handleSelectScene, handleSelectVideo],
  );

  const handleUploadFiles = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter((f) => f.type.startsWith('video/'));
      if (files.length === 0) {
        showAlert({
          title: 'Unsupported File',
          subtitle: 'Drop an MP4, WebM, or MOV video',
          accent: '#fb7185',
        });
        return;
      }

      const created: UploadedVideoItem[] = files.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        url: URL.createObjectURL(file),
        sizeBytes: file.size,
        duration: 0,
        width: 0,
        height: 0,
        addedAt: Date.now(),
      }));

      setVideos((prev) => [...created, ...prev]);

      created.forEach((item) => {
        const probe = document.createElement('video');
        probe.preload = 'metadata';
        probe.src = item.url;
        probe.onloadedmetadata = () => {
          setVideos((prev) =>
            prev.map((v) =>
              v.id === item.id
                ? {
                    ...v,
                    duration: Number.isFinite(probe.duration) ? probe.duration : 0,
                    width: probe.videoWidth,
                    height: probe.videoHeight,
                  }
                : v,
            ),
          );
          probe.removeAttribute('src');
        };
      });

      const first = created[0];
      setConfig((prev) => ({
        ...prev,
        activeSource: { type: 'video', id: first.id },
        colorFilter: prev.colorFilter === 'scene' ? 'original' : prev.colorFilter,
        isPlaying: true,
      }));
      showAlert({
        title: first.name.replace(/\.[^/.]+$/, ''),
        subtitle: 'Playing locally in ASCII',
        accent: '#38bdf8',
      });
    },
    [showAlert],
  );

  const handleDeleteVideo = useCallback(
    (id: string) => {
      const target = videos.find((v) => v.id === id);
      if (target) {
        URL.revokeObjectURL(target.url);
      }
      setVideos((prev) => prev.filter((v) => v.id !== id));

      if (config.activeSource.type === 'video' && config.activeSource.id === id) {
        setConfig((prev) => ({
          ...prev,
          activeSource: { type: 'scene', id: 'sakura-dusk' },
          colorFilter: prev.colorFilter === 'original' ? 'scene' : prev.colorFilter,
        }));
      }
    },
    [videos, config.activeSource],
  );

  const handleSeekVideo = useCallback((seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = seconds;
    setVideoProgress((prev) => ({ ...prev, current: seconds }));
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => undefined);
    } else {
      document.exitFullscreen?.().catch(() => undefined);
    }
  }, []);

  const handleCaptureSnapshot = useCallback(() => {
    const dataUrl = canvasHandleRef.current?.captureSnapshot();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    const slug =
      config.activeSource.type === 'scene' ? config.activeSource.id : 'custom-video';
    link.download = `kaze-ascii-${slug}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showAlert({
      title: 'Snapshot Saved',
      subtitle: 'PNG downloaded',
      accent: '#34d399',
    });
  }, [config.activeSource, showAlert]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') {
          setIsExpanded(false);
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setConfig((prev) => ({ ...prev, isPlaying: !prev.isPlaying }));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleCycleSource(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleCycleSource(-1);
      } else if (e.key === 'Escape') {
        setIsExpanded(false);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        setIsExpanded((prev) => !prev);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleToggleFullscreen();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setConfig((prev) => {
          const nextZen = !prev.zenMode;
          showAlert({
            title: nextZen ? 'Auto-Hide On' : 'Auto-Hide Off',
            subtitle: nextZen ? 'Hover top edge to wake' : 'Island always visible',
          });
          return { ...prev, zenMode: nextZen };
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleCycleSource, handleToggleFullscreen, showAlert]);

  // Full-viewport drag & drop into the Dynamic Island
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current++;
      if (e.dataTransfer?.types.includes('Files')) {
        setIsDraggingFile(true);
      }
    };
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) {
        setIsDraggingFile(false);
      }
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDraggingFile(false);
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        handleUploadFiles(e.dataTransfer.files);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleUploadFiles]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#050507] select-none">
      {/* Hidden hardware-decoded HTML5 video bridge */}
      <video
        ref={(el) => {
          videoRef.current = el;
          setVideoNode(el);
        }}
        playsInline
        muted={config.videoMuted}
        loop={config.videoLoop}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          setVideoProgress({
            current: el.currentTime,
            duration: Number.isFinite(el.duration) ? el.duration : 0,
          });
        }}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          setVideoProgress({
            current: el.currentTime,
            duration: Number.isFinite(el.duration) ? el.duration : 0,
          });
        }}
        className="pointer-events-none fixed h-0 w-0 opacity-0"
        aria-hidden="true"
      />

      {/* Full-Viewport 60fps ASCII Live Wallpaper Canvas */}
      <WallpaperCanvas
        ref={canvasHandleRef}
        config={config}
        videoElement={videoNode}
        onStats={setStats}
      />

      {/* Subtle Drag-Over Frame */}
      {isDraggingFile && (
        <div
          className="pointer-events-none fixed inset-4 z-30 rounded-3xl border border-dashed border-sky-400/45 bg-black/25 backdrop-blur-[2px] transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* Apple-Authentic Pure-Black Dynamic Island */}
      <DynamicIsland
        config={config}
        stats={stats}
        videos={videos}
        activeVideo={activeVideo}
        videoProgress={videoProgress}
        isExpanded={isExpanded}
        isFullscreen={isFullscreen}
        isDraggingFile={isDraggingFile}
        liveAlert={liveAlert}
        onToggleExpand={() => setIsExpanded((prev) => !prev)}
        onCollapse={() => setIsExpanded(false)}
        onUpdateConfig={updateConfig}
        onSelectScene={handleSelectScene}
        onSelectVideo={handleSelectVideo}
        onPrevSource={() => handleCycleSource(-1)}
        onNextSource={() => handleCycleSource(1)}
        onUploadFiles={handleUploadFiles}
        onDeleteVideo={handleDeleteVideo}
        onSeekVideo={handleSeekVideo}
        onToggleFullscreen={handleToggleFullscreen}
        onCaptureSnapshot={handleCaptureSnapshot}
        onShowAlert={showAlert}
      />

      {/* Optional Minimalist Desktop Clock */}
      <DesktopClock visible={config.showClock} />
    </main>
  );
}
