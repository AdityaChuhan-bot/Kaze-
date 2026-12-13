import { spawn } from 'child_process'
import { screen, type BrowserWindow, type Display } from 'electron'

/**
 * Attaches the wallpaper HWND behind the Windows desktop icon layer.
 *
 * Windows 11 24H2+ can keep SHELLDLL_DefView and WorkerW as children of
 * Progman (raised layout). Older Windows builds expose the icon view and its
 * wallpaper WorkerW as top-level siblings (classic layout). Both are handled
 * here, converting physical desktop coordinates into parent client coordinates
 * after SetParent so multi-monitor and DPI-scaled displays align accurately.
 */
const SCRIPT = (hwnd: string, x: number, y: number, width: number, height: number) => `
$code = @"
using System;
using System.Runtime.InteropServices;

public static class DesktopAttach {
    private const int GWL_STYLE = -16;
    private const int GWL_EXSTYLE = -20;
    private const long WS_CHILD = 0x40000000L;
    private const long WS_VISIBLE = 0x10000000L;
    private const long WS_POPUP = unchecked((long)0x80000000L);
    private const long WS_CAPTION = 0x00C00000L;
    private const long WS_THICKFRAME = 0x00040000L;
    private const long WS_MINIMIZEBOX = 0x00020000L;
    private const long WS_MAXIMIZEBOX = 0x00010000L;
    private const long WS_SYSMENU = 0x00080000L;
    private const long WS_EX_TOOLWINDOW = 0x00000080L;
    private const long WS_EX_APPWINDOW = 0x00040000L;
    private const long WS_EX_LAYERED = 0x00080000L;
    private const long WS_EX_NOACTIVATE = 0x08000000L;
    private const uint LWA_ALPHA = 0x2;
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_NOMOVE = 0x0002;
    private const uint SWP_NOACTIVATE = 0x0010;
    private const uint SWP_FRAMECHANGED = 0x0020;
    private const uint SWP_SHOWWINDOW = 0x0040;
    private static readonly IntPtr HWND_BOTTOM = new IntPtr(1);

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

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
    public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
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

    private static bool Reparent(IntPtr child, IntPtr parent, bool useLayered) {
        long oldStyle = GetWindowLongPtr(child, GWL_STYLE).ToInt64();
        long oldExStyle = GetWindowLongPtr(child, GWL_EXSTYLE).ToInt64();

        long style = (oldStyle | WS_CHILD | WS_VISIBLE)
            & ~(WS_POPUP | WS_CAPTION | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU);
        SetWindowLongPtr(child, GWL_STYLE, new IntPtr(style));

        long exStyle = (oldExStyle | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE) & ~WS_EX_APPWINDOW;
        if (useLayered) {
            exStyle |= WS_EX_LAYERED;
        }
        SetWindowLongPtr(child, GWL_EXSTYLE, new IntPtr(exStyle));

        if (useLayered) {
            SetLayeredWindowAttributes(child, 0, 255, LWA_ALPHA);
        }

        SetLastError(0);
        IntPtr prev = SetParent(child, parent);
        uint error = GetLastError();
        if (prev == IntPtr.Zero && error != 0) {
            SetWindowLongPtr(child, GWL_STYLE, new IntPtr(oldStyle));
            SetWindowLongPtr(child, GWL_EXSTYLE, new IntPtr(oldExStyle));
            return false;
        }
        return true;
    }

    private static void PositionInParent(IntPtr child, IntPtr parent, IntPtr insertAfter, int screenX, int screenY, int width, int height) {
        int clientX = screenX;
        int clientY = screenY;
        RECT parentRect;
        if (GetWindowRect(parent, out parentRect)) {
            clientX = screenX - parentRect.Left;
            clientY = screenY - parentRect.Top;
        }
        SetWindowPos(child, insertAfter, clientX, clientY, width, height,
            SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW);
    }

    private static void BottomFallback(IntPtr child) {
        SetWindowPos(child, HWND_BOTTOM, 0, 0, 0, 0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
    }

    public static string Attach(long hwndValue, int x, int y, int width, int height) {
        IntPtr child = new IntPtr(hwndValue);
        IntPtr progman = FindWindow("Progman", null);
        if (progman == IntPtr.Zero) { BottomFallback(child); return "no-progman"; }

        // Ask Explorer to spawn the wallpaper WorkerW layer (supports both Win10 and Win11 24H2+).
        IntPtr ignored;
        SendMessageTimeout(progman, 0x052C, new IntPtr(0xD), new IntPtr(0x1), 0, 1000, out ignored);
        SendMessageTimeout(progman, 0x052C, IntPtr.Zero, IntPtr.Zero, 0, 1000, out ignored);

        // Raised desktop layout (Windows 11 24H2+): SHELLDLL_DefView and WorkerW
        // live as children of Progman rather than top-level siblings.
        IntPtr raisedShell = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
        IntPtr raisedWorker = IntPtr.Zero;
        if (raisedShell != IntPtr.Zero) {
            IntPtr after = IntPtr.Zero;
            while ((after = FindWindowEx(progman, after, "WorkerW", null)) != IntPtr.Zero) {
                raisedWorker = after;
            }
        }

        if (raisedShell != IntPtr.Zero && raisedWorker != IntPtr.Zero) {
            if (!Reparent(child, progman, true)) { BottomFallback(child); return "setparent-failed"; }
            PositionInParent(child, progman, raisedShell, x, y, width, height);
            SetWindowPos(raisedWorker, child, 0, 0, 0, 0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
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

        if (classicWorker != IntPtr.Zero) {
            if (!Reparent(child, classicWorker, false)) { BottomFallback(child); return "setparent-failed"; }
            PositionInParent(child, classicWorker, IntPtr.Zero, x, y, width, height);
            return "classic-ok";
        }

        // Secondary raised fallback when SHELLDLL_DefView is directly under Progman without a WorkerW sibling.
        if (raisedShell != IntPtr.Zero) {
            if (!Reparent(child, progman, true)) { BottomFallback(child); return "setparent-failed"; }
            PositionInParent(child, progman, raisedShell, x, y, width, height);
            return "raised-ok";
        }

        BottomFallback(child);
        return "no-workerw";
    }
}
"@
Add-Type -TypeDefinition $code -ErrorAction Stop
[DesktopAttach]::Attach(${hwnd}, ${x}, ${y}, ${width}, ${height})
`

