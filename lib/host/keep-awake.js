// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Host module: authenticated long-task keep-awake lock (`/powertoys/keep-awake`).
 *
 * Prevents OS idle sleep while long AI turns are actively running, then
 * releases immediately when all sessions finish (or before armed sleep/hibernate/
 * shutdown fires). Strictly non-persistent and zero-dependency:
 *   - Windows (primary): compiles a tiny GUI-subsystem (`/target:winexe`) C#
 *     helper once into `%TEMP%` using built-in .NET Framework 4 `csc.exe`
 *     (zero console flash) calling `kernel32.dll::SetThreadExecutionState`.
 *     The helper monitors parent PID exit + stdin EOF + hard TTL, so even a
 *     host crash never leaks a power lock.
 *   - Windows (fallback): hidden PowerShell (`windowsHide: true`) calling the
 *     same Win32 API when `csc.exe` is absent.
 *   - macOS: built-in `/usr/bin/caffeinate -i [-d] -w <pid>`.
 *   - Linux: `/usr/bin/systemd-inhibit` when available, otherwise reports
 *     `supported: false` cleanly.
 *   - Kill switch: `DSH_POWERTOYS_NO_KEEP_AWAKE=1` keeps state in-memory with
 *     zero OS process spawns (safe for automated tests & audits).
 */
import { spawn as defaultSpawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rejectUnauthorizedHostRequest } from './auth.js'
import { resolveCscExe, resolvePowershellExe } from './capabilities.js'

export const KEEP_AWAKE_ROUTE = '/powertoys/keep-awake'
const DEFAULT_TTL_MS = 15 * 60 * 1000
const MIN_TTL_MS = 30 * 1000
const MAX_TTL_MS = 12 * 60 * 60 * 1000
const MAX_BODY_BYTES = 16 * 1024

const KEEP_AWAKE_CSHARP_SOURCE = `using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

static class DshKeepAwakeHelper {
  const uint ES_CONTINUOUS = 0x80000000;
  const uint ES_SYSTEM_REQUIRED = 0x00000001;
  const uint ES_DISPLAY_REQUIRED = 0x00000002;

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern uint SetThreadExecutionState(uint esFlags);

  [STAThread]
  static int Main(string[] args) {
    int parentPid = 0;
    bool keepDisplay = false;
    int maxSeconds = 900;
    if (args.Length >= 1) int.TryParse(args[0], out parentPid);
    if (args.Length >= 2) keepDisplay = args[1] == "1" || args[1] == "true";
    if (args.Length >= 3) int.TryParse(args[2], out maxSeconds);
    if (maxSeconds < 10) maxSeconds = 10;
    if (maxSeconds > 43200) maxSeconds = 43200;

    uint flags = ES_CONTINUOUS | ES_SYSTEM_REQUIRED | (keepDisplay ? ES_DISPLAY_REQUIRED : 0u);
    if (SetThreadExecutionState(flags) == 0) return 2;

    var done = new ManualResetEventSlim(false);
    if (parentPid > 0) {
      var watchParent = new Thread(() => {
        try {
          using (var p = Process.GetProcessById(parentPid)) {
            p.WaitForExit();
          }
        } catch { }
        done.Set();
      });
      watchParent.IsBackground = true;
      watchParent.Start();
    }

    var watchStdin = new Thread(() => {
      try {
        var stream = Console.OpenStandardInput();
        var buf = new byte[16];
        while (stream.Read(buf, 0, buf.Length) > 0) { }
      } catch { }
      done.Set();
    });
    watchStdin.IsBackground = true;
    watchStdin.Start();

    done.Wait(TimeSpan.FromSeconds(maxSeconds));
    SetThreadExecutionState(ES_CONTINUOUS);
    return 0;
  }
}
`

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function readJsonBody(req, limitBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    let done = false
    const finish = (err, val) => {
      if (done) return
      done = true
      if (err) reject(err)
      else resolve(val)
    }
    req.on('data', chunk => {
      total += chunk.length
      if (total > limitBytes) {
        finish(new Error('body-too-large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim()
      if (!raw) {
        finish(null, {})
        return
      }
      try {
        const parsed = JSON.parse(raw)
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          finish(new Error('invalid-json-object'))
          return
        }
        finish(null, parsed)
      } catch {
        finish(new Error('invalid-json'))
      }
    })
    req.on('error', err => finish(err))
  })
}

function keepAwakeDryRun(env = process.env) {
  return env?.DSH_POWERTOYS_NO_KEEP_AWAKE === '1'
}

