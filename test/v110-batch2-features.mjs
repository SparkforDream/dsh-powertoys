// SPDX-License-Identifier: AGPL-3.0-only
/**
 * v1.1.0 batch 2 test suite:
 *   Batch 1 review micro-fixes
 *     1. Multi-query dismissal (`createWorkspaceSearchDismissTracker`) +
 *        sidebar/FindBar dual dismiss on `FIND_DISMISS_EVENT`.
 *     2. Send-button click purges the persisted draft so it cannot resurrect.
 *   Task 1 — Win11 four-state taskbar progress bar
 *     3. `normalizeProgressState` / `normalizeProgressValue`,
 *        `resolveTaskbarVisualState` priority matrix, `/powertoys/badge`
 *        extended fields + auth + argv passthrough.
 *   Task 2 — Context-rot health + Obsidian handoff export
 *     4. `evaluateContextHealth` three dimensions & suggestion.
 *     5. `renderObsidianHandoffMarkdown` frontmatter + Q&A TOC.
 *     6. `sanitizeObsidianFilename` traversal defense, `resolveUniqueObsidianPath`
 *        collision suffixes, `/powertoys/export-obsidian` real temp-dir write,
 *        duplicate `-2` naming, and auth 401/403.
 *   Task 3 — Semantic earcon matrix
 *     7. `buildSemanticEarconPlan` note structure for three event kinds,
 *        low-pass filter parameters, deterministic ±1.5% micro drift bounds,
 *        `reducedMotion` zero drift + 0.85 ear-protection scaling.
 *
 * Usage: node test/v110-batch2-features.mjs
 */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { EventEmitter } from 'node:events'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')

let passed = 0
function ok(name) {
  passed += 1
  console.log(`PASS  ${name}`)
}

/* ==================================================================== */
/* shared browser-like stubs (pure modules import transiently)          */
/* ==================================================================== */
const storageMap = new Map()
const windowListeners = new Map()
const documentListeners = new Map()
const addListener = (map, type, fn) => {
  if (!map.has(type)) map.set(type, new Set())
  map.get(type).add(fn)
}
const removeListener = (map, type, fn) => { map.get(type)?.delete(fn) }
const dispatchTo = (map, event) => {
  for (const fn of [...(map.get(event.type) ?? [])]) fn(event)
}

const windowStub = {
  localStorage: {
    getItem: key => (storageMap.has(key) ? storageMap.get(key) : null),
    setItem: (key, value) => storageMap.set(key, String(value)),
    removeItem: key => storageMap.delete(key),
  },
  addEventListener: (type, fn) => addListener(windowListeners, type, fn),
  removeEventListener: (type, fn) => removeListener(windowListeners, type, fn),
  dispatchEvent: event => { dispatchTo(windowListeners, event); return true },
  matchMedia: () => ({ matches: false }),
}
globalThis.window = windowStub
globalThis.document = {
  body: {},
  addEventListener: (type, fn) => addListener(documentListeners, type, fn),
  removeEventListener: (type, fn) => removeListener(documentListeners, type, fn),
  querySelector: () => null,
  querySelectorAll: () => [],
}
globalThis.CustomEvent = class CustomEvent {
  constructor(type, init) {
    this.type = type
    this.detail = init?.detail
  }
}

import {
  FIND_DISMISS_EVENT,
  CONFIG_SCHEMA_VERSION,
} from '../src/client/constants.js'
import {
  exportAllConfig,
  importAllConfig,
  resetAllConfig,
  remindersPrefsStore,
  watchdogPrefsStore,
  exportPrefsStore,
  notifyStore,
  DEFAULT_NOTIFY,
  sanitizeNotify,
  sanitizeRemindersPrefs,
  sanitizeWatchdogPrefs,
  sanitizeExportPrefs,
} from '../src/client/stores/config.js'
import {
  createWorkspaceSearchDismissTracker,
  scope_onWorkspaceSearchSync,
} from '../src/client/modules/find.js'
import {
  draftKeyFor,
  saveSessionDraft,
  loadSessionDraft,
} from '../src/client/modules/composer-assist.js'
import { resolveTaskbarVisualState } from '../src/client/modules/reminders.js'
import { buildSemanticEarconPlan } from '../src/client/audio.js'
import {
  normalizeProgressState,
  normalizeProgressValue,
  applyTaskbarBadge,
  registerTaskbarBadgeRoute,
} from '../lib/host/taskbar-badge.js'
import {
  evaluateContextHealth,
  createWatchdogMonitor,
} from '../lib/host/watchdog.js'
import { DEFAULT_WATCHDOG_CONFIG } from '../lib/host/watchdog-detector.js'
import { registerWatchdogRoutes } from '../lib/host/watchdog.js'
import {
  renderObsidianHandoffMarkdown,
  sanitizeObsidianFilename,
  resolveUniqueObsidianPath,
  registerObsidianExportRoute,
} from '../lib/host/export-md.js'

