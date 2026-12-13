import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { AsciiRenderer } from '../../engine/AsciiRenderer';
import { EngineStats, WallpaperConfig } from '../../types/wallpaper';

export interface WallpaperCanvasHandle {
  captureSnapshot: () => string | null;
  requestFrame: () => void;
  resize: () => void;
}

interface WallpaperCanvasProps {
  config: WallpaperConfig;
  videoElement: HTMLVideoElement | null;
  imageElement: HTMLImageElement | null;
  onStats: (stats: EngineStats) => void;
  ignoreVisibilityPause?: boolean;
}

export const WallpaperCanvas = forwardRef<WallpaperCanvasHandle, WallpaperCanvasProps>(
  function WallpaperCanvas({ config, videoElement, imageElement, onStats, ignoreVisibilityPause = false }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const rendererRef = useRef<AsciiRenderer | null>(null);
    const onStatsRef = useRef(onStats);
    onStatsRef.current = onStats;

    useImperativeHandle(ref, () => ({
      captureSnapshot: () => {
        if (!rendererRef.current) return null;
        return rendererRef.current.captureSnapshotDataUrl();
      },
      requestFrame: () => {
        rendererRef.current?.requestFrame();
      },
      resize: () => {
        rendererRef.current?.resize();
      },
    }));

    // Initialize renderer once on mount
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const renderer = new AsciiRenderer(
        canvas,
        config,
        (stats) => {
          onStatsRef.current(stats);
        },
        { ignoreVisibilityPause },
      );
      rendererRef.current = renderer;
      renderer.setVideoElement(videoElement);
      renderer.setImageElement(imageElement);
      renderer.start();

      let resizeTimer: number | null = null;
      const handleResize = () => {
        if (resizeTimer !== null) window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
          renderer.resize();
        }, 80);
      };

      const handlePointerMove = (e: PointerEvent) => {
        const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
        renderer.setPointer(nx, ny);
      };

      const resizeObserver =
        typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
      resizeObserver?.observe(canvas);
      window.addEventListener('resize', handleResize);
      window.addEventListener('pointermove', handlePointerMove, { passive: true });

      return () => {
        if (resizeTimer !== null) window.clearTimeout(resizeTimer);
        resizeObserver?.disconnect();
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('pointermove', handlePointerMove);
        renderer.destroy();
        rendererRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Sync config updates without recreating canvas or atlas unnecessarily
    useEffect(() => {
      rendererRef.current?.updateConfig(config);
    }, [config]);

    // Sync hidden HTMLVideoElement bridge and listen for seek/data updates
    useEffect(() => {
      const renderer = rendererRef.current;
      renderer?.setVideoElement(videoElement);
      if (!videoElement) return;

      const handleFrameUpdate = () => rendererRef.current?.requestFrame();
      videoElement.addEventListener('loadedmetadata', handleFrameUpdate);
      videoElement.addEventListener('loadeddata', handleFrameUpdate);
      videoElement.addEventListener('canplay', handleFrameUpdate);
      videoElement.addEventListener('playing', handleFrameUpdate);
      videoElement.addEventListener('seeked', handleFrameUpdate);
      if (videoElement.readyState >= 2) handleFrameUpdate();
      return () => {
        videoElement.removeEventListener('loadedmetadata', handleFrameUpdate);
        videoElement.removeEventListener('loadeddata', handleFrameUpdate);
        videoElement.removeEventListener('canplay', handleFrameUpdate);
        videoElement.removeEventListener('playing', handleFrameUpdate);
        videoElement.removeEventListener('seeked', handleFrameUpdate);
      };
    }, [videoElement]);

    // Sync hidden HTMLImageElement bridge and redraw once decoded
    useEffect(() => {
      const renderer = rendererRef.current;
      renderer?.setImageElement(imageElement);
      if (!imageElement) return;

      const handleLoad = () => rendererRef.current?.requestFrame();
      imageElement.addEventListener('load', handleLoad);
      if (imageElement.complete && imageElement.naturalWidth > 0) handleLoad();
      return () => {
        imageElement.removeEventListener('load', handleLoad);
      };
    }, [imageElement]);

    return (
      <canvas
        ref={canvasRef}
        className="fixed inset-0 h-full w-full block select-none"
        aria-label="Live ASCII Wallpaper Canvas"
      />
    );
  },
);
