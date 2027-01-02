// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Host module: authenticated Windows taskbar overlay badge route (`/powertoys/badge`).
 *
 * Renders an anti-aliased custom-color, custom-size notification dot onto the
 * Windows Desktop (`DeepSeek Harness.exe`) taskbar icon via Win32 COM
 * `ITaskbarList3::SetOverlayIcon`.
 *
 * Zero console flash design:
 *   - Compiles a tiny C# GUI-subsystem (`/target:winexe`) helper once into
 *     `%TEMP%` using Windows' built-in .NET Framework 4 `csc.exe` (with
 *     `windowsHide: true`, zero external dependencies).
 *   - Every set/clear invocation spawns the cached GUI-subsystem `.exe`
 *     directly with array argv (zero shell interpolation, zero ConPTY /
 *     Windows Terminal window).
 *   - Fails gracefully on Web / macOS / Linux / stripped Windows environments
 *     where the client automatically falls back to dynamic Favicon badges.
 *   - Respects `DSH_POWERTOYS_NO_BADGE=1` kill switch for safe verification.
 */
import { spawn as defaultSpawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rejectUnauthorizedHostRequest } from './auth.js'

const BADGE_ROUTE = '/powertoys/badge'
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/
const SIZE_PRESETS = { sm: 14, md: 20, lg: 26 }
/**
 * TBPFLAG values mirrored from `ITaskbarList3::SetProgressState`.
 * `keep` is the sentinel meaning "do not touch the taskbar progress bar".
 */
const PROGRESS_STATES = new Set(['none', 'indeterminate', 'normal', 'paused', 'error', 'keep'])
/**
 * Both .NET Framework 4 architectures, in preference order. A 32-bit-only
 * Framework install is common enough (and a 64-bit-only one exists too) that
 * hard-coding `Framework64` silently disabled the badge on those machines.
 */
const CSC_CANDIDATES = [
  'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
  'C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe',
]
const DEFAULT_CSC_PATH = CSC_CANDIDATES[0]

