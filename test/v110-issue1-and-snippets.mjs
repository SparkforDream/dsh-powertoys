// SPDX-License-Identifier: AGPL-3.0-only
/**
 * v1.1.0 batch 1 regression suite (GitHub Issue #1 + Snippets Library 2.0):
 *   1. Snippets end-append, move/reorder, persisted group ordering, and
 *      sortSnippetGroups helper.
 *   2. Snippets 2.0 dynamic variables (`extractSnippetVariables`,
 *      `resolveSnippetTemplate`), liquid-glass inline fill UI, cursor offset.
 *   3. Issue #1-2: FindBar manual dismiss suppresses workspace-search auto-open
 *      until the sidebar input actually changes.
 *   4. Issue #1-3: Composer bar orders icon buttons before the read-only token
 *      pill, omits the pill at 0 chars, and separates it with a divider.
 *   5. Issue #1-4: Empty-sessionId safety and `reconcileSessionDraftSwitch`
 *      prevent cross-session draft bleed when the host reuses one textarea.
 *
 * Usage: node test/v110-issue1-and-snippets.mjs
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')

/* ---------------- browser-like test environment ---------------- */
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
  getSelection: () => ({ toString: () => '选中的内容' }),
}
let clipboardReadCalls = 0
let clipboardReadMode = 'ok'
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  get() {
    return {
      clipboard: {
        async writeText() {},
        async readText() {
          clipboardReadCalls += 1
          if (clipboardReadMode === 'fail') throw new Error('clipboard denied')
          return '剪贴板文本'
        },
      },
    }
  },
})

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

/* ---------------- pure exports under test ---------------- */
import {
  FIND_DISMISS_EVENT,
  SNIPPET_GROUP_ORDER_KEY,
  CONFIG_SCHEMA_VERSION,
} from '../src/client/constants.js'
import {
  snippetsStore,
  snippetGroupOrderStore,
  sortSnippetGroups,
  sanitizeSnippetGroupOrder,
  exportAllConfig,
  importAllConfig,
  resetAllConfig,
} from '../src/client/stores/config.js'
import {
  extractSnippetVariables,
  resolveSnippetTemplate,
  resolveSnippetText,
  insertTextIntoComposer,
  insertSnippetTemplate,
} from '../src/client/modules/snippets.js'
import {
  extractWorkspaceSearchQuery,
  createWorkspaceSearchDismissTracker,
  scope_onWorkspaceSearchSync,
} from '../src/client/modules/find.js'
import {
  draftKeyFor,
  saveSessionDraft,
  loadSessionDraft,
  clearSessionDraft,
  reconcileSessionDraftSwitch,
} from '../src/client/modules/composer-assist.js'
import { hubBridgeStore } from '../src/client/stores/hub-bridge.js'

console.log('v1.1.0 Issue #1 + Snippets 2.0 regression checks:')

let passed = 0
function ok(name) {
  passed += 1
  console.log(`PASS  ${name}`)
}

/* ==================================================================== */
/* 1. Snippets append / move / reorder + group order persistence        */
/* ==================================================================== */