export function clampKeepAwakeTtlMs(raw) {
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_TTL_MS
  return Math.max(MIN_TTL_MS, Math.min(MAX_TTL_MS, Math.round(n)))
}

/**
 * Detect platform keep-awake backend availability without spawning processes.
 */
export function detectKeepAwakeCapability(options = {}) {
  const platform = options.platform ?? process.platform
  const env = options.env ?? process.env
  const exists = options.existsSync ?? existsSync

  if (keepAwakeDryRun(env)) {
    return { supported: true, backend: 'dry-run', platform, reason: 'dry-run-mode' }
  }

  if (platform === 'win32') {
    const cscExe = options.cscExe !== undefined ? options.cscExe : resolveCscExe(env, exists)
    if (cscExe) {
      return { supported: true, backend: 'win32-csc', platform, cscExe, reason: '' }
    }
    const psExe = options.powershellExe !== undefined ? options.powershellExe : resolvePowershellExe(env, exists)
    if (psExe) {
      return { supported: true, backend: 'win32-powershell', platform, powershellExe: psExe, reason: '' }
    }
    return { supported: false, backend: 'none', platform, reason: 'no-win32-host' }
  }

  if (platform === 'darwin') {
    const caffeinate = '/usr/bin/caffeinate'
    if (exists(caffeinate)) {
      return { supported: true, backend: 'darwin-caffeinate', platform, binary: caffeinate, reason: '' }
    }
    return { supported: false, backend: 'none', platform, reason: 'caffeinate-missing' }
  }

  if (platform === 'linux') {
    const inhibit = '/usr/bin/systemd-inhibit'
    if (exists(inhibit)) {
      return { supported: true, backend: 'linux-systemd-inhibit', platform, binary: inhibit, reason: '' }
    }
    return { supported: false, backend: 'none', platform, reason: 'systemd-inhibit-missing' }
  }

  return { supported: false, backend: 'none', platform, reason: 'platform-unsupported' }
}

const keepAwakeCompileInFlight = new Map() // exePath -> Promise<string>

/**
 * Compile (or reuse cached) zero-console-flash C# Win32 keep-awake helper.
 */
async function ensureWin32CscHelper(cscExe, options = {}) {
  const tempDir = options.tempDir ?? tmpdir()
  const exists = options.existsSync ?? existsSync
  const write = options.writeFileSync ?? writeFileSync
  const unlink = options.unlinkSync ?? unlinkSync
  const spawnImpl = options.spawn ?? defaultSpawn
  const hash = createHash('sha256').update(KEEP_AWAKE_CSHARP_SOURCE).digest('hex').slice(0, 10)
  const exePath = join(tempDir, `dsh-powertoys-keep-awake-${hash}.exe`)
  if (exists(exePath)) return exePath
  if (keepAwakeCompileInFlight.has(exePath)) return keepAwakeCompileInFlight.get(exePath)

  const task = (async () => {
    const csPath = join(tempDir, `dsh-powertoys-keep-awake-${hash}.cs`)
    write(csPath, KEEP_AWAKE_CSHARP_SOURCE, 'utf8')

    await new Promise((resolveCompile, rejectCompile) => {
      let settled = false
      let timer = null
      const finish = err => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        if (err) {
          try { unlink(exePath) } catch { /* ignore */ }
          rejectCompile(err)
        } else {
          resolveCompile()
        }
      }
      const child = spawnImpl(
        cscExe,
        ['/nologo', '/target:winexe', '/optimize+', `/out:${exePath}`, csPath],
        { windowsHide: true, stdio: 'pipe' },
      )
      let stderr = ''
      child.stderr?.on('data', d => { stderr = (stderr + d.toString('utf8')).slice(-2000) })
      child.on('error', finish)
      child.on('close', code => {
        if (code === 0 && exists(exePath)) finish(null)
        else finish(new Error(`csc compile failed (code=${code}): ${stderr.slice(0, 200)}`))
      })
      timer = setTimeout(() => {
        try { child.kill() } catch { /* ignore */ }
        finish(new Error('csc compile timeout'))
      }, 20_000)
      timer.unref?.()
    })
    return exePath
  })()

  keepAwakeCompileInFlight.set(exePath, task)
  try {
    return await task
  } finally {
    if (keepAwakeCompileInFlight.get(exePath) === task) {
      keepAwakeCompileInFlight.delete(exePath)
    }
  }
}