const BADGE_CS_SOURCE = `using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;

static class Program
{
    [ComImport]
    [Guid("ea1afb91-9e28-4b86-90e9-9e9f8a5eefaf")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ITaskbarList3
    {
        void HrInit();
        void AddTab(IntPtr hwnd);
        void DeleteTab(IntPtr hwnd);
        void ActivateTab(IntPtr hwnd);
        void SetActiveAlt(IntPtr hwnd);
        void MarkFullscreenWindow(IntPtr hwnd, [MarshalAs(UnmanagedType.Bool)] bool fFullscreen);
        void SetProgressValue(IntPtr hwnd, ulong ullCompleted, ulong ullTotal);
        void SetProgressState(IntPtr hwnd, int tbpFlags);
        void RegisterTab(IntPtr hwndTab, IntPtr hwndMDI);
        void UnregisterTab(IntPtr hwndTab);
        void SetTabOrder(IntPtr hwndTab, IntPtr hwndInsertBefore);
        void SetTabActive(IntPtr hwndTab, IntPtr hwndMDI, uint dwReserved);
        void ThumbBarAddButtons(IntPtr hwnd, uint cButtons, IntPtr pButtons);
        void ThumbBarUpdateButtons(IntPtr hwnd, uint cButtons, IntPtr pButtons);
        void ThumbBarSetImageList(IntPtr hwnd, IntPtr himl);
        void SetOverlayIcon(IntPtr hwnd, IntPtr hIcon, [MarshalAs(UnmanagedType.LPWStr)] string pszDescription);
        void SetThumbnailTooltip(IntPtr hwnd, [MarshalAs(UnmanagedType.LPWStr)] string pszTip);
        void SetThumbnailClip(IntPtr hwnd, IntPtr prcClip);
    }

    [ComImport]
    [Guid("56fdf344-fd6d-11d0-958a-006097c9a090")]
    [ClassInterface(ClassInterfaceType.None)]
    class TaskbarInstance { }

    delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);

    [DllImport("user32.dll")]
    static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    static extern bool DestroyIcon(IntPtr hIcon);

    [DllImport("user32.dll")]
    static extern bool FlashWindowEx(ref FLASHWINFO pwfi);

    [StructLayout(LayoutKind.Sequential)]
    struct FLASHWINFO
    {
        public uint cbSize;
        public IntPtr hwnd;
        public uint dwFlags;
        public uint uCount;
        public uint dwTimeout;
    }

    enum TaskbarProgressFlag
    {
        NoProgress = 0,
        Indeterminate = 1,
        Normal = 2,
        Error = 4,
        Paused = 8,
        Keep = -1
    }

    static TaskbarProgressFlag ParseProgressFlag(string raw)
    {
        switch (string.IsNullOrWhiteSpace(raw) ? "keep" : raw.Trim().ToLowerInvariant())
        {
            case "none": return TaskbarProgressFlag.NoProgress;
            case "indeterminate": return TaskbarProgressFlag.Indeterminate;
            case "normal": return TaskbarProgressFlag.Normal;
            case "error": return TaskbarProgressFlag.Error;
            case "paused": return TaskbarProgressFlag.Paused;
            default: return TaskbarProgressFlag.Keep;
        }
    }

    static void ApplyProgress(ITaskbarList3 taskbar, List<IntPtr> hwnds, TaskbarProgressFlag flag, int value)
    {
        if (flag == TaskbarProgressFlag.Keep) return;
        int clamped = Math.Max(0, Math.Min(100, value));
        bool hasValue = flag == TaskbarProgressFlag.Normal
            || flag == TaskbarProgressFlag.Paused
            || flag == TaskbarProgressFlag.Error;
        foreach (IntPtr hwnd in hwnds)
        {
            taskbar.SetProgressState(hwnd, (int)flag);
            if (hasValue)
            {
                taskbar.SetProgressValue(hwnd, (ulong)clamped, 100UL);
            }
        }
    }

    static void FlashTray(IntPtr hwnd)
    {
        try
        {
            FLASHWINFO info = new FLASHWINFO();
            info.cbSize = (uint)Marshal.SizeOf(typeof(FLASHWINFO));
            info.hwnd = hwnd;
            // FLASHW_TRAY | FLASHW_TIMERNOFG: gentle tray blink until the window comes to foreground.
            info.dwFlags = 0x00000002u | 0x0000000Cu;
            info.uCount = 0;
            info.dwTimeout = 0;
            FlashWindowEx(ref info);
        }
        catch
        {
            // Flashing is best-effort; never fail a badge/progress update.
        }
    }

    static void ApplyOverlayDot(ITaskbarList3 taskbar, List<IntPtr> hwnds, string hex, int diameter, string desc)
    {
        const int canvas = 32;
        using (Bitmap bmp = new Bitmap(canvas, canvas, System.Drawing.Imaging.PixelFormat.Format32bppArgb))
        using (Graphics g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.Clear(Color.Transparent);
            float pad = (canvas - diameter) / 2f;
            using (SolidBrush ring = new SolidBrush(Color.FromArgb(235, 255, 255, 255)))
            using (SolidBrush fill = new SolidBrush(ParseHexColor(hex)))
            {
                float ringPad = Math.Max(0f, pad - 1.75f);
                float ringDia = Math.Min(canvas - 1f, diameter + 3.5f);
                g.FillEllipse(ring, ringPad, ringPad, ringDia, ringDia);
                g.FillEllipse(fill, pad, pad, diameter, diameter);
            }
            IntPtr hIcon = bmp.GetHicon();
            try
            {
                foreach (IntPtr hwnd in hwnds)
                {
                    taskbar.SetOverlayIcon(hwnd, hIcon, desc);
                }
            }
            finally
            {
                DestroyIcon(hIcon);
            }
        }
    }

    static List<IntPtr> CollectWindowsForPids(HashSet<uint> pids)
    {
        List<IntPtr> result = new List<IntPtr>();
        if (pids.Count == 0) return result;
        EnumWindows((hWnd, lParam) =>
        {
            uint pid;
            GetWindowThreadProcessId(hWnd, out pid);
            if (pids.Contains(pid) && IsWindowVisible(hWnd) && GetWindow(hWnd, 4) == IntPtr.Zero)
            {
                result.Add(hWnd);
            }
            return true;
        }, IntPtr.Zero);
        return result;
    }

    static List<IntPtr> FindTargetWindows(uint primaryPid, string processHint)
    {
        HashSet<uint> primary = new HashSet<uint>();
        if (primaryPid > 0) primary.Add(primaryPid);
        List<IntPtr> direct = CollectWindowsForPids(primary);
        if (direct.Count > 0) return direct;

        if (!string.IsNullOrWhiteSpace(processHint))
        {
            HashSet<uint> named = new HashSet<uint>();
            try
            {
                foreach (Process p in Process.GetProcessesByName(processHint))
                {
                    named.Add((uint)p.Id);
                }
            }
            catch { }
            List<IntPtr> byName = CollectWindowsForPids(named);
            if (byName.Count > 0) return byName;
        }
        return direct;
    }

    static Color ParseHexColor(string hex)
    {
        if (string.IsNullOrWhiteSpace(hex)) return Color.FromArgb(255, 34, 197, 94);
        string clean = hex.Trim().TrimStart('#');
        if (clean.Length == 6)
        {
            int r = Convert.ToInt32(clean.Substring(0, 2), 16);
            int g = Convert.ToInt32(clean.Substring(2, 2), 16);
            int b = Convert.ToInt32(clean.Substring(4, 2), 16);
            return Color.FromArgb(255, r, g, b);
        }
        return Color.FromArgb(255, 34, 197, 94);
    }

    [STAThread]
    static int Main(string[] args)
    {
        // argv contract (all optional extensions stay trailing so older callers
        // and older tests keep byte-identical behaviour):
        //   0 pid, 1 mode, 2 hex, 3 diameter, 4 desc, 5 procHint,
        //   6 progressState, 7 progressValue, 8 flash
        if (args.Length < 2) return 2;
        uint pid = 0;
        uint.TryParse(args[0], out pid);
        string mode = args[1].ToLowerInvariant();
        string hex = args.Length >= 3 ? args[2] : "#22c55e";
        int diameter = 20;
        if (args.Length >= 4)
        {
            int parsed;
            if (int.TryParse(args[3], out parsed)) diameter = Math.Max(10, Math.Min(30, parsed));
        }
        string desc = args.Length >= 5 ? args[4] : "DSH notification";
        string procHint = args.Length >= 6 ? args[5] : "DeepSeek Harness";
        TaskbarProgressFlag progressFlag = args.Length >= 7
            ? ParseProgressFlag(args[6])
            : TaskbarProgressFlag.Keep;
        int progressValue = 0;
        if (args.Length >= 8) int.TryParse(args[7], out progressValue);
        progressValue = Math.Max(0, Math.Min(100, progressValue));
        bool flash = args.Length >= 9 && args[8] == "1";

        List<IntPtr> hwnds = FindTargetWindows(pid, procHint);
        if (hwnds.Count == 0) return 4;

        ITaskbarList3 taskbar = (ITaskbarList3)new TaskbarInstance();
        taskbar.HrInit();

        bool clearDot = mode == "clear" || hex == "clear" || string.IsNullOrWhiteSpace(hex);
        if (clearDot)
        {
            foreach (IntPtr hwnd in hwnds)
            {
                taskbar.SetOverlayIcon(hwnd, IntPtr.Zero, null);
            }
        }
        else
        {
            ApplyOverlayDot(taskbar, hwnds, hex, diameter, desc);
        }

        ApplyProgress(taskbar, hwnds, progressFlag, progressValue);

        if (flash && hwnds.Count > 0)
        {
            FlashTray(hwnds[0]);
        }
        return 0;
    }
}
`