{
  resetAllConfig()
  const baseCount = snippetsStore.getSnapshot().value.length
  const baseFirst = snippetsStore.getSnapshot().value[0].id
  const created = snippetsStore.add({ title: '追加到末尾', group: '测试', content: '末尾片段' })
  assert.ok(created !== null)
  const list = snippetsStore.getSnapshot().value
  assert.equal(list.length, baseCount + 1)
  assert.equal(list[0].id, baseFirst, 'add must keep existing first item untouched')
  assert.equal(list[list.length - 1].id, created.id, 'add must append to the end of the list')
  ok('#1-1 snippetsStore.add appends to array end (never front-inserts)')

  // move within full list
  resetAllConfig()
  const ids = snippetsStore.getSnapshot().value.map(item => item.id)
  assert.equal(snippetsStore.move(ids[0], 1), true)
  assert.deepEqual(snippetsStore.getSnapshot().value.map(i => i.id), [ids[1], ids[0], ...ids.slice(2)])
  assert.equal(snippetsStore.move(ids[0], -1), true)
  assert.deepEqual(snippetsStore.getSnapshot().value.map(i => i.id), ids, 'moving back restores original order')
  assert.equal(snippetsStore.move(ids[0], -1), false, 'first item cannot move up')
  assert.equal(snippetsStore.move(ids[ids.length - 1], 1), false, 'last item cannot move down')
  assert.equal(snippetsStore.move('missing-id', 1), false)

  // move scoped to a group swaps only same-group siblings
  resetAllConfig()
  const all = snippetsStore.getSnapshot().value
  const devIds = all.filter(i => i.group === '研发').map(i => i.id)
  assert.ok(devIds.length >= 2, 'default list contains at least two 研发 snippets')
  const beforeIds = all.map(i => i.id)
  assert.equal(snippetsStore.move(devIds[0], 1, { group: '研发' }), true)
  const after = snippetsStore.getSnapshot().value
  assert.equal(after.find(i => i.id === devIds[0]).group, '研发')
  const devAfter = after.filter(i => i.group === '研发').map(i => i.id)
  assert.deepEqual(devAfter, [devIds[1], devIds[0], ...devIds.slice(2)], 'group-scoped move only swaps same-group siblings')
  assert.equal(after[0].id, beforeIds[0], 'other groups keep their positions')

  // reorder ignores unknown ids and appends unlisted ids in relative order
  resetAllConfig()
  const cur = snippetsStore.getSnapshot().value.map(i => i.id)
  const orderedIds = [cur[2], 'does-not-exist', cur[0], cur[2]]
  assert.equal(snippetsStore.reorder(orderedIds), true)
  assert.deepEqual(
    snippetsStore.getSnapshot().value.map(i => i.id),
    [cur[2], cur[0], cur[1], ...cur.slice(3)],
    'reorder honors provided ids, ignores unknown/duplicate, appends rest in original order',
  )
  ok('#1-1 snippetsStore.move (global + group-scoped) and reorder behave deterministically')

  // sortSnippetGroups: '全部' pinned first, saved order honored, new groups follow appearance
  const sample = [
    { id: 'a', group: 'B' },
    { id: 'b', group: 'A' },
    { id: 'c', group: 'C' },
    { id: 'd', group: 'A' },
  ]
  assert.deepEqual(sortSnippetGroups(sample, []), ['全部', 'B', 'A', 'C'])
  assert.deepEqual(sortSnippetGroups(sample, ['C', 'A']), ['全部', 'C', 'A', 'B'])
  assert.deepEqual(sortSnippetGroups(sample, ['全部', 'C', 'Stale']), ['全部', 'C', 'B', 'A'])
  assert.deepEqual(sortSnippetGroups(null, null), ['全部'])
  assert.deepEqual(sanitizeSnippetGroupOrder(['研发', '研发', '全部', '', 42, '排错']), ['研发', '排错'])
  ok('#1-1 sortSnippetGroups pins 全部 first, honors saved order, appends unseen groups by appearance')

  // snippetGroupOrderStore API + persistence + config snapshots
  resetAllConfig()
  snippetGroupOrderStore.setOrder(['研发', '排错', '通用'])
  assert.deepEqual(snippetGroupOrderStore.getSnapshot().value, ['研发', '排错', '通用'])
  assert.equal(JSON.parse(storageMap.get(SNIPPET_GROUP_ORDER_KEY)).join(','), '研发,排错,通用')
  assert.equal(snippetGroupOrderStore.move('排错', -1, ['全部', '通用', '研发', '排错']), true)
  assert.deepEqual(snippetGroupOrderStore.getSnapshot().value, ['排错', '研发', '通用'])
  assert.equal(snippetGroupOrderStore.move('排错', -1, ['全部', '通用', '研发', '排错']), false, 'already first real group')
  assert.equal(snippetGroupOrderStore.move('全部', 1, ['全部', '通用']), false, '全部 cannot be moved')
  assert.equal(snippetGroupOrderStore.move('missing', 1, ['全部', '通用']), false)
  const unsubscribe = snippetGroupOrderStore.subscribe(() => {})
  unsubscribe()

  const exported = exportAllConfig(Date.UTC(2026, 11, 20, 0, 0))
  assert.equal(exported.schemaVersion, CONFIG_SCHEMA_VERSION)
  assert.deepEqual(exported.data.snippetGroupOrder, ['排错', '研发', '通用'])
  resetAllConfig()
  assert.deepEqual(snippetGroupOrderStore.getSnapshot().value, [])
  const roundTrip = importAllConfig(JSON.stringify(exported))
  assert.equal(roundTrip.ok, true)
  assert.ok(roundTrip.importedKeys.includes('snippetGroupOrder'))
  assert.deepEqual(snippetGroupOrderStore.getSnapshot().value, ['排错', '研发', '通用'])

  // Legacy Schema v2 backup without snippetGroupOrder imports cleanly & defaults to []
  snippetGroupOrderStore.setOrder(['研发'])
  const legacyBackup = exportAllConfig()
  delete legacyBackup.data.snippetGroupOrder
  const legacyImp = importAllConfig(legacyBackup)
  assert.equal(legacyImp.ok, true)
  assert.deepEqual(snippetGroupOrderStore.getSnapshot().value, [], 'missing field smoothly defaults to []')
  ok('#1-1 snippetGroupOrderStore persists, broadcasts/syncs via config broker, and exports/imports losslessly')
}

/* ==================================================================== */
/* 2. Snippets 2.0 dynamic variables & inline fill                      */
/* ==================================================================== */

