// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Persisted feature toggle & alert configuration stores (with legacy migration).
 */
import { useEffect, useState } from '../react.js'
import {
  BOOKMARKS_KEY,
  DEFAULT_FEATURES,
  EXPORT_PREFS_KEY,
  FEATURES_KEY,
  FIND_PREFS_KEY,
  LAYOUT_PREFS_KEY,
  LEGACY_FEATURES_KEY,
  LEGACY_NOTIFY_KEY,
  NOTIFY_KEY,
  SNIPPETS_KEY,
  WATCHDOG_PREFS_KEY,
  readStorageJson,
  sanitizeFeatures,
  writeStorageJson,
} from '../constants.js'
import { turnEndStore } from './turn-end.js'

/* ---------------- pending-interaction alert ---------------- */

/**
 * The alert system exists because a one-shot sound is the wrong instrument
 * for this problem: the user is away from the keyboard precisely when a
 * prompt appears, so a single chime is heard by nobody. This repeats until
 * the prompt is answered.
 *
 * The signal is `useSessionStatus(...).pendingInteraction`, which is a
 * PERSISTENT state projected by `uiSession` from the domains that publish
 * pending interactions (`ui-approval` for approval prompts,
 * `ui-user-questions` for question cards). It stays truthy for as long as
 * the prompt is on screen, which is exactly the lifetime we need — no
 * guessing from transient events.
 */
export const BUILTIN_SOUNDS = [
  { id: 'chime', label: '清脆双音（默认）' },
  { id: 'pulse', label: '短促脉冲' },
  { id: 'bell', label: '柔和铃音' },
  { id: 'file', label: '自定义音效…' },
]

export const DEFAULT_NOTIFY = {
  enabled: true,
  intervalSec: 15,
  volume: 0.6,
  sound: 'chime',
  fileName: '',
  maxSeconds: 600,
}

export function sanitizeNotify(raw) {
  const out = { ...DEFAULT_NOTIFY }
  if (typeof raw !== 'object' || raw === null) return out
  if (typeof raw.enabled === 'boolean') out.enabled = raw.enabled
  if (Number.isFinite(raw.intervalSec)) {
    out.intervalSec = Math.min(600, Math.max(3, Math.round(raw.intervalSec)))
  }
  if (Number.isFinite(raw.volume)) out.volume = Math.min(1, Math.max(0, raw.volume))
  if (typeof raw.sound === 'string' && BUILTIN_SOUNDS.some(entry => entry.id === raw.sound)) {
    out.sound = raw.sound
  }
  if (typeof raw.fileName === 'string') out.fileName = raw.fileName
  if (Number.isFinite(raw.maxSeconds)) {
    out.maxSeconds = Math.min(7200, Math.max(0, Math.round(raw.maxSeconds)))
  }
  return out
}

/**
 * Shared PowerToys-style feature toggles + alert config stores.
 *
 * Zero-loss migration: on first load, if `dsh-powertoys:features` or
 * `dsh-powertoys:notify` is absent, values are migrated from the legacy
 * `dsh-workbench:features` / `dsh-workbench:notify` keys and persisted
 * under the new keys. If `features.alert` is absent while `notify.enabled`
 * is present, `features.alert` inherits `notify.enabled`. At runtime,
 * toggling `alert` and `notify.enabled` stay strictly in sync.
 */
