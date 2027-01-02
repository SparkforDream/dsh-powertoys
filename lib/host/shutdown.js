// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Host module: delayed Windows power actions route (`/powertoys/shutdown`).
 * Supports `shutdown`, `sleep`, and `hibernate` (with automatic `hiberfil.sys` check).
 */
import { spawn as defaultSpawn } from 'node:child_process'
import { statSync as defaultStatSync } from 'node:fs'
import { resolvePowershellExe, resolveShutdownExe } from './capabilities.js'
import { rejectUnauthorizedHostRequest } from './auth.js'

/* ------------------------------------------------------------------ *
 * Delayed system shutdown
 *
 * The browser half cannot power off the machine, so the armed "shut down
 * when this turn finishes" switch posts here. Three properties matter:
 *
 *   - It is never immediate. A delay (60 s by default) means a wrong click
 *     costs a `shutdown /a`, not an unsaved document.
 *   - It is cancellable from the same route, and the scheduled instant is
 *     readable back so the UI can count down honestly.
 *   - It only runs on win32. Writing an untested destructive command for
 *     platforms this package cannot exercise would be guessing, so every
 *     other platform answers 501 with an explicit message instead.
 * ------------------------------------------------------------------ */

const SHUTDOWN_ROUTE = '/powertoys/shutdown'
const MAX_DELAY_SECONDS = 3600
/**
 * Floor for the delay. Not a UX nicety: `shutdown /t 0` starts immediately and
 * leaves almost no window to run `shutdown /a`, so a stray request would be
 * indistinguishable from a deliberate one. The floor is enforced here rather
 * than only in the settings input, because this route is reachable on its own.
 */
const MIN_DELAY_SECONDS = 10
const DEFAULT_DELAY_SECONDS = 60
const POWER_ACTIONS = ['shutdown', 'sleep', 'hibernate']

const SLEEP_PS_COMMAND = "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)"

/**
 * Master switch for the real thing, read from the environment at request time.
 *
 * Deliberately not a setting in the UI: the point of a kill switch is that it
 * does not depend on the code path it is guarding. Setting
 * `DSH_POWERTOYS_NO_SHUTDOWN=1` before launching DSH leaves every other feature
 * intact and turns this route into a pure preview, which is what verification
 * runs should always use.
 */
function shutdownsDisabled(env = process.env) {
  const raw = env?.DSH_POWERTOYS_NO_SHUTDOWN
  if (raw === undefined) return false
  return !['', '0', 'false', 'no', 'off'].includes(String(raw).trim().toLowerCase())
}

/**
 * The one pending shutdown, or null.
 *
 * This is a mirror of what we asked Windows to do, not a query — Windows
 * exposes no silent way to ask "is a shutdown pending?". So it is only
 * trustworthy while the deadline is still in the future: someone running
 * `shutdown /a` in another terminal cancels the real thing without telling us,
 * and once the deadline passes the schedule is over either way. `pendingShutdown()`
 * ages the record out on read for exactly that reason, which keeps a cancelled
 * or already-fired schedule from being reported as still armed.
 */
let scheduledShutdown = null
let pendingPowerTimer = null

function clearPendingTimer() {
  if (pendingPowerTimer !== null) {
    clearTimeout(pendingPowerTimer)
    pendingPowerTimer = null
  }
}

function pendingShutdown() {
  if (scheduledShutdown === null) return null
  if (Date.now() >= scheduledShutdown.at) {
    clearPendingTimer()
    scheduledShutdown = null
    return null
  }
  return scheduledShutdown
}

/**
 * Detect whether `shutdown`, `sleep`, and `hibernate` are available on this host.
 *
 * On Windows, hibernation requires `%SystemDrive%\hiberfil.sys` (created when
 * `powercfg /h on` is active and removed when hibernation is disabled). `statSync`
 * sees hidden/system files without admin rights; a kernel lock (`EBUSY`/`EPERM`/
 * `EACCES`) still proves the file exists, whereas `ENOENT` means hibernation is off.
 */