/* ==================================================================== */
/* helper: fake DOM node (same shape as v1.1.0 batch 1 suite)           */
/* ==================================================================== */
function makeNode({ tag = 'DIV', role = '', value = '', parent = null, children = [], attrs = {} }) {
  const node = {
    tagName: tag,
    value,
    parentElement: parent,
    children,
    hidden: false,
    style: {},
    matches(sel) {
      return sel.split(',').some(part => {
        const s = part.trim()
        if (s === '[role="treeitem"]') return role === 'treeitem'
        if (s === '[role="tree"]') return role === 'tree'
        if (s === 'button') return tag === 'BUTTON'
        if (s.startsWith('input')) return tag === 'INPUT'
        return false
      })
    },
    getAttribute(key) {
      if (key in attrs) return attrs[key]
      if (key === 'type' && tag === 'INPUT') return attrs.type ?? 'text'
      return null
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

/* ==================================================================== */
/* 1. Batch 1 micro-fix: multi-query dismiss tracker                     */
/* ==================================================================== */

{
  const tracker = createWorkspaceSearchDismissTracker()
  tracker.dismiss('foo')
  tracker.dismiss('bar')
  assert.equal(tracker.isDismissed('foo'), true, 'earlier dismissed query stays suppressed')
  assert.equal(tracker.isDismissed('bar'), true, 'latest dismissed query stays suppressed')
  assert.equal(tracker.getDismissedQuery(), 'bar', 'getDismissedQuery returns most recent for compatibility')
  assert.equal(tracker.isDismissed('baz'), false)

  // Programmatic echo of ANY dismissed query does not clear suppression
  assert.equal(tracker.notifyInput('foo'), false)
  assert.equal(tracker.isDismissed('bar'), true)
  // Real edit clears every dismissed query
  assert.equal(tracker.notifyInput('new-query'), true)
  assert.equal(tracker.isDismissed('foo'), false)
  assert.equal(tracker.isDismissed('bar'), false)
  // Clearing also resets
  tracker.dismiss('x')
  assert.equal(tracker.notifyInput(''), true)
  assert.equal(tracker.isDismissed('x'), false)
  assert.equal(tracker.getDismissedQuery(), null)
  ok('#0-1 createWorkspaceSearchDismissTracker tracks multiple queries with Set + latest compatibility')
}

/* ==================================================================== */
/* 2. Batch 1 micro-fix: sidebar foo + FindBar bar close blocks foo      */
/* ==================================================================== */

{
  resetAllConfig()
  const sidebar = makeNode({ tag: 'ASIDE' })
  const searchInput = makeNode({
    tag: 'INPUT', value: 'foo', parent: sidebar,
    attrs: { type: 'search', placeholder: '搜索会话' },
  })
  const tree = makeNode({ role: 'tree', parent: sidebar })
  const row = makeNode({ role: 'treeitem', parent: tree })
  const titleSpan = makeNode({ tag: 'SPAN', parent: row })
  sidebar.children = [searchInput, tree]
  tree.children = [row]
  row.children = [titleSpan]

  const chatCol = { textContent: 'foo content is here', querySelectorAll: () => [] }
  const prevQS = globalThis.document.querySelector
  const prevQSA = globalThis.document.querySelectorAll
  globalThis.document.querySelector = () => chatCol
  globalThis.document.querySelectorAll = sel => (
    sel === 'input[type="search"], input[type="text"], input:not([type])' ? [searchInput] : []
  )

  const openedSeeds = []
  const recordOpen = event => openedSeeds.push(event.detail?.seed ?? '')
  windowStub.addEventListener('dsh-powertoys:find-open', recordOpen)

  let cleanup = null
  scope_onWorkspaceSearchSync({ effect(fn) { cleanup = fn() } })

  // First click opens FindBar seeded with the sidebar query "foo".
  dispatchTo(documentListeners, { type: 'click', target: titleSpan })
  await new Promise(r => setTimeout(r, 420))
  assert.equal(openedSeeds.length, 1)
  assert.equal(openedSeeds[0], 'foo')

  // User edits FindBar to "bar", then closes it -> dismiss event carries "bar"
  // while the sidebar input still holds "foo".
  windowStub.dispatchEvent(new globalThis.CustomEvent(FIND_DISMISS_EVENT, { detail: { query: 'bar' } }))

  // Switching sessions / clicking the same sidebar result with "foo" must NOT reopen.
  dispatchTo(documentListeners, { type: 'click', target: titleSpan })
  await new Promise(r => setTimeout(r, 420))
  assert.equal(openedSeeds.length, 1, 'sidebar query foo must remain suppressed after FindBar closed with bar')

  cleanup()
  windowStub.removeEventListener('dsh-powertoys:find-open', recordOpen)
  globalThis.document.querySelector = prevQS
  globalThis.document.querySelectorAll = prevQSA
  ok('#0-1 sidebar foo + FindBar edited to bar then closed still suppresses foo')
}

/* ==================================================================== */
/* 3. Batch 1 micro-fix: send-button click purges persisted draft        */
/* ==================================================================== */

{
  // Exercise the real bundle hook through a small DOM harness: type, wait for
  // debounce save, click the send button (composer clears), assert the draft
  // is purged and a later session round-trip cannot resurrect it.
  const source = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
  const mini = createMiniReactForBundle()
  const storage = new Map()
  const winListeners = new Map()
  const docListeners = new Map()
  const timers = new Map()
  let nextTimer = 1
  const setIntervalStub = (fn, ms) => { const id = nextTimer++; timers.set(id, { fn, ms, kind: 'interval' }); return id }
  const setTimeoutStub = (fn, ms) => { const id = nextTimer++; timers.set(id, { fn, ms, kind: 'timeout' }); return id }
  const clearTimerStub = id => { timers.delete(id) }
  const audioLog = []
  class FakeParam {
    constructor() { this.value = 0 }
    setValueAtTime(v) { this.value = v; return this }
    exponentialRampToValueAtTime(v) { this.value = v; return this }
    linearRampToValueAtTime(v) { this.value = v; return this }
  }
  class FakeGain { constructor() { this.gain = new FakeParam() } connect(n) { return n } }
  class FakeOsc {
    constructor() { this.type = 'sine'; this.frequency = new FakeParam() }
    connect(n) { return n }
    start(at) { audioLog.push({ type: this.type, freq: this.frequency.value, at }) }
    stop() {}
  }
  class FakeAudioContext {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {} }
    createOscillator() { return new FakeOsc() }
    createGain() { return new FakeGain() }
    resume() { return Promise.resolve() }
  }
  const composer = {
    tagName: 'TEXTAREA',
    value: '',
    selectionStart: 0,
    selectionEnd: 0,
    disabled: false,
    readOnly: false,
    closest: () => null,
    getBoundingClientRect: () => ({ width: 500, height: 60 }),
    focus() {},
    setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b },
    dispatchEvent() {},
    getAttribute: () => null,
  }
  const sendButton = {
    tagName: 'BUTTON',
    getAttribute(key) {
      if (key === 'type') return 'submit'
      if (key === 'aria-label') return '发送'
      return null
    },
    closest(sel) {
      if (sel === 'button') return sendButton
      if (sel.includes('dsh-powertoys-')) return null
      return null
    },
  }
  const docStub = {
    head: null,
    body: {},
    documentElement: {},
    scrollingElement: {},
    getElementById: () => null,
    createElement: () => ({ style: {}, setAttribute() {}, select() {}, remove() {} }),
    querySelector: () => null,
    querySelectorAll: sel => {
      if (sel === 'textarea') return [composer]
      if (sel === '[data-composer-input]') return []
      if (sel === '[contenteditable="true"]') return []
      return []
    },
    addEventListener: (type, fn) => addListener(docListeners, type, fn),
    removeEventListener: (type, fn) => removeListener(docListeners, type, fn),
    createTreeWalker: () => ({ nextNode: () => null }),
    createRange: () => ({ selectNodeContents() {}, getClientRects: () => [], getBoundingClientRect: () => ({}) }),
    execCommand: () => false,
  }
  const winStub = {
    localStorage: {
      getItem: key => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key),
    },
    addEventListener: (type, fn) => addListener(winListeners, type, fn),
    removeEventListener: (type, fn) => removeListener(winListeners, type, fn),
    dispatchEvent: ev => { dispatchTo(winListeners, ev); return true },
    getSelection: () => null,
    innerWidth: 1440,
    innerHeight: 900,
    location: { reload() {} },
    AudioContext: FakeAudioContext,
    matchMedia: () => ({ matches: false }),
    __ModuleLoader__: { load(definition) { winStub.__loaded = definition } },
  }
  class FakeCustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail } }
  class FakeMutationObserver { observe() {} disconnect() {} }
  const sandbox = {
    window: winStub,
    localStorage: winStub.localStorage,
    document: docStub,
    navigator: { clipboard: { async writeText() {}, async readText() { return 'CLIP' } } },
    Blob,
    URLSearchParams,
    URL,
    console,
    queueMicrotask,
    setTimeout: setTimeoutStub,
    clearTimeout: clearTimerStub,
    setInterval: setIntervalStub,
    clearInterval: clearTimerStub,
    CustomEvent: FakeCustomEvent,
    MutationObserver: FakeMutationObserver,
    NodeFilter: { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 },
    Element: class {},
    getComputedStyle: () => ({ overflowY: 'visible' }),
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) }),
  }
  sandbox.globalThis = sandbox
  const context = vm.createContext(sandbox)
  vm.runInContext(source, context, { filename: 'client.js' })
  const registrations = []
  const ctx = {
    uiWorkspace: { openSession() {} },
    effect(factory) { const dispose = factory(); return () => { if (typeof dispose === 'function') dispose() } },
    inject(services, factory) {
      if (services.includes('shortcuts')) {
        factory({ effect: ctx.effect, shortcuts: { register() { return { dispose() {} } } } })
        return
      }
      factory(ctx)
    },
    slots: {
      inject(name, factory) {
        const scope = { register: (options, component) => { const entry = { ...options, component }; registrations.push(entry); return entry } }
        const produced = factory(scope)
        if (produced !== null && typeof produced === 'object' && typeof produced.next === 'function') {
          for (const _ of produced) { /* registration already recorded */ }
        }
        return produced
      },
      register(options, component) { const entry = { ...options, component }; registrations.push(entry); return entry },
    },
  }
  const exported = winStub.__loaded.factory(name => {
    if (name === 'react') return mini.React
    throw new Error(`unexpected require(${name})`)
  })
  exported.apply(ctx)
  const byId = Object.fromEntries(registrations.map(entry => [entry.id, entry]))

  const headerView = mini.mount(byId['powertoys:header-bridge'].component, {
    sessionId: 'sess-send',
    useSessions: selector => selector({ byId: { 'sess-send': { cwd: 'D:\\demo', title: 'S' } } }),
    useChat: selector => selector({ legacy: { nodes: new Map() } }),
    useProjection: () => null,
  })
  const view = mini.mount(byId['powertoys:composer-snippets'].component, {})
  await mini.flush()

  composer.value = '点击发送按钮提交的消息'
  dispatchTo(docListeners, { type: 'input', target: composer })
  // Fire the debounce timer for the draft save (400ms).
  for (const [id, entry] of [...timers.entries()]) {
    if (entry.kind === 'timeout' && entry.ms === 400) {
      timers.delete(id)
      entry.fn()
    }
  }
  assert.ok(storage.get(draftKeyFor('sess-send')), 'draft persisted after typing')

  // Click send: composer clears right after, then the 120ms guard purges the draft.
  dispatchTo(docListeners, { type: 'click', target: sendButton })
  composer.value = ''
  for (const [id, entry] of [...timers.entries()]) {
    if (entry.kind === 'timeout' && entry.ms === 120) {
      timers.delete(id)
      entry.fn()
    }
  }
  await mini.flush()
  assert.equal(storage.get(draftKeyFor('sess-send')), undefined, 'clicking the send button purges the persisted draft')
  assert.equal(loadSessionDraft('sess-send', winStub.localStorage), '', 'draft cannot resurrect after send')

  view.unmount()
  headerView.unmount()
  ok('#0-1 clicking the composer send button purges the persisted draft (no resurrection)')
}