function hwndOf(win: BrowserWindow): string {
  const buf = win.getNativeWindowHandle()
  if (buf.length >= 8) return buf.readBigUInt64LE(0).toString()
  return buf.readUInt32LE(0).toString()
}

export type AttachResult =
  | 'raised-ok'
  | 'classic-ok'
  | 'unsupported-platform'
  | 'no-progman'
  | 'no-workerw'
  | 'setparent-failed'
  | 'spawn-error'
  | 'timeout'

export interface AttachOutcome {
  status: AttachResult
  detail?: string
}

export function isAttachSuccess(status: AttachResult): status is 'raised-ok' | 'classic-ok' {
  return status === 'raised-ok' || status === 'classic-ok'
}

export function attachBehindIcons(
  win: BrowserWindow,
  display?: Display,
  timeoutMs = 8000,
): Promise<AttachOutcome> {
  if (process.platform !== 'win32') {
    return Promise.resolve({
      status: 'unsupported-platform',
      detail: `Windows desktop attachment requires Windows (current platform: ${process.platform})`,
    })
  }

  const dipBounds = display ? display.bounds : win.getBounds()
  const physicalBounds = screen.dipToScreenRect(win, dipBounds)

  return new Promise((resolve) => {
    let settled = false
    let out = ''
    let stderr = ''

    const finish = (outcome: AttachOutcome) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(outcome)
    }

    let hwnd: string
    try {
      hwnd = hwndOf(win)
    } catch (error) {
      finish({
        status: 'spawn-error',
        detail: error instanceof Error ? error.message : 'Could not read native window handle',
      })
      return
    }

    const proc = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        SCRIPT(
          hwnd,
          Math.round(physicalBounds.x),
          Math.round(physicalBounds.y),
          Math.round(physicalBounds.width),
          Math.round(physicalBounds.height),
        ),
      ],
      {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )

    const timer = setTimeout(() => {
      try {
        proc.kill()
      } catch {}
      finish({ status: 'timeout', detail: 'Timed out attaching wallpaper window to Windows desktop' })
    }, timeoutMs)

    proc.stdout?.on('data', (chunk: Buffer) => {
      out += chunk.toString()
    })
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    proc.on('error', (error) => {
      finish({ status: 'spawn-error', detail: error.message || 'Failed to spawn PowerShell' })
    })
    proc.on('exit', (code) => {
      const result = out.trim().split(/\r?\n/).pop()?.trim()
      if (
        code === 0 &&
        (result === 'raised-ok' ||
          result === 'classic-ok' ||
          result === 'no-progman' ||
          result === 'no-workerw' ||
          result === 'setparent-failed')
      ) {
        const detail =
          result === 'no-progman'
            ? 'Windows Progman desktop host was not found'
            : result === 'no-workerw'
              ? 'Could not locate Windows WorkerW wallpaper layer'
              : result === 'setparent-failed'
                ? 'Windows rejected SetParent into the desktop host'
                : undefined
        finish({ status: result, detail })
      } else {
        const cleanErr = stderr.trim().split(/\r?\n/).find(Boolean)
        if (stderr.trim()) console.warn('[wallpaper] desktop interop:', stderr.trim())
        finish({
          status: 'spawn-error',
          detail: cleanErr || `Desktop attach exited with code ${code ?? 'unknown'}`,
        })
      }
    })
  })
}
