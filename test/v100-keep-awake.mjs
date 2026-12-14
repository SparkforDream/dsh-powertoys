// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import {
  KEEP_AWAKE_ROUTE,
  clampKeepAwakeTtlMs,
  createKeepAwakeController,
  detectKeepAwakeCapability,
  registerKeepAwakeRoute,
} from '../lib/host/keep-awake.js'
import { MODULES, matchSettingsModule } from '../src/client/constants.js'
import { sanitizeLayoutPrefs } from '../src/client/stores/config.js'
import { buildHubCommands } from '../src/client/modules/hub.js'

function makeFakeChild() {
  const child = new EventEmitter()
  child.exitCode = null
  child.killed = false
  child.stdin = { ended: false, end() { this.ended = true } }
  child.unrefCalled = false
  child.unref = () => { child.unrefCalled = true }
  child.kill = () => {
    child.killed = true
    child.exitCode = 0
    child.emit('exit', 0)
  }
  return child
}

function makeRes() {
  const headers = {}
  let body = ''
  return {
    statusCode: 200,
    headers,
    setHeader(k, v) { headers[k.toLowerCase()] = v },
    end(chunk = '') { body += String(chunk ?? '') },
    get json() { return body ? JSON.parse(body) : null },
  }
}

function makeReq(method, bodyObj = null) {
  const req = new EventEmitter()
  req.method = method
  req.url = KEEP_AWAKE_ROUTE
  req.headers = {}
  queueMicrotask(() => {
    if (bodyObj !== null) req.emit('data', Buffer.from(JSON.stringify(bodyObj), 'utf8'))
    req.emit('end')
  })
  return req
}

// 1. Capability detection across platforms + dry-run + TTL clamping
{
  assert.equal(clampKeepAwakeTtlMs(undefined), 15 * 60 * 1000)
  assert.equal(clampKeepAwakeTtlMs(500), 30 * 1000)
  assert.equal(clampKeepAwakeTtlMs(999 * 3600 * 1000), 12 * 3600 * 1000)

  const dry = detectKeepAwakeCapability({ env: { DSH_POWERTOYS_NO_KEEP_AWAKE: '1' } })
  assert.equal(dry.supported, true)
  assert.equal(dry.backend, 'dry-run')

  const winCsc = detectKeepAwakeCapability({ platform: 'win32', env: {}, cscExe: 'C:\\csc.exe' })
  assert.equal(winCsc.supported, true)
  assert.equal(winCsc.backend, 'win32-csc')

  const winPs = detectKeepAwakeCapability({ platform: 'win32', env: {}, cscExe: null, powershellExe: 'C:\\powershell.exe' })
  assert.equal(winPs.supported, true)
  assert.equal(winPs.backend, 'win32-powershell')

  const mac = detectKeepAwakeCapability({ platform: 'darwin', env: {}, existsSync: p => p === '/usr/bin/caffeinate' })
  assert.equal(mac.supported, true)
  assert.equal(mac.backend, 'darwin-caffeinate')

  const linuxNone = detectKeepAwakeCapability({ platform: 'linux', env: {}, existsSync: () => false })
  assert.equal(linuxNone.supported, false)
  assert.equal(linuxNone.backend, 'none')
}

// 2. Controller lifecycle: acquire -> idempotent refresh -> keepDisplay switch -> release + csc->powershell fallback
{
  const spawned = []
  let compileAttempted = false
  const ctrl = createKeepAwakeController({
    platform: 'win32',
    env: {},
    pid: 4242,
    cscExe: 'C:\\fake\\csc.exe',
    powershellExe: 'C:\\fake\\powershell.exe',
    tempDir: 'C:\\fake\\tmp',
    existsSync: () => false,
    writeFileSync: () => {},
    spawn(cmd, args) {
      spawned.push({ cmd, args })
      const child = makeFakeChild()
      if (cmd.includes('csc.exe')) {
        compileAttempted = true
        // Simulate csc failure so controller must fall back cleanly to PowerShell
        queueMicrotask(() => child.emit('close', 1))
      }
      return child
    },
  })

  const s1 = await ctrl.acquire({ keepDisplay: false, reason: 'long-refactor', ttlMs: 60_000 })
  assert.equal(compileAttempted, true)
  assert.equal(s1.ok, true)
  assert.equal(s1.active, true)
  assert.equal(s1.backend, 'win32-powershell')
  assert.equal(s1.keepDisplay, false)
  const spawnCountAfterFirst = spawned.length

  // Same keepDisplay while helper alive must refresh TTL without respawning!
  const s2 = await ctrl.acquire({ keepDisplay: false, reason: 'heartbeat', ttlMs: 120_000 })
  assert.equal(s2.active, true)
  assert.equal(spawned.length, spawnCountAfterFirst)

  // Release terminates helper and clears state
  const s3 = await ctrl.release()
  assert.equal(s3.active, false)
  assert.equal(s3.acquiredAt, null)
  ctrl.dispose()
}

