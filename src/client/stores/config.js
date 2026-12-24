// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Persisted feature toggle & alert configuration stores (with legacy migration).
 */
import { useEffect, useState } from '../react.js'
import {
  BOOKMARKS_KEY,
  CONFIG_SCHEMA_VERSION,
  DEFAULT_FEATURES,
  EXPORT_PREFS_KEY,
  FEATURES_KEY,
  FIND_PREFS_KEY,
  HUB_FRECENCY_KEY,
  LAYOUT_PREFS_KEY,
  LEGACY_FEATURES_KEY,
  LEGACY_NOTIFY_KEY,
  NOTIFY_KEY,
  REMINDERS_PREFS_KEY,
  REMOTE_NOTIFY_PREFS_KEY,
  SNIPPET_GROUP_ORDER_KEY,
  SNIPPETS_KEY,
  WATCHDOG_PREFS_KEY,
  readStorageJson,
  sanitizeFeatures,
  writeStorageJson,
} from '../constants.js'
import { turnEndStore } from './turn-end.js'
import { broadcastConfigChange, subscribeConfigSync } from '../utils/tab-sync.js'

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
  semanticEarcons: true,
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
  if (typeof raw.semanticEarcons === 'boolean') out.semanticEarcons = raw.semanticEarcons
  return out
}

/**
 * Whether the user has *explicitly* persisted a `semanticEarcons` choice
 * (`true` when they switched the semantic matrix on, `false` when off, `null`
 * for a fresh install). The repeating approval alarm keeps its classic
 * user-picked chime until the user opts in.
 */
export function readExplicitSemanticEarcons() {
  for (const key of [NOTIFY_KEY, LEGACY_NOTIFY_KEY]) {
    const raw = readStorageJson(key)
    if (raw !== null && typeof raw === 'object' && !Array.isArray(raw) && typeof raw.semanticEarcons === 'boolean') {
      return raw.semanticEarcons
    }
  }
  return null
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
    broadcastConfigChange(FEATURES_KEY)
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
    broadcastConfigChange(NOTIFY_KEY)
    emitNotify()
    if (syncFeatures && featureSnapshot.value.alert !== next.enabled) {
      commitFeatures(sanitizeFeatures({ ...featureSnapshot.value, alert: next.enabled }), false)
    }
  }

  subscribeConfigSync(FEATURES_KEY, () => {
    const raw = readStorageJson(FEATURES_KEY)
    if (raw === null) return
    const next = sanitizeFeatures(raw)
    featureSnapshot = { status: 'ready', value: next }
    if (next.turnEnd === false) turnEndStore.disarm('all')
    emitFeatures()
  })

  subscribeConfigSync(NOTIFY_KEY, () => {
    const raw = readStorageJson(NOTIFY_KEY)
    if (raw === null) return
    notifySnapshot = { status: 'ready', value: sanitizeNotify(raw) }
    emitNotify()
  })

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
      // Factory reset persists defaults but records the semantic-earcon matrix
      // as *unchosen* (field omitted), so the repeating approval alarm keeps
      // the classic two-note chime until the user explicitly opts in.
      const snapshotValue = { ...DEFAULT_NOTIFY }
      const persisted = { ...DEFAULT_NOTIFY }
      delete persisted.semanticEarcons
      notifySnapshot = { status: 'ready', value: snapshotValue }
      writeStorageJson(NOTIFY_KEY, persisted)
      broadcastConfigChange(NOTIFY_KEY)
      emitNotify()
      if (options?.syncFeatures !== false && featureSnapshot.value.alert !== snapshotValue.enabled) {
        commitFeatures(sanitizeFeatures({ ...featureSnapshot.value, alert: snapshotValue.enabled }), false)
      }
    },
  }

  return { featureStore, notifyStore }
}

export const EXPORT_FORMAT_OPTIONS = [
  { id: 'md', label: 'Markdown (.md)' },
  { id: 'html', label: '排版网页 (.html)' },
  { id: 'json', label: '结构化 (.json)' },
]