function createConfigStores() {
  const newFeaturesRaw = readStorageJson(FEATURES_KEY)
  const legacyFeaturesRaw = newFeaturesRaw === null ? readStorageJson(LEGACY_FEATURES_KEY) : null
  const newNotifyRaw = readStorageJson(NOTIFY_KEY)
  const legacyNotifyRaw = newNotifyRaw === null ? readStorageJson(LEGACY_NOTIFY_KEY) : null

  const rawFeatures = newFeaturesRaw ?? legacyFeaturesRaw
  const rawNotify = newNotifyRaw ?? legacyNotifyRaw

  const hasExplicitFeatureAlert = rawFeatures !== null
    && typeof rawFeatures === 'object'
    && !Array.isArray(rawFeatures)
    && typeof rawFeatures.alert === 'boolean'
  const hasExplicitNotifyEnabled = rawNotify !== null
    && typeof rawNotify === 'object'
    && !Array.isArray(rawNotify)
    && typeof rawNotify.enabled === 'boolean'

  const initialFeatures = sanitizeFeatures(rawFeatures)
  const initialNotify = sanitizeNotify(rawNotify)
  if (!hasExplicitFeatureAlert && hasExplicitNotifyEnabled) {
    initialFeatures.alert = initialNotify.enabled
  } else if (hasExplicitFeatureAlert) {
    initialNotify.enabled = initialFeatures.alert
  }

  const migratedFeatures = newFeaturesRaw === null && legacyFeaturesRaw !== null
  const migratedNotify = newNotifyRaw === null && legacyNotifyRaw !== null
  if (migratedFeatures || (newFeaturesRaw === null && migratedNotify)) {
    writeStorageJson(FEATURES_KEY, initialFeatures)
  }
  if (migratedNotify || (newNotifyRaw === null && migratedFeatures)) {
    writeStorageJson(NOTIFY_KEY, initialNotify)
  }

  let featureSnapshot = { status: 'ready', value: initialFeatures }
  let notifySnapshot = { status: 'ready', value: initialNotify }
  const featureListeners = new Set()
  const notifyListeners = new Set()

  const emitFeatures = () => {
    for (const listener of [...featureListeners]) listener()
  }
  const emitNotify = () => {
    for (const listener of [...notifyListeners]) listener()
  }

  const commitFeatures = (next, syncNotify) => {
    featureSnapshot = { status: 'ready', value: next }
    writeStorageJson(FEATURES_KEY, next)
    if (next.turnEnd === false) {
      // Disarm any un-fired one-shot intents when the module is switched off,
      // while leaving an already-scheduled OS shutdown intact for cancellation.
      turnEndStore.disarm('all')
    }
    emitFeatures()
    if (syncNotify && notifySnapshot.value.enabled !== next.alert) {
      commitNotify(sanitizeNotify({ ...notifySnapshot.value, enabled: next.alert }), false)
    }
  }

  const commitNotify = (next, syncFeatures) => {
    notifySnapshot = { status: 'ready', value: next }
    writeStorageJson(NOTIFY_KEY, next)
    emitNotify()
    if (syncFeatures && featureSnapshot.value.alert !== next.enabled) {
      commitFeatures(sanitizeFeatures({ ...featureSnapshot.value, alert: next.enabled }), false)
    }
  }

  const featureStore = {
    getSnapshot: () => featureSnapshot,
    subscribe(listener) {
      featureListeners.add(listener)
      return () => featureListeners.delete(listener)
    },
    set(patch, options) {
      const next = sanitizeFeatures({ ...featureSnapshot.value, ...patch })
      commitFeatures(next, options?.syncNotify !== false)
    },
    setEnabled(id, enabled) {
      featureStore.set({ [id]: Boolean(enabled) })
    },
    reset(options) {
      commitFeatures({ ...DEFAULT_FEATURES }, options?.syncNotify !== false)
    },
  }

  const notifyStore = {
    getSnapshot: () => notifySnapshot,
    subscribe(listener) {
      notifyListeners.add(listener)
      return () => notifyListeners.delete(listener)
    },
    set(patch, options) {
      const next = sanitizeNotify({ ...notifySnapshot.value, ...patch })
      commitNotify(next, options?.syncFeatures !== false)
    },
    reset(options) {
      commitNotify({ ...DEFAULT_NOTIFY }, options?.syncFeatures !== false)
    },
  }

  return { featureStore, notifyStore }
}

export const DEFAULT_EXPORT_PREFS = {
  includeThinking: false,
  includeTools: false,
  includeStats: true,
}

export function sanitizeExportPrefs(raw) {
  const out = { ...DEFAULT_EXPORT_PREFS }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  if (typeof raw.includeThinking === 'boolean') out.includeThinking = raw.includeThinking
  if (typeof raw.includeTools === 'boolean') out.includeTools = raw.includeTools
  if (typeof raw.includeStats === 'boolean') out.includeStats = raw.includeStats
  return out
}