/* ==================================================================== */
/* 4. Task 1: taskbar progress normalization + visual state matrix       */
/* ==================================================================== */

{
  assert.equal(normalizeProgressState('normal'), 'normal')
  assert.equal(normalizeProgressState('error'), 'error')
  assert.equal(normalizeProgressState('PAUSED'), 'paused')
  assert.equal(normalizeProgressState('indeterminate'), 'indeterminate')
  assert.equal(normalizeProgressState('none'), 'none')
  assert.equal(normalizeProgressState('keep'), 'keep')
  assert.equal(normalizeProgressState(''), 'keep')
  assert.equal(normalizeProgressState(null), 'keep')
  assert.equal(normalizeProgressState('bogus'), 'keep')
  assert.equal(normalizeProgressState(42), 'keep')

  assert.equal(normalizeProgressValue(50), 50)
  assert.equal(normalizeProgressValue('75'), 75)
  assert.equal(normalizeProgressValue(-10), 0)
  assert.equal(normalizeProgressValue(999), 100)
  assert.equal(normalizeProgressValue(12.6), 13)
  assert.equal(normalizeProgressValue('abc'), 0)
  assert.equal(normalizeProgressValue(null), 0)
  assert.equal(normalizeProgressValue(undefined), 0)
  assert.equal(normalizeProgressValue(true), 0)
  ok('#1 normalizeProgressState / normalizeProgressValue clamp and validate')

  // resolveTaskbarVisualState priority matrix
  assert.deepEqual(
    resolveTaskbarVisualState({ hasWatchdogError: true, hasPendingApproval: true, hasRunningSession: true, progressEnabled: false, flashOnApproval: true }),
    { progressState: 'none', progressValue: 0, flash: false },
    'disabled progress bar always wins',
  )
  assert.deepEqual(
    resolveTaskbarVisualState({ hasWatchdogError: true, hasPendingApproval: true, hasRunningSession: true, progressEnabled: true, flashOnApproval: true }),
    { progressState: 'error', progressValue: 100, flash: false },
    'watchdog error outranks pending approval',
  )
  assert.deepEqual(
    resolveTaskbarVisualState({ hasWatchdogError: false, hasPendingApproval: true, hasRunningSession: true, progressEnabled: true, flashOnApproval: true }),
    { progressState: 'paused', progressValue: 100, flash: true },
    'pending approval -> paused + flash when opted in',
  )
  assert.deepEqual(
    resolveTaskbarVisualState({ hasPendingApproval: true, progressEnabled: true, flashOnApproval: false }),
    { progressState: 'paused', progressValue: 100, flash: false },
    'flash disabled by prefs',
  )
  assert.deepEqual(
    resolveTaskbarVisualState({ hasRunningSession: true, progressEnabled: true }),
    { progressState: 'indeterminate', progressValue: 0, flash: false },
    'running -> indeterminate',
  )
  assert.deepEqual(
    resolveTaskbarVisualState({ progressEnabled: true }),
    { progressState: 'none', progressValue: 0, flash: false },
    'idle -> none',
  )
  assert.deepEqual(
    resolveTaskbarVisualState(),
    { progressState: 'none', progressValue: 0, flash: false },
    'defaults are safe',
  )
  ok('#1 resolveTaskbarVisualState covers every priority branch')
}

/* ==================================================================== */
/* 5. Task 1: /powertoys/badge extended params + argv passthrough        */
/* ==================================================================== */

{
  const spawnCalls = []
  const fakeSpawn = (cmd, args, opts) => {
    spawnCalls.push({ cmd, args, opts })
    const child = new EventEmitter()
    child.stderr = new EventEmitter()
    child.kill = () => {}
    queueMicrotask(() => child.emit('close', 0))
    return child
  }
  const cap = {
    supported: true,
    mode: 'desktop',
    hasCsc: true,
    cscPath: 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
    processHint: 'DeepSeek Harness',
  }
  const baseOptions = {
    capability: cap,
    existsSync: () => true,
    spawn: fakeSpawn,
    ppid: 1234,
    env: {},
  }

  // Legacy set (no progress fields): argv keeps the original 6 elements.
  spawnCalls.length = 0
  const legacy = await applyTaskbarBadge({ action: 'set', color: '#22c55e', size: 'md', description: 'old' }, baseOptions)
  assert.equal(legacy.ok, true)
  assert.equal(spawnCalls[0].args.length, 6, 'legacy call keeps the original 6-element argv')
  assert.deepEqual(spawnCalls[0].args.slice(0, 4), ['1234', 'set', '#22c55e', '20'])

  // Extended state call with progress + flash
  spawnCalls.length = 0
  const stateCall = await applyTaskbarBadge({
    action: 'state',
    color: 'clear',
    size: 'lg',
    progressState: 'paused',
    progressValue: 100,
    flash: true,
  }, baseOptions)
  assert.equal(stateCall.ok, true)
  assert.equal(stateCall.progressState, 'paused')
  assert.equal(stateCall.progressValue, 100)
  assert.equal(stateCall.flash, true)
  assert.equal(stateCall.color, 'clear')
  assert.equal(spawnCalls[0].args.length, 9)
  assert.equal(spawnCalls[0].args[1], 'state')
  assert.equal(spawnCalls[0].args[2], 'clear')
  assert.equal(spawnCalls[0].args[6], 'paused')
  assert.equal(spawnCalls[0].args[7], '100')
  assert.equal(spawnCalls[0].args[8], '1')

  // clear without progressState keeps legacy (no trailing argv, no progress reset)
  spawnCalls.length = 0
  const clearLegacy = await applyTaskbarBadge({ action: 'clear' }, baseOptions)
  assert.equal(clearLegacy.ok, true)
  assert.equal(spawnCalls[0].args.length, 6, 'clear without progressState preserves legacy argv')
  assert.equal(clearLegacy.progressState, undefined, 'legacy clear does not report progress fields')

  // clear with explicit progressState="none" clears the progress bar too
  spawnCalls.length = 0
  const clearProgress = await applyTaskbarBadge({ action: 'clear', progressState: 'none' }, baseOptions)
  assert.equal(clearProgress.ok, true)
  assert.equal(spawnCalls[0].args[6], 'none')
  assert.equal(spawnCalls[0].args[7], '0')
  assert.equal(spawnCalls[0].args[8], '0')

  // Invalid progressState falls back to "keep" (no progress mutation)
  spawnCalls.length = 0
  const bogus = await applyTaskbarBadge({
    action: 'set', color: '#ef4444', progressState: 'totally-invalid', progressValue: 500,
  }, baseOptions)
  assert.equal(bogus.ok, true)
  assert.equal(bogus.progressState, undefined, 'invalid state -> keep -> legacy response shape')
  assert.equal(spawnCalls[0].args.length, 6, 'keep adds no trailing argv')
  assert.equal(normalizeProgressState('totally-invalid'), 'keep')
  assert.equal(normalizeProgressValue(500), 100, 'progress value clamps to 100')

  // Dry-run (DSH_POWERTOYS_NO_BADGE=1) reports extended fields without spawning
  spawnCalls.length = 0
  const dry = await applyTaskbarBadge({
    action: 'state', color: 'clear', progressState: 'indeterminate', progressValue: 0,
  }, { ...baseOptions, env: { DSH_POWERTOYS_NO_BADGE: '1' } })
  assert.equal(dry.ok, true)
  assert.equal(dry.dryRun, true)
  assert.equal(dry.progressState, 'indeterminate')
  assert.equal(spawnCalls.length, 0)

  // HTTP route: auth + extended fields + serialization
  let badgeRoute = null
  let rejectNext = undefined
  registerTaskbarBadgeRoute({
    inject(_deps, fn) {
      fn({
        connection: { requestRejection: () => rejectNext },
        webServer: { register(entry) { badgeRoute = entry; return () => {} } },
        effect(cb) { cb() },
      })
    },
  }, { ...baseOptions, env: { DSH_POWERTOYS_NO_BADGE: '1' } })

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
    if (payload !== undefined) req.emit('data', Buffer.from(JSON.stringify(payload)))
    req.emit('end')
    await p
    return { statusCode, data: JSON.parse(body || '{}') }
  }

  rejectNext = 401
  const denied = await callBadge('POST', { action: 'state', progressState: 'normal' })
  assert.equal(denied.statusCode, 401, 'auth 401 must reject')
  rejectNext = undefined

  const stateRes = await callBadge('POST', {
    action: 'state', color: 'clear', progressState: 'indeterminate', progressValue: 0, flash: true,
  })
  assert.equal(stateRes.statusCode, 200)
  assert.equal(stateRes.data.ok, true)
  assert.equal(stateRes.data.progressState, 'indeterminate')
  assert.equal(stateRes.data.flash, true)

  const getRes = await callBadge('GET')
  assert.equal(getRes.statusCode, 200)
  assert.equal(getRes.data.progressState, 'indeterminate')
  assert.equal(getRes.data.progressValue, 0)

  const badBody = await callBadge('POST', { action: 'nope' })
  assert.equal(badBody.statusCode, 400)

  ok('#1 /powertoys/badge extended fields, auth, argv passthrough & state tracking')
}