export const DEFAULT_EXPORT_PREFS = {
  includeThinking: false,
  includeTools: false,
  includeStats: true,
  format: 'md',
  rangeMode: 'all',
  lastTurns: 5,
  fromTurn: 1,
  toTurn: 10,
  richCopyEnabled: true,
  tableCsvEnabled: true,
  obsidianDir: '',
}

export function sanitizeExportPrefs(raw) {
  const out = { ...DEFAULT_EXPORT_PREFS }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  if (typeof raw.includeThinking === 'boolean') out.includeThinking = raw.includeThinking
  if (typeof raw.includeTools === 'boolean') out.includeTools = raw.includeTools
  if (typeof raw.includeStats === 'boolean') out.includeStats = raw.includeStats
  if (raw.format === 'md' || raw.format === 'html' || raw.format === 'json') out.format = raw.format
  if (raw.rangeMode === 'all' || raw.rangeMode === 'last' || raw.rangeMode === 'custom') out.rangeMode = raw.rangeMode
  if (Number.isFinite(raw.lastTurns)) out.lastTurns = Math.min(200, Math.max(1, Math.round(raw.lastTurns)))
  if (Number.isFinite(raw.fromTurn)) out.fromTurn = Math.min(999, Math.max(1, Math.round(raw.fromTurn)))
  if (Number.isFinite(raw.toTurn)) out.toTurn = Math.min(999, Math.max(1, Math.round(raw.toTurn)))
  if (typeof raw.richCopyEnabled === 'boolean') out.richCopyEnabled = raw.richCopyEnabled
  if (typeof raw.tableCsvEnabled === 'boolean') out.tableCsvEnabled = raw.tableCsvEnabled
  if (typeof raw.obsidianDir === 'string') {
    // Local absolute path: only a light string clean (never redacted, it is a
    // local-only path that is useless if stripped on config restore).
    out.obsidianDir = raw.obsidianDir.replace(/[\0\r\n]+/g, '').trim().slice(0, 512)
  }
  return out
}

export const DEFAULT_FIND_PREFS = {
  outlineEnabled: true,
  workspaceSync: true,
}

export function sanitizeFindPrefs(raw) {
  const out = { ...DEFAULT_FIND_PREFS }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  if (typeof raw.outlineEnabled === 'boolean') out.outlineEnabled = raw.outlineEnabled
  if (typeof raw.workspaceSync === 'boolean') out.workspaceSync = raw.workspaceSync
  return out
}

export const BADGE_COLOR_PRESETS = [
  { id: '#22c55e', label: '翡翠绿' },
  { id: '#ef4444', label: '珊瑚红' },
  { id: '#f59e0b', label: '琥珀橙' },
  { id: '#3b82f6', label: '天青蓝' },
  { id: '#ec4899', label: '澄闪粉' },
]

export const BADGE_SIZE_OPTIONS = [
  { id: 'sm', label: '小' },
  { id: 'md', label: '中（默认）' },
  { id: 'lg', label: '大' },
]

export const DEFAULT_REMINDERS_PREFS = {
  systemNotifyEnabled: false,
  systemNotifyOnlyHidden: true,
  badgeEnabled: true,
  badgeColor: '#22c55e',
  badgeSize: 'md',
  badgeAutoClearOnFocus: true,
  taskbarProgressEnabled: true,
  taskbarFlashOnApproval: true,
}

const BADGE_HEX_RE = /^#[0-9a-fA-F]{6}$/

