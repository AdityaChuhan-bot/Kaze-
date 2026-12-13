import { spawn } from 'child_process'
import type { BrowserWindow } from 'electron'
import type { Rect } from './virtualDesktop'

const DESKTOP_ATTACH_CSHARP = `
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class DesktopAttach {
    private const int GWL_STYLE = -16;
    private const int GWL_EXSTYLE = -20;
    private const int SM_XVIRTUALSCREEN = 76;
    private const int SM_YVIRTUALSCREEN = 77;
    private const int SM_CXVIRTUALSCREEN = 78;
    private const int SM_CYVIRTUALSCREEN = 79;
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
    private const uint SWP_NOZORDER = 0x0004;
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
    [DllImport("user32.dll")]
    public static extern IntPtr GetParent(IntPtr child);
    [DllImport("user32.dll")]
    public static extern bool IsWindow(IntPtr hwnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetClassName(IntPtr hwnd, StringBuilder sb, int maxCount);
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
    [DllImport("user32.dll")]
    public static extern int GetSystemMetrics(int nIndex);
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint key, byte alpha, uint flags);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW", SetLastError = true)]
    public static extern IntPtr GetWindowLongPtr(IntPtr hwnd, int index);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW", SetLastError = true)]
    public static extern IntPtr SetWindowLongPtr(IntPtr hwnd, int index, IntPtr value);
    [DllImport("user32.dll")]
    public static extern IntPtr SetProcessDpiAwarenessContext(IntPtr dpiContext);
    [DllImport("user32.dll")]
    public static extern bool SetProcessDPIAware();
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern void SetLastError(uint error);
    [DllImport("kernel32.dll")]
    public static extern uint GetLastError();

    private static void EnsurePerMonitorDpiAware() {
        try {
            // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = (DPI_AWARENESS_CONTEXT)-4
            if (SetProcessDpiAwarenessContext(new IntPtr(-4)) != IntPtr.Zero) return;
        } catch {}
        try {
            // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE = (DPI_AWARENESS_CONTEXT)-3
            if (SetProcessDpiAwarenessContext(new IntPtr(-3)) != IntPtr.Zero) return;
        } catch {}
        try {
            SetProcessDPIAware();
        } catch {}
    }

    private static string FormatRect(RECT r) {
        return string.Format("{0},{1},{2},{3}", r.Left, r.Top, r.Right - r.Left, r.Bottom - r.Top);
    }

    private static string GetVirtualRectString(out int vx, out int vy, out int vw, out int vh) {
        vx = GetSystemMetrics(SM_XVIRTUALSCREEN);
        vy = GetSystemMetrics(SM_YVIRTUALSCREEN);
        vw = GetSystemMetrics(SM_CXVIRTUALSCREEN);
        vh = GetSystemMetrics(SM_CYVIRTUALSCREEN);
        return string.Format("{0},{1},{2},{3}", vx, vy, vw, vh);
    }

    private static string BuildOutput(string status, IntPtr parent, int reqX, int reqY, int reqW, int reqH, int clientX, int clientY, string virtualStr, IntPtr child) {
        RECT actual;
        string actualStr = GetWindowRect(child, out actual) ? FormatRect(actual) : "0,0,0,0";
        RECT parentRect;
        string parentStr = (parent != IntPtr.Zero && GetWindowRect(parent, out parentRect)) ? FormatRect(parentRect) : "0,0,0,0";
        return string.Format("{0}|parent={1}|parentRect={2}|virtual={3}|requested={4},{5},{6},{7}|client={8},{9}|actual={10}",
            status, parent.ToInt64(), parentStr, virtualStr, reqX, reqY, reqW, reqH, clientX, clientY, actualStr);
    }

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

    private static void PositionInParent(IntPtr child, IntPtr parent, IntPtr insertAfter, uint extraFlags, int screenX, int screenY, int width, int height, out int clientX, out int clientY) {
        clientX = screenX;
        clientY = screenY;
        RECT parentRect;
        if (GetWindowRect(parent, out parentRect)) {
            clientX = screenX - parentRect.Left;
            clientY = screenY - parentRect.Top;
        }
        SetWindowPos(child, insertAfter, clientX, clientY, width, height,
            extraFlags | SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW);
    }

    private static void BottomFallback(IntPtr child) {
        SetWindowPos(child, HWND_BOTTOM, 0, 0, 0, 0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
    }

    public static string Attach(long hwndValue, int x, int y, int width, int height) {
        EnsurePerMonitorDpiAware();
        IntPtr child = new IntPtr(hwndValue);
        int vx, vy, vw, vh;
        string virtualStr = GetVirtualRectString(out vx, out vy, out vw, out vh);

        // Prefer the OS's authoritative virtual-desktop physical bounds when available so
        // mixed-DPI multi-monitor arrangements align down to the exact physical pixel.
        int targetX = vw > 0 && vh > 0 ? vx : x;
        int targetY = vw > 0 && vh > 0 ? vy : y;
        int targetW = vw > 0 && vh > 0 ? vw : width;
        int targetH = vw > 0 && vh > 0 ? vh : height;

        IntPtr progman = FindWindow("Progman", null);
        if (progman == IntPtr.Zero) {
            BottomFallback(child);
            return BuildOutput("no-progman", IntPtr.Zero, targetX, targetY, targetW, targetH, targetX, targetY, virtualStr, child);
        }

        // Ask Explorer to ensure the desktop wallpaper WorkerW layer exists (Win10 + Win11 23H2/24H2+).
        IntPtr ignored;
        SendMessageTimeout(progman, 0x052C, new IntPtr(0xD), new IntPtr(0x1), 0, 1000, out ignored);
        SendMessageTimeout(progman, 0x052C, IntPtr.Zero, IntPtr.Zero, 0, 1000, out ignored);

        // Raised desktop layout (Windows 11 24H2+): SHELLDLL_DefView and WorkerW
        // are both children of Progman rather than top-level siblings.
        IntPtr raisedShell = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
        IntPtr raisedWorker = IntPtr.Zero;
        if (raisedShell != IntPtr.Zero) {
            IntPtr after = IntPtr.Zero;
            while ((after = FindWindowEx(progman, after, "WorkerW", null)) != IntPtr.Zero) {
                raisedWorker = after;
            }
        }

        if (raisedShell != IntPtr.Zero && raisedWorker != IntPtr.Zero) {
            if (!Reparent(child, progman, true)) {
                BottomFallback(child);
                return BuildOutput("setparent-failed", progman, targetX, targetY, targetW, targetH, targetX, targetY, virtualStr, child);
            }
            int cx, cy;
            PositionInParent(child, progman, raisedShell, 0, targetX, targetY, targetW, targetH, out cx, out cy);
            // Place Explorer's static WorkerW directly behind our single virtual-desktop wallpaper window.
            SetWindowPos(raisedWorker, child, 0, 0, 0, 0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            return BuildOutput("raised-ok", progman, targetX, targetY, targetW, targetH, cx, cy, virtualStr, child);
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
            if (!Reparent(child, classicWorker, false)) {
                BottomFallback(child);
                return BuildOutput("setparent-failed", classicWorker, targetX, targetY, targetW, targetH, targetX, targetY, virtualStr, child);
            }
            int cx, cy;
            PositionInParent(child, classicWorker, IntPtr.Zero, 0, targetX, targetY, targetW, targetH, out cx, out cy);
            return BuildOutput("classic-ok", classicWorker, targetX, targetY, targetW, targetH, cx, cy, virtualStr, child);
        }

        // Secondary raised fallback when SHELLDLL_DefView is directly under Progman without a WorkerW sibling.
        if (raisedShell != IntPtr.Zero) {
            if (!Reparent(child, progman, true)) {
                BottomFallback(child);
                return BuildOutput("setparent-failed", progman, targetX, targetY, targetW, targetH, targetX, targetY, virtualStr, child);
            }
            int cx, cy;
            PositionInParent(child, progman, raisedShell, 0, targetX, targetY, targetW, targetH, out cx, out cy);
            return BuildOutput("raised-ok", progman, targetX, targetY, targetW, targetH, cx, cy, virtualStr, child);
        }

        BottomFallback(child);
        return BuildOutput("no-workerw", IntPtr.Zero, targetX, targetY, targetW, targetH, targetX, targetY, virtualStr, child);
    }

    public static string Reposition(long hwndValue, int x, int y, int width, int height) {
        EnsurePerMonitorDpiAware();
        IntPtr child = new IntPtr(hwndValue);
        int vx, vy, vw, vh;
        string virtualStr = GetVirtualRectString(out vx, out vy, out vw, out vh);

        int targetX = vw > 0 && vh > 0 ? vx : x;
        int targetY = vw > 0 && vh > 0 ? vy : y;
        int targetW = vw > 0 && vh > 0 ? vw : width;
        int targetH = vw > 0 && vh > 0 ? vh : height;

        IntPtr parent = GetParent(child);
        if (parent == IntPtr.Zero || !IsWindow(parent)) {
            return BuildOutput("not-attached", IntPtr.Zero, targetX, targetY, targetW, targetH, targetX, targetY, virtualStr, child);
        }

        StringBuilder cls = new StringBuilder(64);
        GetClassName(parent, cls, 64);
        string parentClass = cls.ToString();
        if (parentClass != "Progman" && parentClass != "WorkerW") {
            return BuildOutput("not-attached", parent, targetX, targetY, targetW, targetH, targetX, targetY, virtualStr, child);
        }

        // Keep existing desktop Z-order intact; only update parent-relative rectangle.
        int cx, cy;
        PositionInParent(child, parent, IntPtr.Zero, SWP_NOZORDER, targetX, targetY, targetW, targetH, out cx, out cy);
        string mode = parentClass == "Progman" ? "raised-ok" : "classic-ok";
        return BuildOutput(mode, parent, targetX, targetY, targetW, targetH, cx, cy, virtualStr, child);
    }
}
`

