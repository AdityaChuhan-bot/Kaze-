import React, { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Film,
  Image as ImageIcon,
  MapPin,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { BUILTIN_SCENES } from '../../engine/scenes'
import type {
  MonitorWallpaperConfig,
  WallpaperPlaybackMode,
  WallpaperPositionMode,
  WallpaperScaleMode,
  WallpaperSystemState,
} from '../../types/wallpaper'

const halt = (event: React.SyntheticEvent) => event.stopPropagation()

const SCALE_OPTIONS: readonly { id: WallpaperScaleMode; label: string }[] = [
  { id: 'cover', label: 'Fill' },
  { id: 'contain', label: 'Fit' },
  { id: 'fill', label: 'Stretch' },
]

const POSITION_OPTIONS: readonly { id: WallpaperPositionMode; label: string }[] = [
  { id: 'center', label: 'Center' },
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Bottom' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
]

function baseName(filePath: string | null): string | null {
  if (!filePath) return null
  return filePath.split(/[\\/]/).pop() ?? filePath
}

function isVideoPath(filePath: string): boolean {
  return /\.(mp4|m4v|webm|mkv|mov)$/i.test(filePath)
}

function sourceSummary(config: MonitorWallpaperConfig): {
  kind: 'none' | 'video' | 'image' | 'scene'
  label: string
} {
  if (config.sourceType === 'video' && config.filePath) {
    return { kind: 'video', label: baseName(config.filePath) ?? 'Local video' }
  }
  if (config.sourceType === 'image' && config.filePath) {
    return { kind: 'image', label: baseName(config.filePath) ?? 'Local image' }
  }
  if (config.sourceType === 'scene') {
    const scene = BUILTIN_SCENES.find((s) => s.id === config.sceneId) ?? BUILTIN_SCENES[0]
    return { kind: 'scene', label: scene.name }
  }
  return { kind: 'none', label: 'No video assigned' }
}

const PreviewThumb: React.FC<{
  config: MonitorWallpaperConfig
  mediaUrl: string | null
  aspectRatio?: number
  onAssign?: () => void
}> = ({ config, mediaUrl, aspectRatio = 16 / 9, onAssign }) => {
  const clampedAspect = Math.max(0.75, Math.min(2.4, aspectRatio || 16 / 9))
  const widthPx = Math.round(54 * clampedAspect)
  const objectPosition =
    config.position === 'top'
      ? 'center top'
      : config.position === 'bottom'
        ? 'center bottom'
        : config.position === 'left'
          ? 'left center'
          : config.position === 'right'
            ? 'right center'
            : 'center center'

  if (config.sourceType === 'video' && mediaUrl) {
    return (
      <div
        style={{ width: widthPx, height: 54 }}
        className="relative shrink-0 overflow-hidden rounded-[8px] border border-white/10 bg-black"
      >
        <video
          key={mediaUrl}
          src={mediaUrl}
          muted
          loop
          autoPlay={config.isPlaying}
          playsInline
          preload="metadata"
          style={{ objectFit: config.scaleMode, objectPosition }}
          className="h-full w-full"
        />
        {config.renderStyle === 'ascii' && (
          <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 text-[8px] font-semibold uppercase tracking-wider text-white/80">
            ASCII
          </span>
        )}
      </div>
    )
  }

  if (config.sourceType === 'image' && mediaUrl) {
    return (
      <div
        style={{ width: widthPx, height: 54 }}
        className="relative shrink-0 overflow-hidden rounded-[8px] border border-white/10 bg-black"
      >
        <img
          src={mediaUrl}
          alt=""
          style={{ objectFit: config.scaleMode, objectPosition }}
          className="h-full w-full"
        />
        {config.renderStyle === 'ascii' && (
          <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 text-[8px] font-semibold uppercase tracking-wider text-white/80">
            ASCII
          </span>
        )}
      </div>
    )
  }

  if (config.sourceType === 'scene') {
    const scene = BUILTIN_SCENES.find((s) => s.id === config.sceneId) ?? BUILTIN_SCENES[0]
    return (
      <div
        style={{ width: widthPx, height: 54, background: scene.previewGradient }}
        className="relative flex shrink-0 items-end justify-between overflow-hidden rounded-[8px] border border-white/10 p-1.5"
      >
        <Sparkles className="h-3 w-3 text-white/75" />
        <span className="rounded bg-black/55 px-1 text-[8px] font-semibold uppercase tracking-wider text-white/85">
          Scene
        </span>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        halt(e)
        onAssign?.()
      }}
      style={{ width: widthPx, height: 54 }}
      className="flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-[8px] border border-dashed border-white/15 bg-white/[0.03] text-white/40 transition-colors hover:border-white/30 hover:bg-white/[0.06] hover:text-white/75 cursor-pointer"
    >
      <Upload className="h-3 w-3" />
      <span className="text-[8.5px] font-medium">Empty</span>
    </button>
  )
}