export function sanitizeRemindersPrefs(raw) {
  const out = { ...DEFAULT_REMINDERS_PREFS }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  if (typeof raw.systemNotifyEnabled === 'boolean') out.systemNotifyEnabled = raw.systemNotifyEnabled
  if (typeof raw.systemNotifyOnlyHidden === 'boolean') out.systemNotifyOnlyHidden = raw.systemNotifyOnlyHidden
  if (typeof raw.badgeEnabled === 'boolean') out.badgeEnabled = raw.badgeEnabled
  if (typeof raw.badgeColor === 'string' && BADGE_HEX_RE.test(raw.badgeColor.trim())) {
    out.badgeColor = raw.badgeColor.trim().toLowerCase()
  }
  if (raw.badgeSize === 'sm' || raw.badgeSize === 'md' || raw.badgeSize === 'lg') {
    out.badgeSize = raw.badgeSize
  }
  if (typeof raw.badgeAutoClearOnFocus === 'boolean') out.badgeAutoClearOnFocus = raw.badgeAutoClearOnFocus
  if (typeof raw.taskbarProgressEnabled === 'boolean') out.taskbarProgressEnabled = raw.taskbarProgressEnabled
  if (typeof raw.taskbarFlashOnApproval === 'boolean') out.taskbarFlashOnApproval = raw.taskbarFlashOnApproval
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
  contextRotEnabled: true,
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
  if (typeof raw.contextRotEnabled === 'boolean') out.contextRotEnabled = raw.contextRotEnabled
  return out
}

export const DEFAULT_LAYOUT_PREFS = {
  hubMode: false,
  frecencyEnabled: true,
  draftVaultEnabled: true,
  tokenEstimateEnabled: true,
  keepAwakeWhileRunning: false,
  keepAwakeDisplay: false,
}

export function sanitizeLayoutPrefs(raw) {
  const out = { ...DEFAULT_LAYOUT_PREFS }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  if (typeof raw.hubMode === 'boolean') out.hubMode = raw.hubMode
  if (typeof raw.frecencyEnabled === 'boolean') out.frecencyEnabled = raw.frecencyEnabled
  if (typeof raw.draftVaultEnabled === 'boolean') out.draftVaultEnabled = raw.draftVaultEnabled
  if (typeof raw.tokenEstimateEnabled === 'boolean') out.tokenEstimateEnabled = raw.tokenEstimateEnabled
  if (typeof raw.keepAwakeWhileRunning === 'boolean') out.keepAwakeWhileRunning = raw.keepAwakeWhileRunning
  if (typeof raw.keepAwakeDisplay === 'boolean') out.keepAwakeDisplay = raw.keepAwakeDisplay
  return out
}

export function sanitizeHubFrecency(raw) {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  const entries = []
  for (const [id, item] of Object.entries(raw)) {
    if (!id || typeof item !== 'object' || item === null) continue
    const count = Number(item.count)
    const lastUsedAt = Number(item.lastUsedAt)
    if (!Number.isFinite(count) || count <= 0 || !Number.isFinite(lastUsedAt) || lastUsedAt <= 0) continue
    entries.push([id.slice(0, 80), { count: Math.min(9999, Math.round(count)), lastUsedAt: Math.round(lastUsedAt) }])
  }
  entries.sort((a, b) => b[1].lastUsedAt - a[1].lastUsedAt)
  return Object.fromEntries(entries.slice(0, 64))
}

export const hubFrecencyStore = createSimplePersistedStore(
  HUB_FRECENCY_KEY,
  {},
  sanitizeHubFrecency,
)

export function recordHubCommandUsage(commandId, now = Date.now()) {
  const id = String(commandId || '').trim()
  if (!id) return
  const cur = hubFrecencyStore.getSnapshot().value
  const prev = cur[id]
  hubFrecencyStore.set({
    [id]: {
      count: (prev?.count ?? 0) + 1,
      lastUsedAt: Math.round(now),
    },
  })
}

export function clearHubFrecency() {
  hubFrecencyStore.reset()
}

