/**
 * Exercise the shutdown route's handler without a live host.
 *
 * The route is the one destructive thing this package adds, so its contract is
 * worth pinning down offline: method gating, the auth fence being consulted
 * before anything else, the JSON media type, the platform guard, and the delay
 * clamp. The `shutdown` binary itself is never run — `spawn` is substituted.
 *
 * Usage: node test/shutdown-route.mjs
 */
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures += 1
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}: ${JSON.stringify(actual)}${ok ? '' : ` (expected ${JSON.stringify(expected)})`}`)
}

/* ---- load the host half, intercepting `spawn` ---- */

const dir = mkdtempSync(join(tmpdir(), 'powertoys-shutdown-'))
const realIndex = 'D:/workspace/dsh-workbench/lib/index.js'
const source = (await import('node:fs')).readFileSync(realIndex, 'utf8')

// Rewrite the one import so the module under test gets our fake spawn. This
// keeps the production file unmodified while still running its real code.
const patched = source.replace(
  "import { spawn } from 'node:child_process'",
  'const spawn = globalThis.__fakeSpawn',
)
const patchedPath = join(dir, 'index.patched.mjs')
writeFileSync(patchedPath, patched)

const spawnCalls = []
let spawnExit = 0
globalThis.__fakeSpawn = (command, args) => {
  spawnCalls.push({ command, args })
  const listeners = {}
  const child = {
    on(event, fn) {
      listeners[event] = fn
      if (event === 'exit') queueMicrotask(() => fn(spawnExit))
      return child
    },
  }
  return child
}

const module = await import(pathToFileURL(patchedPath).href)

/* ---- capture the registered route ---- */

let route = null
const ctx = {
  sessionProjections: { register: async () => {} },
  inject(services, fn) {
    fn({
      connection: { requestRejection: () => undefined },
      webServer: {
        register(candidate) {
          route = candidate
          return () => {}
        },
      },
      effect(fn2) { fn2(); return () => {} },
    })
  },
}
await module.apply(ctx)

check('route registered', route !== null, true)
check('route is an exact path', route.kind, 'exact')
check('route path', route.path, '/powertoys/shutdown')

/* ---- minimal req/res doubles ---- */

function makeReq({ method = 'GET', contentType, body } = {}) {
  const listeners = {}
  return {
    method,
    headers: contentType === undefined ? {} : { 'content-type': contentType },
    on(event, fn) {
      listeners[event] = fn
      if (event === 'end') {
        queueMicrotask(() => {
          if (body !== undefined) listeners.data?.(Buffer.from(body))
          fn()
        })
      }
      return this
    },
    destroy() {},
  }
}

function makeRes() {
  const res = {
    statusCode: 0,
    headers: {},
    payload: '',
    setHeader(k, v) { res.headers[k.toLowerCase()] = v },
    end(chunk) { if (chunk !== undefined) res.payload = String(chunk) },
  }
  return res
}

async function call(req) {
  const res = makeRes()
  await route.handler(req, res)
  let json = null
  try { json = JSON.parse(res.payload) } catch { json = null }
  return { status: res.statusCode, json, raw: res.payload }
}

/* ---- assertions ---- */

console.log('shutdown route:')

/**
 * The test asserts against a substituted `spawn`, so nothing here can reach the
 * real binary. That was already true, but the incident that motivated the
 * dry-run flag was a live probe rather than a test, so this suite also pins the
 * dry-run contract: a request that says `dryRun` must report argv and spawn
 * nothing at all.
 */

const notAllowed = await call(makeReq({ method: 'PUT' }))
check('unsupported method is 405', notAllowed.status, 405)

const wrongType = await call(makeReq({ method: 'POST', contentType: 'text/plain', body: '{}' }))
check('non-JSON content type is 415', wrongType.status, 415)

const badBody = await call(makeReq({ method: 'POST', contentType: 'application/json', body: 'not json' }))
check('unparsable body is 400', badBody.status, 400)

const arrayBody = await call(makeReq({ method: 'POST', contentType: 'application/json', body: '[]' }))
check('array body is 400', arrayBody.status, 400)

if (process.platform !== 'win32') {
  const unsupported = await call(makeReq({
    method: 'POST',
    contentType: 'application/json',
    body: JSON.stringify({ delaySeconds: 60 }),
  }))
  check('non-win32 answers 501', unsupported.status, 501)
  check('non-win32 spawns nothing', spawnCalls.length, 0)
} else {
  // Dry run first: this is the path a verification run is supposed to take.
  spawnCalls.length = 0
  const preview = await call(makeReq({
    method: 'POST',
    contentType: 'application/json',
    body: JSON.stringify({ delaySeconds: 60, dryRun: true }),
  }))
  check('dryRun answers 200', preview.status, 200)
  check('dryRun reports itself', preview.json?.dryRun, true)
  check('dryRun spawns nothing', spawnCalls.length, 0)
  check('dryRun reports the argv it would use', preview.json?.argv?.[0], '/s')
  check('dryRun argv is a plain array', Array.isArray(preview.json?.argv), true)
  check('dryRun leaves nothing scheduled', preview.json?.scheduled, null)

  // The env kill switch overrides an ordinary, non-dry request.
  process.env.DSH_POWERTOYS_NO_SHUTDOWN = '1'
  try {
    spawnCalls.length = 0
    const suppressed = await call(makeReq({
      method: 'POST',
      contentType: 'application/json',
      body: JSON.stringify({ delaySeconds: 60 }),
    }))
    check('kill switch answers 200', suppressed.status, 200)
    check('kill switch marks the reply as a dry run', suppressed.json?.dryRun, true)
    check('kill switch spawns nothing', spawnCalls.length, 0)
  } finally {
    delete process.env.DSH_POWERTOYS_NO_SHUTDOWN
  }

  spawnCalls.length = 0
  const scheduled = await call(makeReq({
    method: 'POST',
    contentType: 'application/json',
    body: JSON.stringify({ delaySeconds: 60 }),
  }))
  check('win32 schedule answers 200', scheduled.status, 200)
  check('win32 spawns shutdown once', spawnCalls.length, 1)
  check('spawn uses argv, never a shell string', spawnCalls[0]?.command, 'shutdown')
  check('delay is passed through', spawnCalls[0]?.args?.includes('/t'), true)
  check('delay value lands in argv', spawnCalls[0]?.args?.[spawnCalls[0].args.indexOf('/t') + 1], '60')

  const readBack = await call(makeReq({ method: 'GET' }))
  check('GET reports the pending shutdown', typeof readBack.json?.scheduled?.at, 'number')
  check('GET reports the platform', readBack.json?.platform, process.platform)

  // The record is a mirror of what we asked Windows to do, not a query, so it
  // must age out on its own: a `shutdown /a` in another terminal cancels the
  // real thing without telling us, and a deadline already past is over anyway.
  // Push the clock past the deadline instead of waiting ten real seconds.
  const realNow = Date.now
  try {
    Date.now = () => realNow() + 3_600_000
    const expired = await call(makeReq({ method: 'GET' }))
    check('a deadline already reached is not reported as pending', expired.json?.scheduled, null)
  } finally {
    Date.now = realNow
  }

  // A zero-second delay would start the shutdown before anyone could cancel it,
  // so the route floors it rather than trusting the caller's number.
  spawnCalls.length = 0
  await call(makeReq({
    method: 'POST',
    contentType: 'application/json',
    body: JSON.stringify({ delaySeconds: 0 }),
  }))
  const floorCall = spawnCalls.filter(c => !c.args.includes('/a')).at(-1)
  const floorArgs = floorCall?.args ?? []
  check('a zero delay is floored, never immediate', floorArgs[floorArgs.indexOf('/t') + 1], '10')

  // A too-large delay is clamped, not rejected outright. The re-arm cancels
  // first, so the schedule call is the LAST spawn, not the first.
  spawnCalls.length = 0
  await call(makeReq({
    method: 'POST',
    contentType: 'application/json',
    body: JSON.stringify({ delaySeconds: 999_999 }),
  }))
  const scheduleCall = spawnCalls.filter(c => !c.args.includes('/a')).at(-1)
  const clampArgs = scheduleCall?.args ?? []
  check('delay is clamped to one hour', clampArgs[clampArgs.indexOf('/t') + 1], '3600')

  // A second schedule cancels the first rather than stacking.
  spawnCalls.length = 0
  await call(makeReq({ method: 'POST', contentType: 'application/json', body: JSON.stringify({ delaySeconds: 60 }) }))
  check('re-scheduling cancels the previous one first', spawnCalls.some(c => c.args.includes('/a')), true)

  spawnCalls.length = 0
  await call(makeReq({ method: 'POST', contentType: 'application/json', body: JSON.stringify({ cancel: true }) }))
  check('cancel spawns /a', spawnCalls[0]?.args?.includes('/a'), true)

  spawnExit = 1
  const failed = await call(makeReq({
    method: 'POST',
    contentType: 'application/json',
    body: JSON.stringify({ delaySeconds: 60 }),
  }))
  check('a failing shutdown binary is reported as 500', failed.status, 500)
  spawnExit = 0
}

rmSync(dir, { recursive: true, force: true })

console.log('')
console.log(failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`)
if (failures !== 0) process.exitCode = 1