export const DEFAULT_FIND_PREFS = {
  outlineEnabled: true,
}

export function sanitizeFindPrefs(raw) {
  const out = { ...DEFAULT_FIND_PREFS }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  if (typeof raw.outlineEnabled === 'boolean') out.outlineEnabled = raw.outlineEnabled
  return out
}

export const WATCHDOG_SENSITIVITY_OPTIONS = [
  { id: 'conservative', label: '保守（极少打扰，适合重度长推理）' },
  { id: 'standard', label: '标准（推荐，中英双语均衡）' },
  { id: 'sensitive', label: '敏感（更早介入，适合快模型/省额度）' },
]

export const DEFAULT_WATCHDOG_PREFS = {
  sensitivity: 'standard',
  budgetTokens: 10000,
  ringOnCritical: true,
  ringOnWarning: false,
  desktopNotify: true,
  detectTextLoop: true,
  detectToolLoop: true,
  detectTurnChurn: true,
}

export function sanitizeWatchdogPrefs(raw) {
  const out = { ...DEFAULT_WATCHDOG_PREFS }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  if (raw.sensitivity === 'conservative' || raw.sensitivity === 'standard' || raw.sensitivity === 'sensitive') {
    out.sensitivity = raw.sensitivity
  }
  if (Number.isFinite(raw.budgetTokens)) {
    const n = Math.round(raw.budgetTokens)
    out.budgetTokens = n <= 0 ? 0 : Math.min(60000, Math.max(3000, n))
  }
  if (typeof raw.ringOnCritical === 'boolean') out.ringOnCritical = raw.ringOnCritical
  if (typeof raw.ringOnWarning === 'boolean') out.ringOnWarning = raw.ringOnWarning
  if (typeof raw.desktopNotify === 'boolean') out.desktopNotify = raw.desktopNotify
  if (typeof raw.detectTextLoop === 'boolean') out.detectTextLoop = raw.detectTextLoop
  if (typeof raw.detectToolLoop === 'boolean') out.detectToolLoop = raw.detectToolLoop
  if (typeof raw.detectTurnChurn === 'boolean') out.detectTurnChurn = raw.detectTurnChurn
  return out
}

export const DEFAULT_LAYOUT_PREFS = {
  hubMode: false,
}

export function sanitizeLayoutPrefs(raw) {
  const out = { ...DEFAULT_LAYOUT_PREFS }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  if (typeof raw.hubMode === 'boolean') out.hubMode = raw.hubMode
  return out
}

export const DEFAULT_SNIPPETS = [
  {
    id: 'builtin-conclusion',
    title: '结论先行 + 给证据',
    group: '通用',
    content: '先给明确结论与关键改动清单，再附验证证据（命令输出/文件路径/行号），不做过程寒暄。{{cursor}}',
  },
  {
    id: 'builtin-review',
    title: '严苛代码审查',
    group: '研发',
    content: '请以资深工程师视角审查当前改动，重点排查边界条件、竞态、性能退化与安全隐患，按严重度列出可落地修复建议：\n{{cursor}}',
  },
  {
    id: 'builtin-rootcause',
    title: '先定位根因再动手',
    group: '排错',
    content: '先不要猜着改代码：请先读取相关日志与调用链，给出可复现的根因证据，确认后再提出最小修复方案。\n{{cursor}}',
  },
  {
    id: 'builtin-tests',
    title: '补齐边界单测',
    group: '研发',
    content: '请为本次改动补齐正常路径、空值/越界与异常恢复的自动化单元测试，并运行全量测试确认全部通过。{{cursor}}',
  },
]

export function sanitizeSnippetItem(raw, fallbackIndex = 0) {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 48) : ''
  const content = typeof raw.content === 'string' ? raw.content.slice(0, 4000) : ''
  if (!title || !content.trim()) return null
  const group = typeof raw.group === 'string' && raw.group.trim()
    ? raw.group.trim().slice(0, 20)
    : '常用'
  const id = typeof raw.id === 'string' && raw.id.trim()
    ? raw.id.trim().slice(0, 64)
    : `snip-${Date.now()}-${fallbackIndex}`
  return { id, title, group, content }
}

