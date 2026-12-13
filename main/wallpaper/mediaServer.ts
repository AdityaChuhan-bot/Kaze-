import crypto from 'crypto'
import fs from 'fs'
import http from 'http'
import path from 'path'

const MIME_BY_EXT: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
}

interface MediaEntry {
  id: string
  filePath: string
  ext: string
  mime: string
}

const sessionToken = crypto.randomBytes(24).toString('hex')
let server: http.Server | null = null
let listenPort: number | null = null
let nextMediaId = 1

/** Multi-file registry so multiple monitors can stream distinct videos simultaneously. */
const entriesById = new Map<string, MediaEntry>()
const idByPath = new Map<string, string>()

function handleRequest(req: http.IncomingMessage, res: http.ServerResponse) {
  const method = req.method ?? 'GET'
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405)
    res.end()
    return
  }

  const pathname = (req.url ?? '').split('?')[0]
  const expectedPrefix = `/media/${sessionToken}/`
  if (!pathname.startsWith(expectedPrefix)) {
    res.writeHead(404)
    res.end('Not found')
    return
  }

  const segment = pathname.slice(expectedPrefix.length)
  const idPart = segment.split('.')[0]
  const entry = entriesById.get(idPart)
  if (!entry) {
    res.writeHead(404)
    res.end('Media entry not found')
    return
  }

  let stat: fs.Stats
  try {
    stat = fs.statSync(entry.filePath)
    if (!stat.isFile()) {
      res.writeHead(404)
      res.end('Not a file')
      return
    }
  } catch {
    res.writeHead(404)
    res.end('File unavailable')
    return
  }

  const total = stat.size
  const baseHeaders: http.OutgoingHttpHeaders = {
    'Content-Type': entry.mime,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Cross-Origin-Resource-Policy': 'cross-origin',
  }

  const rangeHeader = req.headers.range
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim())
    if (!match) {
      res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${total}` })
      res.end()
      return
    }

    const startStr = match[1]
    const endStr = match[2]
    let start: number
    let end: number

    if (startStr === '' && endStr !== '') {
      const suffix = Number.parseInt(endStr, 10)
      start = Math.max(0, total - suffix)
      end = total - 1
    } else {
      start = Number.parseInt(startStr, 10)
      end = endStr ? Number.parseInt(endStr, 10) : total - 1
    }

    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || end < start) {
      res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${total}` })
      res.end()
      return
    }

    end = Math.min(end, total - 1)
    const chunkSize = end - start + 1

    res.writeHead(206, {
      ...baseHeaders,
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': chunkSize,
    })

    if (method === 'HEAD') {
      res.end()
      return
    }

    const stream = fs.createReadStream(entry.filePath, { start, end })
    stream.on('error', () => {
      if (!res.headersSent) res.writeHead(500)
      res.end()
    })
    res.on('close', () => stream.destroy())
    stream.pipe(res)
    return
  }

  res.writeHead(200, {
    ...baseHeaders,
    'Content-Length': total,
  })

  if (method === 'HEAD') {
    res.end()
    return
  }

  const stream = fs.createReadStream(entry.filePath)
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500)
    res.end()
  })
  res.on('close', () => stream.destroy())
  stream.pipe(res)
}

function ensureStarted(): Promise<number> {
  if (server && listenPort !== null) return Promise.resolve(listenPort)

  return new Promise((resolve, reject) => {
    const srv = http.createServer(handleRequest)
    srv.on('error', (error) => {
      if (server === srv) {
        server = null
        listenPort = null
      }
      reject(error)
    })
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      if (!addr || typeof addr === 'string') {
        srv.close()
        reject(new Error('Could not bind local wallpaper media server'))
        return
      }
      server = srv
      listenPort = addr.port
      resolve(addr.port)
    })
  })
}

export interface MediaRegistrationResult {
  url: string | null
  error: string | null
}

/**
 * Registers a local video or image file for loopback HTTP Range streaming.
 * Returns a stable URL per file path so duplicate-mode monitors and UI previews
 * reuse the same endpoint without forcing video reloads.
 */
export async function registerMediaFile(filePath: string | null): Promise<MediaRegistrationResult> {
  if (!filePath) {
    return { url: null, error: null }
  }

  const resolved = path.resolve(filePath)
  const ext = path.extname(resolved).toLowerCase()
  const mime = MIME_BY_EXT[ext]
  if (!mime) {
    return { url: null, error: `Unsupported wallpaper file format (${ext || 'unknown'})` }
  }

  try {
    const stat = fs.statSync(resolved)
    if (!stat.isFile()) {
      return { url: null, error: 'Selected wallpaper path is not a file' }
    }
  } catch {
    return { url: null, error: `Wallpaper file not found: ${path.basename(resolved)}` }
  }

  try {
    const port = await ensureStarted()
    const existingId = idByPath.get(resolved)
    if (existingId && entriesById.has(existingId)) {
      return {
        url: `http://127.0.0.1:${port}/media/${sessionToken}/${existingId}${ext}`,
        error: null,
      }
    }

    const id = String(nextMediaId++)
    const entry: MediaEntry = { id, filePath: resolved, ext, mime }
    entriesById.set(id, entry)
    idByPath.set(resolved, id)

    return {
      url: `http://127.0.0.1:${port}/media/${sessionToken}/${id}${ext}`,
      error: null,
    }
  } catch (error) {
    return {
      url: null,
      error: error instanceof Error ? error.message : 'Failed to start local media server',
    }
  }
}

/** Releases media registrations that are no longer referenced by any monitor or shared config. */
export function pruneMediaFiles(referencedPaths: Iterable<string>) {
  const keep = new Set<string>()
  for (const p of referencedPaths) {
    if (p) keep.add(path.resolve(p))
  }
  for (const [resolvedPath, id] of idByPath.entries()) {
    if (!keep.has(resolvedPath)) {
      idByPath.delete(resolvedPath)
      entriesById.delete(id)
    }
  }
}

export function getRegisteredMediaCount(): number {
  return entriesById.size
}

export function stopMediaServer() {
  entriesById.clear()
  idByPath.clear()
  listenPort = null
  if (server) {
    try {
      server.close()
    } catch {}
    server = null
  }
}
