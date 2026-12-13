import { dialog, ipcMain } from 'electron'
import { getWallpaperState, initWallpaperFromStore, setWallpaperConfig } from '../wallpaper/wallpaperWindow'

export function registerWallpaperIpc() {
  ipcMain.handle('wallpaper:getState', () => getWallpaperState())

  ipcMain.handle('wallpaper:setConfig', (_event, patch: unknown) =>
    setWallpaperConfig((patch ?? {}) as Record<string, unknown>),
  )

  ipcMain.handle('wallpaper:pickFile', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Choose a video or image for the wallpaper',
      properties: ['openFile'],
      filters: [
        { name: 'Video or image', extensions: ['mp4', 'mkv', 'webm', 'mov', 'png', 'jpg', 'jpeg', 'gif', 'webp'] },
      ],
    })
    if (result.canceled || !result.filePaths.length) return null
    return result.filePaths[0]
  })

  // Resumes the wallpaper on launch if it was left on -- call once from main.ts.
  initWallpaperFromStore()
}
