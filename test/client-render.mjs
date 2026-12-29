/**
 * Mount the plugin's real components in a miniature React runtime and assert
 * observable behaviour: PowerToys-style modular settings page, per-feature live
 * toggles without page reload, persistence & zero-loss migration from legacy
 * `dsh-workbench` (`localStorage` + `IndexedDB`), `Ctrl/Cmd+Shift+F`
 * pass-through & highlight cleanup, timer lifecycles, and one-click reset.
 *
 * Usage: node test/client-render.mjs
 */
import { readFileSync } from 'node:fs'
import { createContext, runInContext } from 'node:vm'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const source = readFileSync(join(here, '..', 'lib', 'client.js'), 'utf8')

/* ==================================================================== */
/* miniature React (supports multiple simultaneously mounted roots)     */
/* ==================================================================== */

function createMiniReact() {
  let current = null
  const mountedRoots = new Set()
  const dirtyRoots = new Set()
  let flushScheduled = false

  function flushSync() {
    let guard = 0
    while (dirtyRoots.size > 0 && guard < 32) {
      guard += 1
      const batch = [...dirtyRoots]
      dirtyRoots.clear()
      for (const root of batch) {
        if (mountedRoots.has(root)) root.render()
      }
    }
  }

  function scheduleRerender(slot) {
    dirtyRoots.add(slot)
    if (flushScheduled) return
    flushScheduled = true
    queueMicrotask(() => {
      flushScheduled = false
      flushSync()
    })
  }

  function sameDeps(left, right) {
    if (left === undefined || right === undefined) return left === right
    if (left.length !== right.length) return false
    for (let index = 0; index < left.length; index += 1) {
      if (!Object.is(left[index], right[index])) return false
    }
    return true
  }

  function recordHook(slot, kind) {
    const index = slot.cursor++
    if (slot.hookKinds !== null) {
      if (index >= slot.hookKinds.length) {
        throw new Error(`React Rules of Hooks violation (#310): rendered more hooks than during the previous render (extra ${kind} at #${index})`)
      }
      if (slot.hookKinds[index] !== kind) {
        throw new Error(`React Rules of Hooks violation: hook order changed at #${index} (${slot.hookKinds[index]} -> ${kind})`)
      }
    } else {
      slot.pendingHookKinds.push(kind)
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
      const index = recordHook(slot, 'useState')
      if (!(index in slot.state)) {
        slot.state[index] = typeof initial === 'function' ? initial() : initial
      }
      const set = value => {
        const next = typeof value === 'function' ? value(slot.state[index]) : value
        if (Object.is(next, slot.state[index])) return
        slot.state[index] = next
        scheduleRerender(slot)
      }
      return [slot.state[index], set]
    },
    useRef(initial) {
      const slot = current
      const index = recordHook(slot, 'useRef')
      if (!(index in slot.refs)) slot.refs[index] = { current: initial }
      return slot.refs[index]
    },
    useMemo(factory, deps) {
      const slot = current
      const index = recordHook(slot, 'useMemo')
      const previous = slot.memo[index]
      if (previous !== undefined && sameDeps(previous.deps, deps)) return previous.value
      const value = factory()
      slot.memo[index] = { value, deps }
      return value
    },
    useCallback(fn, deps) {
      const slot = current
      const index = recordHook(slot, 'useCallback')
      const previous = slot.memo[index]
      if (previous !== undefined && sameDeps(previous.deps, deps)) return previous.value
      slot.memo[index] = { value: fn, deps }
      return fn
    },
    useEffect(fn, deps) {
      const slot = current
      const index = recordHook(slot, 'useEffect')
      const previous = slot.effectDeps[index]
      slot.effects[index] = { fn, run: previous === undefined || !sameDeps(previous, deps) }
      slot.effectDeps[index] = deps
    },
  }

  function mount(component, initialProps) {
    let props = initialProps
    let tree = null
    const instance = {
      state: {},
      refs: {},
      memo: {},
      effects: {},
      effectDeps: {},
      cursor: 0,
      hookKinds: null,
      pendingHookKinds: [],
      cleanups: {},
      render() {
        instance.cursor = 0
        if (instance.hookKinds === null) instance.pendingHookKinds = []
        const previous = current
        current = instance
        try {
          tree = component(props)
          if (instance.hookKinds === null) {
            instance.hookKinds = instance.pendingHookKinds
          } else if (instance.cursor !== instance.hookKinds.length) {
            throw new Error(`React Rules of Hooks violation (#310): rendered fewer hooks than expected (${instance.cursor} vs ${instance.hookKinds.length})`)
          }
        } finally {
          current = previous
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

    mountedRoots.add(instance)
    instance.render()
    return {
      get tree() { return tree },
      update(nextProps) { props = nextProps; instance.render() },
      unmount() {
        mountedRoots.delete(instance)
        dirtyRoots.delete(instance)
        for (const cleanup of Object.values(instance.cleanups)) {
          if (typeof cleanup === 'function') cleanup()
        }
        instance.cleanups = {}
      },
    }
  }

  async function flush() {
    for (let i = 0; i < 4; i += 1) {
      await new Promise(resolve => setImmediate(resolve))
      flushSync()
    }
  }

  return { React, mount, flush }
}

/* ==================================================================== */
/* fake IndexedDB (optional, for custom audio clip migration tests)     */
/* ==================================================================== */

function createFakeIndexedDB(initialDbs = {}, { exposeDatabases = true } = {}) {
  const dbs = new Map()
  for (const [dbName, stores] of Object.entries(initialDbs)) {
    const storeMap = new Map()
    for (const [storeName, entries] of Object.entries(stores)) {
      storeMap.set(storeName, new Map(Object.entries(entries)))
    }
    dbs.set(dbName, storeMap)
  }
  const openedNames = []

  function makeDbHandle(storeMap) {
    return {
      objectStoreNames: {
        contains: name => storeMap.has(name),
      },
      createObjectStore(name) {
        if (!storeMap.has(name)) storeMap.set(name, new Map())
      },
      transaction(storeName) {
        const tx = {
          oncomplete: null,
          onerror: null,
          objectStore() {
            const entries = storeMap.get(storeName)
            return {
              get(key) {
                const req = { result: undefined, onsuccess: null, onerror: null }
                queueMicrotask(() => {
                  req.result = entries?.get(key)
                  req.onsuccess?.()
                })
                return req
              },
              put(value, key) {
                entries?.set(key, value)
                queueMicrotask(() => tx.oncomplete?.())
              },
              delete(key) {
                entries?.delete(key)
                queueMicrotask(() => tx.oncomplete?.())
              },
            }
          },
        }
        return tx
      },
      close() {},
    }
  }

  const indexedDB = {
    open(dbName) {
      openedNames.push(dbName)
      const isNew = !dbs.has(dbName)
      if (isNew) dbs.set(dbName, new Map())
      const storeMap = dbs.get(dbName)
      const handle = makeDbHandle(storeMap)
      const req = { result: handle, onupgradeneeded: null, onsuccess: null, onerror: null }
      queueMicrotask(() => {
        if (isNew) req.onupgradeneeded?.()
        req.onsuccess?.()
      })
      return req
    },
  }
  if (exposeDatabases) {
    indexedDB.databases = async () => [...dbs.keys()].map(name => ({ name, version: 1 }))
  }

  return { indexedDB, dbs, openedNames }
}

/* ==================================================================== */
/* reusable plugin host harness                                         */
/* ==================================================================== */

function loadPlugin(initialStorage = {}, options = {}) {
  const { React, mount, flush } = createMiniReact()

  let nextTimerId = 1
  const timers = new Map()
  const setIntervalStub = (fn, ms) => {
    const id = nextTimerId++
    timers.set(id, { fn, ms, kind: 'interval' })
    return id
  }
  const setTimeoutStub = (fn, ms) => {
    const id = nextTimerId++
    timers.set(id, { fn, ms, kind: 'timeout' })
    return id
  }
  const clearTimerStub = id => { timers.delete(id) }

  const audioLog = []
  const playedAudioUrls = []
  class FakeParam {
    constructor(name) { this.name = name; this.value = 0 }
    setValueAtTime(v) { this.value = v; return this }
    exponentialRampToValueAtTime(v) { this.value = v; return this }
    linearRampToValueAtTime(v) { this.value = v; return this }
  }
  class FakeGain {
    constructor() { this.gain = new FakeParam('gain') }
    connect(node) { return node }
  }
  class FakeOsc {
    constructor(ctx) {
      this.ctx = ctx
      this.type = 'sine'
      this.frequency = new FakeParam('frequency')
    }
    connect(node) { return node }
    start(at) { audioLog.push({ kind: 'start', type: this.type, freq: this.frequency.value, at }) }
    stop() {}
  }
  class FakeAudioContext {
    constructor() {
      this.state = 'running'
      this.currentTime = 0
      this.destination = {}
    }
    createOscillator() { const osc = new FakeOsc(this); this.lastOsc = osc; return osc }
    createGain() { return new FakeGain() }
    resume() { this.state = 'running'; return Promise.resolve() }
  }
  class FakeAudio {
    constructor(src) { this.src = src; this.volume = 1 }
    play() { playedAudioUrls.push({ src: this.src, volume: this.volume }); return Promise.resolve() }
  }

  const registrations = []
  const shortcuts = []
  const storage = new Map(Object.entries(initialStorage))
  const windowListeners = new Map()
  const documentListeners = new Map()
  const highlights = new Map()
  const observers = []
  let reloadCalls = 0
  const fetchLog = []
  const idb = options.indexedDB !== undefined ? options.indexedDB : null

  function addListener(map, type, fn) {
    if (!map.has(type)) map.set(type, new Set())
    map.get(type).add(fn)
  }
  function removeListener(map, type, fn) {
    map.get(type)?.delete(fn)
  }
  function dispatchTo(map, event) {
    for (const fn of [...(map.get(event.type) ?? [])]) fn(event)
  }

  const textParent = {
    tagName: 'P',
    closest: () => null,
    checkVisibility: () => true,
    parentElement: null,
  }
  const textNode = {
    nodeValue: 'hello powertoys world and powertoys again',
    parentElement: textParent,
  }
  const chatColumn = {
    parentElement: null,
    getBoundingClientRect: () => ({ top: 0, bottom: 600, height: 600, width: 800 }),
    scrollTop: 0,
    scrollHeight: 600,
    clientHeight: 600,
    dispatchEvent() {},
    scrollTo() {},
    addEventListener() {},
    removeEventListener() {},
  }

  class FakeHighlight {
    constructor(...ranges) { this.ranges = ranges }
  }

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb
      this.connected = false
      observers.push(this)
    }
    observe() { this.connected = true }
    disconnect() { this.connected = false }
  }

  class FakeCustomEvent {
    constructor(type, init) {
      this.type = type
      this.detail = init?.detail
    }
  }

  const windowStub = {
    localStorage: {
      getItem: key => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key),
    },
    addEventListener: (type, fn) => addListener(windowListeners, type, fn),
    removeEventListener: (type, fn) => removeListener(windowListeners, type, fn),
    dispatchEvent: event => { dispatchTo(windowListeners, event); return true },
    getSelection: () => null,
    AudioContext: FakeAudioContext,
    Audio: FakeAudio,
    CSS: { highlights },
    Highlight: FakeHighlight,
    location: { reload() { reloadCalls += 1 } },
    innerWidth: 1440,
    innerHeight: 900,
    ...(idb !== null ? { indexedDB: idb.indexedDB } : {}),
  }
  windowStub.__ModuleLoader__ = {
    load(definition) { windowStub.__loaded = definition },
  }

  const downloadedFiles = []
  const copiedTexts = []
  const outlineNodes = Array.isArray(options.outlineNodes) ? options.outlineNodes : []
  chatColumn.querySelectorAll = selector => {
    if (typeof selector !== 'string') return []
    const wantsUser = selector.includes('data-chat-flow-kind="user"')
    const wantsError = selector.includes('data-tool-status="error"')
    return outlineNodes.filter(node => (wantsUser && node.kind === 'question') || (wantsError && node.kind === 'error'))
  }

  const documentStub = {
    head: null,
    body: chatColumn,
    documentElement: {},
    scrollingElement: chatColumn,
    getElementById: () => null,
    createElement: tag => {
      if (tag === 'a') {
        const anchor = {
          href: '',
          download: '',
          style: {},
          click() { downloadedFiles.push({ href: this.href, download: this.download }) },
          remove() {},
        }
        return anchor
      }
      return { style: {}, setAttribute() {}, select() {}, remove() {} }
    },
    querySelector: () => chatColumn,
    addEventListener: (type, fn) => addListener(documentListeners, type, fn),
    removeEventListener: (type, fn) => removeListener(documentListeners, type, fn),
    createTreeWalker: () => {
      let yielded = false
      return {
        nextNode() {
          if (yielded) return null
          yielded = true
          return textNode
        },
      }
    },
    createRange: () => ({
      startContainer: textNode,
      selectNodeContents() {},
      setStart(node, offset) { this.startContainer = node; this.startOffset = offset },
      setEnd(node, offset) { this.endContainer = node; this.endOffset = offset },
      getClientRects: () => [{ width: 40, height: 16, top: 100, bottom: 116 }],
      getBoundingClientRect: () => ({ width: 40, height: 16, top: 100, bottom: 116 }),
    }),
  }
  chatColumn.appendChild = () => {}

  const sandbox = {
    window: windowStub,
    document: documentStub,
    navigator: {
      clipboard: {
        async writeText(value) { copiedTexts.push(String(value)) },
      },
    },
    Blob,
    URLSearchParams,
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
    WheelEvent: class { constructor(type) { this.type = type } },
    getComputedStyle: () => ({ overflowY: 'visible' }),
    FileReader: class { readAsDataURL() { this.onerror?.() } },
    // The turn-end runtime queries/posts to the host's shutdown route; record
    // every call instead of reaching the network.
    fetch: async (url, init) => {
      fetchLog.push({ url, init })
      if (typeof options.fetchHandler === 'function') return options.fetchHandler(url, init)
      if (!init || (init.method ?? 'GET').toUpperCase() === 'GET') {
        if (String(url).includes('export-md')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              filename: '测试会话-20261204-0930.md',
              markdown: '# 测试会话\n\n## 👤 用户\n\n你好\n\n## 🤖 助手\n\n收到\n',
            }),
          }
        }
        if (String(url).includes('lifecycle')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              platform: 'win32',
              mode: 'desktop',
              capabilities: {
                reload: { supported: true, reason: '' },
                restart: { supported: true, reason: '' },
                quit: { supported: true, reason: '' },
              },
            }),
          }
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            platform: 'win32',
            supported: true,
            capabilities: {
              shutdown: { supported: true, reason: '' },
              sleep: { supported: true, reason: '' },
              hibernate: { supported: true, reason: '' },
            },
            scheduled: null,
          }),
        }
      }
      const parsed = typeof init.body === 'string' ? JSON.parse(init.body) : {}
      if (parsed.cancel === true) {
        return { ok: true, status: 200, json: async () => ({ cancelled: true, message: '', scheduled: null }) }
      }
      const delay = Number.isFinite(parsed.delaySeconds) ? parsed.delaySeconds : 60
      return {
        ok: true,
        status: 200,
        json: async () => ({ scheduled: { at: Date.now() + delay * 1000, delaySeconds: delay } }),
      }
    },
    URL,
  }
  sandbox.globalThis = sandbox

  const context = createContext(sandbox)
  runInContext(source, context, { filename: 'client.js' })

  const definition = windowStub.__loaded
  const exported = definition.factory(name => {
    if (name === 'react') return React
    throw new Error(`unexpected require(${name})`)
  })

  function recordRegistration(options, component) {
    const entry = { ...options, component }
    registrations.push(entry)
    return entry
  }

  const openedSessions = []
  const sseSources = []
  class FakeEventSource {
    constructor(url) {
      this.url = url
      this.listeners = new Map()
      this.closed = false
      sseSources.push(this)
    }
    addEventListener(name, fn) {
      if (!this.listeners.has(name)) this.listeners.set(name, new Set())
      this.listeners.get(name).add(fn)
    }
    emit(name, payload) {
      const ev = { data: typeof payload === 'string' ? payload : JSON.stringify(payload) }
      for (const fn of this.listeners.get(name) ?? []) fn(ev)
      if (name === 'message' && typeof this.onmessage === 'function') this.onmessage(ev)
    }
    close() {
      this.closed = true
    }
  }
  windowStub.EventSource = FakeEventSource

  const ctx = {
    uiWorkspace: {
      openSession(id) { openedSessions.push(id) },
    },
    effect(factory) { const dispose = factory(); return () => { if (typeof dispose === 'function') dispose() } },
    inject(services, factory) {
      if (services.includes('shortcuts')) {
        factory({
          effect: ctx.effect,
          shortcuts: {
            register(spec) {
              shortcuts.push(spec)
              return { dispose() {} }
            },
          },
        })
        return
      }
      factory(ctx)
    },
    slots: {
      inject(name, factory) {
        const scope = { register: (options, component) => recordRegistration(options, component) }
        const produced = factory(scope)
        if (produced !== null && typeof produced === 'object' && typeof produced.next === 'function') {
          for (const _ of produced) { /* registration already recorded */ }
        }
        return produced
      },
      register(options, component) { return recordRegistration(options, component) },
    },
  }

  exported.apply(ctx)

  const byId = Object.fromEntries(registrations.map(entry => [entry.id, entry]))

  return {
    mount,
    flush,
    byId,
    shortcuts,
    storage,
    timers,
    audioLog,
    playedAudioUrls,
    windowListeners,
    documentListeners,
    highlights,
    observers,
    windowStub,
    idb,
    fetchLog,
    downloadedFiles,
    copiedTexts,
    openedSessions,
    sseSources,
    getReloadCalls: () => reloadCalls,
    dispatchFindOpen(seed = '') {
      windowStub.dispatchEvent(new FakeCustomEvent('dsh-powertoys:find-open', { detail: { seed } }))
    },
    dispatchKeyDown(init) {
      let prevented = false
      let stopped = false
      const event = {
        type: 'keydown',
        defaultPrevented: false,
        isComposing: false,
        repeat: false,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        altKey: false,
        code: '',
        ...init,
        preventDefault() { prevented = true; this.defaultPrevented = true },
        stopPropagation() { stopped = true },
      }
      dispatchTo(windowListeners, event)
      return { prevented, stopped }
    },
  }
}

