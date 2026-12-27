// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Unit & route verification for v0.9.0 features:
 *   1. Export enhancements: HTML / JSON formats + turn-range slicing (`from`/`to`/`last`).
 *   2. Windows taskbar overlay badge route (`/powertoys/badge`) + color/size normalization.
 *   3. Internal notification event bus (`notifyBus`).
 *   4. Native workspace sidebar search highlight bridge (`extractWorkspaceSearchQuery`).
 *   5. Versioned config export/import + built-in presets (`exportAllConfig`, `importAllConfig`, `applyConfigPreset`).
 *
 * Usage: node test/v090-features.mjs
 */
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import {
  buildExportFilename,
  registerExportMdRoute,
  renderSessionExport,
  renderSessionHtml,
  renderSessionJson,
  sliceBlocksByTurnRange,
} from '../lib/host/export-md.js'
import {
  applyTaskbarBadge,
  detectTaskbarBadgeCapability,
  ensureBadgeHelperExe,
  normalizeBadgeColor,
  normalizeBadgeSizePx,
  registerTaskbarBadgeRoute,
} from '../lib/host/taskbar-badge.js'
import { decompressAllZstdFrames, pickSessionLogFile, resolveDiskSessionsDir } from '../lib/host/zstd-sessions.js'
import { notifyBus } from '../src/client/stores/notify-bus.js'
import { evaluateReminderTransition, shouldKeepBadgeLit } from '../src/client/modules/reminders.js'
import { extractWorkspaceSearchQuery } from '../src/client/modules/find.js'

// Provide minimal browser storage globals before importing config store.
const memStorage = new Map()
globalThis.window = globalThis.window ?? {
  localStorage: {
    getItem: k => (memStorage.has(k) ? memStorage.get(k) : null),
    setItem: (k, v) => memStorage.set(k, String(v)),
    removeItem: k => memStorage.delete(k),
  },
}

const {
  applyConfigPreset,
  bookmarksStore,
  exportAllConfig,
  exportPrefsStore,
  featureStore,
  findPrefsStore,
  importAllConfig,
  layoutPrefsStore,
  remindersPrefsStore,
  resetAllConfig,
  snippetsStore,
  watchdogPrefsStore,
} = await import('../src/client/stores/config.js')

function makeEvents() {
  return [
    { type: 'user/message', timestamp: 1000, data: { content: '第一轮提问：测试 <script>xss</script>' } },
    { type: 'assistant/message', timestamp: 2000, data: { content: [{ type: 'thinking', text: '先思考一下' }, { type: 'text', text: '第一轮回答 `code`' }] } },
    { type: 'user/message', timestamp: 3000, data: { content: '第二轮提问' } },
    { type: 'assistant/message', timestamp: 4000, data: { content: '第二轮回答 **加粗**' } },
    { type: 'user/message', timestamp: 5000, data: { content: '第三轮提问' } },
    { type: 'assistant/message', timestamp: 6000, data: { content: '第三轮回答' } },
  ]
}

/* ---------------- 1. Export HTML / JSON & turn-range slicing ---------------- */

{
  const blocks = [
    { role: 'user', text: 'q1' },
    { role: 'assistant', text: 'a1' },
    { role: 'user', text: 'q2' },
    { role: 'assistant', text: 'a2' },
    { role: 'user', text: 'q3' },
    { role: 'assistant', text: 'a3' },
  ]
  const last2 = sliceBlocksByTurnRange(blocks, { lastTurns: 2 })
  assert.equal(last2.range.totalTurns, 3)
  assert.equal(last2.range.exportedTurns, 2)
  assert.equal(last2.range.fromTurn, 2)
  assert.equal(last2.range.toTurn, 3)
  assert.equal(last2.range.sliced, true)
  assert.deepEqual(last2.blocks.map(b => b.text), ['q2', 'a2', 'q3', 'a3'])

  const swapped = sliceBlocksByTurnRange(blocks, { fromTurn: 3, toTurn: 1 })
  assert.equal(swapped.range.fromTurn, 1)
  assert.equal(swapped.range.toTurn, 3)
  assert.equal(swapped.range.sliced, false)
  console.log('PASS  sliceBlocksByTurnRange handles lastTurns, custom range, and reversed bounds')
}