const buildCommand = (method: 'Attach' | 'Reposition', hwnd: string, rect: Rect) => `
$code = @"
${DESKTOP_ATTACH_CSHARP}
"@
Add-Type -TypeDefinition $code -ErrorAction Stop
[DesktopAttach]::${method}(${hwnd}, ${Math.round(rect.x)}, ${Math.round(rect.y)}, ${Math.round(rect.width)}, ${Math.round(rect.height)})
`

function hwndOf(win: BrowserWindow): string {
  const buf = win.getNativeWindowHandle()
  if (buf.length >= 8) return buf.readBigUInt64LE(0).toString()
  return buf.readUInt32LE(0).toString()
}

export type AttachResult =
  | 'raised-ok'
  | 'classic-ok'
  | 'not-attached'
  | 'unsupported-platform'
  | 'no-progman'
  | 'no-workerw'
  | 'setparent-failed'
  | 'spawn-error'
  | 'timeout'

export interface AttachOutcome {
  status: AttachResult
  detail?: string
  parentHwnd?: string
  parentRect?: Rect
  virtualScreenRect?: Rect
  requestedPhysical?: Rect
  clientOffset?: { x: number; y: number }
  actualRect?: Rect
}

export function isAttachSuccess(status: AttachResult): status is 'raised-ok' | 'classic-ok' {
  return status === 'raised-ok' || status === 'classic-ok'
}

