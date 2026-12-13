import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import type {
  BuiltInSceneId,
  DisplayWallpaperPayload,
  MonitorWallpaperConfig,
  WallpaperConfig,
  WallpaperPositionMode,
} from '../types/wallpaper'
import type { WallpaperCanvasHandle } from '../components/wallpaper/WallpaperCanvas'
import { applyTimeOfDay } from '../lib/timeOfDay'

const WallpaperCanvas = dynamic(
  () => import('../components/wallpaper/WallpaperCanvas').then((m) => m.WallpaperCanvas),
  { ssr: false },
)

const DEFAULT_ASCII_CONFIG: WallpaperConfig = {
  activeSource: { type: 'scene', id: 'sakura-dusk' },
  charset: 'classic',
  performance: 'balanced',
  colorFilter: 'scene',
  cellSize: 12,
  contrast: 1,
  brightness: 0,
  speed: 1,
  parallax: false,
  isPlaying: true,
  zenMode: true,
  idleAutoDim: false,
  islandSkin: 'glass',
  notchStyle: 'floating',
  showClock: false,
  videoMuted: true,
  videoLoop: true,
  videoPlaybackRate: 1,
}

const OBJECT_POSITION_MAP: Record<WallpaperPositionMode, string> = {
  center: 'center center',
  top: 'center top',
  bottom: 'center bottom',
  left: 'left center',
  right: 'right center',
}

const HIDDEN_MEDIA_STYLE: React.CSSProperties = {
  position: 'fixed',
  top: 0,
  left: 0,
  width: 1,
  height: 1,
  opacity: 0,
  pointerEvents: 'none',
}

function getQueryDisplayId(): string {
  if (typeof window === 'undefined') return 'primary'
  const params = new URLSearchParams(window.location.search)
  return params.get('displayId') || 'primary'
}

function buildAsciiConfig(
  monitorConfig: MonitorWallpaperConfig,
  isPlaying: boolean,
): WallpaperConfig {
  const activeSource: WallpaperConfig['activeSource'] =
    monitorConfig.sourceType === 'video' && monitorConfig.filePath
      ? { type: 'video', id: monitorConfig.filePath }
      : monitorConfig.sourceType === 'image' && monitorConfig.filePath
        ? { type: 'image', id: monitorConfig.filePath }
        : { type: 'scene', id: (monitorConfig.sceneId as BuiltInSceneId) || 'sakura-dusk' }

  return {
    ...DEFAULT_ASCII_CONFIG,
    ...(monitorConfig.asciiConfig ?? {}),
    activeSource,
    isPlaying,
    videoMuted: monitorConfig.muted,
    videoLoop: monitorConfig.loop,
    videoPlaybackRate: monitorConfig.playbackRate || 1,
  }
}