export function detectPowerCapabilities(options = {}) {
  const platform = options.platform ?? process.platform
  const statImpl = options.statSync ?? defaultStatSync
  const env = options.env ?? process.env
  if (platform !== 'win32') {
    const reason = `当前平台（${platform}）暂不支持自动电源操作，仅支持 Windows`
    return {
      shutdown: { supported: false, reason },
      sleep: { supported: false, reason },
      hibernate: { supported: false, reason },
    }
  }
  // Report what the machine can actually do, not what Windows in general can
  // do. Both binaries are resolved by absolute path (System32), so a stripped
  // image, a locked-down PATH, or an AppLocker rule that hides them from a
  // bare-name lookup shows up here instead of as a silent failure on click.
  // `in` rather than `??`: an explicit `null` means "this machine has none",
  // and `null ?? resolve()` would silently fall back to the real binary.
  const shutdownExe = 'shutdownExe' in options ? options.shutdownExe : resolveShutdownExe(env)
  const powershellExe = 'powershellExe' in options ? options.powershellExe : resolvePowershellExe(env)
  const shutdownReady = shutdownExe !== null
  const sleepReady = shutdownReady && powershellExe !== null
  const drive = String(env.SystemDrive || 'C:').replace(/\\+$/, '')
  const hiberPath = `${drive}\\hiberfil.sys`
  let hibernateSupported = false
  let hibernateReason = ''
  try {
    statImpl(hiberPath)
    hibernateSupported = true
  } catch (error) {
    const code = error?.code
    if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') {
      hibernateSupported = true
    } else {
      hibernateSupported = false
      hibernateReason = '系统尚未启用休眠功能'
    }
  }
  if (!shutdownReady) hibernateReason = '系统缺少关机组件，无法执行电源操作'
  return {
    shutdown: shutdownReady
      ? { supported: true, reason: '' }
      : { supported: false, reason: '系统缺少关机组件，无法执行关机' },
    sleep: sleepReady
      ? { supported: true, reason: '' }
      : {
          supported: false,
          reason: powershellExe === null
            ? '系统缺少 PowerShell，无法执行睡眠'
            : '系统缺少关机组件，无法执行电源操作',
        },
    hibernate: (shutdownReady && hibernateSupported)
      ? { supported: true, reason: '' }
      : { supported: false, reason: hibernateReason },
  }
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