{
  const htmlRes = renderSessionHtml(makeEvents(), {
    title: '架构评审',
    includeThinking: true,
    fromTurn: 1,
    toTurn: 2,
    now: Date.UTC(2026, 11, 8, 1, 30),
  })
  assert.ok(htmlRes.filename.endsWith('.html'))
  assert.ok(htmlRes.filename.includes('turns-1-2'))
  assert.ok(htmlRes.html.startsWith('<!doctype html>'))
  assert.ok(htmlRes.html.includes('&lt;script&gt;xss&lt;/script&gt;'), 'must escape raw HTML')
  assert.ok(!htmlRes.html.includes('<script>xss</script>'))
  assert.ok(htmlRes.html.includes('第一轮回答'))
  assert.ok(htmlRes.html.includes('第二轮回答'))
  assert.ok(!htmlRes.html.includes('第三轮回答'))
  assert.equal(htmlRes.range.exportedTurns, 2)
  console.log('PASS  renderSessionHtml escapes XSS, slices turns, and emits printable HTML')
}

{
  const jsonRes = renderSessionJson(makeEvents(), {
    title: '架构评审',
    lastTurns: 1,
    now: Date.UTC(2026, 11, 8, 1, 30),
  })
  assert.ok(jsonRes.filename.endsWith('.json'))
  assert.ok(jsonRes.filename.includes('turns-3-3'))
  const parsed = JSON.parse(jsonRes.json)
  assert.equal(parsed.schemaVersion, 1)
  assert.equal(parsed.exporter, 'dsh-powertoys')
  assert.equal(parsed.range.totalTurns, 3)
  assert.equal(parsed.range.exportedTurns, 1)
  assert.equal(parsed.turns.length, 1)
  assert.equal(parsed.turns[0].turn, 3)
  console.log('PASS  renderSessionJson emits schemaVersion 1 with sliced turns')
}

{
  const unified = renderSessionExport(makeEvents(), { exportFormat: 'html', lastTurns: 2 })
  assert.equal(unified.exportFormat, 'html')
  assert.equal(unified.mimeType, 'text/html; charset=utf-8')
  assert.ok(buildExportFilename('test', Date.now(), 'json', 'turns-1-2').endsWith('.json'))

  // Route test for exportFormat=html & format=raw
  let route = null
  const fakeCtx = {
    inject(_deps, fn) {
      fn({
        connection: { requestRejection: () => undefined },
        webServer: {
          register(entry) {
            route = entry
            return () => {}
          },
        },
        sessions: {
          get: id => (id === 's1' ? { title: '多格式测试', events: makeEvents() } : null),
        },
      })
    },
    effect(fn) { fn() },
  }
  registerExportMdRoute({
    inject(deps, fn) {
      fakeCtx.inject(deps, scope => fn({ ...scope, effect: cb => cb() }))
    },
  })

  const callRoute = async url => {
    let statusCode = 0
    const headers = {}
    let body = ''
    await route.handler(
      { method: 'GET', url },
      {
        set statusCode(v) { statusCode = v },
        get statusCode() { return statusCode },
        setHeader: (k, v) => { headers[k.toLowerCase()] = v },
        end: chunk => { body = String(chunk ?? '') },
      },
    )
    return { statusCode, headers, body }
  }

  const rawHtml = await callRoute('/powertoys/export-md?sessionId=s1&exportFormat=html&format=raw&last=1')
  assert.equal(rawHtml.statusCode, 200)
  assert.equal(rawHtml.headers['content-type'], 'text/html; charset=utf-8')
  assert.ok(rawHtml.body.includes('第三轮回答'))
  assert.ok(!rawHtml.body.includes('第一轮回答'))

  const envJson = await callRoute('/powertoys/export-md?sessionId=s1&exportFormat=json&from=2&to=2')
  assert.equal(envJson.statusCode, 200)
  const envParsed = JSON.parse(envJson.body)
  assert.equal(envParsed.ok, true)
  assert.equal(envParsed.exportFormat, 'json')
  assert.equal(envParsed.range.exportedTurns, 1)
  console.log('PASS  /powertoys/export-md route serves HTML/JSON envelopes and raw downloads with turn slicing')
}