{
  const parsed = extractSnippetVariables('Hi {{clipboard}} | {{selected}} | {{cwd}} | {{sessionTitle}} | {{date}} | {{cursor}} | {{name}} | {{项目名}} | {{name}} | {{user-id_1}}')
  assert.deepEqual(parsed.builtins, ['clipboard', 'selected', 'cwd', 'sessionTitle', 'date', 'cursor'])
  assert.deepEqual(parsed.customVars, ['name', '项目名', 'user-id_1'])
  assert.equal(parsed.hasCursor, true)

  const empty = extractSnippetVariables('no placeholders here')
  assert.deepEqual(empty.builtins, [])
  assert.deepEqual(empty.customVars, [])
  assert.equal(empty.hasCursor, false)
  ok('#1-1 extractSnippetVariables separates builtin vs deduplicated custom vars')

  const builtins = {
    clipboard: 'CLIP',
    selected: 'SEL',
    cwd: 'D:\\proj',
    sessionTitle: '会话A',
    date: '2026-12-20',
    cursor: '',
  }
  const resolved = resolveSnippetTemplate(
    '夹:{{clipboard}}|{{selected}}|{{cwd}}|{{sessionTitle}}|{{date}}|{{who}}{{cursor}}END{{who}}',
    builtins,
    { who: '小助手' },
  )
  assert.equal(resolved.text, '夹:CLIP|SEL|D:\\proj|会话A|2026-12-20|小助手END小助手')
  assert.equal(resolved.cursorIndex, '夹:CLIP|SEL|D:\\proj|会话A|2026-12-20|小助手'.length)
  assert.equal(resolved.text.includes('{{cursor}}'), false, 'cursor token must be stripped from final text')

  const noCursor = resolveSnippetTemplate('只有 {{date}}', builtins, {})
  assert.equal(noCursor.cursorIndex, null)
  assert.equal(noCursor.text, '只有 2026-12-20')
  ok('#1-1 resolveSnippetTemplate substitutes all variables and computes cursorIndex')

  // insertSnippetTemplate: no custom vars resolves builtins and honors cursorIndex
  hubBridgeStore.reset()
  hubBridgeStore.publish({ cwd: 'D:\\bridge\\repo', sessionTitle: '桥接会话' })
  let selStart = 0
  let selEnd = 0
  const fakeTextarea = {
    tagName: 'TEXTAREA',
    value: '',
    selectionStart: 0,
    selectionEnd: 0,
    disabled: false,
    readOnly: false,
    closest: () => null,
    getBoundingClientRect: () => ({ width: 400, height: 80 }),
    focus() {},
    setSelectionRange(a, b) { selStart = a; selEnd = b },
    dispatchEvent() {},
  }
  const fakeDoc = { querySelectorAll: sel => (sel === 'textarea' ? [fakeTextarea] : []) }
  clipboardReadCalls = 0
  const noClip = await insertSnippetTemplate('日期 {{date}} 目录 {{cwd}} 标题 {{sessionTitle}} 光标{{cursor}}尾', { doc: fakeDoc })
  assert.equal(noClip.ok, true)
  assert.equal(noClip.mode, 'textarea')
  assert.equal(clipboardReadCalls, 0, 'must not read clipboard when clipboard variable is unused')
  assert.ok(fakeTextarea.value.includes('目录 D:\\bridge\\repo'))
  assert.ok(fakeTextarea.value.includes('标题 桥接会话'))
  const expectedCursor = fakeTextarea.value.indexOf('光标') + '光标'.length
  assert.equal(selStart, expectedCursor)
  assert.equal(selEnd, expectedCursor)

  // clipboard failure degrades to empty string
  fakeTextarea.value = ''
  fakeTextarea.selectionStart = 0
  fakeTextarea.selectionEnd = 0
  clipboardReadMode = 'fail'
  const withClipFail = await insertSnippetTemplate('剪贴[{{clipboard}}]', { doc: fakeDoc })
  assert.equal(withClipFail.ok, true)
  assert.equal(fakeTextarea.value, '剪贴[]')
  clipboardReadMode = 'ok'

  // needs-input when custom variables exist without values
  const needsInput = await insertSnippetTemplate('请分析 {{目标}} 的 {{module}} 问题', { doc: fakeDoc })
  assert.equal(needsInput.ok, false)
  assert.equal(needsInput.mode, 'needs-input')
  assert.deepEqual(needsInput.customVars, ['目标', 'module'])

  // providing customValues resolves and inserts
  fakeTextarea.value = ''
  fakeTextarea.selectionStart = 0
  fakeTextarea.selectionEnd = 0
  const withCustom = await insertSnippetTemplate('请分析 {{目标}} 的 {{module}} 问题 {{cursor}}', {
    doc: fakeDoc,
    customValues: { 目标: '草稿箱', module: 'composer' },
  })
  assert.equal(withCustom.ok, true)
  assert.equal(fakeTextarea.value, '请分析 草稿箱 的 composer 问题 ')
  assert.equal(withCustom.cursorIndex, '请分析 草稿箱 的 composer 问题 '.length)
  ok('#1-1 insertSnippetTemplate resolves builtins/custom values, falls back safely, and sets caret')

  // insertTextIntoComposer supports explicit opts.cursorOffset
  fakeTextarea.value = 'abc'
  fakeTextarea.selectionStart = 1
  fakeTextarea.selectionEnd = 1
  const explicit = await insertTextIntoComposer('XYZ', { doc: fakeDoc, cursorOffset: 1 })
  assert.equal(explicit.ok, true)
  assert.equal(fakeTextarea.value, 'aXYZbc')
  assert.equal(selStart, 1 + 1)
  assert.equal(selEnd, 1 + 1)

  // legacy resolveSnippetText contract still intact
  const legacy = resolveSnippetText('前{{cursor}}后')
  assert.equal(legacy.text, '前后')
  assert.equal(legacy.cursorOffset, 1)
  ok('#1-1 insertTextIntoComposer honors opts.cursorOffset and legacy resolveSnippetText stays compatible')
}

/* ==================================================================== */
/* 3. Issue #1-2 workspace-search dismiss suppression                   */
/* ==================================================================== */