/** Collect a bounded request body as UTF-8 text; rejects with 413 when oversized. */
function readBoundedBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let settled = false
    let size = 0
    const chunks = []
    const ok = val => {
      if (settled) return
      settled = true
      resolve(val)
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

/** Run an executable with argv only — never a shell string. */
function runCommand(command, args, spawnImpl = defaultSpawn, timeoutMs = 15_000) {
  return new Promise(resolve => {
    let child
    let settled = false
    const finish = result => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    try {
      child = spawnImpl(command, args, { windowsHide: true, stdio: 'ignore' })
    } catch (error) {
      resolve({ ok: false, message: String(error?.message ?? error) })
      return
    }
    child.on('error', error => finish({ ok: false, message: String(error?.message ?? error) }))
    child.on('exit', code => finish(
      code === 0
        ? { ok: true, message: '' }
        : { ok: false, message: `${command} exited with code ${String(code)}` },
    ))
    // Without this the route promise never settles when the binary hangs
    // (a policy-blocked `shutdown.exe` or a `powershell.exe` waiting on a
    // hidden prompt), and the HTTP request hangs until the client gives up.
    const timer = setTimeout(() => {
      try {
        child.kill()
      } catch {
        // Already gone.
      }
      finish({ ok: false, message: `电源操作执行超时（${Math.round(timeoutMs / 1000)} 秒）` })
    }, timeoutMs)
    timer.unref?.()
  })
}

function powerCommandFor(action, delaySeconds, env = process.env) {
  // Absolute System32 paths, not bare names: a stripped PATH (Electron started
  // from a launcher, an AppLocker policy, a shim in an earlier PATH entry) would
  // otherwise resolve to nothing and fail as a generic exit code.
  const shutdownExe = resolveShutdownExe(env) ?? 'shutdown'
  const powershellExe = resolvePowershellExe(env) ?? 'powershell.exe'
  if (action === 'hibernate') {
    return { command: shutdownExe, argv: ['/h'], delayMode: 'host-timer' }
  }
  if (action === 'sleep') {
    return {
      command: powershellExe,
      argv: ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', SLEEP_PS_COMMAND],
      delayMode: 'host-timer',
    }
  }
  return { command: shutdownExe, argv: shutdownArgsFor(delaySeconds), delayMode: 'os' }
}

async function schedulePowerAction(action, delaySeconds, spawnImpl = defaultSpawn, env = process.env) {
  const spec = powerCommandFor(action, delaySeconds, env)
  if (spec.delayMode === 'os') {
    const result = await runCommand(spec.command, spec.argv, spawnImpl)
    if (!result.ok) return result
    scheduledShutdown = { at: Date.now() + delaySeconds * 1000, delaySeconds, action }
    return result
  }
  // Windows `shutdown /h` and `SetSuspendState` accept no native delay, so the
  // host owns the countdown and `cancel` cleanly clears the timer before firing.
  clearPendingTimer()
  const at = Date.now() + delaySeconds * 1000
  scheduledShutdown = { at, delaySeconds, action }
  const timer = setTimeout(() => {
    pendingPowerTimer = null
    scheduledShutdown = null
    void runCommand(spec.command, spec.argv, spawnImpl)
  }, delaySeconds * 1000)
  timer.unref?.()
  pendingPowerTimer = timer
  return { ok: true, message: '' }
}

/**
 * The exact argv a shutdown schedule would run.
 *
 * Split out so the dry-run reply can report precisely what it would have done
 * instead of a paraphrase — a preview that cannot be compared against the real
 * call is not a preview.
 */
function shutdownArgsFor(delaySeconds) {
  return [
    '/s',
    '/t', String(delaySeconds),
    '/c', 'DSH PowerToys: 本轮输出已完成，即将关机。运行 shutdown /a 可取消。',
  ]
}

async function cancelShutdown(spawnImpl = defaultSpawn, env = process.env) {
  if (pendingPowerTimer !== null) {
    clearPendingTimer()
    scheduledShutdown = null
    return { ok: true, message: '' }
  }
  const result = await runCommand(resolveShutdownExe(env) ?? 'shutdown', ['/a'], spawnImpl)
  scheduledShutdown = null
  return result
}

/**
 * Register the shutdown route.
 *
 * `webServer` and `connection` are requested lazily rather than added to
 * `inject`: if either is missing the timing projection must still register,
 * so a headless host loses the shutdown button and nothing else.
 *
 * @param ctx - registrant context.
 */
export function registerShutdownRoute(ctx, options = {}) {
  const spawnImpl = options.spawn ?? defaultSpawn
  const statImpl = options.statSync ?? defaultStatSync
  const env = options.env ?? process.env
  const platform = options.platform ?? process.platform
  const getCapabilities = () => detectPowerCapabilities({ platform, statSync: statImpl, env })

  ctx.inject(['webServer', 'connection'], scope => {
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: SHUTDOWN_ROUTE,
      handler: async (req, res, peer) => {
        if (rejectUnauthorizedHostRequest(req, res, scope.connection, peer)) return

        if (req.method === 'GET') {
          const capabilities = getCapabilities()
          sendJson(res, 200, {
            platform,
            supported: platform === 'win32',
            capabilities,
            scheduled: pendingShutdown(),
          })
          return
        }

        if (req.method !== 'POST') {
          res.statusCode = 405
          res.setHeader('allow', 'GET, POST')
          res.end()
          return
        }

        const contentType = String(req.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase()
        if (contentType !== 'application/json') {
          sendJson(res, 415, { code: 'unsupported-media-type', message: 'content-type must be application/json' })
          return
        }

        let payload
        try {
          payload = JSON.parse(await readBoundedBody(req))
        } catch (err) {
          const code = err?.statusCode === 413 ? 413 : 400
          sendJson(res, code, {
            code: code === 413 ? 'payload-too-large' : 'bad-request',
            message: code === 413 ? 'request body too large' : 'body must be a JSON object',
          })
          return
        }
        if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
          sendJson(res, 400, { code: 'bad-request', message: 'body must be a JSON object' })
          return
        }

        if (payload.cancel === true) {
          const result = await cancelShutdown(spawnImpl, env)
          sendJson(res, result.ok ? 200 : 409, {
            cancelled: result.ok,
            message: result.message,
            scheduled: pendingShutdown(),
          })
          return
        }

        if (platform !== 'win32') {
          sendJson(res, 501, {
            code: 'unsupported-platform',
            message: `当前系统（${platform}）暂不支持自动电源操作`,
          })
          return
        }

        const action = payload.action === undefined ? 'shutdown' : String(payload.action)
        if (!POWER_ACTIONS.includes(action)) {
          sendJson(res, 400, {
            code: 'invalid-action',
            message: `action must be one of: ${POWER_ACTIONS.join(', ')}`,
          })
          return
        }

        const capabilities = getCapabilities()
        if (!capabilities[action]?.supported) {
          sendJson(res, 409, {
            code: `${action}-unavailable`,
            message: capabilities[action]?.reason || `${action} is not available on this system`,
            capabilities,
          })
          return
        }

        const requested = Number(payload.delaySeconds)
        const delaySeconds = Number.isFinite(requested)
          ? Math.min(MAX_DELAY_SECONDS, Math.max(MIN_DELAY_SECONDS, Math.round(requested)))
          : DEFAULT_DELAY_SECONDS

        const spec = powerCommandFor(action, delaySeconds, env)

        // Dry run: report the command and argv without running it.
        if (payload.dryRun === true) {
          sendJson(res, 200, {
            dryRun: true,
            action,
            delaySeconds,
            command: spec.command,
            argv: spec.argv,
            scheduled: pendingShutdown(),
          })
          return
        }

        if (shutdownsDisabled(env)) {
          sendJson(res, 200, {
            dryRun: true,
            disabled: true,
            action,
            delaySeconds,
            command: spec.command,
            argv: spec.argv,
            scheduled: pendingShutdown(),
            message: 'DSH_POWERTOYS_NO_SHUTDOWN is set; nothing was run.',
          })
          return
        }

        // Re-arm cleanly: a second schedule while one is pending would stack.
        if (pendingShutdown() !== null) await cancelShutdown(spawnImpl, env)
        const result = await schedulePowerAction(action, delaySeconds, spawnImpl, env)
        sendJson(res, result.ok ? 200 : 500, {
          action,
          scheduled: pendingShutdown(),
          message: result.message,
        })
      },
    }), `powertoys: ${SHUTDOWN_ROUTE}`)
  })
}

export {
  SHUTDOWN_ROUTE,
  POWER_ACTIONS,
  MIN_DELAY_SECONDS,
  MAX_DELAY_SECONDS,
  DEFAULT_DELAY_SECONDS,
  shutdownArgsFor,
  powerCommandFor,
}