/* ---------------- 2. Taskbar badge host route ---------------- */

{
  assert.equal(normalizeBadgeColor('#EF4444'), '#ef4444')
  assert.equal(normalizeBadgeColor('not-a-color'), '#22c55e')
  assert.equal(normalizeBadgeSizePx('sm'), 14)
  assert.equal(normalizeBadgeSizePx('md'), 20)
  assert.equal(normalizeBadgeSizePx('lg'), 26)
  assert.equal(normalizeBadgeSizePx(99), 30)
  assert.equal(normalizeBadgeSizePx(2), 10)

  const capDesktop = detectTaskbarBadgeCapability({
    platform: 'win32',
    execPath: 'D:\\deepseek harness\\DeepSeek Harness.exe',
    argv: [],
    existsSync: () => true,
  })
  assert.equal(capDesktop.supported, true)
  assert.equal(capDesktop.mode, 'desktop')

  const capWeb = detectTaskbarBadgeCapability({
    platform: 'linux',
    execPath: '/usr/bin/node',
    argv: [],
    existsSync: () => false,
  })
  assert.equal(capWeb.supported, false)
  assert.equal(capWeb.mode, 'web')

  const spawnCalls = []
  const fakeSpawn = (cmd, args, opts) => {
    spawnCalls.push({ cmd, args, opts })
    const child = new EventEmitter()
    child.stderr = new EventEmitter()
    child.kill = () => {}
    queueMicrotask(() => child.emit('close', 0))
    return child
  }

  let exeCreated = false
  const ensured = await ensureBadgeHelperExe({
    capability: capDesktop,
    existsSync: () => exeCreated,
    writeFileSync: () => { exeCreated = true },
    spawn: fakeSpawn,
    tempDir: 'C:\\Temp',
  })
  assert.equal(ensured.ok, true)
  assert.ok(ensured.exePath.endsWith('.exe'))
  assert.equal(spawnCalls.length, 1)
  assert.equal(spawnCalls[0].opts.windowsHide, true)
  assert.ok(spawnCalls[0].args.includes('/target:winexe'))

  const applied = await applyTaskbarBadge(
    { action: 'set', color: '#ef4444', size: 'lg', description: '完成提醒' },
    {
      capability: capDesktop,
      existsSync: () => true,
      spawn: fakeSpawn,
      ppid: 43210,
      env: {},
    },
  )
  assert.equal(applied.ok, true)
  assert.equal(applied.sizePx, 26)
  assert.equal(spawnCalls[1].args[0], '43210')
  assert.equal(spawnCalls[1].args[1], 'set')
  assert.equal(spawnCalls[1].args[2], '#ef4444')
  assert.equal(spawnCalls[1].args[3], '26')

  // HTTP route contract test
  let badgeRoute = null
  let rejectNext = undefined
  registerTaskbarBadgeRoute({
    inject(_deps, fn) {
      fn({
        connection: { requestRejection: () => rejectNext },
        webServer: {
          register(entry) {
            badgeRoute = entry
            return () => {}
          },
        },
        effect(cb) { cb() },
      })
    },
  }, {
    capability: capDesktop,
    env: { DSH_POWERTOYS_NO_BADGE: '1' },
  })

  const callBadge = async (method, payload) => {
    const req = new EventEmitter()
    req.method = method
    let statusCode = 0
    let body = ''
    const p = badgeRoute.handler(req, {
      set statusCode(v) { statusCode = v },
      get statusCode() { return statusCode },
      setHeader() {},
      end: chunk => { body = String(chunk ?? '') },
    })
    if (payload !== undefined) {
      req.emit('data', Buffer.from(JSON.stringify(payload)))
    }
    req.emit('end')
    await p
    return { statusCode, data: JSON.parse(body) }
  }

  const setRes = await callBadge('POST', { action: 'set', color: '#3b82f6', size: 'sm' })
  assert.equal(setRes.statusCode, 200)
  assert.equal(setRes.data.ok, true)
  assert.equal(setRes.data.dryRun, true)

  const getRes = await callBadge('GET')
  assert.equal(getRes.statusCode, 200)
  assert.equal(getRes.data.active, true)
  assert.equal(getRes.data.color, '#3b82f6')
  assert.equal(getRes.data.sizePx, 14)

  const clrRes = await callBadge('POST', { action: 'clear' })
  assert.equal(clrRes.statusCode, 200)
  assert.equal((await callBadge('GET')).data.active, false)

  const focusRes = await callBadge('POST', { action: 'focus' })
  assert.equal(focusRes.statusCode, 200)
  assert.equal(focusRes.data.action, 'focus')

  const badRes = await callBadge('POST', { action: 'boom' })
  assert.equal(badRes.statusCode, 400)

  rejectNext = 403
  const forbidden = await callBadge('GET')
  assert.equal(forbidden.statusCode, 403)
  rejectNext = undefined
  console.log('PASS  /powertoys/badge compiles winexe hidden helper, sets/clears overlay, enforces auth')
}