function buildPowerShellKeepAwakeScript(parentPid, keepDisplay, maxSeconds) {
  const flagsHex = keepDisplay ? '0x80000003' : '0x80000001'
  return [
    "$sig = '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint esFlags);'",
    "$k32 = Add-Type -MemberDefinition $sig -Name 'DshKeepAwakeK32' -Namespace 'Win32' -PassThru",
    `$null = $k32::SetThreadExecutionState([uint32]${flagsHex})`,
    `$deadline = [DateTime]::UtcNow.AddSeconds(${Math.max(10, Math.round(maxSeconds))})`,
    'try {',
    '  while ([DateTime]::UtcNow -lt $deadline) {',
    `    if (-not (Get-Process -Id ${Math.max(0, Math.round(parentPid))} -ErrorAction SilentlyContinue)) { break }`,
    '    Start-Sleep -Seconds 2',
    '  }',
    '} finally {',
    '  $null = $k32::SetThreadExecutionState([uint32]0x80000000)',
    '}',
  ].join('\n')
}

/**
 * Create an in-memory, leak-proof KeepAwake controller.
 * Exported directly so unit tests can exercise acquire/refresh/release/TTL
 * without spinning up HTTP servers.
 */
export function createKeepAwakeController(options = {}) {
  const nowFn = options.now ?? (() => Date.now())
  const parentPid = options.pid ?? process.pid
  const spawnImpl = options.spawn ?? defaultSpawn
  const env = options.env ?? process.env

  let active = false
  let keepDisplay = false
  let reason = ''
  let acquiredAt = null
  let expiresAt = null
  let lastBackend = ''
  let dryRun = false
  let helperChild = null
  let ttlTimer = null
  let opChain = Promise.resolve()

  const clearTimer = () => {
    if (ttlTimer !== null) {
      clearTimeout(ttlTimer)
      ttlTimer = null
    }
  }

  const killHelper = () => {
    const child = helperChild
    helperChild = null
    if (!child) return
    try { child.stdin?.end?.() } catch { /* ignore */ }
    try { child.kill?.() } catch { /* ignore */ }
  }

  const resetState = () => {
    clearTimer()
    killHelper()
    active = false
    keepDisplay = false
    reason = ''
    acquiredAt = null
    expiresAt = null
  }

  const getState = () => {
    const cap = detectKeepAwakeCapability(options)
    return {
      ok: true,
      supported: cap.supported,
      backend: lastBackend || cap.backend,
      platform: cap.platform,
      active,
      keepDisplay,
      reason,
      acquiredAt,
      expiresAt,
      dryRun,
    }
  }

  const spawnHelper = async (cap, wantDisplay, ttlMs) => {
    const maxSeconds = Math.ceil(ttlMs / 1000) + 10
    if (cap.backend === 'win32-csc') {
      const exePath = await ensureWin32CscHelper(cap.cscExe, options)
      const child = spawnImpl(exePath, [String(parentPid), wantDisplay ? '1' : '0', String(maxSeconds)], {
        windowsHide: true,
        stdio: ['pipe', 'ignore', 'ignore'],
      })
      child.unref?.()
      return child
    }
    if (cap.backend === 'win32-powershell') {
      const script = buildPowerShellKeepAwakeScript(parentPid, wantDisplay, maxSeconds)
      const child = spawnImpl(
        cap.powershellExe,
        ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', script],
        { windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] },
      )
      child.unref?.()
      return child
    }
    if (cap.backend === 'darwin-caffeinate') {
      const args = ['-i', ...(wantDisplay ? ['-d'] : []), '-w', String(parentPid)]
      const child = spawnImpl(cap.binary, args, { stdio: ['pipe', 'ignore', 'ignore'] })
      child.unref?.()
      return child
    }
    if (cap.backend === 'linux-systemd-inhibit') {
      const what = wantDisplay ? 'idle:sleep' : 'sleep'
      const child = spawnImpl(
        cap.binary,
        [`--what=${what}`, '--who=DSH PowerToys', '--why=Long AI task running', 'sleep', String(maxSeconds)],
        { stdio: ['pipe', 'ignore', 'ignore'] },
      )
      child.unref?.()
      return child
    }
    return null
  }

  const acquire = (params = {}) => {
    const task = opChain.then(async () => {
      const cap = detectKeepAwakeCapability(options)
      if (!cap.supported) {
        return { ...getState(), ok: false, error: cap.reason || 'unsupported' }
      }
      const wantDisplay = params.keepDisplay === true
      const ttlMs = clampKeepAwakeTtlMs(params.ttlMs)
      const nextReason = String(params.reason || 'running-session').slice(0, 120)
      const isDry = keepAwakeDryRun(env)

      // If already active with identical display flag and live helper (or dry-run),
      // simply extend the TTL without respawning a child process.
      const helperAlive = isDry || (helperChild !== null && helperChild.exitCode === null && helperChild.killed !== true)
      if (active && keepDisplay === wantDisplay && helperAlive) {
        reason = nextReason
        expiresAt = nowFn() + ttlMs
        clearTimer()
        ttlTimer = setTimeout(() => { resetState() }, ttlMs)
        ttlTimer.unref?.()
        return getState()
      }

      killHelper()
      if (!isDry) {
        let child
        try {
          child = await spawnHelper(cap, wantDisplay, ttlMs)
        } catch (err) {
          // On Windows, if csc.exe compilation fails (e.g. antivirus locks temp),
          // fall back transparently to hidden PowerShell once.
          if (cap.backend === 'win32-csc') {
            const psExe = options.powershellExe !== undefined
              ? options.powershellExe
              : resolvePowershellExe({ existsSync: options.existsSync ?? existsSync, env })
            if (psExe) {
              const fbCap = { supported: true, backend: 'win32-powershell', platform: 'win32', powershellExe: psExe }
              child = await spawnHelper(fbCap, wantDisplay, ttlMs)
              lastBackend = fbCap.backend
            } else {
              throw err
            }
          } else {
            throw err
          }
        }
        helperChild = child
        if (!lastBackend) lastBackend = cap.backend
        const onChildGone = () => {
          if (helperChild === child) {
            helperChild = null
            active = false
            clearTimer()
          }
        }
        child?.once?.('error', onChildGone)
        child?.once?.('exit', onChildGone)
      } else {
        lastBackend = 'dry-run'
      }

      active = true
      keepDisplay = wantDisplay
      reason = nextReason
      dryRun = isDry
      acquiredAt = nowFn()
      expiresAt = acquiredAt + ttlMs
      clearTimer()
      ttlTimer = setTimeout(() => { resetState() }, ttlMs)
      ttlTimer.unref?.()
      return getState()
    })
    opChain = task.catch(() => {})
    return task
  }

  const release = () => {
    const task = opChain.then(() => {
      resetState()
      return getState()
    })
    opChain = task.catch(() => {})
    return task
  }

  return {
    getState,
    acquire,
    release,
    dispose: () => {
      resetState()
      opChain = opChain.then(() => { resetState() }).catch(() => {})
    },
  }
}

