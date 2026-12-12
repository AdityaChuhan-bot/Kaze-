import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DesktopClock } from './components/DesktopClock';
import { DynamicIsland } from './components/DynamicIsland';
import { WallpaperCanvas, WallpaperCanvasHandle } from './components/WallpaperCanvas';
import { BUILTIN_SCENES, SCENE_MAP } from './engine/scenes';
import { useIslandActivities } from './hooks/useIslandActivities';
import {
  ActiveSource,
  BuiltInSceneId,
  EngineStats,
  FileShelfItem,
  IslandAlert,
  UploadedImageItem,
  UploadedVideoItem,
  WallpaperConfig,
} from './types/wallpaper';

const STORAGE_KEY = 'kaze_ascii_wallpaper_v3';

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
  idleAutoDim: true,
  islandSkin: 'glass',
  notchStyle: 'floating',
  showClock: false,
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

    const safeSource: ActiveSource =
      parsed.activeSource &&
      parsed.activeSource.type === 'scene' &&
      SCENE_MAP[parsed.activeSource.id]
        ? parsed.activeSource
        : baseConfig.activeSource;

    const validFilters = new Set(['scene', 'original', 'monochrome', 'sakura', 'matrix', 'amber']);
    const rawFilter =
      parsed.colorFilter && validFilters.has(parsed.colorFilter)
        ? parsed.colorFilter
        : baseConfig.colorFilter;
    const safeFilter = safeSource.type === 'scene' && rawFilter === 'original' ? 'scene' : rawFilter;

    return {
      ...baseConfig,
      ...parsed,
      activeSource: safeSource,
      colorFilter: safeFilter,
      islandSkin: parsed.islandSkin === 'oled' ? 'oled' : 'glass',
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
  const [images, setImages] = useState<UploadedImageItem[]>([]);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isSpotlightOpen, setIsSpotlightOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [liveAlert, setLiveAlert] = useState<IslandAlert | null>(null);
  const [externalMediaTitle, setExternalMediaTitle] = useState<string | null>(null);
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
  const [imageNode, setImageNode] = useState<HTMLImageElement | null>(null);
  const alertTimerRef = useRef<number | null>(null);
  const alertSeqRef = useRef(0);
  const dragCounterRef = useRef(0);

  const activeVideo = useMemo(() => {
    if (config.activeSource.type !== 'video') return null;
    return videos.find((v) => v.id === config.activeSource.id) ?? null;
  }, [config.activeSource, videos]);

  const activeImage = useMemo(() => {
    if (config.activeSource.type !== 'image') return null;
    return images.find((img) => img.id === config.activeSource.id) ?? null;
  }, [config.activeSource, images]);

  const dismissAlert = useCallback(() => {
    if (alertTimerRef.current !== null) {
      window.clearTimeout(alertTimerRef.current);
      alertTimerRef.current = null;
    }
    setLiveAlert(null);
  }, []);

  const showAlert = useCallback((alert: Omit<IslandAlert, 'id'>) => {
    const id = ++alertSeqRef.current;
    setLiveAlert({ ...alert, id });
    if (alertTimerRef.current !== null) window.clearTimeout(alertTimerRef.current);
    // Low-battery actionable alerts linger briefly longer (4.5s), micro-alerts last 1.8s
    const ttl = alert.actionLabel ? 4500 : 1800;
    alertTimerRef.current = window.setTimeout(() => {
      setLiveAlert((cur) => (cur?.id === id ? null : cur));
    }, ttl);
  }, []);

  const enableEcoFromAlert = useCallback(() => {
    setConfig((prev) => ({ ...prev, performance: 'eco' }));
    showAlert({ label: 'Eco 30 FPS Enabled', kind: 'eco', accent: '#34d399' });
  }, [showAlert]);

  const activities = useIslandActivities({
    onAlert: showAlert,
    onEnableEco: enableEcoFromAlert,
  });

  // Optional Electron desktop media session bridge
  useEffect(() => {
    if (!window.electronAPI?.onMediaMetadata) return;
    return window.electronAPI.onMediaMetadata((meta) => {
      setExternalMediaTitle(meta.title || null);
    });
  }, []);

  // Persist user settings in localStorage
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
      // Ignore quota errors
    }
  }, [config]);

  // Cleanup object URLs on unmount
  const videosRef = useRef(videos);
  videosRef.current = videos;
  const imagesRef = useRef(images);
  imagesRef.current = images;
  useEffect(() => {
    return () => {
      videosRef.current.forEach((v) => URL.revokeObjectURL(v.url));
      imagesRef.current.forEach((img) => URL.revokeObjectURL(img.url));
      if (alertTimerRef.current !== null) window.clearTimeout(alertTimerRef.current);
    };
  }, []);

  // Sync hidden HTML5 video element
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

  // Sync static HTMLImageElement for image-to-ASCII mode
  useEffect(() => {
    if (!activeImage) {
      setImageNode(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      setImageNode(img);
      canvasHandleRef.current?.requestFrame();
    };
    img.src = activeImage.url;
  }, [activeImage]);

  // Track Fullscreen API state
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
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
      showAlert({ label: meta.name, kind: 'scene', accent: meta.accent });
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
        label: target.name.replace(/\.[^/.]+$/, ''),
        kind: 'video',
        accent: '#38bdf8',
      });
    },
    [videos, showAlert],
  );

  const handleSelectImage = useCallback(
    (id: string) => {
      const target = images.find((img) => img.id === id);
      if (!target) return;
      setConfig((prev) => ({
        ...prev,
        activeSource: { type: 'image', id },
        colorFilter: prev.colorFilter === 'scene' ? 'original' : prev.colorFilter,
        isPlaying: true,
      }));
      showAlert({
        label: target.name.replace(/\.[^/.]+$/, ''),
        kind: 'scene',
        accent: '#f472b6',
      });
    },
    [images, showAlert],
  );

  const handleCycleSource = useCallback(
    (direction: 1 | -1 = 1) => {
      const sources: ActiveSource[] = [
        ...BUILTIN_SCENES.map((s) => ({ type: 'scene' as const, id: s.id })),
        ...videos.map((v) => ({ type: 'video' as const, id: v.id })),
        ...images.map((img) => ({ type: 'image' as const, id: img.id })),
      ];

      const idx = sources.findIndex(
        (item) => item.type === config.activeSource.type && item.id === config.activeSource.id,
      );
      const next = sources[(idx + direction + sources.length) % sources.length];

      if (next.type === 'scene') handleSelectScene(next.id);
      else if (next.type === 'video') handleSelectVideo(next.id);
      else handleSelectImage(next.id);
    },
    [config.activeSource, videos, images, handleSelectScene, handleSelectVideo, handleSelectImage],
  );

  const handleUploadWallpaperFiles = useCallback(
    (fileList: FileList | File[]) => {
      const all = Array.from(fileList);
      const videoFiles = all.filter((f) => f.type.startsWith('video/'));
      const imageFiles = all.filter((f) => f.type.startsWith('image/'));

      if (videoFiles.length === 0 && imageFiles.length === 0) {
        // Non-media file dropped onto wallpaper zone -> pin gently to File Shelf instead
        if (all.length > 0) activities.pinFilesToShelf(all);
        return;
      }

      if (videoFiles.length > 0) {
        const created: UploadedVideoItem[] = videoFiles.map((file) => ({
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
          label: first.name.replace(/\.[^/.]+$/, ''),
          sublabel: 'Playing video in ASCII',
          kind: 'video',
          accent: '#38bdf8',
        });
        return;
      }

      const createdImages: UploadedImageItem[] = imageFiles.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        url: URL.createObjectURL(file),
        sizeBytes: file.size,
        addedAt: Date.now(),
      }));
      setImages((prev) => [...createdImages, ...prev]);

      const firstImg = createdImages[0];
      setConfig((prev) => ({
        ...prev,
        activeSource: { type: 'image', id: firstImg.id },
        colorFilter: prev.colorFilter === 'scene' ? 'original' : prev.colorFilter,
        isPlaying: true,
      }));
      showAlert({
        label: firstImg.name.replace(/\.[^/.]+$/, ''),
        sublabel: 'Rendered image in ASCII',
        kind: 'scene',
        accent: '#f472b6',
      });
    },
    [activities, showAlert],
  );

  const handlePlayShelfWallpaper = useCallback(
    (item: FileShelfItem) => {
      if (!item.url) return;
      if (item.mimeType.startsWith('video/')) {
        const id = `shelf-vid-${item.id}`;
        setVideos((prev) =>
          prev.some((v) => v.id === id)
            ? prev
            : [
                {
                  id,
                  name: item.name,
                  url: item.url!,
                  sizeBytes: item.sizeBytes,
                  duration: 0,
                  width: 0,
                  height: 0,
                  addedAt: Date.now(),
                },
                ...prev,
              ],
        );
        setConfig((prev) => ({
          ...prev,
          activeSource: { type: 'video', id },
          colorFilter: prev.colorFilter === 'scene' ? 'original' : prev.colorFilter,
          isPlaying: true,
        }));
        showAlert({ label: item.name, kind: 'video', accent: '#38bdf8' });
      } else if (item.mimeType.startsWith('image/')) {
        const id = `shelf-img-${item.id}`;
        setImages((prev) =>
          prev.some((i) => i.id === id)
            ? prev
            : [
                {
                  id,
                  name: item.name,
                  url: item.url!,
                  sizeBytes: item.sizeBytes,
                  addedAt: Date.now(),
                },
                ...prev,
              ],
        );
        setConfig((prev) => ({
          ...prev,
          activeSource: { type: 'image', id },
          colorFilter: prev.colorFilter === 'scene' ? 'original' : prev.colorFilter,
          isPlaying: true,
        }));
        showAlert({ label: item.name, kind: 'scene', accent: '#f472b6' });
      }
    },
    [showAlert],
  );

  const handleDeleteVideo = useCallback(
    (id: string) => {
      const target = videos.find((v) => v.id === id);
      if (target && !id.startsWith('shelf-')) URL.revokeObjectURL(target.url);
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

  const handleDeleteImage = useCallback(
    (id: string) => {
      const target = images.find((img) => img.id === id);
      if (target && !id.startsWith('shelf-')) URL.revokeObjectURL(target.url);
      setImages((prev) => prev.filter((img) => img.id !== id));

      if (config.activeSource.type === 'image' && config.activeSource.id === id) {
        setConfig((prev) => ({
          ...prev,
          activeSource: { type: 'scene', id: 'sakura-dusk' },
          colorFilter: prev.colorFilter === 'original' ? 'scene' : prev.colorFilter,
        }));
      }
    },
    [images, config.activeSource],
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
      config.activeSource.type === 'scene' ? config.activeSource.id : 'custom-ascii';
    link.download = `kaze-ascii-${slug}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showAlert({ label: 'Snapshot Saved', kind: 'system', accent: '#34d399' });
  }, [config.activeSource, showAlert]);

  const handleCopyText = useCallback(
    (text: string, label = 'Copied to clipboard') => {
      navigator.clipboard?.writeText(text).catch(() => undefined);
      showAlert({ label, kind: 'system', accent: '#34d399' });
    },
    [showAlert],
  );

  const collapseAll = useCallback(() => {
    setIsExpanded(false);
    setIsSpotlightOpen(false);
  }, []);

  const openSpotlight = useCallback(() => {
    setIsExpanded(false);
    setIsSpotlightOpen(true);
  }, []);

  // Global keyboard shortcuts (Space, ←/→, Tab, H, F, Ctrl+Space, /, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
        e.preventDefault();
        setIsExpanded(false);
        setIsSpotlightOpen((prev) => !prev);
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') collapseAll();
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        openSpotlight();
      } else if (e.code === 'Space') {
        e.preventDefault();
        setConfig((prev) => {
          const nextPlaying = !prev.isPlaying;
          showAlert({ label: nextPlaying ? 'Playing' : 'Paused', kind: 'system' });
          return { ...prev, isPlaying: nextPlaying };
        });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleCycleSource(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleCycleSource(-1);
      } else if (e.key === 'Escape') {
        collapseAll();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        setIsSpotlightOpen(false);
        setIsExpanded((prev) => !prev);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleToggleFullscreen();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setConfig((prev) => {
          const nextZen = !prev.zenMode;
          showAlert({
            label: nextZen ? 'Auto-Hide On' : 'Auto-Hide Off',
            kind: 'system',
          });
          return { ...prev, zenMode: nextZen };
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [collapseAll, openSpotlight, handleCycleSource, handleToggleFullscreen, showAlert]);

  // Global drag-and-drop detection (opens split MagneticDropTray inside Dynamic Island)
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current++;
      if (e.dataTransfer?.types.includes('Files')) setIsDraggingFile(true);
    };
    const onDragOver = (e: DragEvent) => e.preventDefault();
    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) setIsDraggingFile(false);
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDraggingFile(false);
      // Fallback drop anywhere outside the two specific magnetic drop zones
      if (e.dataTransfer?.files?.length) {
        handleUploadWallpaperFiles(e.dataTransfer.files);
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
  }, [handleUploadWallpaperFiles]);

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
        imageElement={imageNode}
        onStats={setStats}
      />

      {/* Subtle Drag-Over Frame (pointer-events-none so drops hit island or window) */}
      {isDraggingFile && (
        <div
          className="pointer-events-none fixed inset-4 z-30 rounded-3xl border border-dashed border-sky-400/40 bg-black/20 transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* macOS 27 / MacBook Pro Dynamic Island */}
      <DynamicIsland
        config={config}
        stats={stats}
        videos={videos}
        images={images}
        activeVideo={activeVideo}
        activeImage={activeImage}
        externalMediaTitle={externalMediaTitle}
        videoProgress={videoProgress}
        isExpanded={isExpanded}
        isSpotlightOpen={isSpotlightOpen}
        isFullscreen={isFullscreen}
        isDraggingFile={isDraggingFile}
        liveAlert={liveAlert}
        timer={activities.timer}
        voiceRecording={activities.voiceRecording}
        voiceDurationSec={activities.voiceDurationSec}
        voiceLevels={activities.voiceLevels}
        battery={activities.battery}
        shelfItems={activities.shelfItems}
        onToggleExpand={() => {
          setIsSpotlightOpen(false);
          setIsExpanded((prev) => !prev);
        }}
        onCollapseAll={collapseAll}
        onOpenSpotlight={openSpotlight}
        onDismissAlert={dismissAlert}
        onUpdateConfig={updateConfig}
        onSelectScene={handleSelectScene}
        onSelectVideo={handleSelectVideo}
        onSelectImage={handleSelectImage}
        onDeleteVideo={handleDeleteVideo}
        onDeleteImage={handleDeleteImage}
        onPrevSource={() => handleCycleSource(-1)}
        onNextSource={() => handleCycleSource(1)}
        onUploadWallpaperFiles={(files) => {
          dragCounterRef.current = 0;
          setIsDraggingFile(false);
          handleUploadWallpaperFiles(files);
        }}
        onSeekVideo={handleSeekVideo}
        onToggleFullscreen={handleToggleFullscreen}
        onCaptureSnapshot={handleCaptureSnapshot}
        onShowAlert={showAlert}
        onStartTimerPreset={activities.startTimerPreset}
        onToggleTimerRunning={activities.toggleTimerRunning}
        onResetTimer={activities.resetTimer}
        onSwitchTimerMode={activities.switchTimerMode}
        onToggleVoiceMemo={activities.startVoiceMemo}
        onPinFiles={(files) => {
          dragCounterRef.current = 0;
          setIsDraggingFile(false);
          activities.pinFilesToShelf(files);
        }}
        onPinSnippet={activities.pinSnippetToShelf}
        onRemoveShelfItem={activities.removeShelfItem}
        onCopyText={handleCopyText}
        onPlayShelfWallpaper={handlePlayShelfWallpaper}
      />

      {/* Desktop Clock synced with Live Island Timer / Stopwatch */}
      <DesktopClock visible={config.showClock} timer={activities.timer} />
    </main>
  );
}
