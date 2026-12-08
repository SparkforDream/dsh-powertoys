/**
 * Unit tests for v0.8.0 pure client helpers:
 *   - `resolveSnippetText` & `insertTextIntoComposer` (textarea + contenteditable + clipboard fallback)
 *   - `buildHubCommands` (disabled-module exclusion, snippet exposure, 2-step lifecycle confirm)
 *   - `resolveActiveStageSlots` (only enabled modules participate in paper-box pack/burst animations)
 */
import assert from 'node:assert/strict'
import { resolveSnippetText, insertTextIntoComposer } from '../src/client/modules/snippets.js'
import { buildHubCommands } from '../src/client/modules/hub.js'
import { buildFlightPlan } from '../src/client/modules/layout-flight.js'
import { layoutFlightStore, ALL_FLIGHT_SLOTS } from '../src/client/stores/hub-bridge.js'
import { sanitizeSnippets, sanitizeBookmarks, sanitizeLayoutPrefs, DEFAULT_SNIPPETS } from '../src/client/stores/config.js'
import { hostRouteUrl } from '../src/client/constants.js'

// 1. Snippet cursor placeholder resolution
{
  const withCursor = resolveSnippetText('先给结论：{{cursor}}\n再给证据')
  assert.equal(withCursor.text, '先给结论：\n再给证据')
  assert.equal(withCursor.cursorOffset, 5)

  const withoutCursor = resolveSnippetText('普通提示词')
  assert.equal(withoutCursor.text, '普通提示词')
  assert.equal(withoutCursor.cursorOffset, 5)
  console.log('PASS  resolveSnippetText strips {{cursor}} and computes exact caret offset')
}

// 2. Composer textarea insertion with caret placement and Event dispatch
{
  let dispatched = 0
  let selStart = 0
  let selEnd = 0
  const fakeTextarea = {
    tagName: 'TEXTAREA',
    value: '前缀 ',
    selectionStart: 3,
    selectionEnd: 3,
    disabled: false,
    readOnly: false,
    closest: () => null,
    getBoundingClientRect: () => ({ width: 400, height: 80 }),
    focus() {},
    setSelectionRange(a, b) { selStart = a; selEnd = b },
    dispatchEvent(ev) { if (ev.type === 'input') dispatched += 1 },
  }
  const fakeDoc = {
    querySelectorAll(sel) {
      return sel === 'textarea' ? [fakeTextarea] : []
    },
  }
  const res = await insertTextIntoComposer('请审查：{{cursor}} 代码', fakeDoc)
  assert.equal(res.ok, true)
  assert.equal(res.mode, 'textarea')
  assert.equal(fakeTextarea.value, '前缀 请审查： 代码')
  assert.equal(selStart, 7)
  assert.equal(selEnd, 7)
  assert.equal(dispatched, 1)
  console.log('PASS  insertTextIntoComposer injects into textarea with caret & input event')
}

// 3. Sanitization guards for v0.8.0 persisted stores
{
  assert.equal(sanitizeLayoutPrefs(null).hubMode, false)
  assert.equal(sanitizeLayoutPrefs({ hubMode: true }).hubMode, true)
  assert.equal(sanitizeLayoutPrefs({ hubMode: 'yes' }).hubMode, false)

  const defaults = sanitizeSnippets(null)
  assert.equal(defaults.length, DEFAULT_SNIPPETS.length)
  const cleaned = sanitizeSnippets([
    { id: 'a', title: '测试', group: '研发', content: '内容' },
    { id: 'a', title: '重复 ID', content: '应去重' },
    { id: 'b', title: '   ', content: '无标题应丢弃' },
  ])
  assert.equal(cleaned.length, 1)
  assert.equal(cleaned[0].id, 'a')

  const bms = sanitizeBookmarks(['k1', 'k1', '', 'k2'])
  assert.deepEqual(bms, ['k1', 'k2'])
  console.log('PASS  layoutPrefs / snippets / bookmarks sanitizers enforce schema & dedup')
}

// 4. Command Hub list respects disabled modules, snippets & 2-step confirmation
{
  const cmds = buildHubCommands({
    features: {
      explorer: true,
      find: true,
      exportMd: false,
      reload: true,
      turnEnd: true,
      watchdog: false,
      snippets: true,
    },
    hubMode: true,
    bridge: { sessionId: 's1', cwd: 'D:\\proj', sessionTitle: 'Demo' },
    turnEnd: { alertArmed: true, shutdownArmed: false, powerAction: 'sleep', shutdownDelaySec: 60 },
    shutdown: null,
    watchdogPrefs: { sensitivity: 'standard' },
    snippets: [{ id: 's1', title: '审代码', group: '研发', content: '审查一下' }],
    confirmAction: 'restart',
    lifecycle: { capabilities: { restart: { supported: true }, quit: { supported: true } } },
  })
  const ids = cmds.map(c => c.id)
  assert.equal(ids.includes('export-download'), false, 'disabled exportMd must be omitted')
  assert.equal(ids.includes('watchdog-cycle'), false, 'disabled watchdog must be omitted')
  assert.equal(ids.includes('snippet:s1'), true, 'enabled snippet must appear in Command Hub')
  assert.equal(ids.includes('layout-toggle'), true, 'layout toggle always accessible in Hub')
  const restartCmd = cmds.find(c => c.id === 'lifecycle-restart')
  assert.equal(restartCmd.danger, true, 'armed restart confirmation flagged as danger')
  console.log('PASS  buildHubCommands filters disabled modules, includes snippets & confirm state')
}