export function useHubFrecency() {
  const [value, setValue] = useState(() => hubFrecencyStore.getSnapshot().value)
  useEffect(() => {
    setValue(hubFrecencyStore.getSnapshot().value)
    return hubFrecencyStore.subscribe(() => setValue(hubFrecencyStore.getSnapshot().value))
  }, [])
  return value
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
    broadcastConfigChange(key)
    for (const listener of listeners) listener()
  }
  subscribeConfigSync(key, () => {
    snapshot = { value: sanitize(readStorageJson(key)) }
    for (const listener of [...listeners]) listener()
  })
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
export const REMOTE_NOTIFY_PROVIDERS = [
  { id: 'bark', label: 'Bark (iOS)' },
  { id: 'feishu', label: '飞书机器人' },
  { id: 'dingtalk', label: '钉钉机器人' },
  { id: 'wecom', label: '企业微信' },
  { id: 'telegram', label: 'Telegram Bot' },
  { id: 'ntfy', label: 'ntfy' },
  { id: 'webhook', label: '通用 Webhook' },
]

export const DEFAULT_REMOTE_NOTIFY_PREFS = {
  provider: 'bark',
  url: '',
  key: '',
  secret: '',
  botToken: '',
  chatId: '',
  topic: '',
  token: '',
  group: 'DSH PowerToys',
  sound: '',
  onlyWhenHidden: true,
  notifyOnComplete: true,
  notifyOnApproval: true,
  notifyOnWatchdog: true,
  minDurationSec: 20,
  cooldownSec: 15,
  privacyMode: 'title-only',
}

export function sanitizeRemoteNotifyPrefs(raw) {
  const out = { ...DEFAULT_REMOTE_NOTIFY_PREFS }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return out
  const validProviders = new Set(REMOTE_NOTIFY_PROVIDERS.map(p => p.id))
  if (typeof raw.provider === 'string' && validProviders.has(raw.provider)) out.provider = raw.provider
  for (const field of ['url', 'key', 'secret', 'botToken', 'chatId', 'topic', 'token', 'group', 'sound']) {
    if (typeof raw[field] === 'string') out[field] = raw[field].trim().slice(0, 512)
  }
  for (const flag of ['onlyWhenHidden', 'notifyOnComplete', 'notifyOnApproval', 'notifyOnWatchdog']) {
    if (typeof raw[flag] === 'boolean') out[flag] = raw[flag]
  }
  if (Number.isFinite(raw.minDurationSec)) {
    out.minDurationSec = Math.max(0, Math.min(600, Math.round(raw.minDurationSec)))
  }
  if (Number.isFinite(raw.cooldownSec)) {
    out.cooldownSec = Math.max(0, Math.min(300, Math.round(raw.cooldownSec)))
  }
  if (raw.privacyMode === 'title-only' || raw.privacyMode === 'with-summary') {
    out.privacyMode = raw.privacyMode
  }
  return out
}

export function redactRemoteNotifySecrets(prefs) {
  const clean = sanitizeRemoteNotifyPrefs(prefs)
  return {
    ...clean,
    url: '',
    key: '',
    secret: '',
    botToken: '',
    chatId: '',
    token: '',
  }
}

export const remindersPrefsStore = createSimplePersistedStore(
  REMINDERS_PREFS_KEY,
  DEFAULT_REMINDERS_PREFS,
  sanitizeRemindersPrefs,
)
export const remoteNotifyStore = createSimplePersistedStore(
  REMOTE_NOTIFY_PREFS_KEY,
  DEFAULT_REMOTE_NOTIFY_PREFS,
  sanitizeRemoteNotifyPrefs,
)

