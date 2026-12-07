/**
 * Unit tests for Watchdog host listener & SSE routes (`lib/host/watchdog.js`).
 *
 * Covers:
 *   - Passive listening on `agent/assistant-stream`, `session/event`, `session/disposed`.
 *   - Auto-clearing reasoning alerts when `text-delta` starts or `tool/call` / `end` arrives.
 *   - Warning -> Critical escalation generates a fresh alert ID.
 *   - Subagent tagging (`session.header.parentSession`).
 *   - Tool identical-call loop & error-loop detection + reset on `turn/end`.
 *   - Authenticated routes: `/powertoys/watchdog/state`, `/stream` (SSE push),
 *     `/config`, and `/dismiss`.
 *
 * Usage: node test/watchdog-route.mjs
 */
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createWatchdogMonitor, registerWatchdogRoutes } from '../lib/host/watchdog.js'

let passed = 0
async function test(name, fn) {
  await fn()
  passed += 1
  console.log(`PASS  ${name}`)
}

function makeFakeBus() {
  const handlers = new Map()
  return {
    on(eventName, fn) {
      if (!handlers.has(eventName)) handlers.set(eventName, new Set())
      handlers.get(eventName).add(fn)
      return () => handlers.get(eventName)?.delete(fn)
    },
    emit(eventName, ...args) {
      for (const fn of handlers.get(eventName) ?? []) fn(...args)
    },
  }
}

function makeFakeReqRes(method = 'GET', bodyObj = null, headers = {}) {
  const req = new EventEmitter()
  req.method = method
  req.headers = headers
  const res = new EventEmitter()
  res.statusCode = 200
  res.headers = {}
  res.chunks = []
  res.ended = false
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v }
  res.write = chunk => { res.chunks.push(String(chunk)); return true }
  res.end = chunk => {
    if (chunk !== undefined) res.chunks.push(String(chunk))
    res.ended = true
    res.emit('finish')
  }
  const sendBody = () => {
    if (bodyObj !== null) {
      req.emit('data', Buffer.from(typeof bodyObj === 'string' ? bodyObj : JSON.stringify(bodyObj), 'utf8'))
    }
    req.emit('end')
  }
  return { req, res, sendBody }
}

await test('detects periodic reasoning loop in-flight and clears on text-delta', async () => {
  const bus = makeFakeBus()
  let clock = 1000
  const monitor = createWatchdogMonitor(bus, { now: () => clock })
  const session = { id: 'sess-alpha', header: { title: '排查登录问题' } }

  bus.emit('agent/assistant-stream', {
    agent: { session },
    frame: { type: 'start', attemptId: 'att-1', turn: 1, step: 1 },
  })
  const unit = '等等，我再确认一遍 token 刷新逻辑是不是哪里漏掉了边界情况。'
  for (let i = 0; i < 12; i += 1) {
    clock += 300
    bus.emit('agent/assistant-stream', {
      agent: { session },
      frame: { type: 'chunk', attemptId: 'att-1', index: i, chunk: { type: 'reasoning-delta', text: unit } },
    })
  }

  const snap1 = monitor.getSnapshot()
  assert.equal(snap1.alerts.length, 1)
  assert.equal(snap1.alerts[0].severity, 'critical')
  assert.equal(snap1.alerts[0].kind, 'reasoning-periodic')
  assert.equal(snap1.alerts[0].sessionTitle, '排查登录问题')
  assert.equal(snap1.alerts[0].isSubagent, false)

  // Once model begins emitting real answer text, reasoning alert clears automatically
  bus.emit('agent/assistant-stream', {
    agent: { session },
    frame: {
      type: 'chunk',
      attemptId: 'att-1',
      index: 12,
      chunk: { type: 'text-delta', text: '我已经定位到根因，现在直接给出修复方案。' },
    },
  })
  assert.equal(monitor.getSnapshot().alerts.length, 0)
  monitor.dispose()
})

