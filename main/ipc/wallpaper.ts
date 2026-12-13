import { dialog, ipcMain } from 'electron'
import {
  getWallpaperState,
  initWallpaperFromStore,
  reportWallpaperMediaStatus,
  setWallpaperConfig,
} from '../wallpaper/wallpaperWindow'

export function registerWallpaperIpc() {
  ipcMain.handle('wallpaper:getState', () => getWallpaperState())

  ipcMain.handle('wallpaper:setConfig', (_event, patch: unknown) =>
    setWallpaperConfig((patch ?? {}) as Record<string, unknown>),
  )

  ipcMain.on('wallpaper:reportMediaStatus', (_event, payload: { ok?: boolean; error?: string | null } | undefined) => {
    reportWallpaperMediaStatus(Boolean(payload?.ok), payload?.error ?? null)
  })

  ipcMain.handle('wallpaper:pickFile', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Choose a video or image for the wallpaper',
      properties: ['openFile'],
      filters: [
        {
          name: 'Video or image',
          extensions: ['mp4', 'm4v', 'mkv', 'webm', 'mov', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'],
        },
      ],
    })
    if (result.canceled || !result.filePaths.length) return null
    return result.filePaths[0]
  })

  // Resumes the wallpaper on launch if it was left on -- call once from main.ts.
  void initWallpaperFromStore()
}