function badgeDisabled(env = process.env) {
  const raw = env.DSH_POWERTOYS_NO_BADGE
  if (raw === undefined) return false
  return !['', '0', 'false', 'no', 'off'].includes(String(raw).trim().toLowerCase())
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function readBoundedBody(req, limit = 8 * 1024) {
  return new Promise((resolveBody, reject) => {
    let settled = false
    let size = 0
    const chunks = []
    const ok = val => {
      if (settled) return
      settled = true
      resolveBody(val)
    }
    const fail = err => {
      if (settled) return
      settled = true
      reject(err)
    }
    req.on('data', chunk => {
      if (settled) return
      size += chunk.length
      if (size > limit) {
        const err = new Error('body too large')
        err.statusCode = 413
        fail(err)
        req.destroy?.()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')))
    req.on('error', fail)
  })
}

export function normalizeBadgeColor(raw, fallback = '#22c55e') {
  const value = String(raw ?? '').trim()
  return HEX_COLOR_RE.test(value) ? value.toLowerCase() : fallback
}

export function normalizeBadgeSizePx(raw, fallback = 20) {
  if (typeof raw === 'string' && Object.prototype.hasOwnProperty.call(SIZE_PRESETS, raw)) {
    return SIZE_PRESETS[raw]
  }
  const n = Number(raw)
  if (Number.isFinite(n)) {
    return Math.max(10, Math.min(30, Math.round(n)))
  }
  return fallback
}

/**
 * Normalize the Win11 taskbar progress state flag.
 * Only `none|indeterminate|normal|paused|error|keep` are accepted; anything
 * else falls back to `keep` (leave the progress bar untouched).
 */
export function normalizeProgressState(raw) {
  const value = String(raw ?? '').trim().toLowerCase()
  return PROGRESS_STATES.has(value) ? value : 'keep'
}

/**
 * Clamp a taskbar progress value to an integer percentage in `[0, 100]`.
 */
export function normalizeProgressValue(raw) {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return 0
  const n = Number(raw)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(100, Math.round(n)))
}

export function detectTaskbarBadgeCapability(options = {}) {
  const platform = options.platform ?? process.platform
  const execPath = String(options.execPath ?? process.execPath ?? '')
  const argv = Array.isArray(options.argv) ? options.argv : process.argv
  const existsImpl = options.existsSync ?? existsSync
  const envBase = options.env ?? process.env
  const sysRoot = (envBase?.SystemRoot || 'C:\\Windows').replace(/[\\/]+$/, '')
  const cscCandidates = [
    `${sysRoot}\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe`,
    `${sysRoot}\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe`,
    ...CSC_CANDIDATES,
  ]
  // An explicit `cscPath` still wins (tests and unusual layouts); otherwise
  // walk both architectures instead of assuming the 64-bit one exists.
  const resolvedCsc = options.cscPath
    ?? cscCandidates.find(candidate => {
      try {
        return existsImpl(candidate)
      } catch {
        return false
      }
    })
    ?? DEFAULT_CSC_PATH

  const isWinDesktop = platform === 'win32' && (
    /deepseek\s*harness\.exe$/i.test(execPath)
    || argv.some(a => /dsh-desktop-host/i.test(String(a)))
  )
  const hasCsc = platform === 'win32' && existsImpl(resolvedCsc)

  return {
    platform,
    mode: isWinDesktop ? 'desktop' : 'web',
    hasCsc,
    supported: isWinDesktop && hasCsc,
    cscPath: resolvedCsc,
    processHint: 'DeepSeek Harness',
  }
}

function runHiddenProcess(spawnImpl, command, args, timeoutMs = 15_000) {
  return new Promise(resolveRun => {
    let settled = false
    let timer = null
    const finish = result => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      resolveRun(result)
    }
    let child
    try {
      child = spawnImpl(command, args, {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (err) {
      finish({ ok: false, code: -1, error: String(err?.message ?? err) })
      return
    }
    let stderr = ''
    child.stderr?.on('data', chunk => {
      stderr = (stderr + chunk.toString('utf8')).slice(-2000)
    })
    child.on('error', err => finish({ ok: false, code: -1, error: String(err?.message ?? err) }))
    child.on('close', code => finish({ ok: code === 0, code: code ?? -1, error: stderr.trim() }))
    timer = setTimeout(() => {
      try { child.kill() } catch { /* ignore */ }
      finish({ ok: false, code: -1, error: 'timeout' })
    }, timeoutMs)
    timer.unref?.()
  })
}

export function getBadgeHelperPaths(baseDir = tmpdir()) {
  const hash = createHash('sha256').update(BADGE_CS_SOURCE).digest('hex').slice(0, 10)
  return {
    csPath: join(baseDir, `dsh-powertoys-badge-${hash}.cs`),
    exePath: join(baseDir, `dsh-powertoys-badge-${hash}.exe`),
  }
}

/**
 * Remember a compile failure so a broken toolchain is not retried on every
 * badge update. Each retry spawns `csc.exe` and waits up to 20 s, and badge
 * updates fire on every turn completion — without this a machine with a
 * present-but-unusable compiler would stall the reminder path repeatedly.
 * A short TTL keeps it self-healing if the user installs the missing assembly.
 */
const COMPILE_FAILURE_TTL_MS = 10 * 60 * 1000
let compileFailure = null // { at: number, error: string }
const compileInFlight = new Map() // exePath -> Promise

export async function ensureBadgeHelperExe(options = {}) {
  const cap = options.capability ?? detectTaskbarBadgeCapability(options)
  if (!cap.supported) {
    return { ok: false, error: 'unsupported', exePath: null }
  }
  const existsImpl = options.existsSync ?? existsSync
  const writeImpl = options.writeFileSync ?? writeFileSync
  const unlinkImpl = options.unlinkSync ?? unlinkSync
  const spawnImpl = options.spawn ?? defaultSpawn
  const { csPath, exePath } = getBadgeHelperPaths(options.tempDir ?? tmpdir())

  if (existsImpl(exePath)) {
    return { ok: true, exePath }
  }

  if (compileInFlight.has(exePath)) {
    return compileInFlight.get(exePath)
  }

  const now = Date.now()
  if (compileFailure !== null && now - compileFailure.at < COMPILE_FAILURE_TTL_MS) {
    return { ok: false, error: compileFailure.error, exePath: null, cached: true }
  }

  const task = (async () => {
    try {
      writeImpl(csPath, BADGE_CS_SOURCE, 'utf8')
    } catch (err) {
      return { ok: false, error: `write source failed: ${String(err?.message ?? err)}`, exePath: null }
    }

    const compileArgs = [
      '/nologo',
      '/optimize+',
      '/target:winexe',
      '/r:System.Drawing.dll',
      `/out:${exePath}`,
      csPath,
    ]
    const res = await runHiddenProcess(spawnImpl, cap.cscPath, compileArgs, 20_000)
    if (!res.ok) {
      // Remove any partial/corrupt PE binary left behind by a killed/failed csc.exe.
      try { unlinkImpl(exePath) } catch { /* ignore */ }
      const error = res.error || `csc exited ${res.code}`
      compileFailure = { at: Date.now(), error }
      return { ok: false, error, exePath: null }
    }
    compileFailure = null
    return { ok: true, exePath }
  })()

  compileInFlight.set(exePath, task)
  try {
    return await task
  } finally {
    if (compileInFlight.get(exePath) === task) {
      compileInFlight.delete(exePath)
    }
  }
}

/**
 * Bring the DSH Desktop primary window cleanly back to the foreground (even
 * from minimized or system tray state) by invoking its registered `dsh://open`
 * protocol handler through the OS shell (`explorer.exe` / `open` / `xdg-open`),
 * stripping `ELECTRON_RUN_AS_NODE` so the protocol handler does not exit early.
 */
export function revealDesktopWindow(options = {}) {
  const platform = options.platform ?? process.platform
  const envBase = options.env ?? process.env
  const spawnImpl = options.spawn ?? defaultSpawn
  const url = 'dsh://open'

  if (badgeDisabled(envBase)) {
    return Promise.resolve({ ok: true, supported: true, dryRun: true, action: 'focus' })
  }

  const systemRoot = envBase.SystemRoot || envBase.WINDIR || 'C:\\Windows'
  const command = platform === 'win32'
    ? `${systemRoot.replace(/[\\\/]+$/, '')}\\explorer.exe`
    : (platform === 'darwin' ? 'open' : 'xdg-open')

  const childEnv = { ...envBase }
  delete childEnv.ELECTRON_RUN_AS_NODE

  return new Promise(resolveFocus => {
    let settled = false
    const finish = out => {
      if (settled) return
      settled = true
      resolveFocus(out)
    }
    try {
      const child = spawnImpl(command, [url], {
        stdio: 'ignore',
        windowsHide: true,
        detached: true,
        env: childEnv,
      })
      child.on('error', err => finish({ ok: false, supported: true, action: 'focus', error: String(err?.message ?? err) }))
      child.on('spawn', () => {
        try { child.unref?.() } catch { /* ignore */ }
        finish({ ok: true, supported: true, action: 'focus', command })
      })
    } catch (err) {
      finish({ ok: false, supported: true, action: 'focus', error: String(err?.message ?? err) })
    }
  })
}

export async function applyTaskbarBadge(params, options = {}) {
  const cap = options.capability ?? detectTaskbarBadgeCapability(options)
  const action = params?.action === 'clear'
    ? 'clear'
    : (params?.action === 'focus'
      ? 'focus'
      : (params?.action === 'state' ? 'state' : 'set'))
  if (action === 'focus') {
    return revealDesktopWindow(options)
  }
  const wantsClearDot = action === 'state'
    ? (params?.color === 'clear' || params?.color === '' || params?.color === null || params?.color === undefined)
    : false
  const color = action === 'state' && wantsClearDot
    ? 'clear'
    : normalizeBadgeColor(params?.color)
  const sizePx = normalizeBadgeSizePx(params?.size)
  const description = String(params?.description ?? 'DSH 后台提醒').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80) || 'DSH 后台提醒'
  const requestedProgressState = normalizeProgressState(params?.progressState)
  const progressValue = normalizeProgressValue(params?.progressValue)
  const flash = params?.flash === true || params?.flash === 1 || params?.flash === '1' || params?.flash === 'true'
  // `clear` keeps legacy behaviour: only an explicit progressState="none"
  // clears the taskbar progress bar; anything else leaves it untouched.
  const progressState = action === 'clear'
    ? (requestedProgressState === 'none' ? 'none' : 'keep')
    : requestedProgressState
  const includeProgress = progressState !== 'keep' || flash

  const baseResult = {
    ok: true,
    supported: true,
    action,
    color,
    sizePx,
  }
  const decorate = result => {
    if (!includeProgress && action !== 'state') return result
    return { ...result, progressState, progressValue, flash }
  }

  if (!cap.supported) {
    return decorate({
      ok: false,
      supported: false,
      action,
      color,
      sizePx,
      error: cap.mode !== 'desktop'
        ? '仅 Windows 桌面端支持任务栏状态图标'
        : '当前系统环境不支持绘制任务栏状态图标',
    })
  }

  if (badgeDisabled(options.env)) {
    return decorate({
      ok: true,
      supported: true,
      dryRun: true,
      action,
      color,
      sizePx,
    })
  }

  const ensured = await ensureBadgeHelperExe({ ...options, capability: cap })
  if (!ensured.ok || !ensured.exePath) {
    return decorate({
      ok: false,
      supported: false,
      action,
      color,
      sizePx,
      error: ensured.error || 'helper compile failed',
    })
  }

  const spawnImpl = options.spawn ?? defaultSpawn
  const targetPid = Number.isInteger(options.ppid) && options.ppid > 0
    ? options.ppid
    : (Number.isInteger(process.ppid) && process.ppid > 0 ? process.ppid : 0)

  const argv = [String(targetPid), action, color, String(sizePx), description, cap.processHint]
  if (includeProgress) {
    argv.push(progressState, String(progressValue), flash ? '1' : '0')
  }

  const res = await runHiddenProcess(
    spawnImpl,
    ensured.exePath,
    argv,
    10_000,
  )

  if (!res.ok) {
    return decorate({
      ok: false,
      supported: true,
      action,
      color,
      sizePx,
      error: res.code === 4 ? '未找到打开的 DSH 窗口' : (res.error || `badge helper exit ${res.code}`),
    })
  }

  return decorate(baseResult)
}

/**
 * Mount `GET/POST /powertoys/badge` on DSH's authenticated Cordis webServer.
 */
export function registerTaskbarBadgeRoute(ctx, options = {}) {
  let state = {
    active: false,
    color: '#22c55e',
    sizePx: 20,
    progressState: 'keep',
    progressValue: 0,
  }
  let inFlight = Promise.resolve()

  ctx.inject(['webServer', 'connection'], scope => {
    scope.effect(() => {
      const disposeRoute = scope.webServer.register({
        kind: 'exact',
        auth: 'required',
        path: BADGE_ROUTE,
        handler: async (req, res, peer) => {
          if (rejectUnauthorizedHostRequest(req, res, scope.connection, peer, { json: true })) return

          if (req.method === 'GET') {
            const cap = detectTaskbarBadgeCapability(options)
            sendJson(res, 200, {
              ok: true,
              supported: cap.supported,
              mode: cap.mode,
              hasCsc: cap.hasCsc,
              active: state.active,
              color: state.color,
              sizePx: state.sizePx,
              progressState: state.progressState,
              progressValue: state.progressValue,
            })
            return
          }

          if (req.method !== 'POST') {
            sendJson(res, 405, { ok: false, error: 'Method Not Allowed' })
            return
          }

          let body = {}
          try {
            const raw = await readBoundedBody(req)
            const parsed = raw.trim() === '' ? {} : JSON.parse(raw)
            if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
              sendJson(res, 400, { ok: false, error: 'JSON body must be an object' })
              return
            }
            body = parsed
          } catch (err) {
            const code = err?.statusCode === 413 ? 413 : 400
            sendJson(res, code, { ok: false, error: code === 413 ? 'Payload Too Large' : 'Invalid JSON body' })
            return
          }

          const action = body?.action === 'clear'
            ? 'clear'
            : (body?.action === 'focus'
              ? 'focus'
              : (body?.action === 'state' ? 'state' : (body?.action === 'set' ? 'set' : '')))
          if (!action) {
            sendJson(res, 400, { ok: false, error: 'action must be "set", "clear", "state", or "focus"' })
            return
          }

          const progressState = normalizeProgressState(body?.progressState)
          const progressValue = normalizeProgressValue(body?.progressValue)
          const flash = body?.flash === true || body?.flash === 1 || body?.flash === '1' || body?.flash === 'true'

          // Serialize overlay updates so rapid state transitions never race.
          const run = inFlight.then(() => applyTaskbarBadge({
            action,
            color: body?.color,
            size: body?.size,
            description: body?.description,
            progressState,
            progressValue,
            flash,
          }, options))
          inFlight = run.catch(() => {})

          const result = await run
          if (result.ok && action !== 'focus') {
            state = {
              active: action === 'set' || (action === 'state' && result.color !== 'clear'),
              color: result.color,
              sizePx: result.sizePx,
              progressState: result.progressState ?? state.progressState,
              progressValue: result.progressValue ?? state.progressValue,
            }
          }
          sendJson(res, result.ok ? 200 : (result.supported === false ? 200 : 500), result)
        },
      })

      return () => {
        disposeRoute()
        if (state.active) {
          state.active = false
          void applyTaskbarBadge({ action: 'clear' }, options).catch(() => {})
        }
      }
    }, 'powertoys: taskbar badge route')
  })
}