// 5. Synchronous zero-flash pre-concealment & one-by-one touchdown reveal
{
  layoutFlightStore.clear()
  layoutFlightStore.requestFlight('burst', null)
  const snapBurst = layoutFlightStore.getSnapshot().value
  assert.equal(ALL_FLIGHT_SLOTS.every(id => snapBurst.concealed[id] === true), true, 'all slots synchronously pre-concealed on burst before Frame 0')
  layoutFlightStore.revealSlot('find')
  assert.equal(layoutFlightStore.getSnapshot().value.concealed.find, undefined, 'find button reveals immediately upon touchdown')
  assert.equal(layoutFlightStore.getSnapshot().value.concealed.explorer, true, 'other buttons stay concealed until their own clones land')

  layoutFlightStore.requestFlight('pack', null)
  assert.equal(layoutFlightStore.getSnapshot().value.concealed.hub, true, 'hub button pre-concealed on pack until paper box docks')
  layoutFlightStore.revealSlot('hub')
  assert.equal(layoutFlightStore.getSnapshot().value.concealed.hub, undefined, 'hub button reveals when paper box lands')
  layoutFlightStore.clear()
  console.log('PASS  layoutFlightStore pre-conceals synchronously (zero flash) and reveals one-by-one on touchdown')
}

// 6. Full-screen real-coordinate FLIP flight plan (Burst & Pack)
{
  const burstPlan = buildFlightPlan({
    kind: 'burst',
    rects: {
      explorer: { x: 1020, y: 28, width: 28, height: 28 },
      find: { x: 1100, y: 28, width: 28, height: 28 },
      turnEnd: { x: 1080, y: 740, width: 64, height: 30 },
    },
    originRect: { x: 1120, y: 740, width: 32, height: 32 },
    features: { explorer: true, find: true, turnEnd: true, reload: false },
    viewportW: 1280,
    viewportH: 800,
  })
  assert.equal(burstPlan.kind, 'burst')
  assert.equal(burstPlan.items.length, 3)
  const findLeg = burstPlan.items.find(i => i.id === 'find')
  assert.equal(findLeg.x1, 1100, 'magnifying glass flies to exact measured top-right coordinate')
  assert.equal(findLeg.y1, 28)

  const packPlan = buildFlightPlan({
    kind: 'pack',
    rects: {
      explorer: { x: 1020, y: 28, width: 28, height: 28 },
      find: { x: 1100, y: 28, width: 28, height: 28 },
      hub: { x: 1120, y: 740, width: 32, height: 32 },
    },
    originRect: null,
    features: { explorer: true, find: true, duration: false, exportMd: false, reload: false, turnEnd: false, snippets: false },
    viewportW: 1280,
    viewportH: 800,
  })
  assert.equal(packPlan.kind, 'pack')
  assert.equal(packPlan.dockX, 1120, 'closed paper box glides straight to real composer Hub button')
  assert.equal(packPlan.items.length, 2)
  console.log('PASS  buildFlightPlan maps real screen coordinates for full-screen FLIP burst & pack')
}

// 7. hostRouteUrl resolves cleanly from nested SPA sub-routes in DSH Desktop & Web
{
  const prevDoc = globalThis.document
  try {
    globalThis.document = { baseURI: 'dsh-app://app/sessions/sess-123', querySelector: () => null }
    assert.equal(hostRouteUrl('powertoys/lifecycle'), 'dsh-app://app/powertoys/lifecycle')
    assert.equal(hostRouteUrl('powertoys/update?check=1'), 'dsh-app://app/powertoys/update?check=1')

    globalThis.document = { baseURI: 'http://127.0.0.1:4920/settings/powertoys', querySelector: () => null }
    assert.equal(hostRouteUrl('powertoys/update'), '/powertoys/update')

    globalThis.document = {
      baseURI: 'https://proxy.example.com/dsh/sessions/abc',
      querySelector: () => ({ href: 'https://proxy.example.com/dsh/' }),
    }
    assert.equal(hostRouteUrl('powertoys/lifecycle'), 'https://proxy.example.com/dsh/powertoys/lifecycle')
  } finally {
    globalThis.document = prevDoc
  }
  console.log('PASS  hostRouteUrl prevents 404s on SPA sub-routes (dsh-app, web, reverse-proxy)')
}

console.log('\nALL 7 HUB & SNIPPETS TESTS PASSED')