await test('escalates warning to critical with a fresh id and tags subagent sessions', async () => {
  const bus = makeFakeBus()
  let clock = 5000
  const monitor = createWatchdogMonitor(bus, {
    now: () => clock,
    config: { budgetTokens: 3000 },
  })
  const subSession = { id: 'sess-sub', header: { title: '子代理调研', parentSession: 'sess-main' } }

  bus.emit('agent/assistant-stream', {
    agent: { session: subSession },
    frame: { type: 'start', attemptId: 'att-sub', turn: 1, step: 1 },
  })

  // Feed genuinely unique reasoning past 3000 estTokens -> budget warning
  const words = [
    'alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel',
    'india', 'juliet', 'kilo', 'lima', 'mike', 'november', 'oscar', 'papa',
    'quebec', 'romeo', 'sierra', 'tango', 'uniform', 'victor', 'whiskey', 'xray',
    'yankee', 'zulu', 'amber', 'cobalt', 'jade', 'quartz', 'obsidian', 'topaz',
  ]
  let idx = 0
  for (let i = 0; i < 240; i += 1) {
    clock += 200
    const a = words[i % words.length]
    const b = words[(i * 7 + 3) % words.length]
    const c = words[(i * 13 + 5) % words.length]
    const d = words[(i * 17 + 11) % words.length]
    bus.emit('agent/assistant-stream', {
      agent: { session: subSession },
      frame: {
        type: 'chunk',
        attemptId: 'att-sub',
        index: idx++,
        chunk: {
          type: 'reasoning-delta',
          text: `Inspecting ${a}_${i} via ${b}_layer toward ${c}_sink while checking ${d}_guard_${i * 3}. `,
        },
      },
    })
  }
  const snapWarn = monitor.getSnapshot()
  assert.equal(snapWarn.alerts.length, 1)
  assert.equal(snapWarn.alerts[0].severity, 'warning')
  assert.equal(snapWarn.alerts[0].kind, 'reasoning-budget')
  assert.equal(snapWarn.alerts[0].isSubagent, true)
  const warnId = snapWarn.alerts[0].id

  // User dismisses warning, then model collapses into hard loop -> still alerts as critical!
  assert.equal(monitor.dismiss('sess-sub', warnId), true)
  assert.equal(monitor.getSnapshot().alerts.length, 0)

  const loopUnit = 'Hold on, let me re-verify the exact same invariant once more before proceeding. '
  for (let i = 0; i < 8; i += 1) {
    clock += 200
    bus.emit('agent/assistant-stream', {
      agent: { session: subSession },
      frame: {
        type: 'chunk',
        attemptId: 'att-sub',
        index: idx++,
        chunk: { type: 'reasoning-delta', text: loopUnit },
      },
    })
  }
  const snapCrit = monitor.getSnapshot()
  assert.equal(snapCrit.alerts.length, 1)
  assert.equal(snapCrit.alerts[0].severity, 'critical')
  assert.notEqual(snapCrit.alerts[0].id, warnId)

  // Session disposed cleans up everything
  bus.emit('session/disposed', subSession)
  assert.equal(monitor.getSnapshot().alerts.length, 0)
  monitor.dispose()
})

await test('detects tool loop via session/event and clears on turn/end', async () => {
  const bus = makeFakeBus()
  const monitor = createWatchdogMonitor(bus)
  const session = { id: 'sess-tool', header: { title: '工具测试' } }

  bus.emit('session/event', session, { type: 'turn/start', data: { turn: 1 } })
  for (let i = 1; i <= 3; i += 1) {
    bus.emit('session/event', session, {
      type: 'tool/call',
      data: { callId: `c${i}`, name: 'grep_search', arguments: { query: 'foo', path: 'src' } },
    })
  }
  const snap = monitor.getSnapshot()
  assert.equal(snap.alerts.length, 1)
  assert.equal(snap.alerts[0].kind, 'tool-repeat')

  bus.emit('session/event', session, { type: 'turn/end', data: { turn: 1 } })
  assert.equal(monitor.getSnapshot().alerts.length, 0)
  monitor.dispose()
})