export default function WallpaperPage() {
  const [displayId, setDisplayId] = useState<string>('primary')
  const [payload, setPayload] = useState<DisplayWallpaperPayload | null>(null)
  const [asciiConfig, setAsciiConfig] = useState<WallpaperConfig>(DEFAULT_ASCII_CONFIG)
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null)
  const [imageEl, setImageEl] = useState<HTMLImageElement | null>(null)
  const canvasRef = useRef<WallpaperCanvasHandle | null>(null)
  const lastRestartNonceRef = useRef<number>(0)
  const lastSyncedKeyRef = useRef<string>('')

  useEffect(() => {
    setDisplayId(getQueryDisplayId())
  }, [])

  const reportMedia = useCallback(
    (ok: boolean, error?: string) => {
      window.bridge?.send('wallpaper:reportMediaStatus', {
        displayId,
        ok,
        error: error ?? null,
      })
    },
    [displayId],
  )

  // Fetch initial per-display state and subscribe to updates for THIS display only.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const targetDisplayId = getQueryDisplayId()
    setDisplayId(targetDisplayId)

    if (!window.bridge) {
      setPayload({
        displayId: targetDisplayId,
        enabled: true,
        mode: 'independent',
        config: {
          sourceType: 'scene',
          filePath: null,
          sceneId: 'sakura-dusk',
          renderStyle: 'ascii',
          isPlaying: true,
          loop: true,
          muted: true,
          volume: 0.5,
          playbackRate: 1,
          scaleMode: 'cover',
          position: 'center',
          restartNonce: 0,
        },
        mediaUrl: null,
        mediaError: null,
        paused: false,
        syncEpoch: Date.now(),
        dynamicElementEnabled: false,
        latitude: null,
        longitude: null,
        display: null,
      })
      return
    }

    let cancelled = false
    window.bridge
      .invoke<DisplayWallpaperPayload>('wallpaper:getDisplayState', targetDisplayId)
      .then((next) => {
        if (!cancelled && next) setPayload(next)
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          reportMedia(false, error instanceof Error ? error.message : 'Failed to load wallpaper state')
        }
      })

    const offDisplayState = window.bridge.on<DisplayWallpaperPayload>('wallpaper:displayState', (next) => {
      if (next && (!next.displayId || next.displayId === targetDisplayId)) {
        setPayload(next)
      }
    })

    let boundsRafId: number | null = null
    const offBounds = window.bridge.on('wallpaper:displayBoundsChanged', () => {
      canvasRef.current?.resize()
      if (boundsRafId !== null) cancelAnimationFrame(boundsRafId)
      boundsRafId = requestAnimationFrame(() => {
        boundsRafId = null
        canvasRef.current?.resize()
      })
    })

    return () => {
      cancelled = true
      if (boundsRafId !== null) cancelAnimationFrame(boundsRafId)
      offDisplayState()
      offBounds()
    }
  }, [reportMedia])

  const shouldUseAscii = useMemo(() => {
    if (!payload) return false
    const { sourceType, renderStyle } = payload.config
    if (sourceType === 'scene') return true
    if ((sourceType === 'video' || sourceType === 'image') && renderStyle === 'ascii') return true
    return false
  }, [payload])

  const effectivePlaying = Boolean(payload?.enabled && payload.config.isPlaying && !payload.paused)

  // Keep ASCII renderer config (and optional time-of-day tint) in sync without unnecessary work.
  useEffect(() => {
    if (!payload || !shouldUseAscii) return
    const base = buildAsciiConfig(payload.config, effectivePlaying)

    const recompute = () => {
      if (payload.dynamicElementEnabled && payload.latitude != null && payload.longitude != null) {
        setAsciiConfig(applyTimeOfDay(base, payload.latitude, payload.longitude))
      } else {
        setAsciiConfig(base)
      }
    }
    recompute()
    const timer = setInterval(recompute, 60_000)
    return () => clearInterval(timer)
  }, [payload, shouldUseAscii, effectivePlaying])

  // Apply independent playback properties (play/pause, mute, volume, speed, restart) IN PLACE
  // without remounting or reloading the <video> element.
  useEffect(() => {
    if (!videoEl || !payload) return

    const cfg = payload.config
    const clampedVolume = Math.max(0, Math.min(1, Number.isFinite(cfg.volume) ? cfg.volume : 0.5))
    videoEl.muted = cfg.muted || clampedVolume === 0
    videoEl.volume = clampedVolume
    videoEl.loop = cfg.loop
    videoEl.playbackRate = cfg.playbackRate || 1

    const restartNonce = cfg.restartNonce ?? 0
    if (restartNonce !== lastRestartNonceRef.current) {
      lastRestartNonceRef.current = restartNonce
      try {
        videoEl.currentTime = 0
      } catch {}
    }

    if (effectivePlaying) {
      void videoEl.play().catch(() => {
        // Fallback to muted autoplay if Chromium blocks unmuted autoplay before gesture.
        if (!videoEl.muted) {
          videoEl.muted = true
          void videoEl.play().catch(() => {})
        }
      })
    } else {
      videoEl.pause()
    }
  }, [
    videoEl,
    payload?.mediaUrl,
    payload?.config.muted,
    payload?.config.volume,
    payload?.config.loop,
    payload?.config.playbackRate,
    payload?.config.restartNonce,
    effectivePlaying,
  ])

  // Cleanly release Chromium video decoder buffers when this display window unmounts or swaps media.
  useEffect(() => {
    const currentVideo = videoEl
    return () => {
      if (!currentVideo) return
      try {
        currentVideo.pause()
        currentVideo.removeAttribute('src')
        currentVideo.load()
      } catch {}
    }
  }, [videoEl])

  // In Duplicate mode, align initial playback start time across independent monitor instances.
  const handleLoadedMetadata = useCallback(
    (event: React.SyntheticEvent<HTMLVideoElement>) => {
      const video = event.currentTarget
      if (!payload) return
      const syncKey = `${payload.mode}:${payload.mediaUrl ?? ''}:${payload.syncEpoch}`
      if (payload.mode === 'duplicate' && lastSyncedKeyRef.current !== syncKey) {
        lastSyncedKeyRef.current = syncKey
        const elapsedSec = Math.max(0, (Date.now() - payload.syncEpoch) / 1000)
        if (Number.isFinite(video.duration) && video.duration > 0.5) {
          const targetSec = elapsedSec < 4 ? elapsedSec % video.duration : 0
          if (Math.abs(video.currentTime - targetSec) > 0.12) {
            try {
              video.currentTime = targetSec
            } catch {}
          }
        }
      }
    },
    [payload],
  )

  if (!payload || !payload.enabled || payload.config.sourceType === 'none') {
    return <div style={{ position: 'fixed', inset: 0, background: '#000' }} />
  }

  const { config, mediaUrl } = payload
  const isVideo = Boolean(mediaUrl) && config.sourceType === 'video'
  const isImage = Boolean(mediaUrl) && config.sourceType === 'image'
  const objectPosition = OBJECT_POSITION_MAP[config.position] ?? 'center center'

  const mediaStyle: React.CSSProperties = shouldUseAscii
    ? HIDDEN_MEDIA_STYLE
    : {
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        objectFit: config.scaleMode,
        objectPosition,
        display: 'block',
        userSelect: 'none',
        pointerEvents: 'none',
        background: '#000',
      }

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000', overflow: 'hidden' }}>
      {isVideo && mediaUrl && (
        <video
          key={mediaUrl}
          ref={setVideoEl}
          src={mediaUrl}
          crossOrigin="anonymous"
          autoPlay
          muted={config.muted}
          loop={config.loop}
          playsInline
          preload="auto"
          style={mediaStyle}
          onLoadedMetadata={handleLoadedMetadata}
          onLoadedData={() => {
            reportMedia(true)
            if (shouldUseAscii) canvasRef.current?.requestFrame()
          }}
          onCanPlay={(event) => {
            if (effectivePlaying) {
              void event.currentTarget.play().catch(() => {})
            }
          }}
          onError={(event) => {
            const mediaError = event.currentTarget.error
            const msg =
              mediaError?.message || `Could not decode video (code ${mediaError?.code ?? 'unknown'})`
            reportMedia(false, msg)
          }}
        />
      )}

      {isImage && mediaUrl && (
        <img
          key={mediaUrl}
          ref={setImageEl}
          src={mediaUrl}
          crossOrigin="anonymous"
          alt=""
          style={mediaStyle}
          onLoad={() => {
            reportMedia(true)
            if (shouldUseAscii) canvasRef.current?.requestFrame()
          }}
          onError={() => {
            reportMedia(false, 'Could not load selected wallpaper image')
          }}
        />
      )}

      {shouldUseAscii && (
        <WallpaperCanvas
          ref={canvasRef}
          config={asciiConfig}
          videoElement={isVideo ? videoEl : null}
          imageElement={isImage ? imageEl : null}
          ignoreVisibilityPause
          onStats={() => {}}
        />
      )}
    </div>
  )
}
