/**
 * Environment-capability contract tests.
 *
 * These pin the two behaviours that turned a silent no-op into a visible
 * failure: the script-host probe must distinguish "ran and wrote its flag"
 * from "exited without doing anything", and the lifecycle route must refuse
 * with 409 (not 200) when the host cannot run JScript.
 *
 * Nothing here touches the real `wscript.exe` for the failure cases: the probe
 * is injected, so a machine with Windows Script Host disabled still passes.
 *
 * Usage: node test/capabilities.mjs
 */
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import {
  detectEnvironmentCapabilities,
  probeWsh,
  registerDiagnosticsRoute,
  resolveCscExe,
  resolvePowershellExe,
  resolveShutdownExe,
  resolveWscriptExe,
} from '../lib/host/capabilities.js'
import { registerLifecycleRoute } from '../lib/host/lifecycle.js'
import { detectTaskbarBadgeCapability } from '../lib/host/taskbar-badge.js'

let failures = 0
function check(label, fn) {
  try {
    fn()
    console.log(`  PASS  ${label}`)
  } catch (error) {
    failures += 1
    console.log(`  FAIL  ${label}: ${error?.message ?? error}`)
  }
}
async function checkAsync(label, fn) {
  try {
    await fn()
    console.log(`  PASS  ${label}`)
  } catch (error) {
    failures += 1
    console.log(`  FAIL  ${label}: ${error?.message ?? error}`)
  }
}

console.log('capability resolvers:')

check('resolveWscriptExe prefers System32 and always returns a usable command', () => {
  const resolved = resolveWscriptExe({ SystemRoot: 'C:\\Windows' })
  assert.ok(typeof resolved === 'string' && resolved.length > 0)
  assert.match(resolved.toLowerCase(), /wscript\.exe$/)
})

check('resolveCscExe checks both .NET Framework architectures', () => {
  const seen = []
  const fakeExists = path => {
    seen.push(path)
    return path.includes('\\Framework\\') && !path.includes('Framework64')
  }
  // resolveCscExe reads the filesystem directly, so assert on the candidate
  // set it is built from through the capability detector instead.
  const cap = detectTaskbarBadgeCapability({
    platform: 'win32',
    execPath: 'D:\\deepseek harness\\DeepSeek Harness.exe',
    argv: [],
    existsSync: fakeExists,
  })
  assert.equal(cap.supported, true, 'a 32-bit-only Framework install must still support the badge')
  assert.ok(cap.cscPath.includes('\\Framework\\'), `resolved ${cap.cscPath}`)
  assert.ok(seen.some(p => p.includes('Framework64')), '64-bit candidate must be tried first')
})

check('resolveCscExe returns null when .NET Framework 4 is absent', () => {
  const resolved = resolveCscExe({ SystemRoot: 'C:\\definitely-not-a-windows-root' })
  assert.equal(resolved, null)
})

check('resolvePowershellExe / resolveShutdownExe degrade to null instead of throwing', () => {
  assert.equal(resolvePowershellExe({ SystemRoot: 'C:\\nope' }), null)
  assert.equal(resolveShutdownExe({ SystemRoot: 'C:\\nope' }), null)
})

console.log('\nscript-host probe (real processes):')

await checkAsync('probe reports failure when the host exits without running the script', async () => {
  // A real `wscript.exe` with WSH disabled exits 0 and writes nothing. Simulate
  // that by pointing the probe at a real binary that ignores its arguments.
  const result = await probeWsh('C:\\Windows\\System32\\cmd.exe', 3000)
  assert.equal(result.ok, false)
  assert.match(result.detail, /无法执行系统重启脚本|无法启动/)
})

await checkAsync('probe reports failure for a missing interpreter', async () => {
  const result = await probeWsh('C:\\Windows\\System32\\definitely-missing-wscript.exe', 2000)
  assert.equal(result.ok, false)
  assert.match(result.detail, /无法启动/)
})

console.log('\nlifecycle route refuses instead of pretending:')

function makeCtx() {
  const routes = new Map()
  return {
    routes,
    ctx: {
      inject(_services, fn) {
        fn({
          connection: { requestRejection: () => undefined },
          webServer: { register(candidate) { routes.set(candidate.path, candidate); return () => {} } },
          effect(fn2) { fn2(); return () => {} },
        })
      },
    },
  }
}

function makeReq({ method = 'GET', body = '' } = {}) {
  const listeners = {}
  const req = new EventEmitter()
  req.method = method
  req.url = '/powertoys/lifecycle'
  req.headers = { 'content-type': 'application/json' }
  req.on = (event, fn) => {
    listeners[event] = fn
    return req
  }
  queueMicrotask(() => {
    if (body !== '') listeners.data?.(Buffer.from(body, 'utf8'))
    listeners.end?.()
  })
  return req
}