/* ==================================================================== */
/* 6. Task 2: evaluateContextHealth three dimensions + suggestion        */
/* ==================================================================== */

{
  const healthy = evaluateContextHealth({ turnCount: 5, consecutiveToolFailures: 0, maxFileChurnCount: 0 })
  assert.equal(healthy.healthy, true)
  assert.equal(healthy.severity, 'none')
  assert.deepEqual(healthy.reasons, [])
  assert.equal(healthy.suggestion, '')

  const mediumTurns = evaluateContextHealth({ turnCount: 25 })
  assert.equal(mediumTurns.healthy, false)
  assert.equal(mediumTurns.severity, 'medium')
  assert.equal(mediumTurns.reasons.length, 1)
  assert.ok(mediumTurns.reasons[0].includes('25'))
  assert.ok(mediumTurns.suggestion.includes('新开会话'))

  const highTurns = evaluateContextHealth({ turnCount: 45 })
  assert.equal(highTurns.severity, 'high')
  assert.ok(highTurns.reasons[0].includes('45'))

  const failures = evaluateContextHealth({ turnCount: 3, consecutiveToolFailures: 3 })
  assert.equal(failures.severity, 'high')
  assert.ok(failures.reasons.some(r => r.includes('工具连续失败')))

  const churn = evaluateContextHealth({ turnCount: 3, maxFileChurnCount: 5 })
  assert.equal(churn.severity, 'medium')
  assert.ok(churn.reasons.some(r => r.includes('反复修改')))

  // Combined reasons accumulate and high wins
  const combined = evaluateContextHealth({ turnCount: 30, consecutiveToolFailures: 4, maxFileChurnCount: 6 })
  assert.equal(combined.severity, 'high')
  assert.equal(combined.reasons.length, 3)

  // Custom thresholds honored
  const custom = evaluateContextHealth({ turnCount: 10 }, { warnTurns: 8, highTurns: 20 })
  assert.equal(custom.severity, 'medium')
  assert.equal(evaluateContextHealth({ turnCount: 10 }, { warnTurns: 8, highTurns: 10 }).severity, 'high')

  // Garbage input never throws
  assert.equal(evaluateContextHealth().healthy, true)
  assert.equal(evaluateContextHealth({ turnCount: Number.NaN, consecutiveToolFailures: -3, maxFileChurnCount: 'x' }).healthy, true)
  ok('#2 evaluateContextHealth accuracies across turn/tool-failure/file-churn dimensions')
}

/* ==================================================================== */
/* 7. Task 2: watchdog monitor emits deduped context_rot alert           */
/* ==================================================================== */

{
  assert.equal(DEFAULT_WATCHDOG_CONFIG.contextRotEnabled, true)
  const handlers = new Map()
  const bus = {
    on(name, fn) {
      if (!handlers.has(name)) handlers.set(name, new Set())
      handlers.get(name).add(fn)
      return () => handlers.get(name)?.delete(fn)
    },
    emit(name, ...args) { for (const fn of handlers.get(name) ?? []) fn(...args) },
  }
  const monitor = createWatchdogMonitor(bus, { config: { contextRotEnabled: true } })
  const session = { id: 'sess-ctx', header: { title: '长会话' } }

  // Below thresholds: nothing raised
  for (let i = 0; i < 5; i += 1) {
    bus.emit('session/event', session, { type: 'turn/start', data: { turn: i + 1 } })
  }
  assert.equal(monitor.getSnapshot().alerts.length, 0)

  // Cross the medium turn threshold (25)
  for (let i = 5; i < 26; i += 1) {
    bus.emit('session/event', session, { type: 'turn/start', data: { turn: i + 1 } })
  }
  let snap = monitor.getSnapshot()
  assert.equal(snap.alerts.length, 1)
  assert.equal(snap.alerts[0].kind, 'context-rot')
  assert.equal(snap.alerts[0].category, 'context_rot')
  assert.equal(snap.alerts[0].severity, 'warning')
  assert.ok(snap.alerts[0].summary.includes('新开会话'), 'summary suggests starting a new session')
  const firstId = snap.alerts[0].id

  // More turns at the same severity do NOT spam a second alert.
  for (let i = 26; i < 30; i += 1) {
    bus.emit('session/event', session, { type: 'turn/start', data: { turn: i + 1 } })
  }
  snap = monitor.getSnapshot()
  assert.equal(snap.alerts.length, 1)
  assert.equal(snap.alerts[0].id, firstId, 'same tier is deduped')

  // Cross high threshold (45) -> single escalation alert (fresh id).
  for (let i = 30; i < 45; i += 1) {
    bus.emit('session/event', session, { type: 'turn/start', data: { turn: i + 1 } })
  }
  snap = monitor.getSnapshot()
  assert.equal(snap.alerts.length, 1)
  assert.equal(snap.alerts[0].severity, 'critical', 'medium escalates to high at 45 turns')
  assert.equal(snap.alerts[0].kind, 'context-rot')
  const highId = snap.alerts[0].id

  // Further turns at the same (high) tier do not spam another alert.
  for (let i = 45; i < 55; i += 1) {
    bus.emit('session/event', session, { type: 'turn/start', data: { turn: i + 1 } })
  }
  snap = monitor.getSnapshot()
  assert.equal(snap.alerts.length, 1)
  assert.equal(snap.alerts[0].id, highId, 'high tier is deduped')

  // Disabled config: a fresh session gets no context_rot alert.
  const monitorOff = createWatchdogMonitor(bus, { config: { contextRotEnabled: false } })
  const sessionOff = { id: 'sess-ctx-off', header: { title: '关闭开关' } }
  for (let i = 0; i < 50; i += 1) {
    bus.emit('session/event', sessionOff, { type: 'turn/start', data: { turn: i + 1 } })
  }
  assert.equal(monitorOff.getSnapshot().alerts.length, 0)
  monitor.dispose()
  monitorOff.dispose()
  void registerWatchdogRoutes
  ok('#2 watchdog monitor raises deduped context_rot alerts and respects contextRotEnabled')
}

/* ==================================================================== */
/* 8. Task 2: frontend prefs + sanitize + Schema v2 round-trip           */
/* ==================================================================== */