export function sanitizeSnippets(raw) {
  if (!Array.isArray(raw)) return DEFAULT_SNIPPETS.map(item => ({ ...item }))
  const out = []
  const seen = new Set()
  for (let i = 0; i < raw.length && out.length < 40; i += 1) {
    const clean = sanitizeSnippetItem(raw[i], i)
    if (clean === null || seen.has(clean.id)) continue
    seen.add(clean.id)
    out.push(clean)
  }
  return out
}

export function sanitizeBookmarks(raw) {
  if (!Array.isArray(raw)) return []
  const out = []
  const seen = new Set()
  for (let i = 0; i < raw.length && out.length < 120; i += 1) {
    const key = typeof raw[i] === 'string' ? raw[i].trim().slice(0, 160) : ''
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(key)
  }
  return out
}

function createSimplePersistedStore(key, defaults, sanitize) {
  let snapshot = { value: sanitize(readStorageJson(key)) }
  const listeners = new Set()
  const commit = next => {
    snapshot = { value: next }
    writeStorageJson(key, next)
    for (const listener of listeners) listener()
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set(patch) {
      commit(sanitize({ ...snapshot.value, ...patch }))
    },
    reset() {
      commit({ ...defaults })
    },
  }
}

export const { featureStore, notifyStore } = createConfigStores()
export const exportPrefsStore = createSimplePersistedStore(
  EXPORT_PREFS_KEY,
  DEFAULT_EXPORT_PREFS,
  sanitizeExportPrefs,
)
export const findPrefsStore = createSimplePersistedStore(
  FIND_PREFS_KEY,
  DEFAULT_FIND_PREFS,
  sanitizeFindPrefs,
)
export const watchdogPrefsStore = createSimplePersistedStore(
  WATCHDOG_PREFS_KEY,
  DEFAULT_WATCHDOG_PREFS,
  sanitizeWatchdogPrefs,
)
export const layoutPrefsStore = createSimplePersistedStore(
  LAYOUT_PREFS_KEY,
  DEFAULT_LAYOUT_PREFS,
  sanitizeLayoutPrefs,
)

function createArrayPersistedStore(key, defaultFactory, sanitize) {
  const initialRaw = readStorageJson(key)
  let snapshot = { value: initialRaw === null ? defaultFactory() : sanitize(initialRaw) }
  const listeners = new Set()
  const commit = next => {
    const clean = sanitize(next)
    snapshot = { value: clean }
    writeStorageJson(key, clean)
    for (const listener of listeners) listener()
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    replace(next) {
      commit(next)
    },
    reset() {
      commit(defaultFactory())
    },
  }
}

const rawSnippetsStore = createArrayPersistedStore(
  SNIPPETS_KEY,
  () => DEFAULT_SNIPPETS.map(item => ({ ...item })),
  sanitizeSnippets,
)