{
  const tracker = createWorkspaceSearchDismissTracker()
  assert.equal(tracker.isDismissed(''), false)
  tracker.dismiss('WMI 进程树')
  assert.equal(tracker.isDismissed('WMI 进程树'), true, 'dismissed query is blocked')
  assert.equal(tracker.isDismissed('其他查询'), false)
  // input event carrying the same text (e.g. programmatic echo) must NOT un-dismiss
  assert.equal(tracker.notifyInput('WMI 进程树'), false)
  assert.equal(tracker.isDismissed('WMI 进程树'), true)
  // real edit clears suppression
  assert.equal(tracker.notifyInput('WMI 进程树2'), true)
  assert.equal(tracker.isDismissed('WMI 进程树'), false)
  // clearing input also clears suppression
  tracker.dismiss('abc')
  assert.equal(tracker.notifyInput(''), true)
  assert.equal(tracker.getDismissedQuery(), null)
  ok('#1-2 createWorkspaceSearchDismissTracker blocks dismissed query until real input edit')

  assert.equal(FIND_DISMISS_EVENT, 'dsh-powertoys:find-dismiss')

  // End-to-end listener behavior with a fake DSH sidebar
  const makeNode = ({ tag = 'DIV', role = '', value = '', parent = null, children = [], attrs = {} }) => {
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

  // extractWorkspaceSearchQuery: ignore hidden/hidden-type inputs, prefer explicit search semantics
  {
    const sidebar = makeNode({ tag: 'ASIDE' })
    const hiddenInput = makeNode({ tag: 'INPUT', value: '不应读取', parent: sidebar, attrs: { type: 'hidden' } })
    const hiddenAttr = makeNode({ tag: 'INPUT', value: '隐藏属性', parent: sidebar })
    hiddenAttr.hidden = true
    const decoy = makeNode({ tag: 'INPUT', value: '普通输入框', parent: sidebar })
    const searchInput = makeNode({ tag: 'INPUT', value: '显式搜索', parent: sidebar, attrs: { type: 'search', placeholder: '搜索会话' } })
    const tree = makeNode({ role: 'tree', parent: sidebar })
    const row = makeNode({ role: 'treeitem', parent: tree })
    const titleSpan = makeNode({ tag: 'SPAN', parent: row })
    sidebar.children = [hiddenInput, hiddenAttr, decoy, searchInput, tree]
    tree.children = [row]
    row.children = [titleSpan]
    assert.equal(extractWorkspaceSearchQuery(titleSpan, { body: {} }), '显式搜索', 'must ignore hidden inputs and prefer explicit search input')

    // Compat: single legacy input without explicit search semantics still works
    const sidebar2 = makeNode({ tag: 'ASIDE' })
    const plain = makeNode({ tag: 'INPUT', value: '旧式查询', parent: sidebar2 })
    const tree2 = makeNode({ role: 'tree', parent: sidebar2 })
    const row2 = makeNode({ role: 'treeitem', parent: tree2 })
    const span2 = makeNode({ tag: 'SPAN', parent: row2 })
    sidebar2.children = [plain, tree2]
    tree2.children = [row2]
    row2.children = [span2]
    assert.equal(extractWorkspaceSearchQuery(span2, { body: {} }), '旧式查询')
  }

  // scope_onWorkspaceSearchSync: dismiss via FIND_DISMISS_EVENT; clicking result while dismissed is ignored;
  // editing the input re-enables automatic FindBar opening.
  {
    resetAllConfig()
    const sidebar = makeNode({ tag: 'ASIDE' })
    const searchInput = makeNode({ tag: 'INPUT', value: 'needle', parent: sidebar, attrs: { type: 'search', placeholder: '搜索会话' } })
    const tree = makeNode({ role: 'tree', parent: sidebar })
    const row = makeNode({ role: 'treeitem', parent: tree })
    const titleSpan = makeNode({ tag: 'SPAN', parent: row })
    sidebar.children = [searchInput, tree]
    tree.children = [row]
    row.children = [titleSpan]

    const chatCol = { textContent: 'needle text present in conversation', querySelectorAll: () => [] }
    const originalQuerySelector = globalThis.document.querySelector
    const originalQuerySelectorAll = globalThis.document.querySelectorAll
    globalThis.document.querySelector = () => chatCol
    globalThis.document.querySelectorAll = sel => (sel === 'input[type="search"], input[type="text"], input:not([type])' ? [searchInput] : [])

    const openedEvents = []
    const recordOpen = event => { openedEvents.push(event.detail?.seed ?? '') }
    windowStub.addEventListener('dsh-powertoys:find-open', recordOpen)

    let cleanup = null
    scope_onWorkspaceSearchSync({
      effect(fn) { cleanup = fn() },
    })
    assert.equal(typeof cleanup, 'function')

    // 1. First result click opens FindBar with the sidebar query.
    dispatchTo(documentListeners, { type: 'click', target: titleSpan })
    await new Promise(resolve => setTimeout(resolve, 420))
    assert.equal(openedEvents.length, 1, 'first click on result should open FindBar')
    assert.equal(openedEvents[0], 'needle')

    // 2. User closes FindBar -> FIND_DISMISS_EVENT dispatched with current query.
    windowStub.dispatchEvent(new globalThis.CustomEvent(FIND_DISMISS_EVENT, { detail: { query: 'needle' } }))

    // 3. Switching to another result with same query MUST NOT reopen FindBar.
    dispatchTo(documentListeners, { type: 'click', target: titleSpan })
    await new Promise(resolve => setTimeout(resolve, 420))
    assert.equal(openedEvents.length, 1, 'dismissed query must suppress auto-reopen')

    // 4. Editing the sidebar input to a new query clears dismissal -> next click opens again.
    searchInput.value = 'needle-changed'
    dispatchTo(documentListeners, { type: 'input', target: searchInput })
    dispatchTo(documentListeners, { type: 'click', target: titleSpan })
    await new Promise(resolve => setTimeout(resolve, 420))
    assert.equal(openedEvents.length, 1, 'clicked query changes with input; chat text does not contain it yet, then deadline opens')
    // Change chat column text to include new query so trigger fires immediately on next mutation/check
    chatCol.textContent = 'needle-changed is now in conversation'
    dispatchTo(documentListeners, { type: 'click', target: titleSpan })
    await new Promise(resolve => setTimeout(resolve, 420))
    assert.equal(openedEvents.length, 2, 'after a real input edit FindBar auto-open is allowed again')
    assert.equal(openedEvents[1], 'needle-changed')

    // Cleanup listeners so we do not leak into later tests.
    cleanup()
    windowStub.removeEventListener('dsh-powertoys:find-open', recordOpen)
    globalThis.document.querySelector = originalQuerySelector
    globalThis.document.querySelectorAll = originalQuerySelectorAll
  }
  ok('#1-2 FIND_DISMISS_EVENT cancels pending auto-open and suppresses re-open until input changes')
}

/* ==================================================================== */
/* 4. Issue #1-4 empty sessionId safety + draft switch state machine    */
/* ==================================================================== */

{
  const map = new Map()
  const fakeStorage = {
    get length() { return map.size },
    key: i => Array.from(map.keys())[i] ?? null,
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)) },
    removeItem: key => { map.delete(key) },
  }
  assert.equal(draftKeyFor(''), '')
  assert.equal(draftKeyFor('   '), '')
  assert.equal(draftKeyFor(null), '')
  assert.equal(draftKeyFor('sess-1'), 'dsh-powertoys:draft:sess-1')
  assert.equal(saveSessionDraft('', '草稿', fakeStorage), false)
  assert.equal(saveSessionDraft('   ', '草稿', fakeStorage), false)
  assert.equal(map.size, 0, 'empty sessionId must never write a shared draft key')
  assert.equal(loadSessionDraft('', fakeStorage), '')
  assert.equal(loadSessionDraft(null, fakeStorage), '')
  assert.equal(clearSessionDraft('', fakeStorage), false)
  assert.equal(clearSessionDraft('   ', fakeStorage), false)

  // Pre-existing accidental shared key from older version must not be read under empty sessionId
  fakeStorage.setItem('dsh-powertoys:draft:__new__', JSON.stringify({ text: '旧共享草稿', updatedAt: Date.now() }))
  assert.equal(loadSessionDraft('', fakeStorage), '', 'empty sessionId must not read shared __new__ key')

  // Switch decision matrix
  const decision = reconcileSessionDraftSwitch
  assert.deepEqual(
    decision({ prevSessionId: 'A', nextSessionId: '', prevCachedText: '旧', currentComposerText: '旧', nextSavedDraft: 'B草稿' }),
    { action: 'noop', text: '', showNotice: false },
    'empty nextSessionId -> noop (never overwrite/restore)',
  )
  assert.deepEqual(
    decision({ prevSessionId: 'A', nextSessionId: 'B', prevCachedText: '', currentComposerText: '', nextSavedDraft: 'B草稿' }),
    { action: 'restore', text: 'B草稿', showNotice: true },
  )
  assert.deepEqual(
    decision({ prevSessionId: 'A', nextSessionId: 'B', prevCachedText: '', currentComposerText: '', nextSavedDraft: '' }),
    { action: 'noop', text: '', showNotice: false },
  )
  // Host reused the same textarea with old session's text -> B has a saved draft
  assert.deepEqual(
    decision({ prevSessionId: 'A', nextSessionId: 'B', prevCachedText: 'A 的遗留草稿', currentComposerText: 'A 的遗留草稿', nextSavedDraft: 'B草稿' }),
    { action: 'restore', text: 'B草稿', showNotice: true },
  )
  // Host reused textarea with old session text, B has NO draft -> clear!
  assert.deepEqual(
    decision({ prevSessionId: 'A', nextSessionId: 'B', prevCachedText: 'A 的遗留草稿', currentComposerText: 'A 的遗留草稿', nextSavedDraft: '' }),
    { action: 'clear', text: '', showNotice: false },
  )
  // Trailing whitespace differences still count as the reused old text
  assert.deepEqual(
    decision({ prevSessionId: 'A', nextSessionId: 'B', prevCachedText: 'A 遗留', currentComposerText: '  A 遗留  ', nextSavedDraft: 'B草稿' }),
    { action: 'restore', text: 'B草稿', showNotice: true },
  )
  // Host populated genuinely new text for B -> respect host
  assert.deepEqual(
    decision({ prevSessionId: 'A', nextSessionId: 'B', prevCachedText: 'A 遗留', currentComposerText: 'B 新内容', nextSavedDraft: 'B草稿' }),
    { action: 'noop', text: '', showNotice: false },
  )
  // First valid session: restore only when composer empty & draft exists
  assert.deepEqual(
    decision({ prevSessionId: '', nextSessionId: 'A', prevCachedText: '', currentComposerText: '', nextSavedDraft: 'A草稿' }),
    { action: 'restore', text: 'A草稿', showNotice: true },
  )
  assert.deepEqual(
    decision({ prevSessionId: '', nextSessionId: 'A', prevCachedText: '', currentComposerText: '已有输入', nextSavedDraft: 'A草稿' }),
    { action: 'noop', text: '', showNotice: false },
  )
  ok('#1-4 empty sessionId is isolated and reconcileSessionDraftSwitch handles every edge case')
}

