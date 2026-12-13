import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Film,
  Image as ImageIcon,
  Monitor,
  Pause,
  Play,
  Power,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react'
import { Tile, TileLabel } from '../ui/tile'
import { BUILTIN_SCENES } from '../../engine/scenes'
import type {
  MonitorWallpaperConfig,
  WallpaperPlaybackMode,
  WallpaperSystemState,
} from '../../types/wallpaper'

export const WALLPAPER_WIDTH = 300
export const WALLPAPER_MIN_WIDTH = 236

const INITIAL_MONITOR: MonitorWallpaperConfig = {
  sourceType: 'none',
  filePath: null,
  sceneId: null,
  renderStyle: 'native',
  isPlaying: true,
  loop: true,
  muted: true,
  volume: 0.5,
  playbackRate: 1,
  scaleMode: 'cover',
  position: 'center',
  restartNonce: 0,
}

const INITIAL_STATE: WallpaperSystemState = {
  enabled: false,
  mode: 'independent',
  shared: INITIAL_MONITOR,
  sharedMediaUrl: null,
  sharedMediaError: null,
  displays: [],
  offlineMonitors: [],
  dynamicElementEnabled: false,
  latitude: null,
  longitude: null,
  status: 'idle',
  error: null,
  syncEpoch: 0,
}

function baseName(filePath: string | null): string | null {
  if (!filePath) return null
  return filePath.split(/[\\/]/).pop() ?? filePath
}

function isVideoFile(filePath: string): boolean {
  return /\.(mp4|m4v|webm|mkv|mov)$/i.test(filePath)
}

