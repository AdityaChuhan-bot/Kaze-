import { dialog, ipcMain } from 'electron'
import type { MonitorWallpaperConfig, WallpaperPlaybackMode } from '../store'
import {
  controlAllWallpapers,
  controlMonitorWallpaper,
  getDisplayWallpaperPayload,
  getWallpaperState,
  initWallpaperFromStore,
  reportWallpaperMediaStatus,
  setMonitorWallpaperConfig,
  setSharedWallpaperConfig,
  setWallpaperConfig,
  setWallpaperEnabled,
  setWallpaperMode,
  type AllMonitorControlAction,
  type MonitorControlAction,
} from '../wallpaper/wallpaperWindow'

export function registerWallpaperIpc() {
  ipcMain.handle('wallpaper:getState', () => getWallpaperState())

  ipcMain.handle('wallpaper:getDisplayState', (_event, displayId: string) =>
    getDisplayWallpaperPayload(String(displayId ?? '')),
  )

  ipcMain.handle('wallpaper:setEnabled', (_event, nextEnabled: boolean) =>
    setWallpaperEnabled(Boolean(nextEnabled)),
  )

  ipcMain.handle('wallpaper:setMode', (_event, mode: WallpaperPlaybackMode) =>
    setWallpaperMode(mode === 'duplicate' ? 'duplicate' : 'independent'),
  )

  ipcMain.handle(
    'wallpaper:setMonitorConfig',
    (_event, displayId: string, patch: Partial<MonitorWallpaperConfig>) =>
      setMonitorWallpaperConfig(String(displayId ?? ''), patch ?? {}),
  )

  ipcMain.handle('wallpaper:setSharedConfig', (_event, patch: Partial<MonitorWallpaperConfig>) =>
    setSharedWallpaperConfig(patch ?? {}),
  )

  ipcMain.handle(
    'wallpaper:controlMonitor',
    (_event, displayId: string, action: MonitorControlAction) =>
      controlMonitorWallpaper(String(displayId ?? ''), action),
  )

  ipcMain.handle('wallpaper:controlAll', (_event, action: AllMonitorControlAction) =>
    controlAllWallpapers(action),
  )

  ipcMain.handle('wallpaper:setConfig', (_event, patch: unknown) =>
    setWallpaperConfig((patch ?? {}) as Record<string, unknown>),
  )

  ipcMain.on(
    'wallpaper:reportMediaStatus',
    (
      _event,
      payload: { displayId?: string | null; ok?: boolean; error?: string | null } | undefined,
    ) => {
      reportWallpaperMediaStatus(payload?.displayId ?? null, Boolean(payload?.ok), payload?.error ?? null)
    },
  )

  ipcMain.handle('wallpaper:pickFile', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Choose a video or image for the wallpaper',
      properties: ['openFile'],
      filters: [
        {
          name: 'Video or image',
          extensions: ['mp4', 'm4v', 'webm', 'mkv', 'mov', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'],
        },
        {
          name: 'Videos',
          extensions: ['mp4', 'm4v', 'webm', 'mkv', 'mov'],
        },
        {
          name: 'Images',
          extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'],
        },
      ],
    })
    if (result.canceled || !result.filePaths.length) return null
    return result.filePaths[0]
  })

  // Resumes the per-monitor wallpaper system on launch if it was left on.
  void initWallpaperFromStore()
}