// 3. Authenticated `/powertoys/keep-awake` route (DSH 0.3.0+ owner/guest peer + acquire/release)
{
  let registered = null
  const scope = {
    webServer: {
      register(r) {
        registered = r
        return () => { registered = null }
      },
    },
    connection: {
      admit: () => ({ peer: { principal: { kind: 'owner' } } }),
    },
    effect(fn) { fn() },
  }
  const ctx = { inject(_deps, cb) { cb(scope) } }
  registerKeepAwakeRoute(ctx, { env: { DSH_POWERTOYS_NO_KEEP_AWAKE: '1' } })

  assert.ok(registered)
  assert.equal(registered.kind, 'exact')
  assert.equal(registered.auth, 'required')

  // Guest peer rejected with 403
  const rGuest = makeRes()
  await registered.handler(makeReq('GET'), rGuest, { principal: { kind: 'guest' } })
  assert.equal(rGuest.statusCode, 403)

  // Owner acquire -> GET active:true -> release -> GET active:false
  const ownerPeer = { principal: { kind: 'owner' } }
  const rAcq = makeRes()
  await registered.handler(makeReq('POST', { action: 'acquire', keepDisplay: true, reason: 'nightly' }), rAcq, ownerPeer)
  assert.equal(rAcq.statusCode, 200)
  assert.equal(rAcq.json.active, true)
  assert.equal(rAcq.json.keepDisplay, true)

  const rGet = makeRes()
  await registered.handler(makeReq('GET'), rGet, ownerPeer)
  assert.equal(rGet.statusCode, 200)
  assert.equal(rGet.json.active, true)

  const rRel = makeRes()
  await registered.handler(makeReq('POST', { action: 'release' }), rRel, ownerPeer)
  assert.equal(rRel.statusCode, 200)
  assert.equal(rRel.json.active, false)
}

// 4. Config sanitization & Command Hub toggle integration
{
  const p = sanitizeLayoutPrefs({ keepAwakeWhileRunning: true, keepAwakeDisplay: true })
  assert.equal(p.keepAwakeWhileRunning, true)
  assert.equal(p.keepAwakeDisplay, true)

  const cmds = buildHubCommands({
    features: { turnEnd: true },
    hubMode: false,
    bridge: { sessionId: 's1', cwd: 'D:\\work' },
    turnEnd: { alertArmed: false, shutdownArmed: false, shutdownDelaySec: 60, powerAction: 'shutdown' },
    shutdown: null,
    watchdogPrefs: { sensitivity: 'standard' },
    snippets: [],
    confirmAction: '',
    lifecycle: null,
    layoutPrefs: p,
  })
  const kaCmd = cmds.find(c => c.id === 'turnend-keep-awake')
  assert.ok(kaCmd, 'Command Hub must expose turnend-keep-awake when turnEnd is enabled')
  assert.equal(kaCmd.badge, '保活中')
}

// 5. Settings search matcher precision: never false-matches incidental description prose
{
  const hitsFor = q => MODULES.filter(m => matchSettingsModule(m, q).matched).map(m => m.id)

  assert.deepEqual(hitsFor('导出'), ['exportMd'], '导出 must only match exportMd, not remoteNotify')
  assert.deepEqual(hitsFor('总控'), ['commandPalette'], '总控 must only match commandPalette, not snippets')
  assert.deepEqual(hitsFor('红点'), ['reminders'], '红点 must match reminders via keyword')
  assert.equal(matchSettingsModule(MODULES.find(m => m.id === 'reminders'), '红点').via, 'keyword')
  assert.equal(matchSettingsModule(MODULES.find(m => m.id === 'reminders'), '红点').matchedKeyword, '红点')

  assert.deepEqual(hitsFor('防睡眠'), ['turnEnd'], '防睡眠 must match turnEnd via keyword')
  assert.equal(matchSettingsModule(MODULES.find(m => m.id === 'turnEnd'), '防睡眠').via, 'keyword')
  assert.deepEqual(hitsFor('防休眠'), ['turnEnd'], '防休眠 must match turnEnd via title')
  assert.equal(matchSettingsModule(MODULES.find(m => m.id === 'turnEnd'), '防休眠').via, 'title')

  // Incidental words that appear only in description prose must not match
  assert.deepEqual(hitsFor('凭据脱敏'), [], 'description-only prose must not trigger false matches')
  assert.deepEqual(hitsFor('对话框右侧'), [], 'description-only prose must not trigger false matches')
  assert.deepEqual(hitsFor('桌面端'), [], 'description-only prose must not trigger false matches')

  // Multi-token AND query works across title + keywords
  assert.deepEqual(hitsFor('手机 推送'), ['remoteNotify'])
  assert.deepEqual(hitsFor('表格 导出'), ['exportMd'])
}

console.log('test/v100-keep-awake.mjs: all assertions passed')
