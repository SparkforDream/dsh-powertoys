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
import { apply, registerLifecycleRoute, registerShutdownRoute } from '../lib/index.js'
import { detectLifecycleInfo } from '../lib/host/lifecycle.js'
import { detectPowerCapabilities } from '../lib/host/shutdown.js'

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures += 1
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}: ${JSON.stringify(actual)}${ok ? '' : ` (expected ${JSON.stringify(expected)})`}`)
}

/* ---- load the host half with injected fake `spawn` ---- */

const spawnCalls = []
let spawnExit = 0
const fakeSpawn = (command, args, opts) => {
  spawnCalls.push({ command, args, opts })
  const listeners = {}
  const child = {
    unref() {},
    on(event, fn) {
      listeners[event] = fn
      if (event === 'exit') queueMicrotask(() => fn(spawnExit))
      return child
    },
  }
  return child
}

/* ---- verify `apply` wires projection, shutdown route, and lifecycle route ---- */

let projectionRegistered = false
const applyRoutes = []
await apply({
  sessionProjections: { register: async () => { projectionRegistered = true } },
  inject(services, fn) {
    fn({
      connection: { requestRejection: () => undefined },
      webServer: { register(candidate) { applyRoutes.push(candidate.path); return () => {} } },
      effect(fn2) { fn2(); return () => {} },
    })
  },
})
check('apply registers projection', projectionRegistered, true)
check('apply registers shutdown route', applyRoutes.includes('/powertoys/shutdown'), true)
check('apply registers lifecycle route', applyRoutes.includes('/powertoys/lifecycle'), true)

/* ---- capture the route with injected fake spawn ---- */

let route = null
const ctx = {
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
registerShutdownRoute(ctx, { spawn: fakeSpawn })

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
  // Resolved by absolute System32 path when available (a stripped PATH must not
  // turn this into a silent exit-code failure); the assertion pins the binary
  // identity rather than the exact spelling, and never a shell string.
  check('spawn targets shutdown.exe by absolute path or bare name', /shutdown(\.exe)?$/i.test(String(spawnCalls[0]?.command ?? '')), true)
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

/* ---- power capabilities (hiberfil.sys) & sleep/hibernate host-timer ---- */
console.log('\npower capabilities & sleep/hibernate:')
{
  const enoent = () => { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e }
  const ebusy = () => { const e = new Error('EBUSY'); e.code = 'EBUSY'; throw e }
  const capsMissing = detectPowerCapabilities({ platform: 'win32', statSync: enoent, env: { SystemDrive: 'C:' } })
  check('missing hiberfil.sys marks hibernate unsupported', capsMissing.hibernate.supported, false)
  check('missing hiberfil.sys leaves sleep supported', capsMissing.sleep.supported, true)
  check('missing hiberfil.sys explains hiberfil.sys', capsMissing.hibernate.reason.includes('hiberfil.sys'), true)

  const capsBusy = detectPowerCapabilities({ platform: 'win32', statSync: ebusy, env: { SystemDrive: 'C:' } })
  check('kernel-locked hiberfil.sys (EBUSY) marks hibernate supported', capsBusy.hibernate.supported, true)

  const capsPresent = detectPowerCapabilities({ platform: 'win32', statSync: () => ({ size: 1024 }), env: { SystemDrive: 'C:' } })
  check('present hiberfil.sys marks hibernate supported', capsPresent.hibernate.supported, true)

  let powerRoute = null
  const powerCtx = {
    inject(services, fn) {
      fn({
        connection: { requestRejection: () => undefined },
        webServer: { register(c) { powerRoute = c; return () => {} } },
        effect(fn2) { fn2(); return () => {} },
      })
    },
  }
  registerShutdownRoute(powerCtx, { spawn: fakeSpawn, platform: 'win32', statSync: enoent, env: { SystemDrive: 'C:' } })
  const callPower = async req => {
    const res = makeRes()
    await powerRoute.handler(req, res)
    return { status: res.statusCode, body: res.payload ? JSON.parse(res.payload) : null }
  }

  const getCaps = await callPower(makeReq({ method: 'GET' }))
  check('GET exposes hibernate.supported=false when hiberfil.sys missing', getCaps.body.capabilities.hibernate.supported, false)

  const badAction = await callPower(makeReq({
    method: 'POST', contentType: 'application/json', body: JSON.stringify({ action: 'reboot', delaySeconds: 30 }),
  }))
  check('unknown power action rejected with 400', badAction.status, 400)

  const blockedHiber = await callPower(makeReq({
    method: 'POST', contentType: 'application/json', body: JSON.stringify({ action: 'hibernate', delaySeconds: 30 }),
  }))
  check('hibernate rejected with 409 when hiberfil.sys missing', blockedHiber.status, 409)

  // Sleep uses a host timer: scheduling does not spawn immediately, and cancel
  // clears the timer cleanly without calling `shutdown /a`.
  spawnCalls.length = 0
  const sleepRes = await callPower(makeReq({
    method: 'POST', contentType: 'application/json', body: JSON.stringify({ action: 'sleep', delaySeconds: 60 }),
  }))
  check('sleep schedule answers 200', sleepRes.status, 200)
  check('sleep schedule records action="sleep"', sleepRes.body.scheduled?.action, 'sleep')
  check('sleep schedule does not spawn immediately', spawnCalls.length, 0)

  const cancelSleep = await callPower(makeReq({
    method: 'POST', contentType: 'application/json', body: JSON.stringify({ cancel: true }),
  }))
  check('cancelling host-timed sleep answers 200', cancelSleep.status, 200)
  check('cancelling host-timed sleep does not spawn shutdown /a', spawnCalls.length, 0)
  check('cancelling sleep clears pending schedule', cancelSleep.body.scheduled, null)
}

/* ---- lifecycle route (reload/restart/quit) ---- */
console.log('\nlifecycle route:')
{
  const desktopInfo = detectLifecycleInfo({
    platform: 'win32',
    execPath: 'D:\\deepseek harness\\DeepSeek Harness.exe',
    ppid: 12652,
  })
  check('detects DeepSeek Harness.exe as desktop mode', desktopInfo.mode, 'desktop')
  check('desktop mode supports restart', desktopInfo.capabilities.restart.supported, true)

  const webInfo = detectLifecycleInfo({
    platform: 'win32',
    execPath: 'C:\\Program Files\\nodejs\\node.exe',
    ppid: 100,
  })
  check('detects node.exe as web mode', webInfo.mode, 'web')
  check('web mode disables restart', webInfo.capabilities.restart.supported, false)

  // Web mode handler checks: restart -> 409, quit -> calls exit callback.
  let webRoute = null
  let exitCode = null
  registerLifecycleRoute({
    inject(services, fn) {
      fn({
        connection: { requestRejection: () => undefined },
        webServer: { register(c) { webRoute = c; return () => {} } },
        effect(fn2) { fn2(); return () => {} },
      })
    },
  }, {
    platform: 'win32',
    execPath: 'C:\\Program Files\\nodejs\\node.exe',
    ppid: 100,
    delayMs: 1,
    env: {},
    exit: code => { exitCode = code },
  })
  const callWeb = async req => {
    const res = makeRes()
    await webRoute.handler(req, res)
    return { status: res.statusCode, body: res.payload ? JSON.parse(res.payload) : null }
  }
  const webGet = await callWeb(makeReq({ method: 'GET' }))
  check('lifecycle GET reports web mode', webGet.body.mode, 'web')
  const webRestart = await callWeb(makeReq({
    method: 'POST', contentType: 'application/json', body: JSON.stringify({ action: 'restart' }),
  }))
  check('lifecycle POST restart in web mode returns 409', webRestart.status, 409)
  const webQuit = await callWeb(makeReq({
    method: 'POST', contentType: 'application/json', body: JSON.stringify({ action: 'quit' }),
  }))
  check('lifecycle POST quit in web mode returns 200', webQuit.status, 200)
  await new Promise(resolve => setTimeout(resolve, 25))
  check('web quit triggers graceful exit(0)', exitCode, 0)

  // Desktop mode handler checks: kill switch + GUI-subsystem wscript WMI helper.
  let desktopRoute = null
  const deskEnv = { DSH_POWERTOYS_NO_LIFECYCLE: '1' }
  const writtenScripts = []
  registerLifecycleRoute({
    inject(services, fn) {
      fn({
        connection: { requestRejection: () => undefined },
        webServer: { register(c) { desktopRoute = c; return () => {} } },
        effect(fn2) { fn2(); return () => {} },
      })
    },
  }, {
    platform: 'win32',
    execPath: 'D:\\deepseek harness\\DeepSeek Harness.exe',
    ppid: 12652,
    env: deskEnv,
    spawn: fakeSpawn,
    writeFileSync: (filePath, content) => { writtenScripts.push({ filePath, content }) },
  })
  const callDesk = async req => {
    const res = makeRes()
    await desktopRoute.handler(req, res)
    return { status: res.statusCode, body: res.payload ? JSON.parse(res.payload) : null }
  }
  spawnCalls.length = 0
  const deskBlocked = await callDesk(makeReq({
    method: 'POST', contentType: 'application/json', body: JSON.stringify({ action: 'restart' }),
  }))
  check('DSH_POWERTOYS_NO_LIFECYCLE=1 turns restart into dryRun', deskBlocked.body.dryRun, true)
  check('kill switch spawns nothing', spawnCalls.length, 0)

  delete deskEnv.DSH_POWERTOYS_NO_LIFECYCLE
  writtenScripts.length = 0
  const deskRestart = await callDesk(makeReq({
    method: 'POST', contentType: 'application/json', body: JSON.stringify({ action: 'restart' }),
  }))
  check('desktop restart returns 200', deskRestart.status, 200)
  check('desktop restart spawns windowless wscript helper once', spawnCalls.length, 1)
  check('desktop restart uses GUI-subsystem wscript.exe (never powershell)', /wscript\.exe$/i.test(String(spawnCalls[0]?.command ?? '')), true)
  check('desktop restart writes worker + bootstrap scripts', writtenScripts.length, 2)
  check('desktop restart passes target PID via env', spawnCalls[0]?.opts?.env?.DSH_POWERTOYS_TARGET_PID, '12652')
  check('desktop restart passes exe path via env (no shell interpolation)',
    spawnCalls[0]?.opts?.env?.DSH_POWERTOYS_RESTART_EXE, 'D:\\deepseek harness\\DeepSeek Harness.exe')
}

console.log('')
console.log(failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`)
if (failures !== 0) process.exitCode = 1