/* ==================================================================== */
/* 5. DOM/React render checks on emitted client bundle                   */
/* ==================================================================== */

function createMiniReact() {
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
      state: {}, refs: {}, memo: {}, effects: {}, effectDeps: {}, cursor: 0, hookKinds: null, pendingKinds: [], cleanups: {},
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

function findNodes(node, predicate, out = []) {
  if (node === null || node === undefined) return out
  if (Array.isArray(node)) { for (const item of node) findNodes(item, predicate, out); return out }
  if (typeof node !== 'object') return out
  if (predicate(node)) out.push(node)
  for (const child of node.children ?? []) findNodes(child, predicate, out)
  return out
}

function loadBundleRuntime(initialStorage = {}) {
  const source = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
  const { React, mount, flush } = createMiniReact()
  const storage = new Map(Object.entries(initialStorage))
  const winListeners = new Map()
  const docListeners = new Map()
  const windows = new Map()
  const documents = new Map()
  const add = (map, type, fn) => { if (!map.has(type)) map.set(type, new Set()); map.get(type).add(fn) }
  const remove = (map, type, fn) => map.get(type)?.delete(fn)
  const fire = (map, ev) => { for (const fn of [...(map.get(ev.type) ?? [])]) fn(ev) }

  const windowStub = {
    localStorage: {
      getItem: key => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key),
    },
    addEventListener: (type, fn) => add(winListeners, type, fn),
    removeEventListener: (type, fn) => remove(winListeners, type, fn),
    dispatchEvent: ev => { fire(winListeners, ev); return true },
    getSelection: () => null,
    innerWidth: 1440,
    innerHeight: 900,
    location: { reload() {} },
    __ModuleLoader__: { load(definition) { windowStub.__loaded = definition } },
  }
  const composerTextarea = {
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
  const documentStub = {
    head: null,
    body: {},
    documentElement: {},
    scrollingElement: {},
    getElementById: () => null,
    createElement: () => ({ style: {}, setAttribute() {}, select() {}, remove() {} }),
    querySelector: () => null,
    querySelectorAll: sel => {
      if (sel === 'textarea') return [composerTextarea]
      if (sel === '[contenteditable="true"]') return []
      if (sel === '[data-composer-input]') return []
      return []
    },
    addEventListener: (type, fn) => add(docListeners, type, fn),
    removeEventListener: (type, fn) => remove(docListeners, type, fn),
    createTreeWalker: () => ({ nextNode: () => null }),
    createRange: () => ({ selectNodeContents() {}, getClientRects: () => [], getBoundingClientRect: () => ({}) }),
  }
  class FakeCustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail } }
  class FakeMutationObserver { constructor(cb) { this.cb = cb } observe() {} disconnect() {} }
  const sandbox = {
    window: windowStub,
    localStorage: windowStub.localStorage,
    document: documentStub,
    navigator: { clipboard: { async writeText() {}, async readText() { return 'CLIP' } } },
    Blob,
    URLSearchParams,
    URL,
    console,
    queueMicrotask,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    CustomEvent: FakeCustomEvent,
    MutationObserver: FakeMutationObserver,
    NodeFilter: { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 },
    Element: class {},
    getComputedStyle: () => ({ overflowY: 'visible' }),
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) }),
  }
  sandbox.globalThis = sandbox
  const context = vm.createContext(sandbox)
  vm.runInContext(source, context, { filename: 'lib/client.js' })
  const registrations = []
  const shortcuts = []
  const ctx = {
    uiWorkspace: { openSession() {} },
    effect(factory) { const dispose = factory(); return () => { if (typeof dispose === 'function') dispose() } },
    inject(services, factory) {
      if (services.includes('shortcuts')) {
        factory({
          effect: ctx.effect,
          shortcuts: { register(spec) { shortcuts.push(spec); return { dispose() {} } } },
        })
        return
      }
      factory(ctx)
    },
    slots: {
      inject(name, factory) {
        const scope = { register: (options, component) => { const entry = { ...options, component }; registrations.push(entry); return entry } }
        const produced = factory(scope)
        if (produced !== null && typeof produced === 'object' && typeof produced.next === 'function') {
          for (const _ of produced) { /* recorded by register */ }
        }
        return produced
      },
      register(options, component) { const entry = { ...options, component }; registrations.push(entry); return entry },
    },
  }
  const exported = windowStub.__loaded.factory(name => {
    if (name === 'react') return React
    throw new Error(`unexpected require(${name})`)
  })
  exported.apply(ctx)
  const byId = Object.fromEntries(registrations.map(entry => [entry.id, entry]))
  return {
    mount,
    flush,
    byId,
    storage,
    composerTextarea,
    windows,
    documents,
    fireWindow(type, detail) {
      windowStub.dispatchEvent(new FakeCustomEvent(type, { detail }))
    },
    fireDocument(type, event) {
      fire(docListeners, { type, ...event })
    },
    windowStub,
    documentStub,
  }
}

