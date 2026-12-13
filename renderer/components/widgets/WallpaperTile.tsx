import { useEffect, useState } from 'react'
import { Image as ImageIcon, MapPin, Power, Upload } from 'lucide-react'
import { Tile, TileLabel } from '../ui/tile'
import { BUILTIN_SCENES } from '../../engine/scenes'
import type { WallpaperConfig } from '../../types/wallpaper'

interface WallpaperStoreState {
  enabled: boolean
  config: Partial<WallpaperConfig> | null
  activeFilePath: string | null
  dynamicElementEnabled: boolean
  latitude: number | null
  longitude: number | null
}

const DEFAULT_SOURCE: WallpaperConfig['activeSource'] = { type: 'scene', id: 'sakura-dusk' }

/** Width to match the other glance tiles (see GlanceTiles.tsx's MEDIA_WIDTH/TASK_WIDTH). */
export const WALLPAPER_WIDTH = 300

export function WallpaperTile() {
  const [state, setState] = useState<WallpaperStoreState | null>(null)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    let cancelled = false
    window.bridge.invoke<WallpaperStoreState>('wallpaper:getState').then((s) => {
      if (!cancelled) setState(s)
    })
    const off = window.bridge.on<WallpaperStoreState>('wallpaper:configChanged', (s) => setState(s))
    return () => {
      cancelled = true
      off()
    }
  }, [])

  const patch = async (p: Record<string, unknown>) => {
    const next = await window.bridge.invoke<WallpaperStoreState>('wallpaper:setConfig', p)
    setState(next)
  }

  if (!state) return null

  const config: WallpaperConfig['activeSource'] = (state.config?.activeSource as WallpaperConfig['activeSource']) ?? DEFAULT_SOURCE

  const pickFile = async () => {
    const file = await window.bridge.invoke<string | null>('wallpaper:pickFile')
    if (!file) return
    const isVideo = /\.(mp4|mkv|webm|mov)$/i.test(file)
    await patch({
      activeFilePath: file,
      config: { ...state.config, activeSource: { type: isVideo ? 'video' : 'image', id: file } },
    })
  }

  return (
    <Tile width={WALLPAPER_WIDTH} onClick={() => setExpanded((v) => !v)} label="Wallpaper">
      <div className="flex w-full flex-col gap-2 p-2.5">
        <div className="flex items-center justify-between">
          <TileLabel>Live Wallpaper</TileLabel>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              patch({ enabled: !state.enabled })
            }}
            className={`flex h-6 w-6 items-center justify-center rounded-full cursor-pointer ${
              state.enabled ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:bg-white/12'
            }`}
            aria-label={state.enabled ? 'Turn wallpaper off' : 'Turn wallpaper on'}
          >
            <Power className="h-3.5 w-3.5" />
          </button>
        </div>

        {expanded && (
          <>
            <div className="flex flex-wrap gap-1.5">
              {BUILTIN_SCENES.map((scene) => (
                <button
                  key={scene.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    patch({ activeFilePath: null, config: { ...state.config, activeSource: { type: 'scene', id: scene.id } } })
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] cursor-pointer ${
                    config.type === 'scene' && config.id === scene.id
                      ? 'bg-white text-zinc-950'
                      : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.16]'
                  }`}
                >
                  {scene.name}
                </button>
              ))}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  pickFile()
                }}
                className="flex items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-white/[0.16] cursor-pointer"
              >
                <Upload className="h-3 w-3" /> My file
              </button>
            </div>

            {state.activeFilePath && (
              <div className="flex items-center gap-1.5 text-[10.5px] text-zinc-400">
                <ImageIcon className="h-3 w-3 shrink-0" />
                <span className="truncate">{state.activeFilePath.split(/[\\/]/).pop()}</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10.5px] text-zinc-400">Time-of-day tint</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  patch({ dynamicElementEnabled: !state.dynamicElementEnabled })
                }}
                className={`rounded-full px-2 py-0.5 text-[10.5px] cursor-pointer ${
                  state.dynamicElementEnabled ? 'bg-white text-zinc-950' : 'bg-white/[0.08] text-zinc-300'
                }`}
              >
                {state.dynamicElementEnabled ? 'On' : 'Off'}
              </button>
            </div>

            {state.dynamicElementEnabled && (
              <div className="flex items-center gap-1.5">
                <MapPin className="h-3 w-3 shrink-0 text-zinc-400" />
                <input
                  type="number"
                  placeholder="Latitude"
                  defaultValue={state.latitude ?? ''}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={(e) => patch({ latitude: e.target.value ? Number(e.target.value) : null })}
                  className="w-full rounded-md bg-white/[0.08] px-1.5 py-0.5 text-[10.5px] text-zinc-100 outline-none"
                />
                <input
                  type="number"
                  placeholder="Longitude"
                  defaultValue={state.longitude ?? ''}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={(e) => patch({ longitude: e.target.value ? Number(e.target.value) : null })}
                  className="w-full rounded-md bg-white/[0.08] px-1.5 py-0.5 text-[10.5px] text-zinc-100 outline-none"
                />
              </div>
            )}
          </>
        )}
      </div>
    </Tile>
  )
}