{
  resetAllConfig()
  assert.equal(remindersPrefsStore.getSnapshot().value.taskbarProgressEnabled, true)
  assert.equal(remindersPrefsStore.getSnapshot().value.taskbarFlashOnApproval, true)
  assert.equal(watchdogPrefsStore.getSnapshot().value.contextRotEnabled, true)
  assert.equal(exportPrefsStore.getSnapshot().value.obsidianDir, '')
  assert.equal(notifyStore.getSnapshot().value.semanticEarcons, true)
  assert.equal(DEFAULT_NOTIFY.semanticEarcons, true)

  assert.equal(sanitizeRemindersPrefs({ taskbarProgressEnabled: false, taskbarFlashOnApproval: false }).taskbarProgressEnabled, false)
  assert.equal(sanitizeWatchdogPrefs({ contextRotEnabled: false }).contextRotEnabled, false)
  assert.equal(sanitizeExportPrefs({ obsidianDir: '  D:\\Notes\\Vault\\DSH  ' }).obsidianDir, 'D:\\Notes\\Vault\\DSH')
  assert.equal(sanitizeExportPrefs({ obsidianDir: 'C:\\a\0b' }).obsidianDir, 'C:\\ab')
  assert.equal(sanitizeNotify({ semanticEarcons: false }).semanticEarcons, false)

  remindersPrefsStore.set({ taskbarProgressEnabled: false, taskbarFlashOnApproval: false })
  watchdogPrefsStore.set({ contextRotEnabled: false })
  exportPrefsStore.set({ obsidianDir: 'D:\\Notes\\Vault\\DSH' })
  notifyStore.set({ semanticEarcons: false }, { syncFeatures: false })
  const exported = exportAllConfig(Date.UTC(2026, 11, 21))
  assert.equal(exported.schemaVersion, CONFIG_SCHEMA_VERSION)
  assert.equal(exported.schemaVersion, 2)
  assert.equal(exported.data.remindersPrefs.taskbarProgressEnabled, false)
  assert.equal(exported.data.remindersPrefs.taskbarFlashOnApproval, false)
  assert.equal(exported.data.watchdogPrefs.contextRotEnabled, false)
  assert.equal(exported.data.exportPrefs.obsidianDir, 'D:\\Notes\\Vault\\DSH', 'local path is not redacted')
  assert.equal(exported.data.notify.semanticEarcons, false)

  resetAllConfig()
  assert.equal(remindersPrefsStore.getSnapshot().value.taskbarProgressEnabled, true)
  assert.equal(exportPrefsStore.getSnapshot().value.obsidianDir, '')
  const imported = importAllConfig(JSON.stringify(exported))
  assert.equal(imported.ok, true)
  assert.equal(remindersPrefsStore.getSnapshot().value.taskbarProgressEnabled, false)
  assert.equal(remindersPrefsStore.getSnapshot().value.taskbarFlashOnApproval, false)
  assert.equal(watchdogPrefsStore.getSnapshot().value.contextRotEnabled, false)
  assert.equal(exportPrefsStore.getSnapshot().value.obsidianDir, 'D:\\Notes\\Vault\\DSH')
  assert.equal(notifyStore.getSnapshot().value.semanticEarcons, false)
  resetAllConfig()
  ok('#1-3 new boolean preferences survive sanitize + Schema v2 export/import')
}

/* ==================================================================== */
/* 9. Task 2: Obsidian handoff renderer + filename safety                */
/* ==================================================================== */

{
  const events = [
    { type: 'user/message', data: { content: '帮我排查登录接口的 500 错误' } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '已定位到根因。' }] } } },
    { type: 'turn/end', data: {} },
    { type: 'user/message', data: { content: '补一版单测并写清回归范围' } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '单测已补齐。' }] } } },
  ]
  const rendered = renderObsidianHandoffMarkdown({
    events,
    title: '登录接口排查',
    sessionId: 'sess-handoff',
    workspace: 'D:\\workspace\\dsh-workbench',
    now: Date.UTC(2026, 11, 21, 9, 30),
  })
  const md = rendered.markdown
  assert.ok(md.startsWith('---\n'), 'starts with YAML frontmatter')
  assert.ok(md.includes('title: "登录接口排查"'))
  assert.ok(md.includes('date: 2026-12-21T09:30:00.000Z'))
  assert.ok(md.includes('session_id: "sess-handoff"'))
  assert.ok(md.includes('workspace: "D:\\\\workspace\\\\dsh-workbench"'), 'workspace backslashes escaped for valid YAML')
  assert.ok(md.includes('turns: 2'))
  assert.ok(md.includes('tags: [dsh-handoff, powertoys]'))
  assert.ok(md.includes('source: dsh-powertoys'))
  assert.ok(md.includes('## 🗂 关键问答目录'))
  assert.ok(md.includes('| 1 | 帮我排查登录接口的 500 错误 |'))
  assert.ok(md.includes('| 2 | 补一版单测并写清回归范围 |'))
  assert.ok(md.includes('已定位到根因'))
  assert.equal(rendered.turns, 2)

  // Fallback TOC row when there are no user turns
  const emptyRendered = renderObsidianHandoffMarkdown({ events: [], sessionId: 'empty', now: Date.UTC(2026, 11, 21) })
  assert.ok(emptyRendered.markdown.includes('暂无可归档的提问内容'))
  ok('#2 renderObsidianHandoffMarkdown produces valid frontmatter + Q&A TOC + body')
}

{
  assert.equal(sanitizeObsidianFilename('../../etc/passwd'), 'etc passwd.md')
  assert.equal(sanitizeObsidianFilename('..\\..\\Windows\\System32\\config'), 'Windows System32 config.md')
  assert.equal(sanitizeObsidianFilename('a/b\\c:d*e?f"g<h>i|j'), 'a b c d e f g h i j.md')
  assert.equal(sanitizeObsidianFilename('..'), 'dsh-handoff.md')
  assert.equal(sanitizeObsidianFilename('/'), 'dsh-handoff.md')
  assert.equal(sanitizeObsidianFilename(''), 'dsh-handoff.md')
  assert.equal(sanitizeObsidianFilename('...\u0000...'), 'dsh-handoff.md')
  assert.equal(sanitizeObsidianFilename('normal name.md'), 'normal name.md')
  assert.equal(sanitizeObsidianFilename('no-extension'), 'no-extension.md')
  const longName = sanitizeObsidianFilename(`${'x'.repeat(200)}.md`)
  assert.ok(longName.length <= 80 && longName.endsWith('.md'))

  // resolveUniqueObsidianPath collision suffixes
  const tmp = mkdtempSync(join(tmpdir(), 'dsh-pt-obs-'))
  try {
    const dirA = join(tmp, 'vault-a')
    assert.ok(isAbsolute(dirA))
    const { mkdirSync: mkdirSyncReal } = await import('node:fs')
    mkdirSyncReal(dirA, { recursive: true })
    const first = resolveUniqueObsidianPath(dirA, 'handoff')
    assert.equal(first.filename, 'handoff.md')
    // Physically create the file and re-resolve -> -2
    const { writeFileSync: writeReal } = await import('node:fs')
    writeReal(first.filePath, 'one', 'utf8')
    const second = resolveUniqueObsidianPath(dirA, 'handoff')
    assert.equal(second.filename, 'handoff-2.md')
    writeReal(second.filePath, 'two', 'utf8')
    const third = resolveUniqueObsidianPath(dirA, 'handoff')
    assert.equal(third.filename, 'handoff-3.md')
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
  ok('#2 sanitizeObsidianFilename blocks traversal and resolveUniqueObsidianPath avoids overwrites')
}

/* ==================================================================== */
/* 10. Task 2: /powertoys/export-obsidian route (real write + auth)      */
/* ==================================================================== */

{
  const tmp = mkdtempSync(join(tmpdir(), 'dsh-pt-route-'))
  try {
    let registered = null
    let rejectNext = undefined
    const sessions = new Map([
      ['sess-1', {
        title: '归档测试',
        cwd: 'D:\\demo',
        snapshotEvents: () => [
          { type: 'user/message', data: { content: '请帮我整理这次排查' } },
          { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '结论：缓存未失效。' }] } } },
        ],
      }],
    ])
    const ctx = {
      inject(deps, factory) {
        assert.deepEqual(deps, ['webServer', 'connection', 'sessions'])
        factory({
          connection: { requestRejection: () => rejectNext },
          sessions,
          effect: fn => fn(),
          webServer: { register(entry) { registered = entry; return () => {} } },
        })
      },
    }
    registerObsidianExportRoute(ctx, { now: () => Date.UTC(2026, 11, 21, 10, 0) })
    assert.equal(registered?.path, '/powertoys/export-obsidian')
    assert.equal(registered?.auth, 'required')
    assert.equal(registered?.kind, 'exact')

    const callRoute = async (payload, method = 'POST') => {
      const req = new EventEmitter()
      req.method = method
      let statusCode = 0
      const headers = {}
      let body = ''
      const p = registered.handler(req, {
        set statusCode(v) { statusCode = v },
        get statusCode() { return statusCode },
        setHeader(k, v) { headers[k.toLowerCase()] = v },
        end: chunk => { body = String(chunk ?? '') },
      })
      if (payload !== undefined) req.emit('data', Buffer.from(JSON.stringify(payload)))
      req.emit('end')
      await p
      return { statusCode, headers, body, json: () => JSON.parse(body || '{}') }
    }

    // Auth 401 rejection
    rejectNext = 401
    let res = await callRoute({ sessionId: 'sess-1', targetDir: tmp })
    assert.equal(res.statusCode, 401)
    rejectNext = undefined

    // Method guard
    res = await callRoute(undefined, 'GET')
    assert.equal(res.statusCode, 405)

    // Invalid sessionId
    res = await callRoute({ sessionId: '../escape', targetDir: tmp })
    assert.equal(res.statusCode, 400)

    // Invalid targetDir: empty / relative / NUL
    for (const badDir of ['', '   ', 'relative/dir', `${tmp}\0evil`]) {
      res = await callRoute({ sessionId: 'sess-1', targetDir: badDir })
      assert.equal(res.statusCode, 400, `targetDir ${JSON.stringify(badDir)} must be rejected`)
    }

    // Unknown session -> 404
    res = await callRoute({ sessionId: 'sess-missing', targetDir: tmp })
    assert.equal(res.statusCode, 404)

    // Successful write into a not-yet-existing subdirectory (mkdirSync recursive)
    const nestedDir = join(tmp, 'vault', 'DQSH', 'inbox')
    res = await callRoute({ sessionId: 'sess-1', targetDir: nestedDir })
    assert.equal(res.statusCode, 200)
    const first = res.json()
    assert.equal(first.ok, true)
    assert.equal(first.turns, 1)
    assert.ok(first.bytes > 0)
    assert.ok(isAbsolute(first.filePath))
    assert.ok(existsSync(first.filePath), 'handoff note physically written')
    assert.equal(dirname(first.filePath), nestedDir)
    const written = readFileSync(first.filePath, 'utf8')
    assert.ok(written.startsWith('---\n'))
    assert.ok(written.includes('session_id: "sess-1"'))
    assert.ok(written.includes('workspace: "D:\\\\demo"'))
    assert.ok(written.includes('tags: [dsh-handoff, powertoys]'))
    assert.ok(written.includes('## 🗂 关键问答目录'))
    assert.ok(written.includes('请帮我整理这次排查'))

    // Writing the exact same timestamp again must not overwrite: gets "-2"
    res = await callRoute({ sessionId: 'sess-1', targetDir: nestedDir })
    assert.equal(res.statusCode, 200)
    const second = res.json()
    assert.equal(second.ok, true)
    assert.notEqual(second.filename, first.filename)
    assert.ok(second.filename.endsWith('-2.md'), `expected -2 suffix, got ${second.filename}`)
    assert.equal(readFileSync(first.filePath, 'utf8'), written, 'original note untouched')

    // Third write -> "-3"
    res = await callRoute({ sessionId: 'sess-1', targetDir: nestedDir })
    const third = res.json()
    assert.ok(third.filename.endsWith('-3.md'), `expected -3 suffix, got ${third.filename}`)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
  ok('#2 /powertoys/export-obsidian enforces auth, validates paths, writes files, and avoids overwrites')
}