{
  const host = loadBundleRuntime()

  // 5a. SnippetsComposerButton: icon button comes before the read-only token pill
  host.composerTextarea.value = '请帮我审查这段代码并给出具体修复建议与测试计划。'
  const snippetsView = host.mount(host.byId['powertoys:composer-snippets'].component, {})
  await host.flush()
  const wrap = snippetsView.tree
  assert.equal(wrap?.props?.['data-powertoys-snippets'], 'true')
  const allNodes = findNodes(wrap, () => true)
  const btnIdx = allNodes.findIndex(n => String(n.props?.className ?? '').includes('dsh-powertoys-composer-btn'))
  const pillIdx = allNodes.findIndex(n => String(n.props?.className ?? '').includes('dsh-powertoys-token-pill'))
  assert.ok(btnIdx >= 0 && pillIdx >= 0, 'composer bar should render trigger button and token pill')
  assert.ok(btnIdx < pillIdx, `icon button (index ${btnIdx}) must precede token pill (index ${pillIdx})`)
  const divider = findNodes(wrap, n => n.props?.className === 'dsh-powertoys-composer-divider')
  assert.equal(divider.length, 1, 'a subtle divider separates the pill from the left icon buttons')

  // Trigger button opens popover and renders clean, clutter-free tabs & cards
  // (reordering controls live exclusively in Settings so usage stays compact).
  findNodes(wrap, n => n.props?.['data-powertoys-snippets-trigger'] === 'true')[0].props.onClick()
  await host.flush()
  const tabs = findNodes(snippetsView.tree, n => n.props?.['data-snippet-group-tab'] !== undefined)
  assert.ok(tabs.length >= 2, 'popover renders group tabs')
  assert.equal(tabs[0].props['data-snippet-group-tab'], '全部', '全部 stays first')
  const rows = findNodes(snippetsView.tree, n => n.props?.['data-snippet-id'] !== undefined)
  assert.ok(rows.length >= 2, 'popover lists snippet cards')
  assert.equal(findNodes(snippetsView.tree, n => n.props?.['data-snippet-move'] !== undefined).length, 0, 'popover omits inline item move arrows')
  assert.equal(findNodes(snippetsView.tree, n => n.props?.['data-snippet-group-move'] !== undefined).length, 0, 'popover omits inline group move arrows')
  assert.equal(findNodes(snippetsView.tree, n => n.props?.draggable === true).length, 0, 'popover items/tabs are not draggable')

  // Settings owns snippet & group reordering (including per-group filtering)
  const settingsView = host.mount(host.byId['powertoys'].component, {})
  await host.flush()
  const adminUpBtns = findNodes(settingsView.tree, n => n.props?.['data-snippet-admin-move'] === 'up')
  const adminDownBtns = findNodes(settingsView.tree, n => n.props?.['data-snippet-admin-move'] === 'down')
  assert.ok(adminUpBtns.length >= 2 && adminDownBtns.length >= 2, 'settings renders snippet reorder arrows')
  assert.equal(adminUpBtns[0].props.disabled, true, 'first row up button disabled in settings')
  assert.equal(adminDownBtns[adminDownBtns.length - 1].props.disabled, true, 'last row down button disabled in settings')
  const firstIdBefore = adminDownBtns[0].props['data-id']
  adminDownBtns[0].props.onClick()
  await host.flush()
  const storedSnippets = JSON.parse(host.storage.get('dsh-powertoys:snippets'))
  assert.notEqual(storedSnippets[0].id, firstIdBefore, 'moving first snippet down in settings persists to storage')
  assert.equal(storedSnippets[1].id, firstIdBefore)

  // Settings group filter chip scopes list and group-scoped reorder
  const devChip = findNodes(settingsView.tree, n => n.props?.['data-snippet-admin-group'] === '研发')[0]
  assert.ok(devChip, 'settings exposes clickable group filter chips')
  devChip.props.onClick()
  await host.flush()
  const devRows = findNodes(settingsView.tree, n => n.props?.['data-snippet-admin-row'] !== undefined)
  assert.ok(devRows.length >= 2, 'filtering by 研发 keeps only 研发 snippets')
  const devDownBtns = findNodes(settingsView.tree, n => n.props?.['data-snippet-admin-move'] === 'down')
  const devFirstBefore = devDownBtns[0].props['data-id']
  devDownBtns[0].props.onClick()
  await host.flush()
  const storedAfterGroupMove = JSON.parse(host.storage.get('dsh-powertoys:snippets'))
  const devIdsAfter = storedAfterGroupMove.filter(s => s.group === '研发').map(s => s.id)
  assert.equal(devIdsAfter[1], devFirstBefore, 'group-scoped move in settings swaps same-group siblings')

  // Group move right in settings persists order and updates popover tab order
  const rightGroupBtns = findNodes(settingsView.tree, n => n.props?.['data-snippet-admin-group-move'] === 'right')
  assert.ok(rightGroupBtns.length >= 1)
  const movedGroupName = rightGroupBtns[0].props['data-group']
  rightGroupBtns[0].props.onClick()
  await host.flush()
  const storedOrder = JSON.parse(host.storage.get('dsh-powertoys:snippet-group-order'))
  assert.ok(Array.isArray(storedOrder) && storedOrder.includes(movedGroupName))
  const tabsAfter = findNodes(snippetsView.tree, n => n.props?.['data-snippet-group-tab'] !== undefined)
  assert.equal(tabsAfter[0].props['data-snippet-group-tab'], '全部', '全部 stays first after group reorder')
  assert.equal(tabsAfter[2].props['data-snippet-group-tab'], movedGroupName, 'popover reflects group order saved in settings')
  settingsView.unmount()
  snippetsView.unmount()

  // 5b. 0 chars & no restoredNotice => no token pill rendered at all
  host.composerTextarea.value = ''
  const emptySnippetView = host.mount(host.byId['powertoys:composer-snippets'].component, {})
  await host.flush()
  assert.equal(findNodes(emptySnippetView.tree, n => n.props?.className === 'dsh-powertoys-token-pill').length, 0)
  emptySnippetView.unmount()

  // 5c. Inline fill subview for a custom-variable snippet
  const fillHost = loadBundleRuntime({
    'dsh-powertoys:snippets': JSON.stringify([
      { id: 'var-1', title: '变量片段', group: '测试', content: '请检查 {{模块}} 在 {{场景}} 下的表现{{cursor}}' },
    ]),
  })
  const fillView = fillHost.mount(fillHost.byId['powertoys:composer-snippets'].component, {})
  // Bridge a session id & show custom-vars row
  await fillHost.flush()
  findNodes(fillView.tree, n => n.props?.['data-powertoys-snippets-trigger'] === 'true')[0].props.onClick()
  await fillHost.flush()
  const pickBtn = findNodes(fillView.tree, n => n.props?.className === 'dsh-powertoys-snippet-pick')[0]
  assert.ok(pickBtn, 'snippet row should exist')
  pickBtn.props.onClick()
  await fillHost.flush()
  const fillViewEl = findNodes(fillView.tree, n => n.props?.['data-snippet-fill-view'] === 'true')
  assert.equal(fillViewEl.length, 1, 'clicking a custom-variable snippet switches popover to inline fill subview')
  const varInputs = findNodes(fillView.tree, n => n.props?.['data-snippet-var-input'] !== undefined)
  assert.deepEqual(varInputs.map(n => n.props['data-snippet-var-input']), ['模块', '场景'])
  varInputs[0].props.onChange({ target: { value: '草稿箱' } })
  await fillHost.flush()
  const refreshed = findNodes(fillView.tree, n => n.props?.['data-snippet-var-input'] !== undefined)
  refreshed[1].props.onChange({ target: { value: '切换会话' } })
  await fillHost.flush()
  const refreshed2 = findNodes(fillView.tree, n => n.props?.['data-snippet-var-input'] !== undefined)
  refreshed2[0].props.onKeyDown({ key: 'Enter', isComposing: false, preventDefault() {}, stopPropagation() {} })
  await fillHost.flush()
  assert.equal(fillHost.composerTextarea.value, '请检查 草稿箱 在 切换会话 下的表现')
  const expectCaret = '请检查 草稿箱 在 切换会话 下的表现'.length
  assert.equal(fillHost.composerTextarea.selectionStart, expectCaret)
  assert.equal(fillHost.composerTextarea.selectionEnd, expectCaret)
  fillView.unmount()
  ok('#1-3 composer bar renders icon buttons before pill, omits pill at 0 chars, and supports inline variable fill')
}

