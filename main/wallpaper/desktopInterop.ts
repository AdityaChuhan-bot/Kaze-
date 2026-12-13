import { spawn } from 'child_process'
import type { BrowserWindow } from 'electron'

/**
 * Attaches the wallpaper HWND to the desktop icon layer.
 *
 * Windows 11 24H2+ can keep SHELLDLL_DefView and WorkerW as children of
 * Progman. Older Windows builds generally expose the icon view and its
 * wallpaper WorkerW as top-level siblings. Both layouts are handled here.
 */
const SCRIPT = (hwnd: string, x: number, y: number, width: number, height: number) => `
$code = @"
using System;
using System.Runtime.InteropServices;

public static class DesktopAttach {
    private const int GWL_STYLE = -16;
    private const int GWL_EXSTYLE = -20;
    private const long WS_CHILD = 0x40000000L;
    private const long WS_POPUP = unchecked((long)0x80000000L);
    private const long WS_EX_LAYERED = 0x00080000L;
    private const uint LWA_ALPHA = 0x2;
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_NOMOVE = 0x0002;
    private const uint SWP_NOACTIVATE = 0x0010;
    private const uint SWP_FRAMECHANGED = 0x0020;
    private const uint SWP_SHOWWINDOW = 0x0040;
    private static readonly IntPtr HWND_BOTTOM = new IntPtr(1);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr FindWindow(string cls, string wnd);
    [DllImport("user32.dll", SetLastError = true)]
    public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint msg, IntPtr wp, IntPtr lp, uint flags, uint timeout, out IntPtr result);
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc proc, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string wnd);
    [DllImport("user32.dll", SetLastError = true)]
    public static extern IntPtr SetParent(IntPtr child, IntPtr newParent);
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint key, byte alpha, uint flags);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW", SetLastError = true)]
    public static extern IntPtr GetWindowLongPtr(IntPtr hwnd, int index);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW", SetLastError = true)]
    public static extern IntPtr SetWindowLongPtr(IntPtr hwnd, int index, IntPtr value);
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern void SetLastError(uint error);
    [DllImport("kernel32.dll")]
    public static extern uint GetLastError();

    private static bool Reparent(IntPtr child, IntPtr parent) {
        long oldStyle = GetWindowLongPtr(child, GWL_STYLE).ToInt64();
        long oldExStyle = GetWindowLongPtr(child, GWL_EXSTYLE).ToInt64();
        long style = (oldStyle | WS_CHILD) & ~WS_POPUP;
        SetWindowLongPtr(child, GWL_STYLE, new IntPtr(style));
        SetLastError(0);
        SetParent(child, parent);
        uint error = GetLastError();
        if (error != 0) {
            SetWindowLongPtr(child, GWL_STYLE, new IntPtr(oldStyle));
            SetWindowLongPtr(child, GWL_EXSTYLE, new IntPtr(oldExStyle));
            return false;
        }

        long exStyle = oldExStyle | WS_EX_LAYERED;
        SetWindowLongPtr(child, GWL_EXSTYLE, new IntPtr(exStyle));
        if (!SetLayeredWindowAttributes(child, 0, 255, LWA_ALPHA)) return false;
        return true;
    }

    private static void BottomFallback(IntPtr child) {
        SetWindowPos(child, HWND_BOTTOM, 0, 0, 0, 0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
    }

    public static string Attach(long hwndValue, int x, int y, int width, int height) {
        IntPtr child = new IntPtr(hwndValue);
        IntPtr progman = FindWindow("Progman", null);
        if (progman == IntPtr.Zero) { BottomFallback(child); return "no-progman"; }

        IntPtr ignored;
        SendMessageTimeout(progman, 0x052C, IntPtr.Zero, IntPtr.Zero, 0, 1000, out ignored);

        // Raised desktop layout: the icon view and wallpaper WorkerW are
        // children of Progman rather than top-level siblings.
        IntPtr raisedShell = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
        IntPtr raisedWorker = IntPtr.Zero;
        if (raisedShell != IntPtr.Zero) {
            IntPtr after = IntPtr.Zero;
            while ((after = FindWindowEx(progman, after, "WorkerW", null)) != IntPtr.Zero) {
                raisedWorker = after;
            }
        }

        if (raisedShell != IntPtr.Zero) {
            if (!Reparent(child, progman)) { BottomFallback(child); return "setparent-failed"; }
            // Preserve this display's position and dimensions after reparenting.
            // The BrowserWindow bounds are supplied in the same desktop coordinate
            // space used to create the window, including negative monitor offsets.
            SetWindowPos(child, raisedShell, x, y, width, height,
                SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW);
            if (raisedWorker != IntPtr.Zero) {
                SetWindowPos(raisedWorker, child, 0, 0, 0, 0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            }
            return "raised-ok";
        }

        // Classic layout: find the top-level WorkerW immediately after the
        // top-level window that owns SHELLDLL_DefView.
        IntPtr classicWorker = IntPtr.Zero;
        EnumWindows((top, data) => {
            IntPtr shell = FindWindowEx(top, IntPtr.Zero, "SHELLDLL_DefView", null);
            if (shell != IntPtr.Zero) {
                classicWorker = FindWindowEx(IntPtr.Zero, top, "WorkerW", null);
                return false;
            }
            return true;
        }, IntPtr.Zero);

        if (classicWorker == IntPtr.Zero) { BottomFallback(child); return "no-workerw"; }
        if (!Reparent(child, classicWorker)) { BottomFallback(child); return "setparent-failed"; }
        SetWindowPos(child, IntPtr.Zero, x, y, width, height,
            SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW);
        return "classic-ok";
    }
}
"@
Add-TypeDefinition $code -ErrorAction Stop
[DesktopAttach]::Attach(${hwnd}, ${x}, ${y}, ${width}, ${height})
`

function hwndOf(win: BrowserWindow): string {
  const buf = win.getNativeWindowHandle()
  return buf.readBigUInt64LE(0).toString()
}

export type AttachResult =
  | 'raised-ok'
  | 'classic-ok'
  | 'no-progman'
  | 'no-workerw'
  | 'setparent-failed'
  | 'spawn-error'
  | 'timeout'

export function attachBehindIcons(win: BrowserWindow, timeoutMs = 6000): Promise<AttachResult> {
  if (process.platform !== 'win32') return Promise.resolve('no-progman')

  return new Promise((resolve) => {
    let settled = false
    let out = ''
    const proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT(hwndOf(win), win.getBounds().x, win.getBounds().y, win.getBounds().width, win.getBounds().height)], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stderr = ''

    const finish = (result: AttachResult) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    const timer = setTimeout(() => {
      proc.kill()
      finish('timeout')
    }, timeoutMs)

    proc.stdout?.on('data', (chunk: Buffer) => { out += chunk.toString() })
    proc.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString() })
    proc.on('error', () => finish('spawn-error'))
    proc.on('exit', (code) => {
      const result = out.trim().split(/\r?\n/).pop()
      if (code === 0 && (result === 'raised-ok' || result === 'classic-ok' || result === 'no-progman' || result === 'no-workerw' || result === 'setparent-failed')) {
        finish(result)
      } else {
        if (stderr.trim()) console.warn('[wallpaper] desktop interop:', stderr.trim())
        finish('spawn-error')
      }
    })
  })
}