/* ==================================================================== */
/* 11. Task 3: semantic earcon matrix — pure plan                       */
/* ==================================================================== */

{
  const completed = buildSemanticEarconPlan('turn-completed', { volume: 0.6, driftSeed: 0, reducedMotion: false })
  assert.equal(completed.eventKind, 'turn-completed')
  assert.equal(completed.driftFactor, 0)
  assert.equal(completed.notes.length, 2)
  assert.equal(completed.notes[0].type, 'sine')
  assert.equal(completed.notes[1].type, 'sine')
  assert.ok(Math.abs(completed.notes[0].freq - 523.25) < 1e-6)
  assert.ok(Math.abs(completed.notes[1].freq - 659.25) < 1e-6)
  assert.ok(completed.notes[1].atOffset > completed.notes[0].atOffset, 'second note is later (rising figure)')
  assert.equal(completed.notes[0].filter, undefined)
  assert.ok(completed.notes[0].peak > 0 && completed.notes[0].peak < 1)

  const approval = buildSemanticEarconPlan('approval-needed', { volume: 0.6, driftSeed: 0 })
  assert.equal(approval.eventKind, 'approval-needed')
  assert.equal(approval.notes.length, 2)
  assert.equal(approval.notes[0].type, 'triangle')
  assert.equal(approval.notes[1].type, 'triangle')
  assert.equal(approval.notes[0].freq, 440)
  assert.equal(approval.notes[1].freq, 440)
  assert.equal(approval.notes[0].atOffset, 0)
  assert.equal(approval.notes[1].atOffset, 0.10, 'two beats 0.10s apart')

  const watchdogPlan = buildSemanticEarconPlan('watchdog-alert', { volume: 0.6, driftSeed: 0 })
  assert.equal(watchdogPlan.eventKind, 'watchdog-alert')
  assert.equal(watchdogPlan.notes.length, 2)
  assert.equal(watchdogPlan.notes[0].freq, 150)
  assert.equal(watchdogPlan.notes[1].freq, 80)
  assert.ok(watchdogPlan.notes[0].freq > watchdogPlan.notes[1].freq, 'descending low pulse')
  for (const note of watchdogPlan.notes) {
    assert.deepEqual(note.filter, { type: 'lowpass', frequency: 300 })
  }
  ok('#3 buildSemanticEarconPlan note structure for 3 event kinds + low-pass filter')

  // ±1.5% deterministic drift bounds
  for (const seed of [-1000, -7, -1, 0, 1, 7, 1000, 123.456]) {
    const plan = buildSemanticEarconPlan('turn-completed', { volume: 0.6, driftSeed: seed, reducedMotion: false })
    assert.ok(plan.driftFactor >= -1 && plan.driftFactor <= 1, `driftFactor for seed ${seed} in [-1,1]`)
    const baseFreq = 523.25
    const ratio = plan.notes[0].freq / baseFreq
    const delta = Math.abs(ratio - 1)
    assert.ok(delta <= 0.015 + 1e-9, `freq drift ${delta} must stay within 1.5% (seed ${seed})`)
    const basePeak = 0.26 * 0.6
    const peakDelta = Math.abs(plan.notes[0].peak / basePeak - 1)
    assert.ok(peakDelta <= 0.015 + 1e-9, `peak drift ${peakDelta} must stay within 1.5% (seed ${seed})`)
  }
  // Deterministic for numeric seeds
  const a = buildSemanticEarconPlan('approval-needed', { volume: 0.5, driftSeed: 42 })
  const b = buildSemanticEarconPlan('approval-needed', { volume: 0.5, driftSeed: 42 })
  assert.deepEqual(a, b, 'same numeric seed produces identical plan')
  assert.equal(a.driftFactor, b.driftFactor)

  // Non-numeric seed: stochastic drift still bounded by ±1.5%
  for (let i = 0; i < 40; i += 1) {
    const plan = buildSemanticEarconPlan('turn-completed', { volume: 0.6, driftSeed: null })
    assert.ok(plan.driftFactor >= -1 && plan.driftFactor <= 1)
    assert.ok(Math.abs(plan.notes[0].freq / 523.25 - 1) <= 0.015 + 1e-9)
  }

  // reducedMotion: zero drift + 0.85 ear-protection attenuation
  const reduced = buildSemanticEarconPlan('turn-completed', { volume: 0.6, driftSeed: 42, reducedMotion: true })
  assert.equal(reduced.driftFactor, 0)
  assert.equal(reduced.notes[0].freq, 523.25)
  assert.equal(reduced.notes[1].freq, 659.25)
  assert.ok(Math.abs(reduced.notes[0].peak - 0.26 * 0.6 * 0.85) < 1e-9, 'peak scaled by 0.85 in reducedMotion')
  assert.ok(Math.abs(reduced.notes[1].peak - 0.22 * 0.6 * 0.85) < 1e-9)

  // Volume clamping and defaults
  const defaults = buildSemanticEarconPlan('approval-needed', { driftSeed: 0 })
  assert.equal(defaults.notes[0].freq, 440)
  const clampedHigh = buildSemanticEarconPlan('approval-needed', { volume: 5, driftSeed: 0 })
  assert.ok(clampedHigh.notes[0].peak <= 0.34)
  const clampedLow = buildSemanticEarconPlan('approval-needed', { volume: -3, driftSeed: 0 })
  assert.equal(clampedLow.notes[0].peak, 0)
  ok('#3 ±1.5% deterministic micro drift, reducedMotion zero drift + 0.85 attenuation')
}