/* ---------------- 5d. Cross-session draft reuse of one textarea ---------------- */
{
  const host = loadBundleRuntime()
  // Pre-seed draft for session B; A has none saved yet (it will be persisted on switch from composer text).
  host.storage.set('dsh-powertoys:draft:sess-B', JSON.stringify({ text: 'B 的旧草稿', updatedAt: Date.now() }))
  host.storage.set('dsh-powertoys:features', JSON.stringify({ snippets: true }))
  const bridge = { sessionId: 'sess-A', cwd: 'D:\\demo', sessionTitle: 'A', stats: null }

  // Header bridge publishes sessionId to hubBridgeStore.
  const headerView = host.mount(host.byId['powertoys:header-bridge'].component, {
    sessionId: 'sess-A',
    useSessions: selector => selector({ byId: { 'sess-A': { cwd: 'D:\\demo', title: 'A' }, 'sess-B': { cwd: 'D:\\demo', title: 'B' } } }),
    useChat: selector => selector({ legacy: { nodes: new Map() } }),
    useProjection: () => null,
  })
  const view = host.mount(host.byId['powertoys:composer-snippets'].component, {})
  await host.flush()

  // Session A: user types unsent text.
  host.composerTextarea.value = 'A 的未发送草稿'
  host.fireDocument('input', { target: host.composerTextarea })
  await new Promise(resolve => setTimeout(resolve, 520))
  await host.flush()

  // Switch to sess-B while the host REUSES the same textarea (still contains A's text!).
  headerView.update({
    sessionId: 'sess-B',
    useSessions: selector => selector({ byId: { 'sess-A': { cwd: 'D:\\demo', title: 'A' }, 'sess-B': { cwd: 'D:\\demo', title: 'B' } } }),
    useChat: selector => selector({ legacy: { nodes: new Map() } }),
    useProjection: () => null,
  })
  await host.flush()

  // A's unsent text was persisted to A's key; B's textarea was replaced with B's saved draft (not A's leftover!)
  const storedA = JSON.parse(host.storage.get('dsh-powertoys:draft:sess-A'))
  assert.equal(storedA.text, 'A 的未发送草稿', 'previous session unsent text saved before switching')
  assert.equal(host.composerTextarea.value, 'B 的旧草稿', 'reused textarea must show next session draft, never old session text')
  const pill = findNodes(view.tree, n => n.props?.['data-powertoys-ui'] === 'token-pill')[0]
  assert.ok(pill, 'token pill appears with restored draft')
  assert.ok(String((pill.children ?? []).join('')).includes('已恢复本会话草稿'), 'restore notice uses new copy')

  // Dispose old session's notes when switching to sess-C which has no saved draft: old text must clear.
  host.composerTextarea.value = 'B 又一段未发送'
  host.fireDocument('input', { target: host.composerTextarea })
  await new Promise(resolve => setTimeout(resolve, 520))
  await host.flush()
  headerView.update({
    sessionId: 'sess-C',
    useSessions: selector => selector({ byId: { 'sess-A': { cwd: 'D:\\demo', title: 'A' }, 'sess-B': { cwd: 'D:\\demo', title: 'B' }, 'sess-C': { cwd: 'D:\\demo', title: 'C' } } }),
    useChat: selector => selector({ legacy: { nodes: new Map() } }),
    useProjection: () => null,
  })
  await host.flush()
  assert.equal(host.composerTextarea.value, '', 'switching to a session with no draft must clear reused textarea')
  assert.equal(JSON.parse(host.storage.get('dsh-powertoys:draft:sess-B')).text, 'B 又一段未发送')

  // Sending (Enter without Shift) clears the current session's persisted draft.
  host.composerTextarea.value = 'C 待发送'
  host.fireDocument('input', { target: host.composerTextarea })
  await new Promise(resolve => setTimeout(resolve, 520))
  await host.flush()
  assert.ok(host.storage.get('dsh-powertoys:draft:sess-C'), 'C draft persisted before send')
  host.fireDocument('keydown', {
    key: 'Enter', shiftKey: false, isComposing: false,
    target: host.composerTextarea,
    preventDefault() {}, stopPropagation() {},
  })
  await host.flush()
  assert.equal(host.storage.get('dsh-powertoys:draft:sess-C'), undefined, 'Enter send purges C persisted draft')
  // Empty sessionId state in bundle: no shared __new__ key is written
  headerView.update({
    sessionId: '',
    useSessions: selector => selector({ byId: {} }),
    useChat: selector => selector({ legacy: { nodes: new Map() } }),
    useProjection: () => null,
  })
  host.composerTextarea.value = '无会话输入'
  host.fireDocument('input', { target: host.composerTextarea })
  await new Promise(resolve => setTimeout(resolve, 520))
  await host.flush()
  assert.equal(host.storage.get('dsh-powertoys:draft:__new__'), undefined, 'empty sessionId must never touch shared __new__ draft key')

  view.unmount()
  headerView.unmount()
  ok('#1-4 cross-session draft switch prevents textarea bleed, clears stale text, and purges on send')
}