function createArrayPersistedStore(key, defaultFactory, sanitize) {
  const initialRaw = readStorageJson(key)
  let snapshot = { value: initialRaw === null ? defaultFactory() : sanitize(initialRaw) }
  const listeners = new Set()
  const commit = next => {
    const clean = sanitize(next)
    snapshot = { value: clean }
    writeStorageJson(key, clean)
    broadcastConfigChange(key)
    for (const listener of listeners) listener()
  }
  subscribeConfigSync(key, () => {
    const raw = readStorageJson(key)
    snapshot = { value: raw === null ? defaultFactory() : sanitize(raw) }
    for (const listener of [...listeners]) listener()
  })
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

export function sanitizeSnippetGroupOrder(raw) {
  if (!Array.isArray(raw)) return []
  const out = []
  const seen = new Set()
  for (let i = 0; i < raw.length && out.length < 80; i += 1) {
    const name = typeof raw[i] === 'string' ? raw[i].trim().slice(0, 20) : ''
    if (!name || name === '全部' || seen.has(name)) continue
    seen.add(name)
    out.push(name)
  }
  return out
}

/**
 * Order snippet groups deterministically:
 *   1. '全部' always first;
 *   2. groups listed in `groupOrder` follow in that saved order (ignoring stale names);
 *   3. unseen groups follow in first-appearance order from the snippets list.
 */
export function sortSnippetGroups(snippets, groupOrder) {
  const list = Array.isArray(snippets) ? snippets : []
  const order = sanitizeSnippetGroupOrder(groupOrder)
  const seen = new Set()
  const appearance = []
  for (const item of list) {
    const group = typeof item?.group === 'string' && item.group.trim() ? item.group.trim() : '常用'
    if (seen.has(group)) continue
    seen.add(group)
    appearance.push(group)
  }
  const orderSet = new Set(order)
  const sorted = []
  for (const name of order) {
    if (seen.has(name)) sorted.push(name)
  }
  for (const name of appearance) {
    if (!orderSet.has(name)) sorted.push(name)
  }
  return ['全部', ...sorted]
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
    rawSnippetsStore.replace([...current, clean])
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
  /**
   * Move one snippet up (delta < 0) or down (delta > 0).
   * With `opts.group` (anything other than '全部'), swaps with the adjacent
   * sibling in the same group while keeping every other item in place;
   * otherwise moves within the full list.
   */
  move(id, delta, opts = {}) {
    const current = rawSnippetsStore.getSnapshot().value
    const step = Math.trunc(Number(delta))
    if (!id || !Number.isFinite(step) || step === 0) return false
    const index = current.findIndex(item => item.id === id)
    if (index === -1) return false
    const groupFilter = opts && typeof opts.group === 'string' && opts.group !== '全部' ? opts.group : null
    if (groupFilter !== null) {
      const sameGroupIdx = []
      current.forEach((item, idx) => {
        if ((item.group || '常用') === groupFilter) sameGroupIdx.push(idx)
      })
      const posInGroup = sameGroupIdx.indexOf(index)
      if (posInGroup === -1) return false
      const targetPos = posInGroup + step
      if (targetPos < 0 || targetPos >= sameGroupIdx.length) return false
      const swapIdx = sameGroupIdx[targetPos]
      const next = current.slice()
      const tmp = next[index]
      next[index] = next[swapIdx]
      next[swapIdx] = tmp
      rawSnippetsStore.replace(next)
      return true
    }
    const target = index + step
    if (target < 0 || target >= current.length) return false
    const next = current.slice()
    const tmp = next[index]
    next[index] = next[target]
    next[target] = tmp
    rawSnippetsStore.replace(next)
    return true
  },
  /** Reorder by explicit id list; unknown/duplicate ids are ignored and unlisted items keep relative order. */
  reorder(orderedIds) {
    if (!Array.isArray(orderedIds)) return false
    const current = rawSnippetsStore.getSnapshot().value
    const byId = new Map(current.map(item => [item.id, item]))
    const out = []
    const used = new Set()
    for (const rawId of orderedIds) {
      const id = typeof rawId === 'string' ? rawId : ''
      if (!id || used.has(id) || !byId.has(id)) continue
      used.add(id)
      out.push(byId.get(id))
    }
    for (const item of current) {
      if (used.has(item.id)) continue
      used.add(item.id)
      out.push(item)
    }
    rawSnippetsStore.replace(out)
    return true
  },
  reset() {
    rawSnippetsStore.reset()
  },
}

function createSnippetGroupOrderStore() {
  const sanitize = sanitizeSnippetGroupOrder
  let snapshot = { value: sanitize(readStorageJson(SNIPPET_GROUP_ORDER_KEY)) }
  const listeners = new Set()
  const notify = () => {
    for (const listener of [...listeners]) listener()
  }
  const commit = next => {
    const clean = sanitize(next)
    snapshot = { value: clean }
    writeStorageJson(SNIPPET_GROUP_ORDER_KEY, clean)
    broadcastConfigChange(SNIPPET_GROUP_ORDER_KEY)
    notify()
  }
  subscribeConfigSync(SNIPPET_GROUP_ORDER_KEY, () => {
    snapshot = { value: sanitize(readStorageJson(SNIPPET_GROUP_ORDER_KEY)) }
    notify()
  })
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    setOrder(list) {
      commit(sanitize(list))
    },
    /**
     * Move `groupName` by `delta` steps inside the ordered list of real
     * categories derived from `allGroups` (which may include '全部', ignored
     * as a pinned filter) and the current saved order.
     */
    move(groupName, delta, allGroups = []) {
      const name = typeof groupName === 'string' ? groupName.trim() : ''
      const step = Math.trunc(Number(delta))
      if (!name || name === '全部' || !Number.isFinite(step) || step === 0) return false
      const base = sortSnippetGroups(
        (Array.isArray(allGroups) ? allGroups : [])
          .filter(g => typeof g === 'string' && g !== '全部')
          .map(g => ({ group: g })),
        snapshot.value,
      ).slice(1)
      const idx = base.indexOf(name)
      if (idx === -1) return false
      const target = idx + step
      if (target < 0 || target >= base.length) return false
      const next = base.slice()
      const tmp = next[idx]
      next[idx] = next[target]
      next[target] = tmp
      commit(next)
      return true
    },
    reset() {
      commit([])
    },
  }
}