function parseRect(raw?: string): Rect | undefined {
  if (!raw) return undefined
  const parts = raw.split(',').map((n) => Number.parseInt(n, 10))
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return undefined
  return { x: parts[0], y: parts[1], width: parts[2], height: parts[3] }
}

export function parseStructuredLine(line: string): AttachOutcome | null {
  const [statusRaw, ...fields] = line.split('|')
  const validStatuses: AttachResult[] = [
    'raised-ok',
    'classic-ok',
    'not-attached',
    'no-progman',
    'no-workerw',
    'setparent-failed',
  ]
  if (!validStatuses.includes(statusRaw as AttachResult)) return null

  const map = new Map<string, string>()
  for (const field of fields) {
    const eq = field.indexOf('=')
    if (eq > 0) map.set(field.slice(0, eq), field.slice(eq + 1))
  }

  const clientParts = map.get('client')?.split(',').map((n) => Number.parseInt(n, 10))
  const clientOffset =
    clientParts && clientParts.length === 2 && clientParts.every(Number.isFinite)
      ? { x: clientParts[0], y: clientParts[1] }
      : undefined

  const status = statusRaw as AttachResult
  const detail =
    status === 'no-progman'
      ? 'Windows Progman desktop host was not found'
      : status === 'no-workerw'
        ? 'Could not locate Windows WorkerW wallpaper layer'
        : status === 'setparent-failed'
          ? 'Windows rejected SetParent into the desktop host'
          : status === 'not-attached'
            ? 'Wallpaper window is not currently attached to Progman/WorkerW'
            : undefined

  return {
    status,
    detail,
    parentHwnd: map.get('parent'),
    parentRect: parseRect(map.get('parentRect')),
    virtualScreenRect: parseRect(map.get('virtual')),
    requestedPhysical: parseRect(map.get('requested')),
    clientOffset,
    actualRect: parseRect(map.get('actual')),
  }
}