function makeRes() {
  const res = {
    statusCode: 0,
    payload: '',
    setHeader() {},
    end(chunk) { if (chunk !== undefined) res.payload += String(chunk) },
  }
  return res
}

{
  const { routes, ctx } = makeCtx()
  let spawnCalls = 0
  registerLifecycleRoute(ctx, {
    platform: 'win32',
    execPath: 'D:\\deepseek harness\\DeepSeek Harness.exe',
    ppid: 4242,
    env: {},
    spawn: () => { spawnCalls += 1; throw new Error('spawn must not be reached') },
    writeFileSync: () => {},
    probeWsh: async () => ({ ok: false, code: 0, detail: 'wscript.exe 已退出（退出码 0）但没有执行脚本' }),
  })
  const route = routes.get('/powertoys/lifecycle')
  assert.ok(route, 'lifecycle route must be registered')
  const res = makeRes()
  await route.handler(makeReq({ method: 'POST', body: JSON.stringify({ action: 'restart' }) }), res)
  check('unavailable script host answers 409, not a fake 200', () => {
    assert.equal(res.statusCode, 409)
    const body = JSON.parse(res.payload)
    assert.equal(body.code, 'script-host-unavailable')
    assert.match(body.message, /无法自动重启或关闭/)
  })
  check('unavailable script host spawns nothing and writes nothing', () => {
    assert.equal(spawnCalls, 0)
  })
}

{
  // The script host runs fine, but the restart worker is launched through
  // `wscript -> WMI Win32_Process.Create -> wscript`. Security suites (Huorong
  // and friends) routinely allow the first hop and block this one, which used
  // to accept the request and silently do nothing.
  const { routes, ctx } = makeCtx()
  let spawnCalls = 0
  let writeCalls = 0
  registerLifecycleRoute(ctx, {
    platform: 'win32',
    execPath: 'D:\\deepseek harness\\DeepSeek Harness.exe',
    ppid: 4242,
    env: {},
    spawn: () => { spawnCalls += 1; throw new Error('spawn must not be reached') },
    writeFileSync: () => { writeCalls += 1 },
    probeWsh: async () => ({
      ok: true,
      code: 0,
      detail: '',
      wmi: { ok: false, detail: 'WMI 启动子进程失败' },
    }),
  })
  const route = routes.get('/powertoys/lifecycle')
  const res = makeRes()
  await route.handler(makeReq({ method: 'POST', body: JSON.stringify({ action: 'restart' }) }), res)
  check('WMI-blocked script host answers 409 wmi-spawn-blocked, not a fake 200', () => {
    assert.equal(res.statusCode, 409)
    const body = JSON.parse(res.payload)
    assert.equal(body.code, 'wmi-spawn-blocked')
    assert.equal(body.ok, false)
    assert.match(body.message, /安全软件拦截/)
    assert.equal(body.detail, 'WMI 启动子进程失败')
  })
  check('WMI-blocked script host writes no temp script and spawns nothing', () => {
    assert.equal(writeCalls, 0, 'no worker/boot script may be written')
    assert.equal(spawnCalls, 0, 'no helper process may be started')
  })
}

{
  // Probes that predate the WMI hop (or a host that injects a bare verdict)
  // report no `wmi` field at all. That must be read as "not checked", never as
  // "blocked", otherwise every restart on such a build would be refused.
  const { routes, ctx } = makeCtx()
  let spawnCalls = 0
  let writeCalls = 0
  registerLifecycleRoute(ctx, {
    platform: 'win32',
    execPath: 'D:\\deepseek harness\\DeepSeek Harness.exe',
    ppid: 4242,
    env: {},
    spawn: () => {
      spawnCalls += 1
      const child = new EventEmitter()
      child.unref = () => {}
      queueMicrotask(() => child.emit('exit', 0))
      return child
    },
    writeFileSync: () => { writeCalls += 1 },
    probeWsh: async () => ({ ok: true, code: 0, detail: '' }),
    exitWindowMs: 800,
  })
  const route = routes.get('/powertoys/lifecycle')
  const res = makeRes()
  await route.handler(makeReq({ method: 'POST', body: JSON.stringify({ action: 'restart' }) }), res)
  check('probe without a wmi field skips the WMI check and answers 200', () => {
    assert.equal(res.statusCode, 200)
    assert.equal(JSON.parse(res.payload).ok, true)
    assert.equal(writeCalls, 2, 'worker + boot script must still be written')
    assert.equal(spawnCalls, 1, 'the helper must still be started')
  })
}