export const snippetGroupOrderStore = createSnippetGroupOrderStore()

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

/** Subscribe a component to the persisted snippet group ordering. */
export function useSnippetGroupOrder() {
  const [snapshot, setSnapshot] = useState(() => snippetGroupOrderStore.getSnapshot())
  useEffect(() => snippetGroupOrderStore.subscribe(() => setSnapshot(snippetGroupOrderStore.getSnapshot())), [])
  return snapshot.value
}

/** Subscribe a component to saved outline bookmark keys. */
export function useBookmarks() {
  const [snapshot, setSnapshot] = useState(() => bookmarksStore.getSnapshot())
  useEffect(() => bookmarksStore.subscribe(() => setSnapshot(bookmarksStore.getSnapshot())), [])
  return snapshot.value
}

/** Subscribe a component to background notification & taskbar badge preferences. */
export function useRemindersPrefs() {
  const [snapshot, setSnapshot] = useState(() => remindersPrefsStore.getSnapshot())
  useEffect(() => remindersPrefsStore.subscribe(() => setSnapshot(remindersPrefsStore.getSnapshot())), [])
  return snapshot.value
}

/** Subscribe a component to multi-channel mobile remote push preferences. */
export function useRemoteNotifyPrefs() {
  const [snapshot, setSnapshot] = useState(() => remoteNotifyStore.getSnapshot())
  useEffect(() => remoteNotifyStore.subscribe(() => setSnapshot(remoteNotifyStore.getSnapshot())), [])
  return snapshot.value
}

/**
 * Built-in one-click configuration presets.
 */