export const snippetsStore = {
  getSnapshot: () => rawSnippetsStore.getSnapshot(),
  subscribe: listener => rawSnippetsStore.subscribe(listener),
  add(draft) {
    const current = rawSnippetsStore.getSnapshot().value
    const clean = sanitizeSnippetItem({
      id: `snip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      ...draft,
    }, current.length)
    if (clean === null) return null
    rawSnippetsStore.replace([clean, ...current])
    return clean
  },
  update(id, patch) {
    const current = rawSnippetsStore.getSnapshot().value
    const next = current.map(item => {
      if (item.id !== id) return item
      return sanitizeSnippetItem({ ...item, ...patch, id }, 0) ?? item
    })
    rawSnippetsStore.replace(next)
  },
  remove(id) {
    const current = rawSnippetsStore.getSnapshot().value
    rawSnippetsStore.replace(current.filter(item => item.id !== id))
  },
  reset() {
    rawSnippetsStore.reset()
  },
}

const rawBookmarksStore = createArrayPersistedStore(
  BOOKMARKS_KEY,
  () => [],
  sanitizeBookmarks,
)

export const bookmarksStore = {
  getSnapshot: () => rawBookmarksStore.getSnapshot(),
  subscribe: listener => rawBookmarksStore.subscribe(listener),
  has(key) {
    return rawBookmarksStore.getSnapshot().value.includes(key)
  },
  toggle(key) {
    const clean = typeof key === 'string' ? key.trim().slice(0, 160) : ''
    if (!clean) return false
    const current = rawBookmarksStore.getSnapshot().value
    if (current.includes(clean)) {
      rawBookmarksStore.replace(current.filter(item => item !== clean))
      return false
    }
    rawBookmarksStore.replace([clean, ...current])
    return true
  },
  clear() {
    rawBookmarksStore.replace([])
  },
  reset() {
    rawBookmarksStore.reset()
  },
}

export function isFeatureEnabled(id) {
  return featureStore.getSnapshot().value[id] !== false
}

export function useFeatures() {
  const [snapshot, setSnapshot] = useState(() => featureStore.getSnapshot())
  useEffect(() => featureStore.subscribe(() => setSnapshot(featureStore.getSnapshot())), [])
  return snapshot.value
}

export function useFeatureEnabled(id) {
  const features = useFeatures()
  return features[id] !== false
}

/** Subscribe a component to the shared alert store. */
export function useNotifyConfig() {
  const [snapshot, setSnapshot] = useState(() => notifyStore.getSnapshot())
  useEffect(() => notifyStore.subscribe(() => setSnapshot(notifyStore.getSnapshot())), [])
  return snapshot.value
}

/** Subscribe a component to the Markdown export checkbox preferences. */
export function useExportPrefs() {
  const [snapshot, setSnapshot] = useState(() => exportPrefsStore.getSnapshot())
  useEffect(() => exportPrefsStore.subscribe(() => setSnapshot(exportPrefsStore.getSnapshot())), [])
  return snapshot.value
}

/** Subscribe a component to Find sub-options (e.g. outline navigation toggle). */
export function useFindPrefs() {
  const [snapshot, setSnapshot] = useState(() => findPrefsStore.getSnapshot())
  useEffect(() => findPrefsStore.subscribe(() => setSnapshot(findPrefsStore.getSnapshot())), [])
  return snapshot.value
}

/** Subscribe a component to Watchdog detector preferences. */
export function useWatchdogPrefs() {
  const [snapshot, setSnapshot] = useState(() => watchdogPrefsStore.getSnapshot())
  useEffect(() => watchdogPrefsStore.subscribe(() => setSnapshot(watchdogPrefsStore.getSnapshot())), [])
  return snapshot.value
}

/** Subscribe a component to layout preferences (`hubMode`). */
export function useLayoutPrefs() {
  const [snapshot, setSnapshot] = useState(() => layoutPrefsStore.getSnapshot())
  useEffect(() => layoutPrefsStore.subscribe(() => setSnapshot(layoutPrefsStore.getSnapshot())), [])
  return snapshot.value
}

/** True when unified paper-box Hub Mode is active (packs all header & composer controls). */
export function useHubMode() {
  return useLayoutPrefs().hubMode === true
}

/** Subscribe a component to the local prompt snippets list. */
export function useSnippets() {
  const [snapshot, setSnapshot] = useState(() => snippetsStore.getSnapshot())
  useEffect(() => snippetsStore.subscribe(() => setSnapshot(snippetsStore.getSnapshot())), [])
  return snapshot.value
}

/** Subscribe a component to saved outline bookmark keys. */
export function useBookmarks() {
  const [snapshot, setSnapshot] = useState(() => bookmarksStore.getSnapshot())
  useEffect(() => bookmarksStore.subscribe(() => setSnapshot(bookmarksStore.getSnapshot())), [])
  return snapshot.value
}

export function resetAllConfig() {
  featureStore.reset({ syncNotify: false })
  notifyStore.reset({ syncFeatures: false })
  exportPrefsStore.reset()
  findPrefsStore.reset()
  watchdogPrefsStore.reset()
  layoutPrefsStore.reset()
  snippetsStore.reset()
  bookmarksStore.reset()
  // One-shot intents are not persisted, but "恢复默认" must also drop an
  // armed switch: leaving the machine set to power off after a reset would
  // be the worst possible surprise.
  turnEndStore.reset()
}
