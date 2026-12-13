import { spawn } from 'child_process'
import type { BrowserWindow } from 'electron'

/**
 * The well-known "render behind desktop icons" trick (same one Wallpaper
 * Engine / Lively Wallpaper use): ask Progman to spawn a WorkerW, find the
 * WorkerW that is the sibling of the one hosting SHELLDLL_DefView (the icon
 * layer), and re-parent our window into it.
 *
 * Implemented as a one-shot spawned PowerShell process compiling a small C#
 * snippet via Add-Type -- the same pattern main/fullscreen.ts already uses
 * for its own Win32 calls, so this doesn't add a native Node dependency
 * (node-ffi-napi/koffi) to the build.
 */
const SCRIPT = (hwnd: string) => `
$code = @"
using System;
using System.Runtime.InteropServices;

public class DesktopAttach {
    [DllImport("user32.dll")]
    public static extern IntPtr FindWindow(string cls, string wnd);

    [DllImport("user32.dll")]
    public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam, uint flags, uint timeout, out IntPtr result);

    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc proc, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string wnd);

    [DllImport("user32.dll", SetLastError = true)]
    public static extern IntPtr SetParent(IntPtr child, IntPtr newParent);

    [DllImport("user32.dll")]
    public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);

    public static string Attach(long childHwndValue) {
        IntPtr child = new IntPtr(childHwndValue);
        IntPtr progman = FindWindow("Progman", null);
        if (progman == IntPtr.Zero) return "no-progman";

        IntPtr dummy;
        SendMessageTimeout(progman, 0x052C, IntPtr.Zero, IntPtr.Zero, 0, 1000, out dummy);

        IntPtr workerw = IntPtr.Zero;
        EnumWindows(new EnumWindowsProc((hwnd, lparam) => {
            IntPtr shellView = FindWindowEx(hwnd, IntPtr.Zero, "SHELLDLL_DefView", null);
            if (shellView != IntPtr.Zero) {
                workerw = FindWindowEx(IntPtr.Zero, hwnd, "WorkerW", null);
            }
            return true;
        }), IntPtr.Zero);

        if (workerw == IntPtr.Zero) return "no-workerw";

        IntPtr result = SetParent(child, workerw);
        if (result == IntPtr.Zero) return "setparent-failed";

        SetWindowPos(child, IntPtr.Zero, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0004);
        return "ok";
    }
}
"@

Add-Type -TypeDefinition $code -ErrorAction SilentlyContinue
[DesktopAttach]::Attach(${hwnd})
`

/** Reads a BrowserWindow's native HWND as a decimal string, for passing into
 *  the PowerShell script above. win32 x64 only -- the only platform this
 *  feature targets. */
function hwndOf(win: BrowserWindow): string {
  const buf = win.getNativeWindowHandle()
  // getNativeWindowHandle() returns the HWND as native-endian bytes; on
  // win32/x64 that's 8 bytes little-endian.
  return buf.readBigUInt64LE(0).toString()
}

export type AttachResult = 'ok' | 'no-progman' | 'no-workerw' | 'setparent-failed' | 'spawn-error' | 'timeout'

/** Attempts to re-parent `win` behind the desktop icons. Resolves with what
 *  happened rather than throwing, so the caller can fall back gracefully
 *  (e.g. pin to the bottom of the z-order) if Explorer's internals don't
 *  match what this expects on a given Windows build. */
export function attachBehindIcons(win: BrowserWindow, timeoutMs = 4000): Promise<AttachResult> {
  if (process.platform !== 'win32') return Promise.resolve('no-progman')

  return new Promise((resolve) => {
    let settled = false
    const hwnd = hwndOf(win)

    const proc = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', SCRIPT(hwnd)], {
      windowsHide: true,
    })

    let out = ''
    proc.stdout?.on('data', (chunk: Buffer) => {
      out += chunk.toString()
    })

    const finish = (result: AttachResult) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }

    const timer = setTimeout(() => finish('timeout'), timeoutMs)

    proc.on('error', () => finish('spawn-error'))
    proc.on('exit', () => {
      const trimmed = out.trim()
      if (trimmed === 'ok' || trimmed === 'no-progman' || trimmed === 'no-workerw' || trimmed === 'setparent-failed') {
        finish(trimmed as AttachResult)
      } else {
        finish('spawn-error')
      }
    })
  })
}