export const CONFIG_PRESETS = [
  {
    id: 'standard',
    title: '标准全开',
    description: '平铺工具栏 + 全部核心模块开启 + 任务栏翡翠绿圆点。',
    apply() {
      featureStore.reset({ syncNotify: false })
      layoutPrefsStore.set({ hubMode: false })
      watchdogPrefsStore.set({ sensitivity: 'standard' })
      remindersPrefsStore.set({
        badgeEnabled: true,
        badgeColor: '#22c55e',
        badgeSize: 'md',
        systemNotifyEnabled: false,
      })
    },
  },
  {
    id: 'focus-hub',
    title: '极简纸盒专注',
    description: '开启「总控收纳」清空顶栏按钮，仅留输入框右侧一枚纸盒总控台。',
    apply() {
      featureStore.reset({ syncNotify: false })
      layoutPrefsStore.set({ hubMode: true })
      remindersPrefsStore.set({ badgeEnabled: true })
    },
  },
  {
    id: 'unattended',
    title: '无人值守守护',
    description: '看门狗切敏感模式 + 开启后台原生系统通知与大号珊瑚红任务栏圆点。',
    apply() {
      featureStore.reset({ syncNotify: false })
      watchdogPrefsStore.set({
        sensitivity: 'sensitive',
        ringOnCritical: true,
        ringOnWarning: true,
        desktopNotify: true,
      })
      remindersPrefsStore.set({
        systemNotifyEnabled: true,
        systemNotifyOnlyHidden: true,
        badgeEnabled: true,
        badgeColor: '#ef4444',
        badgeSize: 'lg',
      })
    },
  },
]

export function applyConfigPreset(presetId) {
  const preset = CONFIG_PRESETS.find(item => item.id === presetId)
  if (!preset) return false
  preset.apply()
  return true
}

/**
 * Export all persisted PowerToys preferences as a versioned JSON document.
 * By default (`includeSecrets: false`), remote push webhook URLs and secrets
 * are stripped so exported presets can be shared safely.
 */
export function exportAllConfig(now = Date.now(), options = {}) {
  const includeSecrets = options?.includeSecrets === true
  const remoteRaw = remoteNotifyStore.getSnapshot().value
  return {
    plugin: 'dsh-powertoys',
    schemaVersion: CONFIG_SCHEMA_VERSION,
    exportedAt: new Date(now).toISOString(),
    secretsRedacted: !includeSecrets,
    data: {
      features: { ...featureStore.getSnapshot().value },
      notify: { ...notifyStore.getSnapshot().value },
      exportPrefs: { ...exportPrefsStore.getSnapshot().value },
      findPrefs: { ...findPrefsStore.getSnapshot().value },
      watchdogPrefs: { ...watchdogPrefsStore.getSnapshot().value },
      layoutPrefs: { ...layoutPrefsStore.getSnapshot().value },
      remindersPrefs: { ...remindersPrefsStore.getSnapshot().value },
      remoteNotifyPrefs: includeSecrets ? { ...remoteRaw } : redactRemoteNotifySecrets(remoteRaw),
      snippets: snippetsStore.getSnapshot().value.map(item => ({ ...item })),
      snippetGroupOrder: [...snippetGroupOrderStore.getSnapshot().value],
      bookmarks: [...bookmarksStore.getSnapshot().value],
    },
  }
}

/**
 * Validate and import a versioned PowerToys configuration JSON payload.
 * Accepts either a parsed object or a JSON string.
 */