/* ==================================================================== */
/* 12. Task 3: bundle render checks (settings toggles + watchdog card)   */
/* ==================================================================== */

{
  // Verify the new settings checkboxes render in the real emitted bundle and
  // that a context_rot watchdog card carries the 归档交接笔记 action.
  const source = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
  const mini = createMiniReactForBundle()
  const storage = new Map()
  const winListeners = new Map()
  const docListeners = new Map()
  const timers = new Map()
  let nextTimer = 1
  const setIntervalStub = (fn, ms) => { const id = nextTimer++; timers.set(id, { fn, ms, kind: 'interval' }); return id }
  const setTimeoutStub = (fn, ms) => { const id = nextTimer++; timers.set(id, { fn, ms, kind: 'timeout' }); return id }
  const clearTimerStub = id => { timers.delete(id) }
  const fetchLog = []
  const sseSources = []
  class FakeEventSource {
    constructor(url) { this.url = url; this.listeners = new Map(); this.closed = false; sseSources.push(this) }
    addEventListener(name, fn) {
      if (!this.listeners.has(name)) this.listeners.set(name, new Set())
      this.listeners.get(name).add(fn)
    }
    emit(name, payload) {
      const ev = { data: typeof payload === 'string' ? payload : JSON.stringify(payload) }
      for (const fn of this.listeners.get(name) ?? []) fn(ev)
      if (name === 'message' && typeof this.onmessage === 'function') this.onmessage(ev)
    }
    close() { this.closed = true }
  }
  const audioLog = []
  class FakeParam {
    constructor() { this.value = 0 }
    setValueAtTime(v) { this.value = v; return this }
    exponentialRampToValueAtTime(v) { this.value = v; return this }
    linearRampToValueAtTime(v) { this.value = v; return this }
  }
  class FakeGain { constructor() { this.gain = new FakeParam() } connect(n) { return n } }
  class FakeOsc {
    constructor() { this.type = 'sine'; this.frequency = new FakeParam() }
    connect(n) { return n }
    start(at) { audioLog.push({ type: this.type, freq: this.frequency.value, at }) }
    stop() {}
  }
  class FakeBiquad {
    constructor() { this.type = 'lowpass'; this.frequency = new FakeParam() }
    connect(n) { return n }
  }
  class FakeAudioContext {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {} }
    createOscillator() { return new FakeOsc() }
    createGain() { return new FakeGain() }
    createBiquadFilter() { return new FakeBiquad() }
    resume() { return Promise.resolve() }
  }
  const winStub = {
    localStorage: {
      getItem: key => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key),
    },
    addEventListener: (type, fn) => addListener(winListeners, type, fn),
    removeEventListener: (type, fn) => removeListener(winListeners, type, fn),
    dispatchEvent: ev => { dispatchTo(winListeners, ev); return true },
    getSelection: () => null,
    innerWidth: 1440,
    innerHeight: 900,
    location: { reload() {} },
    AudioContext: FakeAudioContext,
    EventSource: FakeEventSource,
    matchMedia: () => ({ matches: false }),
    Notification: class { static permission = 'denied' },
    __ModuleLoader__: { load(definition) { winStub.__loaded = definition } },
  }
  const docStub = {
    head: null,
    body: {},
    documentElement: {},
    scrollingElement: {},
    visibilityState: 'visible',
    hasFocus: () => true,
    getElementById: () => null,
    createElement: () => ({ style: {}, setAttribute() {}, select() {}, remove() {} }),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (type, fn) => addListener(docListeners, type, fn),
    removeEventListener: (type, fn) => removeListener(docListeners, type, fn),
    createTreeWalker: () => ({ nextNode: () => null }),
    createRange: () => ({ selectNodeContents() {}, getClientRects: () => [], getBoundingClientRect: () => ({}) }),
    execCommand: () => false,
  }
  class FakeCustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail } }
  class FakeMutationObserver { observe() {} disconnect() {} }
  const sandbox = {
    window: winStub,
    localStorage: winStub.localStorage,
    document: docStub,
    navigator: { clipboard: { async writeText() {}, async readText() { return 'CLIP' } } },
    Blob,
    URLSearchParams,
    URL,
    console,
    queueMicrotask,
    setTimeout: setTimeoutStub,
    clearTimeout: clearTimerStub,
    setInterval: setIntervalStub,
    clearInterval: clearTimerStub,
    CustomEvent: FakeCustomEvent,
    MutationObserver: FakeMutationObserver,
    NodeFilter: { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 },
    Element: class {},
    getComputedStyle: () => ({ overflowY: 'visible' }),
    fetch: async (url, init) => {
      fetchLog.push({ url: String(url), init })
      return { ok: true, status: 200, json: async () => ({ ok: true }) }
    },
  }
  sandbox.globalThis = sandbox
  const context = vm.createContext(sandbox)
  vm.runInContext(source, context, { filename: 'client.js' })
  const registrations = []
  const ctx = {
    uiWorkspace: { openSession() {} },
    effect(factory) { const dispose = factory(); return () => { if (typeof dispose === 'function') dispose() } },
    inject(services, factory) {
      if (services.includes('shortcuts')) {
        factory({ effect: ctx.effect, shortcuts: { register() { return { dispose() {} } } } })
        return
      }
      factory(ctx)
    },
    slots: {
      inject(name, factory) {
        const scope = { register: (options, component) => { const entry = { ...options, component }; registrations.push(entry); return entry } }
        const produced = factory(scope)
        if (produced !== null && typeof produced === 'object' && typeof produced.next === 'function') {
          for (const _ of produced) { /* registration already recorded */ }
        }
        return produced
      },
      register(options, component) { const entry = { ...options, component }; registrations.push(entry); return entry },
    },
  }
  const exported = winStub.__loaded.factory(name => {
    if (name === 'react') return mini.React
    throw new Error(`unexpected require(${name})`)
  })
  exported.apply(ctx)
  const byId = Object.fromEntries(registrations.map(entry => [entry.id, entry]))

  const settings = mini.mount(byId['powertoys'].component, { close() {} })
  const find = (node, predicate, out = []) => {
    if (node === null || node === undefined) return out
    if (Array.isArray(node)) { for (const child of node) find(child, predicate, out); return out }
    if (typeof node !== 'object') return out
    if (predicate(node)) out.push(node)
    for (const child of node.children ?? []) find(child, predicate, out)
    return out
  }

  // New checkboxes exist (and remain checkboxes; counts of select/number unchanged).
  const checkboxes = find(settings.tree, n => n.type === 'input' && n.props?.type === 'checkbox').map(n => n.props)
  assert.ok(checkboxes.some(p => p['data-reminders-pref'] === 'taskbarProgressEnabled'), 'taskbar progress checkbox renders')
  assert.ok(checkboxes.some(p => p['data-reminders-pref'] === 'taskbarFlashOnApproval'), 'taskbar flash checkbox renders')
  assert.ok(checkboxes.some(p => p['data-watchdog-pref'] === 'contextRotEnabled'), 'context rot checkbox renders')
  assert.ok(checkboxes.some(p => p['data-role'] === 'notify-semantic-earcons'), 'semantic earcons checkbox renders')
  assert.equal(find(settings.tree, n => n.type === 'select').length, 7, 'no new <select> added')
  assert.equal(find(settings.tree, n => n.type === 'input' && n.props?.type === 'number').length, 6, 'no new number inputs added')
  const textInputs = find(settings.tree, n => n.type === 'input' && n.props?.['data-export-pref'] === 'obsidianDir')
  assert.equal(textInputs.length, 1, 'obsidianDir text input renders')
  assert.equal(textInputs[0].props.type, 'text')
  assert.equal(find(settings.tree, n => n.props?.className === 'dsh-powertoys-module').length, 12, 'still 12 module cards')

  // Toggle the new checkboxes and verify persistence.
  const wdRot = find(settings.tree, n => n.props?.['data-watchdog-pref'] === 'contextRotEnabled')[0]
  wdRot.props.onChange({ target: { checked: false } })
  await mini.flush()
  assert.equal(JSON.parse(storage.get('dsh-powertoys:watchdog')).contextRotEnabled, false)

  const tbProgress = find(settings.tree, n => n.props?.['data-reminders-pref'] === 'taskbarProgressEnabled')[0]
  tbProgress.props.onChange({ target: { checked: false } })
  await mini.flush()
  assert.equal(JSON.parse(storage.get('dsh-powertoys:reminders')).taskbarProgressEnabled, false)

  const obsInput = find(settings.tree, n => n.props?.['data-export-pref'] === 'obsidianDir')[0]
  obsInput.props.onChange({ target: { value: 'D:\\Vault\\DSH' } })
  await mini.flush()
  assert.equal(JSON.parse(storage.get('dsh-powertoys:export')).obsidianDir, 'D:\\Vault\\DSH')

  const semToggle = find(settings.tree, n => n.props?.['data-role'] === 'notify-semantic-earcons')[0]
  semToggle.props.onChange({ target: { checked: false } })
  await mini.flush()
  assert.equal(JSON.parse(storage.get('dsh-powertoys:notify')).semanticEarcons, false)

  // Watchdog overlay: context_rot alert card renders the handoff button.
  const overlay = mini.mount(byId['powertoys:watchdog'].component, {})
  await mini.flush()
  assert.equal(sseSources.length, 1)
  sseSources[0].emit('snapshot', {
    ok: true,
    alerts: [{
      id: 'wd-ctx',
      sessionId: 'sess-rot',
      sessionTitle: '长会话交接',
      category: 'context_rot',
      severity: 'warning',
      kind: 'context-rot',
      title: '上下文健康温和提醒',
      summary: '当前会话已累计 25 轮；建议先一键导出 Obsidian 交接笔记，再新开会话继续推进。',
    }],
  })
  await mini.flush()
  const handoffBtn = find(overlay.tree, n => n.props?.['data-action'] === 'archive-handoff')
  assert.equal(handoffBtn.length, 1, 'context_rot card exposes 归档交接笔记 button')
  assert.equal(handoffBtn[0].children[0], '归档交接笔记')
  const tag = find(overlay.tree, n => n.props?.className === 'dsh-powertoys-wd-tag')
  assert.ok(tag.some(n => n.children[0] === '上下文健康'), 'category label maps to 上下文健康')

  // With obsidianDir set: POSTs /powertoys/export-obsidian
  fetchLog.length = 0
  await handoffBtn[0].props.onClick()
  await mini.flush()
  assert.ok(fetchLog.some(r => r.url.includes('powertoys/export-obsidian')), 'archive posts to export-obsidian')
  assert.ok(fetchLog.some(r => r.url.includes('powertoys/export-obsidian') && String(r.init?.body || '').includes('D:\\\\Vault\\\\DSH')))

  // Without obsidianDir: falls back to /powertoys/export-md download + gentle hint
  const obsInput2 = find(settings.tree, n => n.props?.['data-export-pref'] === 'obsidianDir')[0]
  obsInput2.props.onChange({ target: { value: '' } })
  await mini.flush()
  fetchLog.length = 0
  const handoffBtn2 = find(overlay.tree, n => n.props?.['data-action'] === 'archive-handoff')[0]
  await handoffBtn2.props.onClick()
  await mini.flush()
  assert.ok(fetchLog.some(r => r.url.includes('powertoys/export-md')), 'fallback downloads Markdown instead')

  overlay.unmount()
  settings.unmount()
  ok('#1-3 bundle render: new settings checkboxes, 12 cards / 7 selects / 6 numbers intact, context_rot card button')
}