/* ---------------- 3. Notification event bus ---------------- */

{
  notifyBus.clear()
  const received = []
  const unsub1 = notifyBus.subscribe(ev => received.push(ev.type))
  const unsub2 = notifyBus.subscribe(() => { throw new Error('broken listener') })
  const emitted = notifyBus.emit({
    type: 'turn-completed',
    sessionId: 'sess-1',
    sessionTitle: '测试会话',
    summary: '已完成',
    level: 'ok',
  })
  assert.equal(emitted.type, 'turn-completed')
  assert.deepEqual(received, ['turn-completed'])
  assert.equal(notifyBus.getRecent(5).length, 1)
  unsub1()
  unsub2()
  console.log('PASS  notifyBus publishes typed events and isolates subscriber exceptions')

  // Verify running: true -> false triggers alert when DSH window is blurred even without completionUnread
  const blurredFinish = evaluateReminderTransition({
    prevRunning: new Set(['s-active']),
    nowRunning: new Set(),
    prevUnread: new Set(),
    nowUnread: new Set(),
    prevPending: new Set(),
    nowPending: new Set(),
    windowFocused: false,
  })
  assert.deepEqual(blurredFinish.finishedIds, ['s-active'])
  assert.deepEqual(blurredFinish.finishedBackground, ['s-active'])
  assert.equal(blurredFinish.hasBackgroundAlert, true)

  // Focused window on active session still reports finishedIds without lighting badge
  const focusedFinish = evaluateReminderTransition({
    prevRunning: new Set(['s-active']),
    nowRunning: new Set(),
    prevUnread: new Set(),
    nowUnread: new Set(),
    prevPending: new Set(),
    nowPending: new Set(),
    windowFocused: true,
  })
  assert.deepEqual(focusedFinish.finishedIds, ['s-active'])
  assert.deepEqual(focusedFinish.finishedBackground, [])
  assert.equal(focusedFinish.hasBackgroundAlert, false)

  // Parallel non-active session finishes while DSH IS focused -> native unread dot keeps taskbar badge lit until all unread dots clear!
  const parallelFinish = evaluateReminderTransition({
    prevRunning: new Set(['s-bg']),
    nowRunning: new Set(),
    prevUnread: new Set(),
    nowUnread: new Set(['s-bg']),
    prevPending: new Set(),
    nowPending: new Set(),
    windowFocused: true,
  })
  assert.deepEqual(parallelFinish.finishedBackground, ['s-bg'])
  assert.equal(parallelFinish.hasBackgroundAlert, true)
  assert.equal(shouldKeepBadgeLit({ nowUnread: new Set(['s-bg']), nowPending: new Set(), blurredDone: new Set() }), true)
  assert.equal(shouldKeepBadgeLit({ nowUnread: new Set(), nowPending: new Set(), blurredDone: new Set() }), false)
  console.log('PASS  taskbar badge stays lit for parallel unread sessions even in foreground until all native unread dots clear')
}