/* ==================================================================== */
/* 6. FindBar close path dispatches FIND_DISMISS_EVENT (bundle render)   */
/* ==================================================================== */

{
  const host = loadBundleRuntime()
  const bar = host.mount(host.byId['powertoys:find-bar'].component, {})
  // Open FindBar and type query
  host.fireWindow('dsh-powertoys:find-open', { seed: 'hello', openOutline: false })
  await host.flush()
  const searchInput = findNodes(bar.tree, n => n.type === 'input')[0]
  assert.ok(searchInput, 'FindBar renders input when opened')
  assert.equal(findNodes(bar.tree, n => n.props?.['data-powertoys-cross-toggle'] === 'true').length, 0, 'FindBar omits removed cross-session search toggle')
  assert.equal(findNodes(bar.tree, n => n.props?.['data-powertoys-cross-drawer'] === 'true').length, 0, 'FindBar omits removed cross-session search drawer')
  searchInput.props.onChange({ target: { value: 'hello world' } })
  await host.flush()

  // Attach a dismiss listener and click the close button in FindBar.
  const dismissals = []
  const realListener = event => dismissals.push(event.detail?.query)
  const rawAdd = host.windowStub.addEventListener
  host.windowStub.addEventListener = (type, fn) => {
    if (type === 'dsh-powertoys:find-dismiss') dismissals.push('registered')
    return rawAdd(type, fn)
  }
  // Re-mount fresh bar to ensure any internal listeners still present; dispatch click via toolbar button.
  const buttons = findNodes(bar.tree, n => n.type === 'button')
  const closeBtn = buttons[buttons.length - 1]
  assert.equal(closeBtn.props.title.includes('关闭'), true, 'last toolbar button is close')
  // Wrap windowStub.dispatchEvent to capture the dismiss event without needing a listener.
  const eventsSeen = []
  const originalDispatch = host.windowStub.dispatchEvent
  host.windowStub.dispatchEvent = ev => {
    if (ev?.type) eventsSeen.push(ev)
    return originalDispatch(ev)
  }
  closeBtn.props.onClick()
  await host.flush()
  const dismissEv = eventsSeen.find(ev => ev.type === 'dsh-powertoys:find-dismiss')
  assert.ok(dismissEv, 'closing FindBar must dispatch FIND_DISMISS_EVENT')
  assert.equal(dismissEv.detail?.query, 'hello world', 'dismiss event carries the current query')
  assert.equal(bar.tree, null, 'FindBar closes after close button')
  bar.unmount()
  void realListener
  ok('#1-2 FindBar manual close dispatches FIND_DISMISS_EVENT with the active query')
}

console.log(`\nALL V1.1.0 ISSUE #1 + SNIPPETS 2.0 CHECKS PASSED (${passed})`)