/* ==================================================================== */
/* mini React harness (module-scope helper)                              */
/* ==================================================================== */
function createMiniReactForBundle() {
  let current = null
  const roots = new Set()
  const dirty = new Set()
  let scheduled = false
  const sameDeps = (a, b) => {
    if (a === undefined || b === undefined) return a === b
    if (a.length !== b.length) return false
    for (let i = 0; i < a.length; i += 1) if (!Object.is(a[i], b[i])) return false
    return true
  }
  const flushSync = () => {
    let guard = 0
    while (dirty.size > 0 && guard < 32) {
      guard += 1
      const batch = [...dirty]
      dirty.clear()
      for (const root of batch) if (roots.has(root)) root.render()
    }
  }
  const record = (slot, kind) => {
    const index = slot.cursor++
    if (slot.hookKinds !== null) {
      if (slot.hookKinds[index] !== kind) {
        throw new Error(`hook order changed at ${index}: ${slot.hookKinds[index]} -> ${kind}`)
      }
    } else {
      slot.pendingKinds.push(kind)
    }
    return index
  }
  const React = {
    Fragment: 'Fragment',
    createElement(type, props, ...children) {
      return { type, props: props ?? {}, children: children.flat() }
    },
    useState(initial) {
      const slot = current
      const index = record(slot, 'useState')
      if (!(index in slot.state)) slot.state[index] = typeof initial === 'function' ? initial() : initial
      const set = value => {
        const next = typeof value === 'function' ? value(slot.state[index]) : value
        if (Object.is(next, slot.state[index])) return
        slot.state[index] = next
        dirty.add(slot)
        if (scheduled) return
        scheduled = true
        queueMicrotask(() => { scheduled = false; flushSync() })
      }
      return [slot.state[index], set]
    },
    useRef(initial) {
      const slot = current
      const index = record(slot, 'useRef')
      if (!(index in slot.refs)) slot.refs[index] = { current: initial }
      return slot.refs[index]
    },
    useMemo(factory, deps) {
      const slot = current
      const index = record(slot, 'useMemo')
      const prev = slot.memo[index]
      if (prev !== undefined && sameDeps(prev.deps, deps)) return prev.value
      const value = factory()
      slot.memo[index] = { value, deps }
      return value
    },
    useCallback(fn, deps) {
      const slot = current
      const index = record(slot, 'useCallback')
      const prev = slot.memo[index]
      if (prev !== undefined && sameDeps(prev.deps, deps)) return prev.value
      slot.memo[index] = { value: fn, deps }
      return fn
    },
    useEffect(fn, deps) {
      const slot = current
      const index = record(slot, 'useEffect')
      const prev = slot.effectDeps[index]
      slot.effects[index] = { fn, run: prev === undefined || !sameDeps(prev, deps) }
      slot.effectDeps[index] = deps
    },
  }
  const mount = (component, initialProps) => {
    let props = initialProps
    let tree = null
    const instance = {
      state: {}, refs: {}, memo: {}, effects: {}, effectDeps: {}, cursor: 0,
      hookKinds: null, pendingKinds: [], cleanups: {},
      render() {
        instance.cursor = 0
        if (instance.hookKinds === null) instance.pendingKinds = []
        const prev = current
        current = instance
        try {
          tree = component(props)
          if (instance.hookKinds === null) instance.hookKinds = instance.pendingKinds
          else if (instance.cursor !== instance.hookKinds.length) {
            throw new Error(`hook count changed: ${instance.cursor} vs ${instance.hookKinds.length}`)
          }
        } finally {
          current = prev
        }
        for (const [index, effect] of Object.entries(instance.effects)) {
          if (effect.run !== true) continue
          const cleanup = instance.cleanups[index]
          if (typeof cleanup === 'function') cleanup()
          delete instance.cleanups[index]
          const produced = effect.fn()
          if (typeof produced === 'function') instance.cleanups[index] = produced
        }
      },
    }
    roots.add(instance)
    instance.render()
    return {
      get tree() { return tree },
      update(next) { props = next; instance.render() },
      unmount() {
        roots.delete(instance)
        dirty.delete(instance)
        for (const cleanup of Object.values(instance.cleanups)) if (typeof cleanup === 'function') cleanup()
        instance.cleanups = {}
      },
    }
  }
  const flush = async () => {
    for (let i = 0; i < 5; i += 1) {
      await new Promise(resolve => setImmediate(resolve))
      flushSync()
    }
  }
  return { React, mount, flush }
}

console.log(`\nALL V1.1.0 BATCH 2 FEATURE CHECKS PASSED (${passed})`)