/* ---------------- 4. Workspace search highlight bridge ---------------- */

{
  const makeNode = ({ tag = 'DIV', role = '', cls = '', value = '', parent = null, children = [] }) => {
    const node = {
      tagName: tag,
      value,
      parentElement: parent,
      children,
      matches(sel) {
        return sel.split(',').some(part => {
          const s = part.trim()
          if (s === '[role="treeitem"]') return role === 'treeitem'
          if (s === '[role="tree"]') return role === 'tree'
          if (s === 'button') return tag === 'BUTTON'
          if (s.startsWith('.')) return cls.split(/\s+/).includes(s.slice(1))
          if (s.startsWith('input')) return tag === 'INPUT'
          return false
        })
      },
      closest(sel) {
        let cur = node
        while (cur) {
          if (cur.matches(sel)) return cur
          cur = cur.parentElement
        }
        return null
      },
      querySelector(sel) {
        for (const c of node.children) {
          if (c.matches(sel)) return c
          const sub = c.querySelector(sel)
          if (sub) return sub
        }
        return null
      },
      querySelectorAll(sel) {
        const out = []
        for (const c of node.children) {
          if (c.matches(sel)) out.push(c)
          out.push(...c.querySelectorAll(sel))
        }
        return out
      },
    }
    return node
  }

  const sidebar = makeNode({ tag: 'ASIDE' })
  const searchInput = makeNode({ tag: 'INPUT', value: '  WMI 进程树  ', parent: sidebar })
  const tree = makeNode({ role: 'tree', parent: sidebar })
  const row = makeNode({ role: 'treeitem', parent: tree })
  const titleSpan = makeNode({ tag: 'SPAN', parent: row })
  const unarchiveBtn = makeNode({ tag: 'BUTTON', parent: row })
  sidebar.children = [searchInput, tree]
  tree.children = [row]
  row.children = [titleSpan, unarchiveBtn]

  assert.equal(extractWorkspaceSearchQuery(titleSpan, { body: {} }), 'WMI 进程树')
  assert.equal(extractWorkspaceSearchQuery(unarchiveBtn, { body: {} }), '')
  console.log('PASS  extractWorkspaceSearchQuery reads sidebar search query and ignores inner buttons')
}

/* ---------------- 5. Versioned config export/import & presets ---------------- */