/* ==================================================================== */
/* assertion helpers                                                    */
/* ==================================================================== */

let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures += 1
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}: ${JSON.stringify(actual)}${ok ? '' : ` (expected ${JSON.stringify(expected)})`}`)
}

function find(node, predicate, out = []) {
  if (node === null || node === undefined) return out
  if (Array.isArray(node)) { for (const child of node) find(child, predicate, out); return out }
  if (typeof node !== 'object') return out
  if (predicate(node)) out.push(node)
  for (const child of node.children ?? []) find(child, predicate, out)
  return out
}

function getModuleCheckbox(tree, moduleId) {
  return find(tree, n => n.type === 'input' && n.props.type === 'checkbox' && n.props['data-module'] === moduleId)[0]
}

/* ==================================================================== */
/* 1. settings page (PowerToys modular UI)                              */
/* ==================================================================== */

const host = loadPlugin()
const { mount, flush, byId, shortcuts, storage, timers, audioLog, highlights, observers } = host

console.log('settings page:')
const settingsEntry = byId['powertoys']
check('settings entry exists', settingsEntry !== undefined, true)

const settings = mount(settingsEntry.component, { close() {} })
const tree = settings.tree

const inputs = find(tree, n => n.type === 'input').map(n => n.props)
const moduleCheckboxes = inputs.filter(p => p.type === 'checkbox' && p['data-module'] !== undefined)
const moduleIds = ['duration', 'explorer', 'find', 'exportMd', 'reload', 'alert', 'turnEnd', 'watchdog', 'snippets', 'commandPalette', 'reminders', 'remoteNotify']
check('has one toggle per module', moduleCheckboxes.length, 12)
// Category grouping decides render order, so compare as a set: the intent is
// coverage, not a fixed sequence.
check('covers every module id', [...moduleCheckboxes.map(p => p['data-module'])].sort(), [...moduleIds].sort())
check('core modules default to on and opt-in remoteNotify defaults to off', moduleCheckboxes.every(p => (p['data-module'] === 'remoteNotify' ? p.checked === false : p.checked === true)), true)

const cards = find(tree, n => n.props?.className === 'dsh-powertoys-module')
check('renders one card per module', cards.length, 12)
check('every module card has a title and description', cards.every(card =>
  find(card, n => n.type === 'b').length >= 1 && find(card, n => n.type === 'small').length >= 1,
), true)

/* ---- level 2/3/4 navigation: category groups → module cards → detail ---- */

const catGroups = find(tree, n => n.props?.['data-settings-cat-group'] !== undefined)
check('groups modules under semantic categories (level 2)', catGroups.length, 4)
check('every category group starts expanded', catGroups.every(g => g.props['data-collapsed'] === 'false'), true)
check('every category group exposes a collapse control', catGroups.every(g =>
  find(g, n => n.props?.['data-settings-cat-toggle'] !== undefined).length === 1,
), true)

// Only modules with dedicated sub-settings expose a detail expander.
const detailModuleIds = [
  'alert', 'commandPalette', 'exportMd', 'find',
  'reminders', 'remoteNotify', 'snippets', 'turnEnd', 'watchdog',
]
const expanders = find(tree, n => n.props?.['data-settings-module-toggle'] !== undefined)
check('only modules with sub-settings expose a detail expander', expanders.map(e => e.props['data-settings-module-toggle']).sort(), [...detailModuleIds].sort())
check('detail panels start open', expanders.every(e => e.props['aria-expanded'] === 'true'), true)

// Collapsing a category hides its cards; expanding restores them.
{
  const guardGroup = catGroups.find(g => g.props['data-settings-cat-group'] === 'guard')
  const guardToggle = find(guardGroup, n => n.props?.['data-settings-cat-toggle'] === 'guard')[0]
  guardToggle.props.onClick()
  await flush()
  const afterCollapse = find(settings.tree, n => n.props?.['data-settings-cat-group'] === 'guard')[0]
  check('collapsing a category hides its module cards', afterCollapse.props['data-collapsed'], 'true')
  check('collapsed category keeps no module cards inside', find(afterCollapse, n => n.props?.className === 'dsh-powertoys-module').length, 0)
  find(afterCollapse, n => n.props?.['data-settings-cat-toggle'] === 'guard')[0].props.onClick()
  await flush()
  const afterExpand = find(settings.tree, n => n.props?.['data-settings-cat-group'] === 'guard')[0]
  check('expanding a category restores its module cards', find(afterExpand, n => n.props?.className === 'dsh-powertoys-module').length > 0, true)
}

// Collapsing one module hides only that module's detail panel.
{
  const findExpander = find(settings.tree, n => n.props?.['data-settings-module-toggle'] === 'find')[0]
  findExpander.props.onClick()
  await flush()
  const after = find(settings.tree, n => n.props?.['data-settings-module-toggle'] === 'find')[0]
  check('collapsing a module marks its detail closed', after.props['aria-expanded'], 'false')
  const otherOpen = find(settings.tree, n => n.props?.['data-settings-module-toggle'] !== undefined)
    .filter(n => n.props['aria-expanded'] === 'true')
  check('other module detail panels stay open', otherOpen.length, detailModuleIds.length - 1)
  find(settings.tree, n => n.props?.['data-settings-module-toggle'] === 'find')[0].props.onClick()
  await flush()
}

// The alert module contributes two numeric fields; the turn-end module adds
// three more (repeat interval, repeat cap, shutdown delay); watchdog adds one (budgetTokens).
const numberInputs = inputs.filter(p => p.type === 'number')
check('alert module has two number fields', numberInputs.slice(0, 2).length, 2)
check('turn-end + watchdog add four number fields', numberInputs.length, 6)
check('has a volume slider', inputs.filter(p => p.type === 'range').length, 1)
check('interval defaults to 15s', numberInputs[0]?.value, 15)
check('volume defaults to 60%', inputs.find(p => p.type === 'range')?.value, 0.6)

const selects = find(tree, n => n.type === 'select')
check('sound, export format, power-action, watchdog sensitivity, badge size, remote provider, and privacy pickers present', selects.length, 7)
const soundSelect = find(find(tree, n => n.props?.['data-module'] === 'alert')[0], n => n.type === 'select')[0]
check('offers 4 sounds (3 built-in + custom)', soundSelect.children.length, 4)
const powerSelect = find(tree, n => n.props?.['data-role'] === 'turnend-power-action')[0]
check('offers 3 power actions (shutdown/sleep/hibernate)', powerSelect.children.length, 3)

const aboutRows = find(tree, n => n.props?.className === 'dsh-powertoys-about-row')
const aboutLinks = find(tree, n => n.type === 'a' && n.props?.className === 'dsh-powertoys-gh-badge')
check('settings footer splits GitHub and Bilibili links into 2 rows', aboutRows.length, 2)
check('settings footer renders 2 GitHub-style badges', aboutLinks.length, 2)
check('GitHub badge links to author profile', aboutLinks[0]?.props?.href, 'https://github.com/SparkforDream')
check('Bilibili badge links to author profile', aboutLinks[1]?.props?.href, 'https://space.bilibili.com/178820690')
check('author badges open safely with noopener noreferrer', aboutLinks.every(a => a.props.target === '_blank' && a.props.rel === 'noopener noreferrer'), true)

const buttons = find(tree, n => n.type === 'button').map(n => n.children[0])
check('has a preview button', buttons.includes('试听'), true)
check('has an import button', buttons.includes('导入音效'), true)
check('has a reset button', buttons.includes('恢复默认'), true)
check('has hidden file inputs for custom audio clip and JSON config import', inputs.filter(p => p.type === 'file').length, 2)

/* ==================================================================== */
/* 2. config persistence & clamping                                     */
/* ==================================================================== */

console.log('\nconfig persistence:')
const intervalInput = inputs.find(p => p.type === 'number')
intervalInput.onChange({ target: { value: '7' } })
await flush()
const storedNotify = JSON.parse(storage.get('dsh-powertoys:notify') ?? '{}')
check('interval is written to localStorage', storedNotify.intervalSec, 7)
check('other fields survive the write', storedNotify.volume, 0.6)
check('out-of-range interval is clamped', (() => {
  intervalInput.onChange({ target: { value: '99999' } })
  return JSON.parse(storage.get('dsh-powertoys:notify')).intervalSec
})(), 600)
await flush()

// Reset via the settings button before live toggle tests.
{
  const resetBtn = find(settings.tree, n => n.type === 'button' && n.children[0] === '恢复默认')[0]
  check('reset button is reachable', resetBtn !== undefined, true)
  resetBtn.props.onClick()
  await flush()
}

/* ==================================================================== */
/* 3. live toggle: duration (PowerToysBadge)                            */
/* ==================================================================== */

console.log('\nlive toggle — duration:')
timers.clear()
let requestedProjectionKey = null
const badgeProps = {
  useProjection: key => {
    requestedProjectionKey = key
    return {
      aiWorkingMs: 12000,
      busyMs: 12000,
      llmMs: 8000,
      toolMs: 4000,
      askMs: 0,
      asks: 0,
      toolCalls: 1,
      steps: 1,
      turns: 1,
      tools: { pwsh: { calls: 1, ms: 4000 } },
      approvals: 0,
      approvalMs: 0,
      approvalByTool: {},
      openStep: { start: Date.now() - 3000 },
    }
  },
  useChat: () => undefined,
}
const badge = mount(byId['powertoys:duration'].component, badgeProps)
check('badge queries powertoysStats projection', requestedProjectionKey, 'powertoysStats')
check('badge renders when enabled', find(badge.tree, n => n.props?.className === 'dsh-powertoys-badge').length, 1)
check('live 1s interval is running while openStep is active', timers.size, 1)

// Open popover before disabling.
find(badge.tree, n => n.props?.className === 'dsh-powertoys-badge')[0].props.onClick()
await flush()
check('popover dialog opens on click', find(badge.tree, n => n.props?.role === 'dialog').length, 1)

// Toggle duration OFF live.
getModuleCheckbox(settings.tree, 'duration').props.onChange({ target: { checked: false } })
await flush()
check('duration toggle persisted to dsh-powertoys:features', JSON.parse(storage.get('dsh-powertoys:features')).duration, false)
check('PowerToysBadge renders null when disabled', badge.tree, null)
check('1s setInterval cleared immediately when disabled', timers.size, 0)

// Toggle duration back ON live: badge returns, popover stays closed, interval resumes.
getModuleCheckbox(settings.tree, 'duration').props.onChange({ target: { checked: true } })
await flush()
check('PowerToysBadge reappears when re-enabled', find(badge.tree, n => n.props?.className === 'dsh-powertoys-badge').length, 1)
check('popover stays closed after re-enable', find(badge.tree, n => n.props?.role === 'dialog').length, 0)
check('1s setInterval resumes when re-enabled', timers.size, 1)
badge.unmount()
timers.clear()

/* ==================================================================== */
/* 4. live toggle: explorer & reload                                    */
/* ==================================================================== */

console.log('\nlive toggle — explorer & reload:')
const explorer = mount(byId['powertoys:explorer'].component, {
  useSessions: selector => selector({ byId: { s1: { cwd: 'D:\\workspace\\dsh-powertoys' } } }),
  sessionId: 's1',
})
const reload = mount(byId['powertoys:reload'].component, {})

check('ExplorerButton renders when enabled', find(explorer.tree, n => n.type === 'button').length, 1)
const reloadTrigger = find(reload.tree, n => n.props?.['data-role'] === 'reload-menu-trigger')
check('ReloadButton renders one trigger icon button initially', reloadTrigger.length, 1)
check('ReloadButton class is dsh-powertoys-icon', reloadTrigger[0].props.className, 'dsh-powertoys-icon')
check('does not reload until menu item clicked', host.getReloadCalls(), 0)
reloadTrigger[0].props.onClick()
await host.flush()
check('clicking ReloadButton opens Liquid Glass dropdown menu',
  find(reload.tree, n => n.props?.['data-role'] === 'reload-menu').length, 1)
find(reload.tree, n => n.props?.['data-role'] === 'reload-action-refresh')[0].props.onClick()
check('clicking 刷新页面 in dropdown reloads the document', host.getReloadCalls(), 1)
// Close dropdown so button-count checks below reflect closed state.
find(reload.tree, n => n.props?.['data-role'] === 'reload-menu-trigger')[0].props.onClick()
await host.flush()

getModuleCheckbox(settings.tree, 'explorer').props.onChange({ target: { checked: false } })
await flush()
check('ExplorerButton renders null when disabled', explorer.tree, null)
check('ReloadButton unaffected when only explorer is off', find(reload.tree, n => n.type === 'button').length, 1)

getModuleCheckbox(settings.tree, 'reload').props.onChange({ target: { checked: false } })
await flush()
check('ReloadButton renders null when disabled', reload.tree, null)

getModuleCheckbox(settings.tree, 'explorer').props.onChange({ target: { checked: true } })
getModuleCheckbox(settings.tree, 'reload').props.onChange({ target: { checked: true } })
await flush()
check('ExplorerButton reappears when re-enabled', find(explorer.tree, n => n.type === 'button').length, 1)
check('ReloadButton reappears when re-enabled', find(reload.tree, n => n.type === 'button').length, 1)
explorer.unmount()
reload.unmount()

/* ==================================================================== */
/* 5. live toggle: find (Button, Bar, Highlights, Observer, Keys)       */
/* ==================================================================== */

console.log('\nlive toggle — find:')
const findBtn = mount(byId['powertoys:find'].component, {})
const findBar = mount(byId['powertoys:find-bar'].component, {})
const findShortcut = shortcuts.find(s => s.id === 'powertoys.find')

check('FindButton renders when enabled', find(findBtn.tree, n => n.type === 'button').length, 1)
check('FindBar starts closed', findBar.tree, null)
check('powertoys.find shortcut resolves handled when enabled', findShortcut?.resolve?.()?.status, 'handled')

// Ctrl+Shift+F opens bar when enabled and consumes key event.
const keyWhileOn = host.dispatchKeyDown({ ctrlKey: true, shiftKey: true, code: 'KeyF' })
await flush()
check('Ctrl+Shift+F calls preventDefault when enabled', keyWhileOn.prevented, true)
check('Ctrl+Shift+F calls stopPropagation when enabled', keyWhileOn.stopped, true)
check('FindBar opens on Ctrl+Shift+F', find(findBar.tree, n => n.props?.role === 'search').length, 1)

// Seed a query so ranges are collected and highlights painted.
host.dispatchFindOpen('powertoys')
await flush()
check('CSS highlight all painted while open', highlights.has('dsh-powertoys-find'), true)
check('CSS highlight current painted while open', highlights.has('dsh-powertoys-find-current'), true)
check('MutationObserver is connected while FindBar is open', observers.some(o => o.connected), true)

// Toggle find OFF live.
getModuleCheckbox(settings.tree, 'find').props.onChange({ target: { checked: false } })
await flush()
check('FindButton renders null when disabled', findBtn.tree, null)
check('FindBar closes and renders null when disabled', findBar.tree, null)
check('CSS highlight all cleared on disable', highlights.has('dsh-powertoys-find'), false)
check('CSS highlight current cleared on disable', highlights.has('dsh-powertoys-find-current'), false)
check('all MutationObservers disconnected on disable', observers.every(o => !o.connected), true)
check('powertoys.find shortcut resolves unhandled when disabled', findShortcut?.resolve?.()?.status, 'unhandled')

// Ctrl+Shift+F and Cmd+Shift+F MUST pass through untouched when find is disabled.
const ctrlPass = host.dispatchKeyDown({ ctrlKey: true, shiftKey: true, code: 'KeyF' })
const metaPass = host.dispatchKeyDown({ metaKey: true, shiftKey: true, code: 'KeyF' })
await flush()
check('Ctrl+Shift+F does NOT preventDefault when find is off', ctrlPass.prevented, false)
check('Ctrl+Shift+F does NOT stopPropagation when find is off', ctrlPass.stopped, false)
check('Cmd+Shift+F does NOT preventDefault when find is off', metaPass.prevented, false)
check('Cmd+Shift+F does NOT stopPropagation when find is off', metaPass.stopped, false)
check('FindBar stays closed on shortcut while disabled', findBar.tree, null)

// Direct find-open event while disabled is ignored too.
host.dispatchFindOpen('powertoys')
await flush()
check('FindBar ignores find-open event while disabled', findBar.tree, null)

// Re-enable find live.
getModuleCheckbox(settings.tree, 'find').props.onChange({ target: { checked: true } })
await flush()
check('FindButton reappears when re-enabled', find(findBtn.tree, n => n.type === 'button').length, 1)
check('FindBar stays closed on re-enable until triggered', findBar.tree, null)
check('powertoys.find shortcut resolves handled again', findShortcut?.resolve?.()?.status, 'handled')
findBtn.unmount()
findBar.unmount()

/* ==================================================================== */
/* 6. live toggle: alert runtime & dsh-powertoys:notify sync            */
/* ==================================================================== */

console.log('\nalert runtime & live toggle:')
timers.clear()
audioLog.length = 0
const runtimeProps = pendingState => ({
  useSessionStatus: selector => selector(new Map([
    ['s1', { running: true, pendingInteraction: pendingState, completionUnread: false }],
  ])),
})

const alertEntry = byId['powertoys:alert']
const alertRuntime = mount(alertEntry.component, runtimeProps(undefined))
check('renders nothing', alertRuntime.tree, null)
check('no timer while idle', timers.size, 0)
check('no sound while idle', audioLog.length, 0)

alertRuntime.update(runtimeProps({ kind: 'approval' }))
await flush()
check('one repeating timer while a prompt is open', timers.size, 1)
const [, alertTimer] = [...timers.entries()][0]
check('timer interval matches the setting', alertTimer.ms, 15_000)
check('chime fired immediately (2 tones)', audioLog.length, 2)
check('chime is the rising two-note figure', audioLog.map(entry => entry.freq), [880, 1320])

alertRuntime.update(runtimeProps({ kind: 'approval' }))
check('unrelated re-render does not stack a second timer', timers.size, 1)

audioLog.length = 0
alertTimer.fn()
alertTimer.fn()
check('repeating alert keeps sounding', audioLog.length, 4)

// Live toggle alert OFF mid-wait: must immediately stop active timer & sync notify key.
audioLog.length = 0
getModuleCheckbox(settings.tree, 'alert').props.onChange({ target: { checked: false } })
await flush()
check('active alert timer cleared immediately when toggled off', timers.size, 0)
check('no sound played after alert toggled off', audioLog.length, 0)
check('dsh-powertoys:features records alert=false', JSON.parse(storage.get('dsh-powertoys:features')).alert, false)
check('dsh-powertoys:notify stays synced with enabled=false', JSON.parse(storage.get('dsh-powertoys:notify')).enabled, false)

// Alert sub-controls in settings should be disabled when alert is off.
const alertCardOff = find(settings.tree, n => n.props?.['data-module'] === 'alert')[0]
const alertNumbersOff = find(alertCardOff, n => n.type === 'input' && n.props.type === 'number')
const alertSelectOff = find(alertCardOff, n => n.type === 'select')[0]
const alertRangeOff = find(alertCardOff, n => n.type === 'input' && n.props.type === 'range')[0]
check('alert sub-settings number inputs disabled when off', alertNumbersOff.every(n => n.props.disabled === true), true)
check('alert sound select disabled when off', alertSelectOff.props.disabled, true)
check('alert volume slider disabled when off', alertRangeOff.props.disabled, true)

// Re-enabling alert while prompt is still open resumes immediately.
getModuleCheckbox(settings.tree, 'alert').props.onChange({ target: { checked: true } })
await flush()
check('alert timer resumes immediately when toggled back on', timers.size, 1)
check('alert chimes immediately on re-enable', audioLog.length, 2)

// Answering the prompt stops the timer.
alertRuntime.update(runtimeProps(undefined))
check('timer cleared once the prompt is answered', timers.size, 0)
alertRuntime.unmount()

/* ==================================================================== */
/* 7. one-click reset restores all 6 modules + alert settings           */
/* ==================================================================== */

console.log('\none-click reset:')
const reloadForReset = mount(byId['powertoys:reload'].component, {})
for (const id of moduleIds) {
  getModuleCheckbox(settings.tree, id).props.onChange({ target: { checked: false } })
}
find(settings.tree, n => n.type === 'input' && n.props.type === 'number')[0].props.onChange({ target: { value: '42' } })
await flush()
check('reload button hidden before reset', reloadForReset.tree, null)

const resetBtn = find(settings.tree, n => n.type === 'button' && n.children[0] === '恢复默认')[0]
resetBtn.props.onClick()
await flush()

const featuresAfterReset = JSON.parse(storage.get('dsh-powertoys:features'))
const notifyAfterReset = JSON.parse(storage.get('dsh-powertoys:notify'))
check('reset restores all modules to defaults', moduleIds.every(id => featuresAfterReset[id] === (id !== 'remoteNotify')), true)
check('reset restores notify.enabled to true', notifyAfterReset.enabled, true)
check('reset restores notify.intervalSec to 15', notifyAfterReset.intervalSec, 15)
check('reset immediately restores mounted components', find(reloadForReset.tree, n => n.type === 'button').length, 1)
reloadForReset.unmount()
settings.unmount()

/* ==================================================================== */
/* 7b. turn-end reminder + auto shutdown                                */
/* ==================================================================== */

console.log('\nturn-end reminder & shutdown:')
{
  // A dedicated load so this block's timers and fetch calls are its own.
  const host = loadPlugin()
  const panel = host.mount(host.byId['powertoys'].component, { close() {} })

  const armOf = role => find(panel.tree, n => n.type === 'input' && n.props['data-role'] === role)[0]
  const byRole = (tree, role) => find(tree, n => n.props?.['data-role'] === role)[0]
  const textOf = node => {
    if (node === null || node === undefined || typeof node === 'boolean') return ''
    if (typeof node === 'string' || typeof node === 'number') return String(node)
    if (Array.isArray(node)) return node.map(textOf).join('')
    return textOf(node.children)
  }

  check('turn-end alert arm starts off', armOf('turnend-alert-arm').props.checked, false)
  check('turn-end repeat defaults on (alarm mode)', armOf('turnend-alert-repeat').props.checked, true)
  check('turn-end shutdown arm starts off', armOf('turnend-shutdown-arm').props.checked, false)
  check('repeat control editable before arming (no deadlock)', armOf('turnend-alert-repeat').props.disabled, false)
  check('nothing written to localStorage for the intents',
    [...host.storage.keys()].filter(k => k.includes('turn-end') || k.includes('turnEnd')).length, 0)

  // Mount the runtime with two concurrent running sessions.
  const running = new Set(['s1', 's2'])
  const runtimeProps = () => ({
    useSessionStatus: selector => selector(new Map(
      [...running].map(id => [id, { running: true, pendingInteraction: undefined, completionUnread: false }]),
    )),
  })
  const runtime = host.mount(host.byId['powertoys:turnend'].component, runtimeProps())
  await host.flush()
  check('turn-end runtime renders nothing while idle & unarmed', runtime.tree, null)

  // Arm the reminder: armed status pill must immediately show up on main UI.
  armOf('turnend-alert-arm').props.onChange({ target: { checked: true } })
  await host.flush()
  check('arm is reflected immediately', armOf('turnend-alert-arm').props.checked, true)
  check('armed status pill renders in overlay', byRole(runtime.tree, 'turnend-armed-pill') !== undefined, true)
  check('no sound before the turn ends', host.audioLog.length, 0)

  // 1-click cancel from the armed pill disarms cleanly.
  byRole(runtime.tree, 'turnend-armed-cancel').props.onClick()
  await host.flush()
  check('armed pill cancel disarms alert', armOf('turnend-alert-arm').props.checked, false)
  check('overlay clears after cancelling armed pill', runtime.tree, null)

  // Re-arm alarm (repeating every 15s) and verify multi-session all-idle guard:
  // finishing only s2 while s1 is still running MUST NOT trigger prematurely.
  armOf('turnend-alert-arm').props.onChange({ target: { checked: true } })
  await host.flush()
  host.audioLog.length = 0
  running.delete('s2')
  runtime.update(runtimeProps())
  await host.flush()
  check('partial session finish does not fire alarm while another runs', host.audioLog.length, 0)
  check('alert stays armed while s1 still runs', armOf('turnend-alert-arm').props.checked, true)

  // Once s1 also finishes, all running sessions are idle -> alarm fires & popup opens.
  running.clear()
  runtime.update(runtimeProps())
  await host.flush()
  check('immediate chime when all running sessions finish', host.audioLog.length, 2)
  check('the arm disarms itself after firing', armOf('turnend-alert-arm').props.checked, false)
  check('alarm popup dialog renders', byRole(runtime.tree, 'turnend-alarm-dialog') !== undefined, true)
  check('settings also offers inline stop button', byRole(panel.tree, 'turnend-settings-stop-alarm') !== undefined, true)

  const repeatTimer = [...host.timers.values()].find(t => t.ms === 15_000)
  check('a repeat timer is scheduled', repeatTimer !== undefined, true)
  check('repeat interval follows default 15s setting', repeatTimer?.ms, 15_000)
  const before = host.audioLog.length
  repeatTimer.fn()
  await host.flush()
  check('repeat keeps sounding', host.audioLog.length > before, true)
  check('alarm popup shows updated ring count (2)', textOf(byRole(runtime.tree, 'turnend-alarm-dialog')).includes('第 2 次'), true)

  // Clicking the alarm popup Stop button immediately silences & hides popup.
  byRole(runtime.tree, 'turnend-alarm-stop').props.onClick()
  await host.flush()
  check('clicking alarm stop clears repeat timer', [...host.timers.values()].filter(t => t.ms === 15_000).length, 0)
  check('alarm popup disappears after clicking stop', runtime.tree, null)

  // Single-chime mode (repeat unchecked): rings once, shows dismissible popup, zero repeat timers.
  host.audioLog.length = 0
  armOf('turnend-alert-repeat').props.onChange({ target: { checked: false } })
  armOf('turnend-alert-arm').props.onChange({ target: { checked: true } })
  await host.flush()
  running.add('s3')
  runtime.update(runtimeProps())
  await host.flush()
  running.clear()
  runtime.update(runtimeProps())
  await host.flush()
  check('single chime plays once', host.audioLog.length, 2)
  check('no repeat timer when repeat is off', [...host.timers.values()].filter(t => t.ms >= 3000).length, 0)
  check('single chime still shows dismissible popup', byRole(runtime.tree, 'turnend-alarm-dialog') !== undefined, true)
  byRole(runtime.tree, 'turnend-alarm-stop').props.onClick()
  await host.flush()
  check('single chime popup closes on click', runtime.tree, null)

  // Auto-shutdown flow: arm -> run -> all-idle -> countdown popup -> one-click cancel POST.
  host.fetchLog.length = 0
  armOf('turnend-shutdown-arm').props.onChange({ target: { checked: true } })
  await host.flush()
  check('armed pill flags danger when shutdown is armed', byRole(runtime.tree, 'turnend-armed-pill').props['data-danger'], 'true')
  running.add('s4')
  runtime.update(runtimeProps())
  await host.flush()
  running.clear()
  runtime.update(runtimeProps())
  await host.flush()
  check('shutdown arm disarms after firing', armOf('turnend-shutdown-arm').props.checked, false)
  check('POST powertoys/shutdown called once', host.fetchLog.filter(f => f.init?.method === 'POST').length, 1)
  check('shutdown countdown dialog renders', byRole(runtime.tree, 'turnend-shutdown-dialog') !== undefined, true)
  check('settings shows inline cancel shutdown button', byRole(panel.tree, 'turnend-settings-cancel-shutdown') !== undefined, true)

  byRole(runtime.tree, 'turnend-shutdown-cancel').props.onClick()
  await host.flush()
  const cancelPosts = host.fetchLog.filter(f => f.init?.method === 'POST' && JSON.parse(f.init.body).cancel === true)
  check('one-click cancel posts { cancel: true }', cancelPosts.length, 1)
  check('shutdown countdown dialog closes after cancel', byRole(runtime.tree, 'turnend-shutdown-dialog'), undefined)
  check('notice confirms shutdown cancelled', textOf(byRole(panel.tree, 'turnend-notice')).includes('已取消自动关机'), true)

  runtime.unmount()
  panel.unmount()
}

// 7c. Dry-run response honesty & page-reload shutdown re-hydration
{
  const dryHost = loadPlugin({}, {
    fetchHandler: async (url, init) => {
      if (!init || (init.method ?? 'GET').toUpperCase() === 'GET') {
        return { ok: true, status: 200, json: async () => ({ platform: 'win32', supported: true, scheduled: null }) }
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          dryRun: true,
          disabled: true,
          delaySeconds: 60,
          argv: ['/s', '/t', '60', '/c', 'DSH PowerToys'],
          scheduled: null,
          message: 'DSH_POWERTOYS_NO_SHUTDOWN is set; nothing was run.',
        }),
      }
    },
  })
  const dryPanel = dryHost.mount(dryHost.byId['powertoys'].component, { close() {} })
  const running = new Set(['d1'])
  const props = () => ({
    useSessionStatus: selector => selector(new Map([...running].map(id => [id, { running: true }]))),
  })
  const dryRuntime = dryHost.mount(dryHost.byId['powertoys:turnend'].component, props())
  await dryHost.flush()
  find(dryPanel.tree, n => n.props?.['data-role'] === 'turnend-shutdown-arm')[0].props.onChange({ target: { checked: true } })
  await dryHost.flush()
  running.clear()
  dryRuntime.update(props())
  await dryHost.flush()
  check('dry-run renders honest dryrun dialog instead of fake countdown',
    find(dryRuntime.tree, n => n.props?.['data-role'] === 'turnend-dryrun-dialog').length, 1)
  check('dry-run does not render real shutdown countdown',
    find(dryRuntime.tree, n => n.props?.['data-role'] === 'turnend-shutdown-dialog').length, 0)
  find(dryRuntime.tree, n => n.props?.['data-role'] === 'turnend-dryrun-dismiss')[0].props.onClick()
  await dryHost.flush()
  check('dry-run dialog dismisses cleanly', dryRuntime.tree, null)
  dryRuntime.unmount()
  dryPanel.unmount()

  // Re-hydration on mount when host already has a pending shutdown.
  const hydrateHost = loadPlugin({}, {
    fetchHandler: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        platform: 'win32',
        supported: true,
        scheduled: { at: Date.now() + 45_000, delaySeconds: 60 },
      }),
    }),
  })
  const hydrateRuntime = hydrateHost.mount(hydrateHost.byId['powertoys:turnend'].component, {
    useSessionStatus: selector => selector(new Map()),
  })
  await hydrateHost.flush()
  check('re-hydrates pending host shutdown countdown on mount',
    find(hydrateRuntime.tree, n => n.props?.['data-role'] === 'turnend-shutdown-dialog').length, 1)
  hydrateRuntime.unmount()
}

// 7d. Safety escape-hatch: disabling turnEnd, reloading while disabled, or
// clicking "恢复默认" must NEVER hide an already-scheduled OS shutdown or freeze
// its 1s countdown.
{
  let hostScheduled = null
  const safeHost = loadPlugin({}, {
    fetchHandler: async (url, init) => {
      const method = (init?.method ?? 'GET').toUpperCase()
      if (method === 'GET') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ platform: 'win32', supported: true, scheduled: hostScheduled }),
        }
      }
      const payload = JSON.parse(init?.body ?? '{}')
      if (payload.cancel === true) {
        hostScheduled = null
        return { ok: true, status: 200, json: async () => ({ ok: true, cancelled: true, scheduled: null }) }
      }
      hostScheduled = { at: Date.now() + 60_000, delaySeconds: 60 }
      return { ok: true, status: 200, json: async () => ({ ok: true, scheduled: hostScheduled }) }
    },
  })
  const running = new Set()
  const props = () => ({
    useSessionStatus: selector => selector(new Map([...running].map(id => [id, { running: true }]))),
  })
  const panel = safeHost.mount(safeHost.byId['powertoys'].component, { close() {} })
  const runtime = safeHost.mount(safeHost.byId['powertoys:turnend'].component, props())
  await safeHost.flush()

  // (a) Disabling turnEnd disarms un-fired intents immediately.
  find(panel.tree, n => n.props?.['data-role'] === 'turnend-alert-arm')[0].props.onChange({ target: { checked: true } })
  find(panel.tree, n => n.props?.['data-role'] === 'turnend-shutdown-arm')[0].props.onChange({ target: { checked: true } })
  await safeHost.flush()
  check('armed pill visible before disabling turnEnd',
    find(runtime.tree, n => n.props?.['data-role'] === 'turnend-armed-pill').length, 1)
  getModuleCheckbox(panel.tree, 'turnEnd').props.onChange({ target: { checked: false } })
  await safeHost.flush()
  check('disabling turnEnd clears alertArmed',
    find(panel.tree, n => n.props?.['data-role'] === 'turnend-alert-arm')[0].props.checked, false)
  check('disabling turnEnd clears shutdownArmed',
    find(panel.tree, n => n.props?.['data-role'] === 'turnend-shutdown-arm')[0].props.checked, false)
  check('disabling turnEnd with no live shutdown hides overlay', runtime.tree, null)

  // Re-enable, arm, run -> idle to schedule a real OS shutdown.
  getModuleCheckbox(panel.tree, 'turnEnd').props.onChange({ target: { checked: true } })
  await safeHost.flush()
  find(panel.tree, n => n.props?.['data-role'] === 'turnend-shutdown-arm')[0].props.onChange({ target: { checked: true } })
  await safeHost.flush()
  running.add('s-safe')
  runtime.update(props())
  await safeHost.flush()
  running.clear()
  runtime.update(props())
  await safeHost.flush()
  check('real shutdown scheduled and dialog mounted',
    find(runtime.tree, n => n.props?.['data-role'] === 'turnend-shutdown-dialog').length, 1)

  // (b) Toggle turnEnd OFF while shutdown is counting down -> dialog, 1s timer,
  // and settings Cancel button MUST stay alive.
  getModuleCheckbox(panel.tree, 'turnEnd').props.onChange({ target: { checked: false } })
  await safeHost.flush()
  check('disabling turnEnd keeps shutdown countdown dialog mounted',
    find(runtime.tree, n => n.props?.['data-role'] === 'turnend-shutdown-dialog').length, 1)
  check('disabling turnEnd keeps 1s countdown interval ticking',
    [...safeHost.timers.values()].filter(t => t.ms === 1000).length, 1)
  check('disabling turnEnd keeps settings cancel button mounted',
    find(panel.tree, n => n.props?.['data-role'] === 'turnend-settings-cancel-shutdown').length, 1)
  check('settings cancel field marked data-safety="true" so it never dims',
    find(panel.tree, n => n.props?.['data-safety'] === 'true').length >= 1, true)

  // (c) Clicking "恢复默认" while shutdown is active MUST NOT wipe the Cancel UI.
  const resetBtn = find(panel.tree, n => n.type === 'button' && n.children[0] === '恢复默认')[0]
  resetBtn.props.onClick()
  await safeHost.flush()
  check('resetAllConfig preserves live shutdown countdown dialog',
    find(runtime.tree, n => n.props?.['data-role'] === 'turnend-shutdown-dialog').length, 1)
  check('resetAllConfig preserves settings cancel button',
    find(panel.tree, n => n.props?.['data-role'] === 'turnend-settings-cancel-shutdown').length, 1)

  // (d) Disable again and simulate full page reload while turnEnd is persisted OFF.
  getModuleCheckbox(panel.tree, 'turnEnd').props.onChange({ target: { checked: false } })
  await safeHost.flush()
  const persistedFeatures = safeHost.storage.get('dsh-powertoys:features')
  runtime.unmount()
  panel.unmount()

  const reloadHost = loadPlugin({ 'dsh-powertoys:features': persistedFeatures }, {
    fetchHandler: async (url, init) => {
      const method = (init?.method ?? 'GET').toUpperCase()
      if (method === 'GET') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ platform: 'win32', supported: true, scheduled: hostScheduled }),
        }
      }
      hostScheduled = null
      return { ok: true, status: 200, json: async () => ({ ok: true, cancelled: true, scheduled: null }) }
    },
  })
  const reloadRuntime = reloadHost.mount(reloadHost.byId['powertoys:turnend'].component, {
    useSessionStatus: selector => selector(new Map()),
  })
  await reloadHost.flush()
  check('reloaded page with turnEnd disabled still re-hydrates shutdown dialog',
    find(reloadRuntime.tree, n => n.props?.['data-role'] === 'turnend-shutdown-dialog').length, 1)
  check('reloaded disabled page still runs 1s countdown interval',
    [...reloadHost.timers.values()].filter(t => t.ms === 1000).length, 1)

  // Clicking Cancel from the disabled-state dialog cancels on host and cleans up.
  find(reloadRuntime.tree, n => n.props?.['data-role'] === 'turnend-shutdown-cancel')[0].props.onClick()
  await reloadHost.flush()
  check('cancelling from disabled-state dialog clears host schedule', hostScheduled, null)
  check('cancelling from disabled-state dialog unmounts overlay', reloadRuntime.tree, null)
  reloadRuntime.unmount()

  // (e) Standalone Settings mount with turnEnd disabled also re-hydrates Cancel button.
  hostScheduled = { at: Date.now() + 50_000, delaySeconds: 60 }
  const settingsOnlyHost = loadPlugin({ 'dsh-powertoys:features': persistedFeatures }, {
    fetchHandler: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ platform: 'win32', supported: true, scheduled: hostScheduled }),
    }),
  })
  const standalonePanel = settingsOnlyHost.mount(settingsOnlyHost.byId['powertoys'].component, { close() {} })
  await settingsOnlyHost.flush()
  check('standalone settings mount with turnEnd disabled re-hydrates cancel button',
    find(standalonePanel.tree, n => n.props?.['data-role'] === 'turnend-settings-cancel-shutdown').length, 1)
  standalonePanel.unmount()
}

// 7e. Composer quick toggles (Liquid Glass popover opens ONLY on OFF -> ON),
// hibernate capability disabling, and Reload menu 2-step confirmation (Desktop vs Web).
console.log('\ncomposer Liquid Glass switches & reload lifecycle menu:')
{
  const lifecyclePosts = []
  const hiberHost = loadPlugin({}, {
    fetchHandler: async (url, init) => {
      const method = (init?.method ?? 'GET').toUpperCase()
      if (String(url).includes('lifecycle')) {
        if (method === 'GET') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              platform: 'win32',
              mode: 'web',
              capabilities: {
                reload: { supported: true, reason: '' },
                restart: { supported: false, reason: '仅桌面端支持一键重启' },
                quit: { supported: true, reason: '' },
              },
            }),
          }
        }
        lifecyclePosts.push(JSON.parse(init.body))
        return { ok: true, status: 200, json: async () => ({ ok: true, dryRun: true, message: '演练拦截' }) }
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          platform: 'win32',
          supported: true,
          capabilities: {
            shutdown: { supported: true, reason: '' },
            sleep: { supported: true, reason: '' },
            hibernate: { supported: false, reason: '未检测到 C:\\hiberfil.sys，系统尚未启用休眠' },
          },
          scheduled: null,
        }),
      }
    },
  })
  const composer = hiberHost.mount(hiberHost.byId['powertoys:composer-turnend'].component, {})
  const panel = hiberHost.mount(hiberHost.byId['powertoys'].component, { close() {} })
  await hiberHost.flush()

  // (a) Bell switch OFF -> ON arms & opens Liquid Glass popover; ON -> OFF disarms without popover.
  check('alert popover starts closed',
    find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-alert-popover').length, 0)
  find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-alert-btn')[0].props.onClick()
  await hiberHost.flush()
  check('OFF -> ON click arms alert',
    find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-alert-btn')[0].props['data-armed'], 'true')
  check('OFF -> ON click opens Liquid Glass alert popover',
    find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-alert-popover').length, 1)
  find(composer.tree, n => n.props?.['data-role'] === 'composer-alert-interval')[0].props.onChange({ target: { value: '25' } })
  await hiberHost.flush()
  check('composer interval change syncs to Settings store',
    find(panel.tree, n => n.type === 'input' && n.props.type === 'number')[2].props.value, 25)
  find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-alert-btn')[0].props.onClick()
  await hiberHost.flush()
  check('ON -> OFF click disarms alert without popover',
    find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-alert-popover').length, 0)
  check('alert switch shows armed=false after second click',
    find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-alert-btn')[0].props['data-armed'], 'false')

  // (b) Power switch OFF -> ON opens Liquid Glass power popover & disables hibernate when hiberfil.sys missing.
  find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-power-btn')[0].props.onClick()
  await hiberHost.flush()
  check('power OFF -> ON opens Liquid Glass power popover',
    find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-power-popover').length, 1)
  const hiberOpt = find(composer.tree, n => n.type === 'option' && n.props?.value === 'hibernate')[0]
  check('hibernate option disabled when hiberfil.sys missing', hiberOpt.props.disabled, true)
  check('power popover omits redundant hibernate hint banner',
    find(composer.tree, n => n.props?.['data-role'] === 'composer-hibernate-hint').length, 0)
  find(composer.tree, n => n.props?.['data-role'] === 'composer-power-action')[0].props.onChange({ target: { value: 'sleep' } })
  await hiberHost.flush()
  check('selecting sleep in composer syncs to Settings dropdown',
    find(panel.tree, n => n.props?.['data-role'] === 'turnend-power-action')[0].props.value, 'sleep')
  check('power popover no longer buries keep-awake inside shutdown controls',
    find(composer.tree, n => n.props?.['data-role'] === 'composer-keep-awake').length, 0)
  // Disarm power first so we can verify keep-awake toggles completely independently
  find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-power-btn')[0].props.onClick()
  await hiberHost.flush()
  check('power disarmed before keep-awake test',
    find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-power-btn')[0].props['data-armed'], 'false')

  // (b2) Independent Keep Awake toggle in composer never arms shutdown.
  find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-keepawake-btn')[0].props.onClick()
  await hiberHost.flush()
  check('keep-awake OFF -> ON arms keep-awake button',
    find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-keepawake-btn')[0].props['data-armed'], 'true')
  check('keep-awake OFF -> ON leaves power/shutdown strictly disarmed',
    find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-power-btn')[0].props['data-armed'], 'false')
  check('keep-awake OFF -> ON opens dedicated keep-awake popover',
    find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-keepawake-popover').length, 1)
  find(composer.tree, n => n.props?.['data-role'] === 'composer-keep-awake-display')[0].props.onChange({ target: { checked: true } })
  await hiberHost.flush()
  check('keep-awake display toggle syncs to Settings checkbox',
    find(panel.tree, n => n.props?.['data-role'] === 'turnend-keep-awake-display')[0].props.checked, true)
  find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-keepawake-btn')[0].props.onClick()
  await hiberHost.flush()
  check('keep-awake ON -> OFF disarms keep-awake and closes popover',
    find(composer.tree, n => n.props?.['data-role'] === 'composer-turnend-keepawake-popover').length, 0)

  // (b3) Settings search ignores description-only noise and explains keyword matches.
  find(panel.tree, n => n.props?.['data-settings-module-search'] === 'true')[0].props.onChange({ target: { value: '导出' } })
  await hiberHost.flush()
  check('Settings search "导出" matches only exportMd card',
    find(panel.tree, n => n.type === 'section' && n.props?.['data-module']).map(n => n.props['data-module']).join(','), 'exportMd')
  find(panel.tree, n => n.props?.['data-settings-module-search'] === 'true')[0].props.onChange({ target: { value: '红点' } })
  await hiberHost.flush()
  check('Settings search "红点" renders keyword match tag',
    find(panel.tree, n => n.props?.['data-settings-match-tag'] === 'true').length, 1)
  find(panel.tree, n => n.props?.['data-settings-module-search'] === 'true')[0].props.onChange({ target: { value: '不存在的模块xyz' } })
  await hiberHost.flush()
  check('Settings search with zero hits renders empty state',
    find(panel.tree, n => n.props?.['data-settings-search-empty'] === 'true').length, 1)
  find(panel.tree, n => n.props?.['data-settings-module-search'] === 'true')[0].props.onChange({ target: { value: '' } })
  await hiberHost.flush()

  // (c) Reload dropdown in Web mode: restart disabled, quit requires 2-step confirm.
  const webReload = hiberHost.mount(hiberHost.byId['powertoys:reload'].component, {})
  await hiberHost.flush()
  find(webReload.tree, n => n.props?.['data-role'] === 'reload-menu-trigger')[0].props.onClick()
  await hiberHost.flush()
  check('web mode disables 重启 DSH menu item',
    find(webReload.tree, n => n.props?.['data-role'] === 'reload-action-restart')[0].props.disabled, true)
  find(webReload.tree, n => n.props?.['data-role'] === 'reload-action-quit')[0].props.onClick()
  await hiberHost.flush()
  check('first click on 关闭 DSH enters 2-step confirm without posting', lifecyclePosts.length, 0)
  check('quit item highlights data-confirm="true"',
    find(webReload.tree, n => n.props?.['data-role'] === 'reload-action-quit')[0].props['data-confirm'], 'true')
  find(webReload.tree, n => n.props?.['data-role'] === 'reload-action-quit')[0].props.onClick()
  await hiberHost.flush()
  check('second click on 关闭 DSH posts { action: "quit" }', lifecyclePosts[0]?.action, 'quit')

  webReload.unmount()
  composer.unmount()
  panel.unmount()

  // (d) 404 stale host (client updated via reload/HMR before DSH host restarted)
  // reports honest "需重启生效" instead of mislabeling Desktop as Web mode.
  const staleHost = loadPlugin({}, {
    fetchHandler: async () => ({ ok: false, status: 404, json: async () => ({}) }),
  })
  const staleReload = staleHost.mount(staleHost.byId['powertoys:reload'].component, {})
  await staleHost.flush()
  find(staleReload.tree, n => n.props?.['data-role'] === 'reload-menu-trigger')[0].props.onClick()
  await staleHost.flush()
  check('404 stale host labels badge as 需重启生效',
    find(staleReload.tree, n => n.props?.className === 'dsh-powertoys-glass-pill')[0].children[0], '需重启生效')
  check('404 stale host disables restart and quit with restart hint',
    find(staleReload.tree, n => n.props?.['data-role'] === 'reload-action-quit')[0].props.disabled, true)
  staleReload.unmount()
}

/* ==================================================================== */
/* 8. zero-loss migration from legacy dsh-workbench + corrupt storage   */
/* ==================================================================== */

console.log('\nlegacy dsh-workbench migration & corrupt storage:')
{
  // 8a. Legacy pre-modular `dsh-workbench:notify` only (`enabled: false`).
  const legacyHost = loadPlugin({
    'dsh-workbench:notify': JSON.stringify({ enabled: false, intervalSec: 25, volume: 0.4 }),
  })
  const legacySettings = legacyHost.mount(legacyHost.byId['powertoys'].component, { close() {} })
  check('legacy notify enabled=false sets alert toggle off on first load', getModuleCheckbox(legacySettings.tree, 'alert').props.checked, false)
  check('other 4 modules still default on with legacy notify', ['duration', 'explorer', 'find', 'reload'].every(
    id => getModuleCheckbox(legacySettings.tree, id).props.checked === true,
  ), true)
  check('legacy intervalSec preserved', find(legacySettings.tree, n => n.type === 'input' && n.props.type === 'number')[0].props.value, 25)
  check('migrated notify persisted under dsh-powertoys:notify', JSON.parse(legacyHost.storage.get('dsh-powertoys:notify')).intervalSec, 25)
  check('migrated alert state persisted under dsh-powertoys:features', JSON.parse(legacyHost.storage.get('dsh-powertoys:features')).alert, false)

  const legacyAlert = legacyHost.mount(legacyHost.byId['powertoys:alert'].component, {
    useSessionStatus: selector => selector(new Map([
      ['s1', { running: true, pendingInteraction: { kind: 'approval' }, completionUnread: false }],
    ])),
  })
  await legacyHost.flush()
  check('legacy disabled alert schedules nothing', legacyHost.timers.size, 0)
  check('legacy disabled alert stays silent', legacyHost.audioLog.length, 0)
  legacyAlert.unmount()
  legacySettings.unmount()
}

{
  // 8b. Legacy `dsh-workbench:features` + `dsh-workbench:notify` migration.
  const legacyModHost = loadPlugin({
    'dsh-workbench:features': JSON.stringify({ duration: false, explorer: true, find: false, reload: true, alert: true }),
    'dsh-workbench:notify': JSON.stringify({ enabled: true, intervalSec: 30, volume: 0.8 }),
  })
  const legacyModSettings = legacyModHost.mount(legacyModHost.byId['powertoys'].component, { close() {} })
  check('legacy features duration=false migrated', getModuleCheckbox(legacyModSettings.tree, 'duration').props.checked, false)
  check('legacy features find=false migrated', getModuleCheckbox(legacyModSettings.tree, 'find').props.checked, false)
  check('legacy features explorer=true migrated', getModuleCheckbox(legacyModSettings.tree, 'explorer').props.checked, true)
  check('migrated features persisted to dsh-powertoys:features', JSON.parse(legacyModHost.storage.get('dsh-powertoys:features')).find, false)
  legacyModSettings.unmount()
}

{
  // 8c. Legacy IndexedDB (`dsh-workbench-audio`) custom clip migration.
  const customDataUrl = 'data:audio/mpeg;base64,SUQzBAAAAAA='
  const fakeIdb = createFakeIndexedDB({
    'dsh-workbench-audio': { clips: { custom: customDataUrl } },
  })
  const clipHost = loadPlugin(
    { 'dsh-workbench:notify': JSON.stringify({ enabled: true, sound: 'file', fileName: 'my-ding.mp3', volume: 0.7 }) },
    { indexedDB: fakeIdb },
  )
  const clipSettings = clipHost.mount(clipHost.byId['powertoys'].component, { close() {} })
  await clipHost.flush()
  const fileLabels = find(clipSettings.tree, n => n.props?.className === 'dsh-powertoys-file')
  check('legacy custom clip migrated and displayed in settings', fileLabels[0]?.children?.[0], '当前音效：my-ding.mp3')
  check('legacy custom clip copied into dsh-powertoys-audio DB', fakeIdb.dbs.get('dsh-powertoys-audio')?.get('clips')?.get('custom'), customDataUrl)

  // Preview plays the migrated clip without reopening legacy DB.
  const openedBeforePreview = fakeIdb.openedNames.filter(n => n === 'dsh-workbench-audio').length
  const previewBtn = find(clipSettings.tree, n => n.type === 'button' && n.children[0] === '试听')[0]
  previewBtn.props.onClick()
  await clipHost.flush()
  check('preview plays migrated custom clip', clipHost.playedAudioUrls[0]?.src, customDataUrl)
  check('subsequent reads use dsh-powertoys-audio without reopening legacy DB',
    fakeIdb.openedNames.filter(n => n === 'dsh-workbench-audio').length,
    openedBeforePreview)
  clipSettings.unmount()
}

{
  // 8c-ii. Concurrent legacy clip migration (StrictMode mount-unmount-remount
  // overlapping with AlertRuntime.playAlert before migration finishes).
  const customDataUrl = 'data:audio/mpeg;base64,Q09OQ1VSUkVOVA=='
  const concIdb = createFakeIndexedDB({
    'dsh-workbench-audio': { clips: { custom: customDataUrl } },
  })
  const concHost = loadPlugin(
    { 'dsh-workbench:notify': JSON.stringify({ enabled: true, sound: 'file', fileName: 'strict-ding.mp3', volume: 0.7 }) },
    { indexedDB: concIdb },
  )
  // Simulate React StrictMode mount #1 -> immediate unmount -> mount #2, plus
  // simultaneous AlertRuntime firing on a pending prompt before any await settles.
  const firstMount = concHost.mount(concHost.byId['powertoys'].component, { close() {} })
  firstMount.unmount()
  const secondMount = concHost.mount(concHost.byId['powertoys'].component, { close() {} })
  const concurrentAlert = concHost.mount(concHost.byId['powertoys:alert'].component, {
    useSessionStatus: selector => selector(new Map([
      ['s1', { running: true, pendingInteraction: { kind: 'approval' }, completionUnread: false }],
    ])),
  })
  await concHost.flush()

  const concFileLabels = find(secondMount.tree, n => n.props?.className === 'dsh-powertoys-file')
  check('concurrent StrictMode remount still displays migrated custom clip', concFileLabels[0]?.children?.[0], '当前音效：strict-ding.mp3')
  check('concurrent AlertRuntime plays migrated custom clip instead of synth fallback', concHost.playedAudioUrls[0]?.src, customDataUrl)
  check('concurrent callers do not fall back to synth audio', concHost.audioLog.length, 0)
  check('legacy dsh-workbench-audio opened exactly once under concurrency', concIdb.openedNames.filter(n => n === 'dsh-workbench-audio').length, 1)
  concurrentAlert.unmount()
  secondMount.unmount()
}

{
  // 8d. Fresh install MUST NOT open or create empty `dsh-workbench-audio` DB.
  const freshIdb = createFakeIndexedDB({})
  const freshHost = loadPlugin({}, { indexedDB: freshIdb })
  const freshSettings = freshHost.mount(freshHost.byId['powertoys'].component, { close() {} })
  await freshHost.flush()
  check('fresh install does not open legacy dsh-workbench-audio DB', freshIdb.openedNames.includes('dsh-workbench-audio'), false)
  check('fresh install does not create legacy dsh-workbench-audio DB', freshIdb.dbs.has('dsh-workbench-audio'), false)
  freshSettings.unmount()
}

{
  // 8e. Corrupt JSON and non-boolean sanitization.
  const corruptHost = loadPlugin({
    'dsh-powertoys:features': '{not valid json',
    'dsh-powertoys:notify': '<<<broken>>>',
  })
  const corruptSettings = corruptHost.mount(corruptHost.byId['powertoys'].component, { close() {} })
  check('corrupt localStorage degrades cleanly: all modules restore defaults', moduleIds.every(
    id => getModuleCheckbox(corruptSettings.tree, id).props.checked === (id !== 'remoteNotify'),
  ), true)
  check('corrupt notify degrades cleanly: interval defaults to 15', find(
    corruptSettings.tree, n => n.type === 'input' && n.props.type === 'number',
  )[0].props.value, 15)
  corruptSettings.unmount()
}

{
  const partialHost = loadPlugin({
    'dsh-powertoys:features': JSON.stringify({ explorer: false, duration: 'yes', reload: 0, unknown: false }),
  })
  const partialSettings = partialHost.mount(partialHost.byId['powertoys'].component, { close() {} })
  check('valid boolean feature flag honored (explorer=false)', getModuleCheckbox(partialSettings.tree, 'explorer').props.checked, false)
  check('invalid non-boolean values sanitized to defaults', ['duration', 'find', 'reload', 'alert'].every(
    id => getModuleCheckbox(partialSettings.tree, id).props.checked === true,
  ), true)
  partialSettings.unmount()
}

/* ==================================================================== */
/* 9. exportMd header Liquid Glass menu, download/copy & 404 fallback   */
/* ==================================================================== */

console.log('\nexportMd module — menu, preferences sync, download/copy & fallback:')
{
  const expHost = loadPlugin()
  const expSettings = expHost.mount(expHost.byId['powertoys'].component, { close() {} })
  const expBtn = expHost.mount(expHost.byId['powertoys:export-md'].component, {
    sessionId: 'sess-md-1',
    useSessions: selector => selector({ byId: { 'sess-md-1': { title: '测试会话' } } }),
    useChat: selector => selector({
      legacy: {
        nodes: new Map([
          ['n1', { kind: 'user', content: '前端兜底提问' }],
          ['n2', { kind: 'assistant', content: [{ type: 'text', text: '前端兜底回答' }] }],
        ]),
      },
    }),
    useProjection: () => ({ turns: 1, aiWorkingMs: 12_000, llmMs: 8_000, toolMs: 4_000 }),
  })

  const trigger = find(expBtn.tree, n => n.props?.['data-powertoys-export-trigger'] === 'true')
  check('exportMd renders header trigger button', trigger.length, 1)
  trigger[0].props.onClick()
  await expHost.flush()
  check('clicking export trigger opens Liquid Glass menu', find(expBtn.tree, n => n.props?.['data-powertoys-export-menu'] === 'true').length, 1)

  // Toggling includeThinking in popover syncs to Settings & localStorage
  const thinkingBox = find(expBtn.tree, n => n.type === 'input' && n.props?.['aria-label'] === '包含思考过程')[0]
  check('includeThinking defaults to false', thinkingBox.props.checked, false)
  thinkingBox.props.onChange()
  await expHost.flush()
  const settingsThinkingBox = find(expSettings.tree, n => n.type === 'input' && n.props?.['data-export-pref'] === 'includeThinking')[0]
  check('popover export pref syncs to Settings immediately', settingsThinkingBox.props.checked, true)
  check('export prefs persisted to localStorage', JSON.parse(expHost.storage.get('dsh-powertoys:export')).includeThinking, true)

  // Download .md
  const dlBtn = find(expBtn.tree, n => n.props?.['data-powertoys-export-action'] === 'download')[0]
  dlBtn.props.onClick()
  await expHost.flush()
  check('download triggers anchor click with filename', expHost.downloadedFiles.length, 1)
  check('download passes includeThinking=1 to host route', expHost.fetchLog.some(f => String(f.url).includes('includeThinking=1')), true)

  // Copy Markdown
  const cpBtn = find(expBtn.tree, n => n.props?.['data-powertoys-export-action'] === 'copy')[0]
  cpBtn.props.onClick()
  await expHost.flush()
  check('copy writes rendered markdown to clipboard', expHost.copiedTexts.length, 1)
  check('copied text includes markdown heading', expHost.copiedTexts[0].includes('# 测试会话'), true)

  // Disabling exportMd hides trigger immediately without reload
  getModuleCheckbox(expSettings.tree, 'exportMd').props.onChange({ target: { checked: false } })
  await expHost.flush()
  check('exportMd button hides immediately when disabled', expBtn.tree, null)
  expBtn.unmount()
  expSettings.unmount()

  // 404 stale-host fallback renders loaded client nodes
  const fbHost = loadPlugin({}, {
    fetchHandler: async () => ({ ok: false, status: 404, json: async () => ({}) }),
  })
  const fbBtn = fbHost.mount(fbHost.byId['powertoys:export-md'].component, {
    sessionId: 'sess-fb',
    useSessions: selector => selector({ byId: { 'sess-fb': { title: '旧宿主会话' } } }),
    useChat: selector => selector({
      legacy: {
        nodes: new Map([
          ['n1', { kind: 'user', content: '前端兜底提问' }],
          ['n2', { kind: 'assistant', content: [{ type: 'text', text: '前端兜底回答' }] }],
        ]),
      },
    }),
    useProjection: () => ({ turns: 1, aiWorkingMs: 12_000, llmMs: 8_000, toolMs: 4_000 }),
  })
  find(fbBtn.tree, n => n.props?.['data-powertoys-export-trigger'] === 'true')[0].props.onClick()
  await fbHost.flush()
  find(fbBtn.tree, n => n.props?.['data-powertoys-export-action'] === 'copy')[0].props.onClick()
  await fbHost.flush()
  check('404 fallback still copies client-rendered markdown', fbHost.copiedTexts[0]?.includes('前端兜底提问'), true)
  fbBtn.unmount()
}

/* ==================================================================== */
/* 10. find outline navigation & nested sub-toggle dependency           */
/* ==================================================================== */

console.log('\nfind outline — questions/errors list, filter, jump & sub-toggle:')
{
  const makeOutlineEl = (kind, text, toolName = '') => {
    const classes = new Set()
    const attrs = { 'data-tool': toolName }
    return {
      kind,
      innerText: text,
      isConnected: true,
      scrolled: 0,
      classList: {
        add: c => classes.add(c),
        remove: c => classes.delete(c),
        has: c => classes.has(c),
      },
      getAttribute: k => attrs[k] ?? null,
      setAttribute: (k, v) => { attrs[k] = v },
      removeAttribute: k => { delete attrs[k] },
      closest: () => null,
      contains: () => false,
      scrollIntoView() { this.scrolled += 1 },
    }
  }
  const q1 = makeOutlineEl('question', '第一轮：帮我查报错日志')
  const e1 = makeOutlineEl('error', 'ENOENT: file not found', 'read_file')
  const q2 = makeOutlineEl('question', '第二轮：继续补单测')

  const outHost = loadPlugin({}, { outlineNodes: [q1, e1, q2] })
  const outSettings = outHost.mount(outHost.byId['powertoys'].component, { close() {} })
  const outFindBar = outHost.mount(outHost.byId['powertoys:find-bar'].component, {})

  // Open FindBar
  outHost.dispatchFindOpen('')
  await outHost.flush()
  const outlineToggle = find(outFindBar.tree, n => n.props?.['data-powertoys-outline-toggle'] === 'true')
  check('FindBar shows outline toggle when find & outlineEnabled are on', outlineToggle.length, 1)

  outlineToggle[0].props.onClick()
  await outHost.flush()
  check('clicking 大纲 opens Liquid Glass outline drawer', find(outFindBar.tree, n => n.props?.['data-powertoys-outline-drawer'] === 'true').length, 1)
  check('outline lists all 3 items (2 questions + 1 error)', find(outFindBar.tree, n => n.props?.['data-powertoys-outline-item'] !== undefined).length, 3)

  // Filter errors only & click jump
  find(outFindBar.tree, n => n.props?.['data-powertoys-outline-filter'] === 'error')[0].props.onClick()
  await outHost.flush()
  const errItems = find(outFindBar.tree, n => n.props?.['data-powertoys-outline-item'] === 'error')
  check('error filter shows only the 1 error item', errItems.length, 1)
  errItems[0].props.onClick()
  check('clicking outline error scrolls target into view', e1.scrolled, 1)
  check('clicking outline error flashes error highlight class', e1.classList.has('dsh-powertoys-outline-flash'), true)

  // Disabling outline sub-toggle in Settings hides outline ONLY — find keeps working!
  const subToggle = find(outSettings.tree, n => n.props?.['data-find-outline-toggle'] === 'true')[0]
  check('outline sub-toggle starts enabled in Settings', subToggle.props.checked, true)
  check('outline sub-toggle is not disabled while find is on', subToggle.props.disabled, false)
  subToggle.props.onChange({ target: { checked: false } })
  await outHost.flush()
  check('disabling outline hides outline toggle in FindBar', find(outFindBar.tree, n => n.props?.['data-powertoys-outline-toggle'] === 'true').length, 0)
  check('disabling outline closes outline drawer', find(outFindBar.tree, n => n.props?.['data-powertoys-outline-drawer'] === 'true').length, 0)
  check('disabling outline leaves FindBar search input intact', find(outFindBar.tree, n => n.type === 'input' && n.props?.['aria-label'] === '查找内容').length, 1)

  // Disabling parent `find` disables the sub-toggle AND closes FindBar
  getModuleCheckbox(outSettings.tree, 'find').props.onChange({ target: { checked: false } })
  await outHost.flush()
  const disabledSubToggle = find(outSettings.tree, n => n.props?.['data-find-outline-toggle'] === 'true')[0]
  check('disabling parent find greys out/disables outline sub-toggle', disabledSubToggle.props.disabled, true)
  check('disabling parent find closes FindBar', outFindBar.tree, null)

  outFindBar.unmount()
  outSettings.unmount()
}

/* ==================================================================== */
/* 12. watchdog overlay & SSE alert cards (v0.7.0)                      */
/* ==================================================================== */
console.log('\nwatchdog overlay & SSE:')
{
  const wdHost = loadPlugin()
  const wdSettings = wdHost.mount(wdHost.byId['powertoys'].component, { close() {} })
  const wdOverlay = wdHost.mount(wdHost.byId['powertoys:watchdog'].component, {})
  await wdHost.flush()

  check('watchdog opens SSE connection when enabled', wdHost.sseSources.length, 1)
  check('watchdog renders nothing while no alerts are active', wdOverlay.tree, null)

  // Push a critical alert via SSE (including v0.7.1 category & turnStats)
  wdHost.sseSources[0].emit('snapshot', {
    ok: true,
    alerts: [
      {
        id: 'wd-1',
        sessionId: 'sess-loop',
        sessionTitle: '长推理排查',
        isSubagent: true,
        category: 'reasoning',
        severity: 'critical',
        kind: 'reasoning-periodic',
        title: '检测到思考复读循环',
        summary: '末尾 120 字片段连续重复 ×4（本步约 4.2k tok）',
        excerpt: '等等，我再确认一遍这个边界条件',
        turnStats: { reasoningTokens: 4200, reasoningSteps: 2, toolCalls: 3, errorCalls: 1 },
      },
    ],
  })
  await wdHost.flush()

  const wdCards = find(wdOverlay.tree, n => n.props?.className === 'dsh-powertoys-wd-card')
  check('watchdog renders alert card on SSE snapshot', wdCards.length, 1)
  check('watchdog card displays evidence excerpt', find(wdOverlay.tree, n => n.type === 'blockquote').length, 1)
  check('watchdog card displays cumulative turn metrics bar', find(wdOverlay.tree, n => n.props?.className === 'dsh-powertoys-wd-metrics').length, 1)
  check('watchdog critical alert triggers audible alarm', wdHost.audioLog.length >= 1, true)
  // Must NEVER include any stop/abort button
  const allBtnTexts = find(wdOverlay.tree, n => n.type === 'button').map(n => n.children[0])
  check('watchdog card has jump, mute-turn & dismiss buttons only (no stop button)', allBtnTexts, ['跳转该会话', '本轮静音', '忽略本步'])

  // Clicking jump calls ctx.uiWorkspace.openSession
  find(wdOverlay.tree, n => n.type === 'button' && n.props?.['data-action'] === 'jump')[0].props.onClick()
  check('clicking jump calls openSession with target sessionId', wdHost.openedSessions, ['sess-loop'])

  // Clicking mute-turn posts scope="turn" and hides card
  find(wdOverlay.tree, n => n.type === 'button' && n.props?.['data-action'] === 'mute-turn')[0].props.onClick()
  await wdHost.flush()
  check('clicking mute-turn removes alert card immediately', wdOverlay.tree, null)
  check('mute-turn posts scope=turn to powertoys/watchdog/dismiss', wdHost.fetchLog.some(r =>
    String(r.url).includes('powertoys/watchdog/dismiss') && String(r.init?.body || '').includes('"scope":"turn"'),
  ), true)

  // Emit another alert to verify step dismiss as well
  wdHost.sseSources[0].emit('snapshot', {
    ok: true,
    alerts: [
      {
        id: 'wd-2',
        sessionId: 'sess-tool',
        sessionTitle: '工具排查',
        category: 'tool',
        severity: 'critical',
        kind: 'tool-pingpong',
        title: '检测到工具交替死循环',
        summary: '工具链 edit_file → run_command 交替空转 ×3 轮回',
        excerpt: 'AssertionError',
      },
    ],
  })
  await wdHost.flush()
  find(wdOverlay.tree, n => n.type === 'button' && n.props?.['data-action'] === 'dismiss')[0].props.onClick()
  await wdHost.flush()
  check('clicking dismiss removes alert card immediately', wdOverlay.tree, null)
  check('dismiss posts scope=step to powertoys/watchdog/dismiss', wdHost.fetchLog.some(r =>
    String(r.url).includes('powertoys/watchdog/dismiss') && String(r.init?.body || '').includes('"scope":"step"'),
  ), true)

  // Verify v0.7.1 dimension sub-toggles exist and persist in Settings
  const wdTextToggle = find(wdSettings.tree, n => n.props?.['data-watchdog-pref'] === 'detectTextLoop')[0]
  const wdToolToggle = find(wdSettings.tree, n => n.props?.['data-watchdog-pref'] === 'detectToolLoop')[0]
  const wdTurnToggle = find(wdSettings.tree, n => n.props?.['data-watchdog-pref'] === 'detectTurnChurn')[0]
  check('settings renders all 3 v0.7.1 watchdog dimension toggles', Boolean(wdTextToggle && wdToolToggle && wdTurnToggle), true)
  wdTextToggle.props.onChange({ target: { checked: false } })
  await wdHost.flush()
  check('toggling detectTextLoop persists to watchdogPrefs storage', JSON.parse(wdHost.storage.get('dsh-powertoys:watchdog') || '{}').detectTextLoop, false)

  // Disabling watchdog in Settings closes SSE stream immediately
  getModuleCheckbox(wdSettings.tree, 'watchdog').props.onChange({ target: { checked: false } })
  await wdHost.flush()
  check('disabling watchdog closes EventSource stream', wdHost.sseSources[0].closed, true)

  wdOverlay.unmount()
  wdSettings.unmount()
}

/* ------------------------------------------------------------------ */
/* 13. v0.8.0 Hub Mode, Paper-Box Animation Stage, Snippets & Hub UI  */
/* ------------------------------------------------------------------ */
console.log('\nv0.8.0 Hub Mode, paper-box animation & snippets:')
{
  const v8Host = loadPlugin()

  const v8Sessions = selector => selector({ byId: { 's-v8': { cwd: 'D:\\demo-proj', title: 'v0.8.0 会话' } } })
  const v8Chat = selector => selector({ legacy: { nodes: new Map() } })
  const v8Proj = () => ({ aiWorkingMs: 42_000, llmMs: 30_000, toolMs: 12_000, approvalMs: 0, askMs: 0, openStep: null, tools: {} })

  const settingsView = v8Host.mount(v8Host.byId['powertoys'].component, { close() {} })
  const headerBridge = v8Host.mount(v8Host.byId['powertoys:header-bridge'].component, {
    sessionId: 's-v8', useSessions: v8Sessions, useChat: v8Chat, useProjection: v8Proj,
  })
  const explorerView = v8Host.mount(v8Host.byId['powertoys:explorer'].component, { sessionId: 's-v8', useSessions: v8Sessions })
  const findBtnView = v8Host.mount(v8Host.byId['powertoys:find'].component, {})
  const reloadBtnView = v8Host.mount(v8Host.byId['powertoys:reload'].component, {})
  const turnEndComposer = v8Host.mount(v8Host.byId['powertoys:composer-turnend'].component, {})
  const snippetsComposer = v8Host.mount(v8Host.byId['powertoys:composer-snippets'].component, {})
  const hubComposer = v8Host.mount(v8Host.byId['powertoys:composer-hub'].component, {})
  const hubModal = v8Host.mount(v8Host.byId['powertoys:hub'].component, {})

  await v8Host.flush()

  // Settings embeds LayoutModeStage as an isolated child component (keeps animation rerenders local)
  const stageNode = find(settingsView.tree, n => typeof n.type === 'function' && n.type.name === 'LayoutModeStage')[0]
  check('settings embeds LayoutModeStage component', Boolean(stageNode), true)
  const stageView = v8Host.mount(stageNode.type, stageNode.props)
  await v8Host.flush()

  // Default: Expanded mode (hubMode === false)
  const stageEl0 = find(stageView.tree, n => n.props?.['data-powertoys-layout-stage'] === 'true')[0]
  check('settings renders compact layout mode card', Boolean(stageEl0), true)
  check('layout defaults to expanded mode (non-default hub)', stageEl0?.props?.['data-hub-mode'], 'false')
  check('expanded mode shows header & composer buttons', Boolean(explorerView.tree && findBtnView.tree && reloadBtnView.tree && turnEndComposer.tree && snippetsComposer.tree), true)
  check('expanded mode hides Hub composer button', hubComposer.tree, null)

  // Disable one module (reload)
  getModuleCheckbox(settingsView.tree, 'reload').props.onChange({ target: { checked: false } })
  await v8Host.flush()

  // Switch to Hub Mode -> pre-conceals Hub button synchronously (0-frame flash) until paper box lands, hides all expanded controls
  const hubOptionBtn = find(stageView.tree, n => n.type === 'button' && n.props?.['data-layout-option'] === 'hub')[0]
  hubOptionBtn.props.onClick()
  await v8Host.flush()

  check('Hub Mode persists to dsh-powertoys:layout', JSON.parse(v8Host.storage.get('dsh-powertoys:layout') || '{}').hubMode, true)
  check('Hub Mode hides all header buttons', explorerView.tree === null && findBtnView.tree === null && reloadBtnView.tree === null, true)
  check('Hub Mode hides expanded composer buttons (option B full pack)', turnEndComposer.tree === null && snippetsComposer.tree === null, true)
  const hubWrap = find(hubComposer.tree, n => n.props?.['data-pt-flight-id'] === 'hub')[0]
  check('Hub Mode mounts single Hub button in composer right slot', Boolean(hubWrap), true)
  check('Hub button is synchronously pre-concealed on Frame 0 until flying box lands', hubWrap?.props?.style?.visibility, 'hidden')

  // Click the composer Hub button -> opens Command Hub modal with bridged session context
  find(hubComposer.tree, n => n.props?.['data-powertoys-hub-trigger'] === 'true')[0].props.onClick()
  await v8Host.flush()
  check('clicking composer Hub button opens Command Hub modal', find(hubModal.tree, n => n.props?.['data-powertoys-hub-modal'] === 'true').length, 1)
  check('Command Hub hides disabled reload commands', find(hubModal.tree, n => n.props?.['data-hub-item'] === 'reload-page').length, 0)
  check('Command Hub exposes enabled explorer, export, snippets & layout toggle', Boolean(
    find(hubModal.tree, n => n.props?.['data-hub-item'] === 'explorer-open').length === 1
    && find(hubModal.tree, n => n.props?.['data-hub-item'] === 'export-download').length === 1
    && find(hubModal.tree, n => n.props?.['data-hub-item'] === 'layout-toggle').length === 1,
  ), true)

  // Cancel Hub Mode via Settings -> real destination buttons mount pre-concealed (visibility: hidden) so ZERO flash occurs before clones fly in!
  const expandedOptionBtn = find(stageView.tree, n => n.type === 'button' && n.props?.['data-layout-option'] === 'expanded')[0]
  expandedOptionBtn.props.onClick()
  await v8Host.flush()
  check('cancelling Hub Mode restores expanded header & composer controls', Boolean(explorerView.tree && findBtnView.tree && turnEndComposer.tree && snippetsComposer.tree && hubComposer.tree === null), true)
  check('expanded Find button starts pre-concealed on Frame 0 (zero flash before arrival)', findBtnView.tree?.props?.style?.visibility, 'hidden')
  check('expanded Explorer button starts pre-concealed on Frame 0 (zero flash before arrival)', explorerView.tree?.props?.style?.visibility, 'hidden')

  // Verify config backup/preset card sits above footer, and self-updater card sits strictly below footer and directly above the two author badges
  const rootKids = (settingsView.tree?.children || []).filter(Boolean)
  const diagCardIdx = rootKids.findIndex(n => n?.props?.['data-powertoys-diagnostics'] === 'true')
  const configCardIdx = rootKids.findIndex(n => n?.props?.['data-powertoys-config-backup'] === 'true')
  const footerIdx = rootKids.findIndex(n => n?.props?.className === 'dsh-powertoys-settings-footer')
  const updaterIdx = rootKids.findIndex(n => n?.props?.['data-powertoys-updater'] === 'true')
  const aboutIdx = rootKids.findIndex(n => n?.props?.['data-powertoys-about'] === 'true')
  check('settings renders diagnostics card above config backup card', diagCardIdx >= 0 && configCardIdx === diagCardIdx + 1, true)
  check('settings renders config backup/preset card above footer', configCardIdx >= 0 && footerIdx === configCardIdx + 1, true)
  check('settings renders self-updater card directly above author badges', footerIdx >= 0 && updaterIdx === footerIdx + 1 && aboutIdx === updaterIdx + 1, true)
  check('self-updater exposes check & install buttons', Boolean(
    find(settingsView.tree, n => n.props?.['data-updater-action'] === 'check').length === 1
    && find(settingsView.tree, n => n.props?.['data-updater-action'] === 'install').length === 1,
  ), true)

  stageView.unmount()
  headerBridge.unmount()
  explorerView.unmount()
  findBtnView.unmount()
  reloadBtnView.unmount()
  turnEndComposer.unmount()
  snippetsComposer.unmount()
  hubComposer.unmount()
  hubModal.unmount()
  settingsView.unmount()
}

console.log('')
console.log(failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`)
if (failures !== 0) process.exitCode = 1
