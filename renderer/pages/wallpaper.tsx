import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import type { WallpaperConfig } from '../types/wallpaper'
import { applyTimeOfDay } from '../lib/timeOfDay'

// The canvas touches the DOM/WebGL immediately on mount; SSR has neither, so
// load it client-side only (standard Nextron/Next.js pattern for this).
const WallpaperCanvas = dynamic(() => import('../components/wallpaper/WallpaperCanvas').then((m) => m.WallpaperCanvas), {
  ssr: false,
})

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
  dynamicElementEnabled: boolean
  latitude: number | null
  longitude: number | null
}

export default function WallpaperPage() {
  const [state, setState] = useState<WallpaperStoreState | null>(null)
  const [paused, setPaused] = useState(false)
  const [renderConfig, setRenderConfig] = useState<WallpaperConfig>(DEFAULT_CONFIG)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)

  // Initial load + live updates from the Wallpaper tile in the notch.
  useEffect(() => {
    let cancelled = false
    window.bridge.invoke<WallpaperStoreState>('wallpaper:getState').then((s) => {
      if (!cancelled) setState(s)
    })
    const offConfig = window.bridge.on<WallpaperStoreState>('wallpaper:configChanged', (s) => setState(s))
    const offPause = window.bridge.on('wallpaper:pause', () => setPaused(true))
    const offResume = window.bridge.on('wallpaper:resume', () => setPaused(false))
    return () => {
      cancelled = true
      offConfig()
      offPause()
      offResume()
    }
  }, [])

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

  useEffect(() => {
    if (renderConfig.isPlaying && !paused) videoRef.current?.play().catch(() => {})
    else videoRef.current?.pause()
  }, [renderConfig.isPlaying, paused])

  if (!state) return <div style={{ position: 'fixed', inset: 0, background: '#000' }} />

  const effectiveConfig: WallpaperConfig = { ...renderConfig, isPlaying: renderConfig.isPlaying && !paused }
  const isVideo = state.activeFilePath && effectiveConfig.activeSource.type === 'video'
  const isImage = state.activeFilePath && effectiveConfig.activeSource.type === 'image'

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000', overflow: 'hidden' }}>
      {isVideo && (
        <video
          ref={videoRef}
          src={`file:///${encodeURI(state.activeFilePath!.replace(/\\/g, '/'))}`}
          muted
          loop={effectiveConfig.videoLoop}
          playsInline
          style={{ display: 'none' }}
        />
      )}
      {isImage && (
        <img
          ref={imageRef}
          src={`file:///${encodeURI(state.activeFilePath!.replace(/\\/g, '/'))}`}
          alt=""
          style={{ display: 'none' }}
        />
      )}
      <WallpaperCanvas
        config={effectiveConfig}
        videoElement={isVideo ? videoRef.current : null}
        imageElement={isImage ? imageRef.current : null}
        onStats={() => {}}
      />
    </div>
  )
}
