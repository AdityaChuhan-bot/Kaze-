const { spawn } = require('child_process')
const path = require('path')

const rootDir = path.resolve(__dirname, '..')
const isHeadlessLinux =
  process.platform === 'linux' &&
  !process.env.DISPLAY &&
  !process.env.WAYLAND_DISPLAY

const useWebPreview = process.env.DESKNOTCH_WEB_PREVIEW === '1' || isHeadlessLinux

function runChild(command, args, options = {}) {
  const child = spawn(command, args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    ...options,
  })

  const forwardSignal = (signal) => {
    if (!child.killed) {
      try {
        child.kill(signal)
      } catch {}
    }
  }
  process.on('SIGINT', () => forwardSignal('SIGINT'))
  process.on('SIGTERM', () => forwardSignal('SIGTERM'))

  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal)
    process.exit(code ?? 0)
  })
  return child
}

if (useWebPreview) {
  const nextBin = path.join(rootDir, 'node_modules', '.bin', 'next')
  // Never inherit container PORT=8080 (used by nginx); always bind to the app port (3000).
  const port = process.env.DEFAULT_APP_PORT || '3000'
  console.log(`[deskNotch] Headless environment detected; starting Next.js renderer dev server on http://0.0.0.0:${port}`)
  runChild(nextBin, ['dev', 'renderer', '-p', String(port), '-H', '0.0.0.0'], {
    env: { ...process.env, PORT: String(port) },
  })
} else {
  // Desktop Electron (Nextron) dev workflow
  const cmd =
    process.platform === 'win32'
      ? 'npm run clean:port && node scripts/patch-nextron.cjs && npx nextron --startup-delay 20000'
      : 'npm run clean:port && node scripts/patch-nextron.cjs && ./node_modules/.bin/nextron --startup-delay 20000'
  runChild(cmd, [], { shell: true })
}
