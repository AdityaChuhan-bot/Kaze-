import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import type { WallpaperConfig } from '../types/wallpaper'
import type { WallpaperCanvasHandle } from '../components/wallpaper/WallpaperCanvas'
import { applyTimeOfDay } from '../lib/timeOfDay'

// The canvas touches the DOM/WebGL immediately on mount; SSR has neither, so
// load it client-side only (standard Nextron/Next.js pattern for this).
const WallpaperCanvas = dynamic(
  () => import('../components/wallpaper/WallpaperCanvas').then((m) => m.WallpaperCanvas),
  { ssr: false },
)

const DEFAULT_CONFIG: WallpaperConfig = {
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

interface WallpaperStoreState {
  enabled: boolean
  config: Partial<WallpaperConfig> | null
  activeFilePath: string | null
  mediaUrl?: string | null
  dynamicElementEnabled: boolean
  latitude: number | null
  longitude: number | null
  error?: string | null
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

export default function WallpaperPage() {
  const [state, setState] = useState<WallpaperStoreState | null>(null)
  const [paused, setPaused] = useState(false)
  const [renderConfig, setRenderConfig] = useState<WallpaperConfig>(DEFAULT_CONFIG)
  // State-backed callback refs guarantee WallpaperCanvas re-receives the DOM
  // node the moment <video> or <img> mounts or swaps media files.
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null)
  const [imageEl, setImageEl] = useState<HTMLImageElement | null>(null)
  const canvasRef = useRef<WallpaperCanvasHandle | null>(null)

  const reportMedia = useCallback((ok: boolean, error?: string) => {
    window.bridge?.send('wallpaper:reportMediaStatus', { ok, error: error ?? null })
  }, [])

  // Initial load + live updates from the Wallpaper tile in the notch.
  useEffect(() => {
    if (!window.bridge) {
      setState({
        enabled: true,
        config: DEFAULT_CONFIG,
        activeFilePath: null,
        mediaUrl: null,
        dynamicElementEnabled: false,
        latitude: null,
        longitude: null,
      })
      return
    }

    let cancelled = false
    window.bridge
      .invoke<WallpaperStoreState>('wallpaper:getState')
      .then((s) => {
        if (!cancelled && s) setState(s)
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          reportMedia(false, error instanceof Error ? error.message : 'Failed to load wallpaper state')
        }
      })

    const offConfig = window.bridge.on<WallpaperStoreState>('wallpaper:configChanged', (s) => {
      if (s) setState(s)
    })
    const offPause = window.bridge.on('wallpaper:pause', () => setPaused(true))
    const offResume = window.bridge.on('wallpaper:resume', () => setPaused(false))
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
      offConfig()
      offPause()
      offResume()
      offBounds()
    }
  }, [reportMedia])

  // Recompute the time-of-day override once a minute -- a wallpaper tint
  // doesn't need to be more responsive than that, and it keeps this cheap.
  useEffect(() => {
    if (!state) return
    const base: WallpaperConfig = { ...DEFAULT_CONFIG, ...state.config }

    const recompute = () => {
      if (state.dynamicElementEnabled && state.latitude != null && state.longitude != null) {
        setRenderConfig(applyTimeOfDay(base, state.latitude, state.longitude))
      } else {
        setRenderConfig(base)
      }
    }
    recompute()
    const timer = setInterval(recompute, 60_000)
    return () => clearInterval(timer)
  }, [state])

  // Keep video playback synchronized whenever the source, play state, or pause state changes.
  useEffect(() => {
    if (!videoEl) return
    videoEl.muted = true
    videoEl.playbackRate = renderConfig.videoPlaybackRate || 1
    if (renderConfig.isPlaying && !paused) {
      void videoEl.play().catch(() => {})
    } else {
      videoEl.pause()
    }
  }, [videoEl, state?.mediaUrl, renderConfig.isPlaying, renderConfig.videoPlaybackRate, paused])

  if (!state) return <div style={{ position: 'fixed', inset: 0, background: '#000' }} />

  const effectiveConfig: WallpaperConfig = {
    ...renderConfig,
    isPlaying: renderConfig.isPlaying && !paused,
  }
  const mediaUrl = state.mediaUrl ?? null
  const isVideo = Boolean(mediaUrl) && effectiveConfig.activeSource.type === 'video'
  const isImage = Boolean(mediaUrl) && effectiveConfig.activeSource.type === 'image'

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000', overflow: 'hidden' }}>
      {isVideo && mediaUrl && (
        <video
          key={mediaUrl}
          ref={setVideoEl}
          src={mediaUrl}
          crossOrigin="anonymous"
          autoPlay
          muted
          loop={effectiveConfig.videoLoop}
          playsInline
          preload="auto"
          style={HIDDEN_MEDIA_STYLE}
          onLoadedData={() => {
            reportMedia(true)
            canvasRef.current?.requestFrame()
          }}
          onCanPlay={(event) => {
            if (effectiveConfig.isPlaying) {
              void event.currentTarget.play().catch(() => {})
            }
          }}
          onError={(event) => {
            const mediaError = event.currentTarget.error
            const msg = mediaError?.message || `Could not decode video (code ${mediaError?.code ?? 'unknown'})`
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
          style={HIDDEN_MEDIA_STYLE}
          onLoad={() => {
            reportMedia(true)
            canvasRef.current?.requestFrame()
          }}
          onError={() => {
            reportMedia(false, 'Could not load selected wallpaper image')
          }}
        />
      )}
      <WallpaperCanvas
        ref={canvasRef}
        config={effectiveConfig}
        videoElement={isVideo ? videoEl : null}
        imageElement={isImage ? imageEl : null}
        ignoreVisibilityPause
        onStats={() => {}}
      />
    </div>
  )
}