function runDesktopScript(
  win: BrowserWindow,
  method: 'Attach' | 'Reposition',
  physicalRect: Rect,
  timeoutMs = 8000,
): Promise<AttachOutcome> {
  if (process.platform !== 'win32') {
    return Promise.resolve({
      status: 'unsupported-platform',
      detail: `Windows desktop attachment requires Windows (current platform: ${process.platform})`,
      requestedPhysical: physicalRect,
    })
  }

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
        requestedPhysical: physicalRect,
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
        buildCommand(method, hwnd, physicalRect),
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
      finish({
        status: 'timeout',
        detail: `Timed out during Windows desktop ${method.toLowerCase()}`,
        requestedPhysical: physicalRect,
      })
    }, timeoutMs)

    proc.stdout?.on('data', (chunk: Buffer) => {
      out += chunk.toString()
    })
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    proc.on('error', (error) => {
      finish({
        status: 'spawn-error',
        detail: error.message || 'Failed to spawn PowerShell',
        requestedPhysical: physicalRect,
      })
    })
    proc.on('exit', (code) => {
      const lastLine = out.trim().split(/\r?\n/).pop()?.trim() ?? ''
      const parsed = code === 0 ? parseStructuredLine(lastLine) : null
      if (parsed) {
        finish(parsed)
      } else {
        const cleanErr = stderr.trim().split(/\r?\n/).find(Boolean)
        if (stderr.trim()) console.warn('[wallpaper] desktop interop stderr:', stderr.trim())
        finish({
          status: 'spawn-error',
          detail: cleanErr || `Desktop ${method.toLowerCase()} exited with code ${code ?? 'unknown'}`,
          requestedPhysical: physicalRect,
        })
      }
    })
  })
}

/**
 * Attaches the single virtual-desktop wallpaper HWND behind Windows desktop icons.
 * Converts screen physical coordinates into the parent HWND's client coordinate
 * system and returns the verified GetWindowRect after attachment.
 */
export function attachBehindIcons(
  win: BrowserWindow,
  physicalRect: Rect,
  timeoutMs = 8000,
): Promise<AttachOutcome> {
  return runDesktopScript(win, 'Attach', physicalRect, timeoutMs)
}

/**
 * Updates the already-attached wallpaper HWND's rectangle after monitor
 * add/remove/resolution/DPI changes without repeating Z-order manipulation.
 */
export function repositionAttachedWallpaper(
  win: BrowserWindow,
  physicalRect: Rect,
  timeoutMs = 6000,
): Promise<AttachOutcome> {
  return runDesktopScript(win, 'Reposition', physicalRect, timeoutMs)
}
