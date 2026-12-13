import { useEffect, useState } from 'react'
import { AlertTriangle, Film, Image as ImageIcon, MapPin, Power, Sparkles, SunMoon, Upload } from 'lucide-react'
import { Tile, TileLabel } from '../ui/tile'
import { BUILTIN_SCENES } from '../../engine/scenes'
import type { WallpaperConfig } from '../../types/wallpaper'

export type WallpaperRuntimeStatus = 'idle' | 'starting' | 'active' | 'degraded' | 'error'

export interface WallpaperStoreState {
  enabled: boolean
  config: Partial<WallpaperConfig> | null
  activeFilePath: string | null
  dynamicElementEnabled: boolean
  latitude: number | null
  longitude: number | null
  mediaUrl?: string | null
  status?: WallpaperRuntimeStatus
  attachMode?: 'raised-ok' | 'classic-ok' | null
  error?: string | null
}

const DEFAULT_SOURCE: WallpaperConfig['activeSource'] = { type: 'scene', id: 'sakura-dusk' }

const INITIAL_STATE: WallpaperStoreState = {
  enabled: false,
  config: { activeSource: DEFAULT_SOURCE },
  activeFilePath: null,
  dynamicElementEnabled: true,
  latitude: null,
  longitude: null,
  mediaUrl: null,
  status: 'idle',
  attachMode: null,
  error: null,
}

/** Width to match the other glance tiles (see GlanceTiles.tsx's MEDIA_WIDTH/TASK_WIDTH). */
export const WALLPAPER_WIDTH = 300
/** Minimum readable width used on narrower displays before horizontal scroll engages. */
export const WALLPAPER_MIN_WIDTH = 236