export const WallpaperSettingsSection: React.FC = () => {
  const [state, setState] = useState<WallpaperSystemState | null>(null)
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    window.bridge
      ?.invoke<WallpaperSystemState>('wallpaper:getState')
      .then((next) => {
        if (!cancelled && next) setState(next)
      })
      .catch(() => {})

    const off = window.bridge?.on<WallpaperSystemState>('wallpaper:configChanged', (next) => {
      if (next) setState(next)
    })

    return () => {
      cancelled = true
      off?.()
    }
  }, [])

  const runAction = async (fn: () => Promise<WallpaperSystemState | undefined>) => {
    if (!window.bridge) return
    setBusy(true)
    setLocalError(null)
    try {
      const next = await fn()
      if (next) setState(next)
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : 'Wallpaper update failed')
    } finally {
      setBusy(false)
    }
  }

  const pickAndAssignMonitor = async (displayId: string) => {
    if (!window.bridge) return
    const file = await window.bridge.invoke<string | null>('wallpaper:pickFile')
    if (!file) return
    const sourceType = isVideoPath(file) ? 'video' : 'image'
    await runAction(async () => {
      await window.bridge!.invoke<WallpaperSystemState>('wallpaper:setMonitorConfig', displayId, {
        sourceType,
        filePath: file,
        sceneId: null,
        renderStyle: 'native',
        isPlaying: true,
      })
      if (!state?.enabled) {
        return window.bridge!.invoke<WallpaperSystemState>('wallpaper:setEnabled', true)
      }
      return window.bridge!.invoke<WallpaperSystemState>('wallpaper:getState')
    })
  }

  const pickAndAssignShared = async () => {
    if (!window.bridge) return
    const file = await window.bridge.invoke<string | null>('wallpaper:pickFile')
    if (!file) return
    const sourceType = isVideoPath(file) ? 'video' : 'image'
    await runAction(async () => {
      await window.bridge!.invoke<WallpaperSystemState>('wallpaper:setSharedConfig', {
        sourceType,
        filePath: file,
        sceneId: null,
        renderStyle: 'native',
        isPlaying: true,
      })
      if (!state?.enabled) {
        return window.bridge!.invoke<WallpaperSystemState>('wallpaper:setEnabled', true)
      }
      return window.bridge!.invoke<WallpaperSystemState>('wallpaper:getState')
    })
  }

  if (!state) {
    return (
      <div className="rounded-[12px] bg-white/[0.045] px-3 py-4 text-[11.5px] text-white/45">
        Detecting connected displays…
      </div>
    )
  }

  const isDuplicate = state.mode === 'duplicate'
  const sharedSummary = sourceSummary(state.shared)
  const displayCount = state.displays.length

  return (
    <div className="flex flex-col gap-3" onClick={halt}>
      {/* Global toggle & playback mode */}
      <div className="divide-y divide-white/[0.06] overflow-hidden rounded-[12px] bg-white/[0.045]">
        <div className="flex items-center justify-between gap-3 px-3 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[12.5px] text-white/90">
              <span>Live Wallpaper</span>
              <span
                className={`rounded-full px-1.5 py-[2px] text-[9px] font-semibold uppercase tracking-wider ${
                  state.status === 'error'
                    ? 'bg-red-500/20 text-red-300'
                    : state.status === 'degraded'
                      ? 'bg-amber-500/20 text-amber-300'
                      : state.enabled
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-white/[0.08] text-white/45'
                }`}
              >
                {!state.enabled ? 'Off' : state.status === 'active' ? `${displayCount} display${displayCount === 1 ? '' : 's'}` : state.status}
              </span>
            </div>
            <div className="mt-0.5 text-[10.5px] text-white/40">
              Independent window per display, behind desktop icons
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={state.enabled}
            aria-label="Enable live wallpaper"
            disabled={busy}
            onClick={() =>
              void runAction(() =>
                window.bridge!.invoke<WallpaperSystemState>('wallpaper:setEnabled', !state.enabled),
              )
            }
            className={`relative h-[18px] w-[30px] shrink-0 rounded-full transition-colors duration-200 disabled:opacity-40 cursor-pointer ${
              state.enabled ? 'bg-white' : 'bg-white/[0.14]'
            }`}
          >
            <span
              className={`absolute top-[2px] h-[14px] w-[14px] rounded-full transition-all ${
                state.enabled ? 'right-[2px] bg-black' : 'left-[2px] bg-white/70'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 px-3 py-2.5">
          <div className="min-w-0">
            <div className="text-[12.5px] text-white/90">Playback mode</div>
            <div className="mt-0.5 text-[10.5px] text-white/40">
              {isDuplicate
                ? 'One video duplicated across every monitor with separate instances'
                : 'Each monitor runs its own video, volume, and framing'}
            </div>
          </div>
          <div className="flex shrink-0 rounded-[9px] bg-white/[0.07] p-[2px]">
            {(
              [
                { id: 'independent', label: 'Independent' },
                { id: 'duplicate', label: 'Duplicate' },
              ] as const satisfies readonly { id: WallpaperPlaybackMode; label: string }[]
            ).map((opt) => {
              const active = state.mode === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(() =>
                      window.bridge!.invoke<WallpaperSystemState>('wallpaper:setMode', opt.id),
                    )
                  }
                  className={`h-[22px] rounded-[7px] px-2.5 text-[11px] font-medium transition-colors cursor-pointer ${
                    active ? 'bg-white/[0.18] text-white' : 'text-white/45 hover:text-white/80'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>

        {displayCount > 0 && (
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="text-[11px] text-white/55">All monitors</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction(() =>
                    window.bridge!.invoke<WallpaperSystemState>('wallpaper:controlAll', 'play'),
                  )
                }
                className="flex h-[22px] items-center gap-1 rounded-full bg-white/[0.08] px-2.5 text-[10.5px] font-medium text-white/80 hover:bg-white/[0.16] hover:text-white cursor-pointer"
              >
                <Play className="h-2.5 w-2.5" />
                Play all
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction(() =>
                    window.bridge!.invoke<WallpaperSystemState>('wallpaper:controlAll', 'pause'),
                  )
                }
                className="flex h-[22px] items-center gap-1 rounded-full bg-white/[0.08] px-2.5 text-[10.5px] font-medium text-white/80 hover:bg-white/[0.16] hover:text-white cursor-pointer"
              >
                <Pause className="h-2.5 w-2.5" />
                Pause all
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction(() =>
                    window.bridge!.invoke<WallpaperSystemState>('wallpaper:controlAll', 'restart'),
                  )
                }
                className="flex h-[22px] items-center gap-1 rounded-full bg-white/[0.08] px-2.5 text-[10.5px] font-medium text-white/80 hover:bg-white/[0.16] hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                Sync restart
              </button>
            </div>
          </div>
        )}
      </div>

      {(localError || state.error || state.sharedMediaError) && (
        <div className="flex items-center gap-2 rounded-[10px] border border-amber-400/20 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span className="min-w-0 truncate">
            {localError ?? state.sharedMediaError ?? state.error}
          </span>
        </div>
      )}

      {/* Duplicate Mode shared media selector & controls */}
      {isDuplicate && (
        <div className="overflow-hidden rounded-[12px] bg-white/[0.045] p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11.5px] font-medium text-white/85">Shared Wallpaper (All Monitors)</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void pickAndAssignShared()}
                className="flex h-[22px] items-center gap-1 rounded-full bg-white px-2.5 text-[10.5px] font-semibold text-black hover:bg-white/90 cursor-pointer"
              >
                <Upload className="h-2.5 w-2.5" />
                Choose Video
              </button>
              {state.shared.sourceType !== 'none' && (
                <button
                  type="button"
                  disabled={busy}
                  title="Clear shared wallpaper"
                  onClick={() =>
                    void runAction(() =>
                      window.bridge!.invoke<WallpaperSystemState>('wallpaper:setSharedConfig', {
                        sourceType: 'none',
                        filePath: null,
                        sceneId: null,
                      }),
                    )
                  }
                  className="grid h-[22px] w-[22px] place-items-center rounded-full bg-white/[0.08] text-white/60 hover:bg-white/[0.16] hover:text-white cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <PreviewThumb
              config={state.shared}
              mediaUrl={state.sharedMediaUrl}
              onAssign={() => void pickAndAssignShared()}
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-white/90">
                {sharedSummary.kind === 'video' ? (
                  <Film className="h-3 w-3 shrink-0 text-sky-300" />
                ) : sharedSummary.kind === 'image' ? (
                  <ImageIcon className="h-3 w-3 shrink-0 text-violet-300" />
                ) : sharedSummary.kind === 'scene' ? (
                  <Sparkles className="h-3 w-3 shrink-0 text-emerald-300" />
                ) : null}
                <span className="truncate" title={state.shared.filePath ?? sharedSummary.label}>
                  {sharedSummary.label}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy || state.shared.sourceType === 'none'}
                  onClick={() =>
                    void runAction(() =>
                      window.bridge!.invoke<WallpaperSystemState>('wallpaper:setSharedConfig', {
                        isPlaying: !state.shared.isPlaying,
                      }),
                    )
                  }
                  className="flex h-[22px] items-center gap-1 rounded-full bg-white/[0.1] px-2 text-[10px] font-medium text-white disabled:opacity-35 cursor-pointer"
                >
                  {state.shared.isPlaying ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
                  {state.shared.isPlaying ? 'Pause' : 'Play'}
                </button>

                <button
                  type="button"
                  disabled={busy || state.shared.sourceType === 'none'}
                  onClick={() =>
                    void runAction(() =>
                      window.bridge!.invoke<WallpaperSystemState>('wallpaper:controlAll', 'restart'),
                    )
                  }
                  className="flex h-[22px] items-center gap-1 rounded-full bg-white/[0.08] px-2 text-[10px] font-medium text-white/80 hover:bg-white/[0.15] disabled:opacity-35 cursor-pointer"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Restart
                </button>

                {state.shared.sourceType === 'video' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(() =>
                          window.bridge!.invoke<WallpaperSystemState>('wallpaper:setSharedConfig', {
                            muted: !state.shared.muted,
                          }),
                        )
                      }
                      className="grid h-[22px] w-[22px] place-items-center rounded-full bg-white/[0.08] text-white/75 hover:bg-white/[0.15] cursor-pointer"
                      title={state.shared.muted ? 'Unmute' : 'Mute'}
                    >
                      {state.shared.muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round((state.shared.muted ? 0 : state.shared.volume) * 100)}
                      onChange={(e) => {
                        const vol = Number(e.target.value) / 100
                        void runAction(() =>
                          window.bridge!.invoke<WallpaperSystemState>('wallpaper:setSharedConfig', {
                            volume: vol,
                            muted: vol === 0,
                          }),
                        )
                      }}
                      className="h-1 w-16 accent-white cursor-pointer"
                      aria-label="Shared wallpaper volume"
                    />
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Framing & optional scenes */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2">
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-white/45">Scale</span>
              {SCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    void runAction(() =>
                      window.bridge!.invoke<WallpaperSystemState>('wallpaper:setSharedConfig', {
                        scaleMode: opt.id,
                      }),
                    )
                  }
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                    state.shared.scaleMode === opt.id
                      ? 'bg-white text-black'
                      : 'bg-white/[0.07] text-white/60 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {(state.shared.sourceType === 'video' || state.shared.sourceType === 'image') && (
              <button
                type="button"
                onClick={() =>
                  void runAction(() =>
                    window.bridge!.invoke<WallpaperSystemState>('wallpaper:setSharedConfig', {
                      renderStyle: state.shared.renderStyle === 'ascii' ? 'native' : 'ascii',
                    }),
                  )
                }
                className={`rounded-full px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                  state.shared.renderStyle === 'ascii'
                    ? 'bg-white text-black'
                    : 'bg-white/[0.07] text-white/60 hover:text-white'
                }`}
              >
                {state.shared.renderStyle === 'ascii' ? 'ASCII On' : 'Native Video'}
              </button>
            )}
          </div>

          <div className="mt-2 flex flex-wrap gap-1">
            {BUILTIN_SCENES.map((scene) => {
              const selected = state.shared.sourceType === 'scene' && state.shared.sceneId === scene.id
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() =>
                    void runAction(async () => {
                      await window.bridge!.invoke<WallpaperSystemState>('wallpaper:setSharedConfig', {
                        sourceType: 'scene',
                        sceneId: scene.id,
                        filePath: null,
                        renderStyle: 'ascii',
                        isPlaying: true,
                      })
                      if (!state.enabled) {
                        return window.bridge!.invoke<WallpaperSystemState>('wallpaper:setEnabled', true)
                      }
                      return window.bridge!.invoke<WallpaperSystemState>('wallpaper:getState')
                    })
                  }
                  className={`rounded-full px-2 py-0.5 text-[9.5px] font-medium cursor-pointer ${
                    selected ? 'bg-white text-black' : 'bg-white/[0.06] text-white/60 hover:text-white'
                  }`}
                >
                  {scene.name}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Per-monitor cards */}
      <div className="space-y-2">
        <div className="px-1 text-[11px] font-medium text-white/45">
          Connected Monitors ({displayCount})
        </div>

        {state.displays.map((item) => {
          const { display, assignedConfig, effectiveConfig, mediaUrl, status, error, pausedByFullscreen } = item
          const summary = sourceSummary(effectiveConfig)
          const monitorId = display.id

          return (
            <div
              key={monitorId}
              className="overflow-hidden rounded-[12px] border border-white/[0.06] bg-white/[0.045] p-3"
            >
              {/* Monitor header: name, primary badge, resolution & DPI, status */}
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Monitor className="h-3.5 w-3.5 shrink-0 text-white/65" />
                  <span className="truncate text-[12px] font-semibold text-white/95">
                    {display.label}
                  </span>
                  {display.isPrimary && (
                    <span className="shrink-0 rounded-full bg-white/[0.12] px-1.5 py-[1px] text-[9px] font-medium text-white/80">
                      Primary
                    </span>
                  )}
                  <span className="shrink-0 text-[10px] text-white/45">{display.resolutionLabel}</span>
                </div>

                <span
                  className={`shrink-0 rounded-full px-1.5 py-[2px] text-[8.5px] font-semibold uppercase tracking-wider ${
                    status === 'error'
                      ? 'bg-red-500/20 text-red-300'
                      : effectiveConfig.sourceType === 'none'
                        ? 'bg-white/[0.07] text-white/40'
                        : pausedByFullscreen
                          ? 'bg-amber-500/20 text-amber-200'
                          : state.enabled && effectiveConfig.isPlaying
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-white/[0.08] text-white/55'
                  }`}
                >
                  {status === 'error'
                    ? 'Error'
                    : effectiveConfig.sourceType === 'none'
                      ? 'Empty'
                      : pausedByFullscreen
                        ? 'Fullscreen Pause'
                        : state.enabled && effectiveConfig.isPlaying
                          ? 'Playing'
                          : 'Paused'}
                </span>
              </div>

              {error && (
                <div className="mb-2 flex items-center gap-1.5 rounded-[8px] border border-amber-400/20 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200">
                  <AlertTriangle className="h-3 w-3 shrink-0 text-amber-300" />
                  <span className="min-w-0 truncate">{error}</span>
                </div>
              )}

              {/* Preview + assigned source + action buttons */}
              <div className="flex items-center gap-3">
                <PreviewThumb
                  config={effectiveConfig}
                  mediaUrl={mediaUrl}
                  aspectRatio={display.aspectRatio}
                  onAssign={() =>
                    isDuplicate ? void pickAndAssignShared() : void pickAndAssignMonitor(monitorId)
                  }
                />

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-white/90">
                      {summary.kind === 'video' ? (
                        <Film className="h-3 w-3 shrink-0 text-sky-300" />
                      ) : summary.kind === 'image' ? (
                        <ImageIcon className="h-3 w-3 shrink-0 text-violet-300" />
                      ) : summary.kind === 'scene' ? (
                        <Sparkles className="h-3 w-3 shrink-0 text-emerald-300" />
                      ) : null}
                      <span
                        className={`truncate ${summary.kind === 'none' ? 'text-white/40 italic' : ''}`}
                        title={effectiveConfig.filePath ?? summary.label}
                      >
                        {isDuplicate && summary.kind !== 'none'
                          ? `Duplicated: ${summary.label}`
                          : summary.label}
                      </span>
                    </div>

                    {!isDuplicate && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void pickAndAssignMonitor(monitorId)}
                          className="flex h-[22px] items-center gap-1 rounded-full bg-white/[0.14] px-2 text-[10px] font-medium text-white hover:bg-white/[0.24] cursor-pointer"
                        >
                          <Upload className="h-2.5 w-2.5" />
                          {assignedConfig.sourceType === 'none' ? 'Choose Video' : 'Change'}
                        </button>
                        {assignedConfig.sourceType !== 'none' && (
                          <button
                            type="button"
                            disabled={busy}
                            title="Remove wallpaper from this monitor"
                            onClick={() =>
                              void runAction(() =>
                                window.bridge!.invoke<WallpaperSystemState>(
                                  'wallpaper:controlMonitor',
                                  monitorId,
                                  'clear',
                                ),
                              )
                            }
                            className="grid h-[22px] w-[22px] place-items-center rounded-full bg-white/[0.08] text-white/60 hover:bg-white/[0.16] hover:text-white cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Per-monitor playback controls (Independent) OR framing override (Duplicate) */}
                  {!isDuplicate ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy || assignedConfig.sourceType === 'none'}
                        onClick={() =>
                          void runAction(() =>
                            window.bridge!.invoke<WallpaperSystemState>(
                              'wallpaper:controlMonitor',
                              monitorId,
                              'toggle',
                            ),
                          )
                        }
                        className="flex h-[21px] items-center gap-1 rounded-full bg-white/[0.1] px-2 text-[10px] font-medium text-white disabled:opacity-35 cursor-pointer"
                      >
                        {assignedConfig.isPlaying ? (
                          <Pause className="h-2.5 w-2.5" />
                        ) : (
                          <Play className="h-2.5 w-2.5" />
                        )}
                        {assignedConfig.isPlaying ? 'Pause' : 'Play'}
                      </button>

                      <button
                        type="button"
                        disabled={busy || assignedConfig.sourceType === 'none'}
                        onClick={() =>
                          void runAction(() =>
                            window.bridge!.invoke<WallpaperSystemState>(
                              'wallpaper:controlMonitor',
                              monitorId,
                              'restart',
                            ),
                          )
                        }
                        className="flex h-[21px] items-center gap-1 rounded-full bg-white/[0.08] px-2 text-[10px] font-medium text-white/75 hover:bg-white/[0.15] disabled:opacity-35 cursor-pointer"
                      >
                        <RotateCcw className="h-2.5 w-2.5" />
                        Restart
                      </button>

                      {assignedConfig.sourceType === 'video' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(() =>
                                window.bridge!.invoke<WallpaperSystemState>(
                                  'wallpaper:setMonitorConfig',
                                  monitorId,
                                  { muted: !assignedConfig.muted },
                                ),
                              )
                            }
                            className="grid h-[21px] w-[21px] place-items-center rounded-full bg-white/[0.08] text-white/75 hover:bg-white/[0.15] cursor-pointer"
                            title={assignedConfig.muted ? 'Unmute monitor' : 'Mute monitor'}
                          >
                            {assignedConfig.muted ? (
                              <VolumeX className="h-3 w-3" />
                            ) : (
                              <Volume2 className="h-3 w-3" />
                            )}
                          </button>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={Math.round((assignedConfig.muted ? 0 : assignedConfig.volume) * 100)}
                            onChange={(e) => {
                              const vol = Number(e.target.value) / 100
                              void runAction(() =>
                                window.bridge!.invoke<WallpaperSystemState>(
                                  'wallpaper:setMonitorConfig',
                                  monitorId,
                                  { volume: vol, muted: vol === 0 },
                                ),
                              )
                            }}
                            className="h-1 w-14 accent-white cursor-pointer"
                            aria-label={`${display.label} volume`}
                          />
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] text-white/45">Display framing:</span>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(() =>
                            window.bridge!.invoke<WallpaperSystemState>(
                              'wallpaper:setMonitorConfig',
                              monitorId,
                              { duplicateScaleMode: null, duplicatePosition: null },
                            ),
                          )
                        }
                        className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-medium cursor-pointer ${
                          !assignedConfig.duplicateScaleMode
                            ? 'bg-white text-black'
                            : 'bg-white/[0.07] text-white/60 hover:text-white'
                        }`}
                      >
                        Auto
                      </button>
                      {SCALE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            void runAction(() =>
                              window.bridge!.invoke<WallpaperSystemState>(
                                'wallpaper:setMonitorConfig',
                                monitorId,
                                { duplicateScaleMode: opt.id },
                              ),
                            )
                          }
                          className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-medium cursor-pointer ${
                            assignedConfig.duplicateScaleMode === opt.id
                              ? 'bg-white text-black'
                              : 'bg-white/[0.07] text-white/60 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Per-monitor scaling, positioning, render style & quick scene picks (Independent mode) */}
              {!isDuplicate && (
                <div className="mt-2.5 space-y-2 border-t border-white/[0.06] pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <span className="text-[9.5px] text-white/45">Scale</span>
                      {SCALE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            void runAction(() =>
                              window.bridge!.invoke<WallpaperSystemState>(
                                'wallpaper:setMonitorConfig',
                                monitorId,
                                { scaleMode: opt.id },
                              ),
                            )
                          }
                          className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-medium cursor-pointer ${
                            assignedConfig.scaleMode === opt.id
                              ? 'bg-white text-black'
                              : 'bg-white/[0.07] text-white/60 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="text-[9.5px] text-white/45">Align</span>
                      <select
                        value={assignedConfig.position}
                        onChange={(e) =>
                          void runAction(() =>
                            window.bridge!.invoke<WallpaperSystemState>(
                              'wallpaper:setMonitorConfig',
                              monitorId,
                              { position: e.target.value as WallpaperPositionMode },
                            ),
                          )
                        }
                        className="h-[20px] rounded-[6px] border border-white/10 bg-white/[0.08] px-1.5 text-[9.5px] text-white outline-none"
                      >
                        {POSITION_OPTIONS.map((p) => (
                          <option key={p.id} value={p.id} className="bg-[#141418] text-white">
                            {p.label}
                          </option>
                        ))}
                      </select>

                      {(assignedConfig.sourceType === 'video' || assignedConfig.sourceType === 'image') && (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(() =>
                              window.bridge!.invoke<WallpaperSystemState>(
                                'wallpaper:setMonitorConfig',
                                monitorId,
                                { renderStyle: assignedConfig.renderStyle === 'ascii' ? 'native' : 'ascii' },
                              ),
                            )
                          }
                          className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-medium cursor-pointer ${
                            assignedConfig.renderStyle === 'ascii'
                              ? 'bg-white text-black'
                              : 'bg-white/[0.07] text-white/60 hover:text-white'
                          }`}
                        >
                          {assignedConfig.renderStyle === 'ascii' ? 'ASCII' : 'Native'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Built-in ASCII scenes per monitor */}
                  <div className="flex flex-wrap gap-1">
                    {BUILTIN_SCENES.map((scene) => {
                      const selected =
                        assignedConfig.sourceType === 'scene' && assignedConfig.sceneId === scene.id
                      return (
                        <button
                          key={scene.id}
                          type="button"
                          onClick={() =>
                            void runAction(async () => {
                              await window.bridge!.invoke<WallpaperSystemState>(
                                'wallpaper:setMonitorConfig',
                                monitorId,
                                {
                                  sourceType: 'scene',
                                  sceneId: scene.id,
                                  filePath: null,
                                  renderStyle: 'ascii',
                                  isPlaying: true,
                                },
                              )
                              if (!state.enabled) {
                                return window.bridge!.invoke<WallpaperSystemState>(
                                  'wallpaper:setEnabled',
                                  true,
                                )
                              }
                              return window.bridge!.invoke<WallpaperSystemState>('wallpaper:getState')
                            })
                          }
                          className={`rounded-full px-2 py-0.5 text-[9.5px] font-medium cursor-pointer ${
                            selected
                              ? 'bg-white text-black'
                              : 'bg-white/[0.06] text-white/55 hover:text-white'
                          }`}
                        >
                          {scene.name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Preserved offline monitor configurations */}
      {state.offlineMonitors.length > 0 && (
        <div className="rounded-[12px] bg-white/[0.03] px-3 py-2">
          <div className="mb-1 text-[10.5px] font-medium text-white/45">
            Saved disconnected monitors (restored automatically on reconnect)
          </div>
          <div className="space-y-1">
            {state.offlineMonitors.map((off) => (
              <div key={off.id} className="flex items-center justify-between text-[10px] text-white/50">
                <span className="truncate">
                  {off.label} ({off.resolutionLabel})
                </span>
                <span className="truncate text-white/35">{sourceSummary(off.config).label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Time-of-day tint (for ASCII scenes / ASCII style) */}
      <div className="rounded-[12px] bg-white/[0.045] px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[12px] text-white/85">Time-of-day tint</div>
            <div className="text-[10px] text-white/40">Adjusts ASCII scenes to local daylight</div>
          </div>
          <button
            type="button"
            onClick={() =>
              void runAction(() =>
                window.bridge!.invoke<WallpaperSystemState>('wallpaper:setConfig', {
                  dynamicElementEnabled: !state.dynamicElementEnabled,
                }),
              )
            }
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
              state.dynamicElementEnabled ? 'bg-white text-black' : 'bg-white/[0.08] text-white/65'
            }`}
          >
            {state.dynamicElementEnabled ? 'On' : 'Off'}
          </button>
        </div>
        {state.dynamicElementEnabled && (
          <div className="mt-2 flex items-center gap-1.5">
            <MapPin className="h-3 w-3 shrink-0 text-white/45" />
            <input
              type="number"
              step="any"
              placeholder="Latitude"
              defaultValue={state.latitude ?? ''}
              onBlur={(e) => {
                const parsed = e.target.value.trim() ? Number(e.target.value) : null
                void runAction(() =>
                  window.bridge!.invoke<WallpaperSystemState>('wallpaper:setConfig', {
                    latitude: parsed !== null && Number.isFinite(parsed) ? parsed : null,
                  }),
                )
              }}
              className="h-[24px] min-w-0 flex-1 rounded-[8px] bg-white/[0.08] px-2 text-[10.5px] text-zinc-100 outline-none placeholder:text-white/30"
            />
            <input
              type="number"
              step="any"
              placeholder="Longitude"
              defaultValue={state.longitude ?? ''}
              onBlur={(e) => {
                const parsed = e.target.value.trim() ? Number(e.target.value) : null
                void runAction(() =>
                  window.bridge!.invoke<WallpaperSystemState>('wallpaper:setConfig', {
                    longitude: parsed !== null && Number.isFinite(parsed) ? parsed : null,
                  }),
                )
              }}
              className="h-[24px] min-w-0 flex-1 rounded-[8px] bg-white/[0.08] px-2 text-[10.5px] text-zinc-100 outline-none placeholder:text-white/30"
            />
          </div>
        )}
      </div>
    </div>
  )
}