/**
 * Register the authenticated `/powertoys/keep-awake` route.
 */
export function registerKeepAwakeRoute(ctx, options = {}) {
  const controller = options.controller ?? createKeepAwakeController(options)

  ctx.inject(['webServer', 'connection'], scope => {
    scope.effect(() => {
      const disposeRoute = scope.webServer.register({
        kind: 'exact',
        auth: 'required',
        path: KEEP_AWAKE_ROUTE,
        handler: async (req, res, peer) => {
          if (rejectUnauthorizedHostRequest(req, res, scope.connection, peer, { json: true })) return

          if (req.method === 'GET') {
            sendJson(res, 200, controller.getState())
            return
          }

          if (req.method !== 'POST') {
            sendJson(res, 405, { ok: false, error: 'Method Not Allowed' })
            return
          }

          let body
          try {
            body = await readJsonBody(req)
          } catch (err) {
            sendJson(res, err?.message === 'body-too-large' ? 413 : 400, {
              ok: false,
              error: err?.message || 'invalid-body',
            })
            return
          }

          const action = String(body.action || '').trim().toLowerCase()
          if (action === 'acquire' || action === 'refresh') {
            try {
              const st = await controller.acquire({
                keepDisplay: body.keepDisplay === true,
                reason: body.reason,
                ttlMs: body.ttlMs,
              })
              sendJson(res, st.ok ? 200 : 409, st)
            } catch (err) {
              sendJson(res, 500, { ok: false, error: String(err?.message ?? err) })
            }
            return
          }

          if (action === 'release') {
            const st = await controller.release()
            sendJson(res, 200, st)
            return
          }

          sendJson(res, 400, { ok: false, error: 'action must be acquire, refresh, or release' })
        },
      })

      return () => {
        disposeRoute()
        controller.dispose()
      }
    })
  })
}