export function WallpaperTile({ width = WALLPAPER_WIDTH }: { width?: number }) {
  const [state, setState] = useState<WallpaperStoreState>(INITIAL_STATE)
  const [tab, setTab] = useState<'source' | 'tint'>('source')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    window.bridge
      ?.invoke<WallpaperStoreState>('wallpaper:getState')
      .then((s) => {
        if (!cancelled && s) setState(s)
      })
      .catch(() => {})
    const off = window.bridge?.on<WallpaperStoreState>('wallpaper:configChanged', (s) => {
      if (s) setState(s)
    })
    return () => {
      cancelled = true
      off?.()
    }
  }, [])

  const patch = async (p: Record<string, unknown>) => {
    if (!window.bridge) return
    setBusy(true)
    try {
      const next = await window.bridge.invoke<WallpaperStoreState>('wallpaper:setConfig', p)
      if (next) setState(next)
    } catch (error) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: error instanceof Error ? error.message : 'Failed to update wallpaper settings',
      }))
    } finally {
      setBusy(false)
    }
  }

  const activeSource: WallpaperConfig['activeSource'] =
    (state.config?.activeSource as WallpaperConfig['activeSource']) ?? DEFAULT_SOURCE

  const pickFile = async () => {
    if (!window.bridge) return
    try {
      const file = await window.bridge.invoke<string | null>('wallpaper:pickFile')
      if (!file) return
      const isVideo = /\.(mp4|mkv|webm|mov|m4v)$/i.test(file)
      await patch({
        enabled: true,
        activeFilePath: file,
        config: { ...state.config, activeSource: { type: isVideo ? 'video' : 'image', id: file } },
      })
    } catch (error) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: error instanceof Error ? error.message : 'Could not open file picker',
      }))
    }
  }

  const fileName = state.activeFilePath ? state.activeFilePath.split(/[\\/]/).pop() ?? state.activeFilePath : null
  const activeScene =
    activeSource.type === 'scene'
      ? BUILTIN_SCENES.find((scene) => scene.id === activeSource.id) ?? BUILTIN_SCENES[0]
      : null
  const hasError = Boolean(state.error)
  const statusLabel = !state.enabled
    ? 'Off'
    : state.status === 'error'
      ? 'Error'
      : state.status === 'degraded'
        ? 'Fallback'
        : state.status === 'starting'
          ? 'Starting'
          : 'Live'

  return (
    <Tile width={width} label="Live Wallpaper">
      <div className="flex h-full min-w-0 flex-col justify-between gap-1.5">
        {/* Header: title, status badge, Source/Tint switcher, power button */}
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
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setTab((current) => (current === 'source' ? 'tint' : 'source'))
              }}
              title={tab === 'source' ? 'Time-of-day tint settings' : 'Scenes and files'}
              aria-label={tab === 'source' ? 'Time-of-day tint settings' : 'Scenes and files'}
              className={`flex h-5 items-center gap-1 rounded-full px-1.5 text-[9.5px] font-medium transition-colors cursor-pointer ${
                tab === 'tint'
                  ? 'bg-white/15 text-white'
                  : 'bg-white/[0.06] text-white/55 hover:bg-white/[0.12] hover:text-white'
              }`}
            >
              <SunMoon className="h-2.5 w-2.5" />
              <span>{tab === 'tint' ? 'Scenes' : 'Tint'}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={(e) => {
                e.stopPropagation()
                void patch({ enabled: !state.enabled })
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

        {/* Active error / warning line if attachment or media load failed */}
        {hasError && (
          <div
            title={state.error ?? undefined}
            className="flex items-center gap-1 rounded-[8px] border border-amber-400/20 bg-amber-500/10 px-1.5 py-0.5 text-[10px] leading-tight text-amber-200"
          >
            <AlertTriangle className="h-3 w-3 shrink-0 text-amber-300" />
            <span className="min-w-0 truncate">{state.error}</span>
          </div>
        )}

        {tab === 'source' ? (
          <div className="flex min-h-0 flex-1 flex-col justify-between gap-1.5">
            {/* Active source summary + local file picker */}
            <div className="flex items-center justify-between gap-1.5 rounded-[10px] border border-white/[0.06] bg-white/[0.04] px-2 py-1">
              <div className="flex min-w-0 items-center gap-1.5">
                {activeSource.type === 'video' ? (
                  <Film className="h-3 w-3 shrink-0 text-sky-300" />
                ) : activeSource.type === 'image' ? (
                  <ImageIcon className="h-3 w-3 shrink-0 text-violet-300" />
                ) : (
                  <Sparkles className="h-3 w-3 shrink-0 text-white/60" />
                )}
                <span className="truncate text-[11px] font-medium text-white/90" title={fileName ?? activeScene?.name}>
                  {fileName ?? activeScene?.name ?? 'Sakura Dusk'}
                </span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  void pickFile()
                }}
                className="flex shrink-0 items-center gap-1 rounded-full bg-white/[0.1] px-2 py-0.5 text-[10px] font-medium text-white transition-colors hover:bg-white/[0.2] cursor-pointer"
              >
                <Upload className="h-2.5 w-2.5" />
                <span>File</span>
              </button>
            </div>

            {/* Built-in scenes (scrollable horizontally/vertically inside tile without clipping) */}
            <div
              onWheel={(e) => e.stopPropagation()}
              className="flex min-h-0 flex-1 flex-wrap content-start gap-1 overflow-y-auto pr-0.5 [scrollbar-width:none]"
            >
              {BUILTIN_SCENES.map((scene) => {
                const selected = activeSource.type === 'scene' && activeSource.id === scene.id
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      void patch({
                        enabled: true,
                        activeFilePath: null,
                        config: { ...state.config, activeSource: { type: 'scene', id: scene.id } },
                      })
                    }}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium leading-tight transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white text-zinc-950'
                        : 'bg-white/[0.07] text-zinc-200 hover:bg-white/[0.15]'
                    }`}
                  >
                    {scene.name}
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-white/75">Time-of-day tint</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  void patch({ dynamicElementEnabled: !state.dynamicElementEnabled })
                }}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                  state.dynamicElementEnabled
                    ? 'bg-white text-zinc-950'
                    : 'bg-white/[0.08] text-zinc-300 hover:bg-white/[0.14]'
                }`}
              >
                {state.dynamicElementEnabled ? 'On' : 'Off'}
              </button>
            </div>

            {state.dynamicElementEnabled ? (
              <div className="flex items-center gap-1.5">
                <MapPin className="h-3 w-3 shrink-0 text-white/45" />
                <input
                  type="number"
                  step="any"
                  placeholder="Latitude"
                  defaultValue={state.latitude ?? ''}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={(e) => {
                    const parsed = e.target.value.trim() ? Number(e.target.value) : null
                    void patch({ latitude: parsed !== null && Number.isFinite(parsed) ? parsed : null })
                  }}
                  className="h-[24px] min-w-0 flex-1 rounded-[8px] bg-white/[0.08] px-2 text-[10.5px] text-zinc-100 outline-none placeholder:text-white/30 focus:bg-white/[0.13]"
                />
                <input
                  type="number"
                  step="any"
                  placeholder="Longitude"
                  defaultValue={state.longitude ?? ''}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={(e) => {
                    const parsed = e.target.value.trim() ? Number(e.target.value) : null
                    void patch({ longitude: parsed !== null && Number.isFinite(parsed) ? parsed : null })
                  }}
                  className="h-[24px] min-w-0 flex-1 rounded-[8px] bg-white/[0.08] px-2 text-[10.5px] text-zinc-100 outline-none placeholder:text-white/30 focus:bg-white/[0.13]"
                />
              </div>
            ) : (
              <span className="text-[10.5px] leading-snug text-white/40">
                Uses your scene or media colors without solar tinting.
              </span>
            )}
          </div>
        )}
      </div>
    </Tile>
  )
}