{
  const { routes, ctx } = makeCtx()
  registerLifecycleRoute(ctx, {
    platform: 'win32',
    execPath: 'D:\\deepseek harness\\DeepSeek Harness.exe',
    ppid: 4242,
    env: {},
    spawn: () => {
      const child = new EventEmitter()
      child.unref = () => {}
      queueMicrotask(() => child.emit('exit', 1))
      return child
    },
    writeFileSync: () => {},
    probeWsh: async () => ({ ok: true, code: 0, detail: '' }),
    exitWindowMs: 800,
  })
  const route = routes.get('/powertoys/lifecycle')
  const res = makeRes()
  await route.handler(makeReq({ method: 'POST', body: JSON.stringify({ action: 'quit' }) }), res)
  check('helper exiting non-zero answers 500 with its exit code', () => {
    assert.equal(res.statusCode, 500)
    const body = JSON.parse(res.payload)
    assert.equal(body.code, 'helper-exit-failed')
    assert.match(body.detail, /退出码 1/)
  })
}

{
  const { routes, ctx } = makeCtx()
  registerLifecycleRoute(ctx, {
    platform: 'win32',
    execPath: 'D:\\deepseek harness\\DeepSeek Harness.exe',
    ppid: 4242,
    env: {},
    spawn: () => {
      const child = new EventEmitter()
      child.unref = () => {}
      queueMicrotask(() => child.emit('exit', 0))
      return child
    },
    writeFileSync: () => {},
    probeWsh: async () => ({ ok: true, code: 0, detail: '' }),
    exitWindowMs: 800,
  })
  const route = routes.get('/powertoys/lifecycle')
  const res = makeRes()
  await route.handler(makeReq({ method: 'POST', body: JSON.stringify({ action: 'restart' }) }), res)
  check('healthy helper still answers 200', () => {
    assert.equal(res.statusCode, 200)
    assert.equal(JSON.parse(res.payload).ok, true)
  })
}

console.log('\ndiagnostics route:')

{
  const { routes, ctx } = makeCtx()
  registerDiagnosticsRoute(ctx, {
    platform: 'win32',
    probeWsh: async () => ({ ok: true, code: 0, detail: '' }),
    wscriptExe: 'C:\\Windows\\System32\\wscript.exe',
    cscExe: 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
    powershellExe: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
    shutdownExe: 'C:\\Windows\\System32\\shutdown.exe',
  })
  const route = routes.get('/powertoys/diagnostics')
  check('diagnostics route registers', () => assert.ok(route))
  const res = makeRes()
  await route.handler(makeReq({ method: 'GET' }), res)
  check('diagnostics reports every dependency the package needs', () => {
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.payload)
    assert.equal(body.ok, true)
    assert.ok(body.node && typeof body.node.version === 'string')
    assert.ok(typeof body.node.zstd === 'boolean')
    for (const key of ['wscript', 'csc', 'powershell', 'shutdown']) {
      assert.ok(body[key] && 'exists' in body[key], `${key} must report existence`)
    }
  })
  const rejected = makeRes()
  await route.handler(makeReq({ method: 'POST', body: '{}' }), rejected)
  check('diagnostics is read-only (405 on POST)', () => assert.equal(rejected.statusCode, 405))
}

await checkAsync('detectEnvironmentCapabilities never throws on this machine', async () => {
  const report = await detectEnvironmentCapabilities({ force: true })
  assert.equal(typeof report.platform, 'string')
  assert.equal(typeof report.wscript.probe.ok, 'boolean')
})

await checkAsync('probe report carries a well-formed wmi verdict on Windows', async () => {
  const report = await detectEnvironmentCapabilities({ force: true })
  const probe = report.wscript.probe
  if (!Object.hasOwn(probe, 'wmi')) {
    // Only Windows runs the WMI hop; everywhere else the field is absent by
    // design and there is nothing further to pin.
    assert.notEqual(report.platform, 'win32', 'a Windows probe must report the WMI hop')
    return
  }
  assert.equal(typeof probe.wmi, 'object', 'wmi must be an object')
  assert.notEqual(probe.wmi, null, 'wmi must not be null')
  assert.equal(typeof probe.wmi.ok, 'boolean', 'wmi.ok must be a boolean')
  assert.equal(typeof probe.wmi.detail, 'string', 'wmi.detail must be a string')
  assert.deepEqual(Object.keys(probe.wmi).sort(), ['detail', 'ok'], 'wmi must expose exactly { ok, detail }')
  if (probe.wmi.ok) assert.equal(probe.wmi.detail, '', 'a passing WMI hop carries no failure text')
  else assert.ok(probe.wmi.detail.length > 0, 'a blocked WMI hop must explain why')
})

console.log('')
if (failures > 0) {
  console.log(`FAILED ${failures} CHECK(S)`)
  process.exit(1)
}
console.log('ALL CAPABILITY CHECKS PASSED')