await test('authenticated HTTP/SSE routes enforce auth, push live snapshots, sync config, and dismiss', async () => {
  const bus = makeFakeBus()
  const routes = new Map()
  const cleanups = []
  let rejectCode = undefined

  const ctx = {
    on: bus.on,
    effect(fn) {
      const d = fn()
      if (typeof d === 'function') cleanups.push(d)
    },
    inject(_deps, fn) {
      fn({
        connection: { requestRejection: () => rejectCode },
        webServer: {
          register(spec) {
            routes.set(spec.path, spec.handler)
            return () => routes.delete(spec.path)
          },
        },
        effect(f) {
          const d = f()
          if (typeof d === 'function') cleanups.push(d)
        },
      })
    },
  }

  registerWatchdogRoutes(ctx, { heartbeatMs: 0 })
  assert.ok(routes.has('/powertoys/watchdog/state'))
  assert.ok(routes.has('/powertoys/watchdog/stream'))
  assert.ok(routes.has('/powertoys/watchdog/config'))
  assert.ok(routes.has('/powertoys/watchdog/dismiss'))

  // 1) Auth rejection
  rejectCode = 403
  {
    const { req, res } = makeFakeReqRes('GET')
    await routes.get('/powertoys/watchdog/state')(req, res)
    assert.equal(res.statusCode, 403)
  }
  rejectCode = undefined

  // 2) Method guard
  {
    const { req, res } = makeFakeReqRes('POST')
    await routes.get('/powertoys/watchdog/state')(req, res)
    assert.equal(res.statusCode, 405)
  }

  // 3) Connect SSE client and verify live snapshot push on alert
  const sse = makeFakeReqRes('GET')
  routes.get('/powertoys/watchdog/stream')(sse.req, sse.res)
  assert.equal(sse.res.headers['content-type'], 'text/event-stream; charset=utf-8')
  assert.equal(sse.res.chunks.length, 1) // initial snapshot

  const session = { id: 'sess-sse', header: { title: 'SSE 会话' } }
  bus.emit('session/event', session, { type: 'turn/start', data: { turn: 1 } })
  for (let i = 1; i <= 3; i += 1) {
    bus.emit('session/event', session, {
      type: 'tool/call',
      data: { callId: `s${i}`, name: 'read_file', arguments: { path: 'a.js' } },
    })
  }
  assert.ok(sse.res.chunks.length >= 2)
  assert.ok(sse.res.chunks[sse.res.chunks.length - 1].includes('tool-repeat'))

  // 4) POST /dismiss clears alert and pushes update
  {
    const { req, res, sendBody } = makeFakeReqRes('POST', { sessionId: 'sess-sse' })
    const p = routes.get('/powertoys/watchdog/dismiss')(req, res)
    sendBody()
    await p
    const body = JSON.parse(res.chunks.join(''))
    assert.equal(res.statusCode, 200)
    assert.equal(body.dismissed, true)
    assert.equal(body.alerts.length, 0)
  }

  // 5) POST /config updates sensitivity, budgetTokens, and v0.7.1 dimension switches
  {
    const { req, res, sendBody } = makeFakeReqRes('POST', {
      sensitivity: 'sensitive',
      budgetTokens: 8000,
      detectTextLoop: true,
      detectToolLoop: true,
      detectTurnChurn: true,
    })
    const p = routes.get('/powertoys/watchdog/config')(req, res)
    sendBody()
    await p
    const body = JSON.parse(res.chunks.join(''))
    assert.equal(res.statusCode, 200)
    assert.equal(body.config.sensitivity, 'sensitive')
    assert.equal(body.config.budgetTokens, 8000)
    assert.equal(body.config.detectTextLoop, true)
  }

  // 6) Assistant text-delta loop triggers text-periodic-repeat & records stats/history
  const textSession = { id: 'sess-text', header: { title: '正文复读测试' } }
  bus.emit('session/event', textSession, { type: 'turn/start', data: { turn: 1 } })
  bus.emit('agent/assistant-stream', {
    agent: { session: textSession },
    frame: { type: 'start', attemptId: 'att-txt-1', turn: 1, step: 0 },
  })
  const repeatedText = '请先确认环境变量已经正确写入当前终端会话并重新执行验证命令。'
  bus.emit('agent/assistant-stream', {
    agent: { session: textSession },
    frame: { type: 'chunk', attemptId: 'att-txt-1', chunk: { type: 'text-delta', text: repeatedText.repeat(6) } },
  })
  {
    const { req, res } = makeFakeReqRes('GET')
    await routes.get('/powertoys/watchdog/state')(req, res)
    const snap = JSON.parse(res.chunks.join(''))
    assert.equal(res.statusCode, 200)
    assert.equal(snap.alerts.length, 1)
    assert.equal(snap.alerts[0].category, 'text')
    assert.equal(snap.alerts[0].kind, 'text-periodic-repeat')
    assert.ok(snap.stats.trackedSessions >= 2)
    assert.ok(snap.stats.totalAlertsRaised >= 2)
    assert.ok(snap.recentHistory.length >= 2)
  }

  // 7) POST /dismiss with scope="turn" mutes the session for the rest of the turn,
  //    then next turn/start automatically unmutes it
  {
    const { req, res, sendBody } = makeFakeReqRes('POST', { sessionId: 'sess-text', scope: 'turn' })
    const p = routes.get('/powertoys/watchdog/dismiss')(req, res)
    sendBody()
    await p
    const body = JSON.parse(res.chunks.join(''))
    assert.equal(res.statusCode, 200)
    assert.equal(body.dismissed, true)
    assert.equal(body.scope, 'turn')
    assert.equal(body.alerts.length, 0)
    assert.equal(body.stats.mutedSessions, 1)
  }
  // Same turn: another tool error storm stays muted
  for (let i = 1; i <= 5; i += 1) {
    const tool = i % 2 === 0 ? 'edit_file' : 'run_command'
    bus.emit('session/event', textSession, {
      type: 'tool/call',
      data: { callId: `m${i}`, name: tool, arguments: { step: i } },
    })
    bus.emit('session/event', textSession, {
      type: 'tool/result',
      data: { callId: `m${i}`, isError: true, error: `err ${i}` },
    })
  }
  {
    const { req, res } = makeFakeReqRes('GET')
    await routes.get('/powertoys/watchdog/state')(req, res)
    const snap = JSON.parse(res.chunks.join(''))
    assert.equal(snap.alerts.length, 0)
  }

  // Next turn/start automatically unmutes and detects cross-tool error storm
  bus.emit('session/event', textSession, { type: 'turn/start', data: { turn: 2 } })
  for (let i = 1; i <= 4; i += 1) {
    const tool = i % 2 === 0 ? 'edit_file' : 'run_command'
    bus.emit('session/event', textSession, {
      type: 'tool/call',
      data: { callId: `u${i}`, name: tool, arguments: { step: i } },
    })
    bus.emit('session/event', textSession, {
      type: 'tool/result',
      data: { callId: `u${i}`, isError: true, error: `unmuted err ${i}` },
    })
  }
  {
    const { req, res } = makeFakeReqRes('GET')
    await routes.get('/powertoys/watchdog/state')(req, res)
    const snap = JSON.parse(res.chunks.join(''))
    assert.equal(snap.alerts.length, 1)
    assert.equal(snap.alerts[0].kind, 'tool-error-storm')
    assert.equal(snap.stats.mutedSessions, 0)
  }

  sse.req.emit('close')
  for (const fn of cleanups) fn()
})

console.log(`\n${passed} watchdog route test(s) passed.`)