export function importAllConfig(rawInput) {
  let parsed = rawInput
  if (typeof rawInput === 'string') {
    try {
      parsed = JSON.parse(rawInput)
    } catch {
      return { ok: false, importedKeys: [], error: 'JSON 格式无效，无法解析配置文件' }
    }
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, importedKeys: [], error: '配置文件根节点必须是 JSON 对象' }
  }
  if (parsed.plugin !== undefined && parsed.plugin !== 'dsh-powertoys') {
    return { ok: false, importedKeys: [], error: `不支持的插件配置来源：${String(parsed.plugin)}` }
  }
  const version = parsed.schemaVersion === undefined ? 1 : Number(parsed.schemaVersion)
  if (!Number.isInteger(version) || version < 1 || version > CONFIG_SCHEMA_VERSION) {
    return { ok: false, importedKeys: [], error: `不支持的配置版本：v${String(parsed.schemaVersion)}` }
  }
  const data = parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)
    ? parsed.data
    : parsed

  const importedKeys = []
  if (data.features && typeof data.features === 'object' && !Array.isArray(data.features)) {
    featureStore.set(data.features, { syncNotify: false })
    importedKeys.push('features')
  }
  if (data.notify && typeof data.notify === 'object' && !Array.isArray(data.notify)) {
    notifyStore.set(data.notify, { syncFeatures: false })
    importedKeys.push('notify')
  }
  if (data.exportPrefs && typeof data.exportPrefs === 'object' && !Array.isArray(data.exportPrefs)) {
    exportPrefsStore.set(data.exportPrefs)
    importedKeys.push('exportPrefs')
  }
  if (data.findPrefs && typeof data.findPrefs === 'object' && !Array.isArray(data.findPrefs)) {
    findPrefsStore.set(data.findPrefs)
    importedKeys.push('findPrefs')
  }
  if (data.watchdogPrefs && typeof data.watchdogPrefs === 'object' && !Array.isArray(data.watchdogPrefs)) {
    watchdogPrefsStore.set(data.watchdogPrefs)
    importedKeys.push('watchdogPrefs')
  }
  if (data.layoutPrefs && typeof data.layoutPrefs === 'object' && !Array.isArray(data.layoutPrefs)) {
    layoutPrefsStore.set(data.layoutPrefs)
    importedKeys.push('layoutPrefs')
  }
  if (data.remindersPrefs && typeof data.remindersPrefs === 'object' && !Array.isArray(data.remindersPrefs)) {
    remindersPrefsStore.set(data.remindersPrefs)
    importedKeys.push('remindersPrefs')
  }
  if (data.remoteNotifyPrefs && typeof data.remoteNotifyPrefs === 'object' && !Array.isArray(data.remoteNotifyPrefs)) {
    // Preserve existing local secrets when importing a redacted backup
    const prev = remoteNotifyStore.getSnapshot().value
    const incoming = { ...data.remoteNotifyPrefs }
    if (parsed.secretsRedacted === true) {
      for (const secretField of ['url', 'key', 'secret', 'botToken', 'chatId', 'token']) {
        if (!incoming[secretField] && prev[secretField]) {
          incoming[secretField] = prev[secretField]
        }
      }
    }
    remoteNotifyStore.set(incoming)
    importedKeys.push('remoteNotifyPrefs')
  }
  if (Array.isArray(data.snippets)) {
    rawSnippetsStore.replace(data.snippets)
    importedKeys.push('snippets')
  }
  if (Array.isArray(data.snippetGroupOrder)) {
    snippetGroupOrderStore.setOrder(data.snippetGroupOrder)
    importedKeys.push('snippetGroupOrder')
  } else if (data.snippetGroupOrder === undefined && data.snippets !== undefined) {
    // Older Schema v2 backups predate snippetGroupOrder: smooth default [].
    snippetGroupOrderStore.setOrder([])
  }
  if (Array.isArray(data.bookmarks)) {
    rawBookmarksStore.replace(data.bookmarks)
    importedKeys.push('bookmarks')
  }

  if (importedKeys.length === 0) {
    return { ok: false, importedKeys: [], error: '未在文件中找到任何可导入的配置项' }
  }
  return { ok: true, importedKeys, error: '' }
}

export function resetAllConfig() {
  featureStore.reset({ syncNotify: false })
  notifyStore.reset({ syncFeatures: false })
  exportPrefsStore.reset()
  findPrefsStore.reset()
  watchdogPrefsStore.reset()
  layoutPrefsStore.reset()
  remindersPrefsStore.reset()
  remoteNotifyStore.reset()
  snippetsStore.reset()
  snippetGroupOrderStore.reset()
  bookmarksStore.reset()
  // One-shot intents are not persisted, but "恢复默认" must also drop an
  // armed switch: leaving the machine set to power off after a reset would
  // be the worst possible surprise.
  turnEndStore.reset()
}
