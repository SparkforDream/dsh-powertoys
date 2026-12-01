/**
 * Host module: delayed Windows auto-shutdown route (`/powertoys/shutdown`).
 */
import { spawn as defaultSpawn } from 'node:child_process'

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

/**
 * Master switch for the real thing, read from the environment at request time.
 *
 * Deliberately not a setting in the UI: the point of a kill switch is that it
 * does not depend on the code path it is guarding. Setting
 * `DSH_POWERTOYS_NO_SHUTDOWN=1` before launching DSH leaves every other feature
 * intact and turns this route into a pure preview, which is what verification
 * runs should always use.
 */
function shutdownsDisabled() {
  const raw = process.env.DSH_POWERTOYS_NO_SHUTDOWN
  if (raw === undefined) return false
  return !['', '0', 'false', 'no', 'off'].includes(raw.trim().toLowerCase())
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

function pendingShutdown() {
  if (scheduledShutdown === null) return null
  if (Date.now() >= scheduledShutdown.at) {
    scheduledShutdown = null
    return null
  }
  return scheduledShutdown
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

/** Collect a bounded request body as UTF-8 text; `undefined` when oversized. */
function readBoundedBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', chunk => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/** Run `shutdown` with argv only — never a shell string. */
function runShutdown(args, spawnImpl = defaultSpawn) {
  return new Promise(resolve => {
    let child
    try {
      child = spawnImpl('shutdown', args, { windowsHide: true, stdio: 'ignore' })
    } catch (error) {
      resolve({ ok: false, message: String(error?.message ?? error) })
      return
    }
    child.on('error', error => resolve({ ok: false, message: String(error?.message ?? error) }))
    child.on('exit', code => resolve(
      code === 0
        ? { ok: true, message: '' }
        : { ok: false, message: `shutdown exited with code ${String(code)}` },
    ))
  })
}

async function scheduleShutdown(delaySeconds, spawnImpl = defaultSpawn) {
  const args = shutdownArgsFor(delaySeconds)
  const result = await runShutdown(args, spawnImpl)
  if (!result.ok) return result
  scheduledShutdown = { at: Date.now() + delaySeconds * 1000, delaySeconds }
  return result
}

/**
 * The exact argv a schedule would run.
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

async function cancelShutdown(spawnImpl = defaultSpawn) {
  const result = await runShutdown(['/a'], spawnImpl)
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
  ctx.inject(['webServer', 'connection'], scope => {
    /** The Host/Origin fence plus login cookie, exactly as shipped routes use it. */
    const rejected = (req, res) => {
      const rejection = scope.connection?.requestRejection?.(req)
      if (rejection === undefined) return false
      res.statusCode = rejection
      res.end()
      return true
    }

    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: SHUTDOWN_ROUTE,
      handler: async (req, res) => {
        if (rejected(req, res)) return

        if (req.method === 'GET') {
          sendJson(res, 200, {
            platform: process.platform,
            supported: process.platform === 'win32',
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
        } catch {
          sendJson(res, 400, { code: 'bad-request', message: 'body must be a JSON object' })
          return
        }
        if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
          sendJson(res, 400, { code: 'bad-request', message: 'body must be a JSON object' })
          return
        }

        if (payload.cancel === true) {
          const result = await cancelShutdown(spawnImpl)
          sendJson(res, result.ok ? 200 : 409, {
            cancelled: result.ok,
            message: result.message,
            scheduled: pendingShutdown(),
          })
          return
        }

        if (process.platform !== 'win32') {
          sendJson(res, 501, {
            code: 'unsupported-platform',
            message: `auto shutdown is implemented for win32 only; this host is ${process.platform}`,
          })
          return
        }

        const requested = Number(payload.delaySeconds)
        const delaySeconds = Number.isFinite(requested)
          ? Math.min(MAX_DELAY_SECONDS, Math.max(MIN_DELAY_SECONDS, Math.round(requested)))
          : DEFAULT_DELAY_SECONDS

        // Dry run: report the argv without running it.
        //
        // This exists because the honest way to test a shutdown route is to not
        // shut the machine down. Without it, verifying the route means actually
        // arming a real shutdown, and a wrong argument reaches the OS before any
        // assertion can run — which is exactly how this route once powered the
        // machine off during its own verification.
        if (payload.dryRun === true) {
          sendJson(res, 200, {
            dryRun: true,
            delaySeconds,
            argv: shutdownArgsFor(delaySeconds),
            scheduled: pendingShutdown(),
          })
          return
        }

        // Re-arm cleanly: a second schedule while one is pending would stack.
        if (shutdownsDisabled()) {
          sendJson(res, 200, {
            dryRun: true,
            disabled: true,
            delaySeconds,
            argv: shutdownArgsFor(delaySeconds),
            scheduled: pendingShutdown(),
            message: 'DSH_POWERTOYS_NO_SHUTDOWN is set; nothing was run.',
          })
          return
        }

        if (pendingShutdown() !== null) await cancelShutdown(spawnImpl)
        const result = await scheduleShutdown(delaySeconds, spawnImpl)
        sendJson(res, result.ok ? 200 : 500, {
          scheduled: pendingShutdown(),
          message: result.message,
        })
      },
    }), `powertoys: ${SHUTDOWN_ROUTE}`)
  })
}

export { SHUTDOWN_ROUTE, MIN_DELAY_SECONDS, MAX_DELAY_SECONDS, DEFAULT_DELAY_SECONDS, shutdownArgsFor }