{
  resetAllConfig()
  featureStore.setEnabled('explorer', false)
  exportPrefsStore.set({ format: 'html', rangeMode: 'last', lastTurns: 3 })
  findPrefsStore.set({ workspaceSync: false })
  remindersPrefsStore.set({ systemNotifyEnabled: true, badgeColor: '#ec4899', badgeSize: 'lg' })
  layoutPrefsStore.set({ hubMode: true })
  bookmarksStore.toggle('bm-key-1')
  snippetsStore.add({ title: '测试片段', group: '测试', content: '你好 {{cursor}}' })

  const exported = exportAllConfig(Date.UTC(2026, 11, 8, 2, 0))
  assert.equal(exported.plugin, 'dsh-powertoys')
  assert.equal(exported.schemaVersion, 2)

  resetAllConfig()
  assert.equal(featureStore.getSnapshot().value.explorer, true)
  assert.equal(exportPrefsStore.getSnapshot().value.format, 'md')
  assert.equal(remindersPrefsStore.getSnapshot().value.badgeColor, '#22c55e')

  const imp = importAllConfig(JSON.stringify(exported))
  assert.equal(imp.ok, true)
  assert.equal(featureStore.getSnapshot().value.explorer, false)
  assert.equal(exportPrefsStore.getSnapshot().value.format, 'html')
  assert.equal(exportPrefsStore.getSnapshot().value.lastTurns, 3)
  assert.equal(findPrefsStore.getSnapshot().value.workspaceSync, false)
  assert.equal(remindersPrefsStore.getSnapshot().value.badgeColor, '#ec4899')
  assert.equal(remindersPrefsStore.getSnapshot().value.badgeSize, 'lg')
  assert.equal(layoutPrefsStore.getSnapshot().value.hubMode, true)
  assert.equal(bookmarksStore.has('bm-key-1'), true)

  // Validation guards
  assert.equal(importAllConfig('{broken').ok, false)
  assert.equal(importAllConfig({ plugin: 'other-plugin', schemaVersion: 1, data: {} }).ok, false)
  assert.equal(importAllConfig({ plugin: 'dsh-powertoys', schemaVersion: 99, data: {} }).ok, false)

  // Presets
  assert.equal(applyConfigPreset('focus-hub'), true)
  assert.equal(layoutPrefsStore.getSnapshot().value.hubMode, true)
  assert.equal(applyConfigPreset('unattended'), true)
  assert.equal(watchdogPrefsStore.getSnapshot().value.sensitivity, 'sensitive')
  assert.equal(remindersPrefsStore.getSnapshot().value.systemNotifyEnabled, true)
  assert.equal(remindersPrefsStore.getSnapshot().value.badgeColor, '#ef4444')
  assert.equal(remindersPrefsStore.getSnapshot().value.badgeSize, 'lg')
  assert.equal(applyConfigPreset('standard'), true)
  assert.equal(layoutPrefsStore.getSnapshot().value.hubMode, false)
  assert.equal(remindersPrefsStore.getSnapshot().value.badgeColor, '#22c55e')
  assert.equal(applyConfigPreset('nonexistent'), false)
  resetAllConfig()
  console.log('PASS  versioned config export/import round-trip, validation guards, and 3 presets')
}

/* ---------------- 6. Multi-frame Zstd & session log picker ---------------- */

{
  const tmpSessions = mkdtempSync(join(tmpdir(), 'dsh-pt-zstd-'))
  try {
    const frame1 = zstdCompressSync(Buffer.from(`${JSON.stringify({ type: 'session', version: 4, id: 's-1' })}\n`, 'utf8'))
    const frame2 = zstdCompressSync(Buffer.from(`${JSON.stringify({ type: 'user/message', seq: 1, data: { content: '多帧解压验证' } })}\n`, 'utf8'))
    const decoded = decompressAllZstdFrames(Buffer.concat([frame1, frame2]))
    assert.ok(decoded.includes('s-1') && decoded.includes('多帧解压验证'))

    const picked = pickSessionLogFile(
      ['_concat.jsonl', 'session.v3.jsonl.zstd', 'session.v5.jsonl.zstd'],
      tmpSessions,
      p => ({ mtimeMs: p.endsWith('v5.jsonl.zstd') ? 2000 : 1000 }),
    )
    assert.equal(picked, 'session.v5.jsonl.zstd')
    assert.equal(resolveDiskSessionsDir({ sessionsDir: tmpSessions }), tmpSessions)
  } finally {
    rmSync(tmpSessions, { recursive: true, force: true })
  }
  console.log('PASS  zstd-sessions decompresses multi-frame .zstd logs and picks newest session file dynamically')
}

console.log('\nALL V0.9.0 FEATURE CHECKS PASSED (6)')