export function WallpaperTile({
  width = WALLPAPER_WIDTH,
  onOpenSettings,
}: {
  width?: number
  onOpenSettings?: () => void
}) {
  const [state, setState] = useState<WallpaperSystemState>(INITIAL_STATE)
  const [selectedDisplayId, setSelectedDisplayId] = useState<string>('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    window.bridge
      ?.invoke<WallpaperSystemState>('wallpaper:getState')
      .then((next) => {
        if (!cancelled && next) {
          setState(next)
          if (next.displays.length > 0) {
            setSelectedDisplayId((prev) =>
              next.displays.some((d) => d.display.id === prev)
                ? prev
                : next.displays.find((d) => d.display.isPrimary)?.display.id ?? next.displays[0].display.id,
            )
          }
        }
      })
      .catch(() => {})

    const off = window.bridge?.on<WallpaperSystemState>('wallpaper:configChanged', (next) => {
      if (!next) return
      setState(next)
      if (next.displays.length > 0) {
        setSelectedDisplayId((prev) =>
          next.displays.some((d) => d.display.id === prev)
            ? prev
            : next.displays.find((d) => d.display.isPrimary)?.display.id ?? next.displays[0].display.id,
        )
      }
    })

    return () => {
      cancelled = true
      off?.()
    }
  }, [])

  const run = async (fn: () => Promise<WallpaperSystemState | undefined>) => {
    if (!window.bridge) return
    setBusy(true)
    try {
      const next = await fn()
      if (next) setState(next)
    } catch (error) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: error instanceof Error ? error.message : 'Failed to update wallpaper',
      }))
    } finally {
      setBusy(false)
    }
  }

  const isDuplicate = state.mode === 'duplicate'
  const selectedEntry =
    state.displays.find((d) => d.display.id === selectedDisplayId) ?? state.displays[0] ?? null
  const activeConfig: MonitorWallpaperConfig = isDuplicate
    ? state.shared
    : selectedEntry?.assignedConfig ?? INITIAL_MONITOR

  const pickFile = async () => {
    if (!window.bridge) return
    const file = await window.bridge.invoke<string | null>('wallpaper:pickFile')
    if (!file) return
    const sourceType = isVideoFile(file) ? 'video' : 'image'

    await run(async () => {
      if (isDuplicate || !selectedEntry) {
        await window.bridge!.invoke<WallpaperSystemState>('wallpaper:setSharedConfig', {
          sourceType,
          filePath: file,
          sceneId: null,
          renderStyle: 'native',
          isPlaying: true,
        })
      } else {
        await window.bridge!.invoke<WallpaperSystemState>(
          'wallpaper:setMonitorConfig',
          selectedEntry.display.id,
          {
            sourceType,
            filePath: file,
            sceneId: null,
            renderStyle: 'native',
            isPlaying: true,
          },
        )
      }
      if (!state.enabled) {
        return window.bridge!.invoke<WallpaperSystemState>('wallpaper:setEnabled', true)
      }
      return window.bridge!.invoke<WallpaperSystemState>('wallpaper:getState')
    })
  }

  const pickScene = async (sceneId: string) => {
    await run(async () => {
      if (isDuplicate || !selectedEntry) {
        await window.bridge!.invoke<WallpaperSystemState>('wallpaper:setSharedConfig', {
          sourceType: 'scene',
          sceneId,
          filePath: null,
          renderStyle: 'ascii',
          isPlaying: true,
        })
      } else {
        await window.bridge!.invoke<WallpaperSystemState>(
          'wallpaper:setMonitorConfig',
          selectedEntry.display.id,
          {
            sourceType: 'scene',
            sceneId,
            filePath: null,
            renderStyle: 'ascii',
            isPlaying: true,
          },
        )
      }
      if (!state.enabled) {
        return window.bridge!.invoke<WallpaperSystemState>('wallpaper:setEnabled', true)
      }
      return window.bridge!.invoke<WallpaperSystemState>('wallpaper:getState')
    })
  }

  const togglePlay = () => {
    if (!selectedEntry && !isDuplicate) return
    void run(() =>
      isDuplicate
        ? window.bridge!.invoke<WallpaperSystemState>('wallpaper:setSharedConfig', {
            isPlaying: !state.shared.isPlaying,
          })
        : window.bridge!.invoke<WallpaperSystemState>(
            'wallpaper:controlMonitor',
            selectedEntry!.display.id,
            'toggle',
          ),
    )
  }

  const restartPlayback = () => {
    if (!selectedEntry && !isDuplicate) return
    void run(() =>
      isDuplicate
        ? window.bridge!.invoke<WallpaperSystemState>('wallpaper:controlAll', 'restart')
        : window.bridge!.invoke<WallpaperSystemState>(
            'wallpaper:controlMonitor',
            selectedEntry!.display.id,
            'restart',
          ),
    )
  }

  const fileName = baseName(activeConfig.filePath)
  const activeScene =
    activeConfig.sourceType === 'scene'
      ? BUILTIN_SCENES.find((s) => s.id === activeConfig.sceneId) ?? BUILTIN_SCENES[0]
      : null
  const activeLabel =
    activeConfig.sourceType === 'none'
      ? 'No video assigned'
      : fileName ?? activeScene?.name ?? 'Live Wallpaper'

  const activeError = isDuplicate ? state.sharedMediaError ?? state.error : selectedEntry?.error ?? state.error
  const statusLabel = !state.enabled
    ? 'Off'
    : state.status === 'error'
      ? 'Error'
      : state.status === 'degraded'
        ? 'Fallback'
        : state.status === 'starting'
          ? 'Starting'
          : state.displays.length > 1
            ? `${state.displays.length}x Live`
            : 'Live'

  return (
    <Tile width={width} label="Live Wallpaper">
      <div className="flex h-full min-w-0 flex-col justify-between gap-1.5">
        {/* Header: title, status badge, full multi-monitor settings button, power */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <TileLabel className="truncate">Live Wallpaper</TileLabel>
            <span
              className={`shrink-0 rounded-full px-1.5 py-[2px] text-[8.5px] font-semibold uppercase tracking-wider leading-none ${
                state.status === 'error'
                  ? 'bg-red-500/20 text-red-300'
                  : state.status === 'degraded'
                    ? 'bg-amber-500/20 text-amber-300'
                    : state.enabled
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-white/[0.07] text-white/40'
              }`}
            >
              {statusLabel}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {onOpenSettings && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onOpenSettings()
                }}
                title="Multi-monitor wallpaper settings"
                aria-label="Multi-monitor wallpaper settings"
                className="flex h-5 items-center gap-1 rounded-full bg-white/[0.06] px-1.5 text-[9.5px] font-medium text-white/60 transition-colors hover:bg-white/[0.14] hover:text-white cursor-pointer"
              >
                <SlidersHorizontal className="h-2.5 w-2.5" />
                <span>Displays</span>
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={(e) => {
                e.stopPropagation()
                void run(() =>
                  window.bridge!.invoke<WallpaperSystemState>('wallpaper:setEnabled', !state.enabled),
                )
              }}
              className={`flex h-5 w-5 items-center justify-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                state.enabled ? 'bg-white text-zinc-950' : 'bg-white/[0.08] text-zinc-300 hover:bg-white/[0.16]'
              }`}
              aria-label={state.enabled ? 'Turn wallpaper off' : 'Turn wallpaper on'}
              title={state.enabled ? 'Turn wallpaper off' : 'Turn wallpaper on'}
            >
              <Power className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Mode toggle + compact monitor selector strip */}
        <div className="flex items-center justify-between gap-1">
          <div className="flex shrink-0 rounded-full bg-white/[0.06] p-[2px]">
            {(
              [
                { id: 'independent', label: 'Per-Screen' },
                { id: 'duplicate', label: 'Duplicate' },
              ] as const satisfies readonly { id: WallpaperPlaybackMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation()
                  void run(() =>
                    window.bridge!.invoke<WallpaperSystemState>('wallpaper:setMode', opt.id),
                  )
                }}
                className={`rounded-full px-1.5 py-[2px] text-[9px] font-medium transition-colors cursor-pointer ${
                  state.mode === opt.id
                    ? 'bg-white/[0.2] text-white'
                    : 'text-white/45 hover:text-white/80'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {!isDuplicate && state.displays.length > 0 && (
            <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none]">
              {state.displays.map((item, idx) => {
                const selected = item.display.id === selectedEntry?.display.id
                return (
                  <button
                    key={item.display.id}
                    type="button"
                    title={`${item.display.label} (${item.display.resolutionLabel})`}
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelectedDisplayId(item.display.id)
                    }}
                    className={`flex h-4 shrink-0 items-center gap-0.5 rounded-full px-1.5 text-[9px] font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white text-black'
                        : 'bg-white/[0.07] text-white/60 hover:bg-white/[0.14] hover:text-white'
                    }`}
                  >
                    <Monitor className="h-2.5 w-2.5" />
                    <span>{idx + 1}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Active error banner */}
        {activeError && (
          <div
            title={activeError}
            className="flex items-center gap-1 rounded-[8px] border border-amber-400/20 bg-amber-500/10 px-1.5 py-0.5 text-[9.5px] leading-tight text-amber-200"
          >
            <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-amber-300" />
            <span className="min-w-0 truncate">{activeError}</span>
          </div>
        )}

        {/* Active media bar + playback controls */}
        <div className="flex items-center justify-between gap-1 rounded-[10px] border border-white/[0.06] bg-white/[0.04] px-2 py-1">
          <div className="flex min-w-0 items-center gap-1.5">
            {activeConfig.sourceType === 'video' ? (
              <Film className="h-3 w-3 shrink-0 text-sky-300" />
            ) : activeConfig.sourceType === 'image' ? (
              <ImageIcon className="h-3 w-3 shrink-0 text-violet-300" />
            ) : activeConfig.sourceType === 'scene' ? (
              <Sparkles className="h-3 w-3 shrink-0 text-white/65" />
            ) : (
              <Monitor className="h-3 w-3 shrink-0 text-white/35" />
            )}
            <span
              className={`truncate text-[10.5px] font-medium ${
                activeConfig.sourceType === 'none' ? 'text-white/40 italic' : 'text-white/90'
              }`}
              title={activeConfig.filePath ?? activeLabel}
            >
              {activeLabel}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {activeConfig.sourceType !== 'none' && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={(e) => {
                    e.stopPropagation()
                    togglePlay()
                  }}
                  title={activeConfig.isPlaying ? 'Pause' : 'Play'}
                  aria-label={activeConfig.isPlaying ? 'Pause wallpaper' : 'Play wallpaper'}
                  className="grid h-5 w-5 place-items-center rounded-full bg-white/[0.08] text-white/80 hover:bg-white/[0.18] cursor-pointer"
                >
                  {activeConfig.isPlaying ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={(e) => {
                    e.stopPropagation()
                    restartPlayback()
                  }}
                  title="Restart"
                  aria-label="Restart wallpaper"
                  className="grid h-5 w-5 place-items-center rounded-full bg-white/[0.08] text-white/75 hover:bg-white/[0.18] cursor-pointer"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                </button>
              </>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={(e) => {
                e.stopPropagation()
                void pickFile()
              }}
              className="flex h-5 shrink-0 items-center gap-1 rounded-full bg-white/[0.12] px-2 text-[9.5px] font-medium text-white transition-colors hover:bg-white/[0.22] cursor-pointer"
            >
              <Upload className="h-2.5 w-2.5" />
              <span>Video</span>
            </button>
          </div>
        </div>

        {/* Built-in ASCII scenes */}
        <div
          onWheel={(e) => e.stopPropagation()}
          className="flex min-h-0 flex-1 flex-wrap content-start gap-1 overflow-y-auto pr-0.5 [scrollbar-width:none]"
        >
          {BUILTIN_SCENES.map((scene) => {
            const selected = activeConfig.sourceType === 'scene' && activeConfig.sceneId === scene.id
            return (
              <button
                key={scene.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  void pickScene(scene.id)
                }}
                className={`rounded-full px-2 py-0.5 text-[9.5px] font-medium leading-tight transition-colors cursor-pointer ${
                  selected ? 'bg-white text-zinc-950' : 'bg-white/[0.07] text-zinc-200 hover:bg-white/[0.15]'
                }`}
              >
                {scene.name}
              </button>
            )
          })}
        </div>
      </div>
    </Tile>
  )
}
