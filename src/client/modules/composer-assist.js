// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T1 Composer Productivity Utilities (zero dependencies):
 *   - #42 Per-session Draft Vault (`dsh-powertoys:draft:<sessionId>`):
 *         400 ms debounced persistence, synchronous purge on submit, 14-day /
 *         30-session LRU pruning, automatic restore when returning to a session
 *         with an empty composer.
 *   - #38 Mixed CJK / English / Code Token Estimator pill:
 *         script-aware heuristic (~5-10% vs o200k/cl100k, < 1 KB, zero WASM),
 *         gentle large-payload warning above 20k tokens.
 */
import { useEffect, useRef, useState } from '../react.js'
import { DRAFT_VAULT_PREFIX } from '../constants.js'

/**
 * Locate the active DSH chat composer input while ignoring PowerToys own UI.
 */
export function locateComposerInput(doc = typeof document !== 'undefined' ? document : null) {
  if (doc === null || typeof doc.querySelectorAll !== 'function') return null
  const isPowerToysEl = el => typeof el?.closest === 'function' && el.closest('[class*="dsh-powertoys-"]') !== null
  const isVisible = el => {
    if (!el) return false
    if (el.disabled || el.readOnly) return false
    if (typeof el.getBoundingClientRect === 'function') {
      const box = el.getBoundingClientRect()
      if (box.width === 0 && box.height === 0) return false
    }
    return true
  }

  const isEditable = el => {
    if (!el) return false
    if (String(el.tagName || '').toUpperCase() === 'TEXTAREA') return true
    const ce = typeof el.getAttribute === 'function' ? el.getAttribute('contenteditable') : el.contentEditable
    return ce === 'true' || ce === '' || el.isContentEditable === true
  }

  // Prefer DSH 0.3.0+ canonical Lexical composer host `[data-composer-input]`
  // so unrelated side-panel `<textarea>` elements cannot hijack composer tools.
  const canonical = Array.from(doc.querySelectorAll('[data-composer-input]'))
  for (let i = canonical.length - 1; i >= 0; i -= 1) {
    const el = canonical[i]
    if (!isPowerToysEl(el) && isVisible(el) && isEditable(el)) return el
  }

  const textareas = Array.from(doc.querySelectorAll('textarea'))
  for (let i = textareas.length - 1; i >= 0; i -= 1) {
    const el = textareas[i]
    if (!isPowerToysEl(el) && isVisible(el)) return el
  }

  const editables = Array.from(doc.querySelectorAll('[contenteditable="true"]'))
  for (let i = editables.length - 1; i >= 0; i -= 1) {
    const el = editables[i]
    if (!isPowerToysEl(el) && isVisible(el)) return el
  }
  return null
}

const DRAFT_MAX_ENTRIES = 30
const DRAFT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000
const LARGE_TOKEN_WARN_THRESHOLD = 20_000
const CJK_RE = /[\u3000-\u9fff\uac00-\ud7af\u3040-\u309f\u30a0-\u30ff]/g
const CODE_SYMBOL_RE = /[{}()[\]<>+\-*/=\\_#@$%^&|~`.,;:!?]/g
const HIGH_ENTROPY_RE = /[A-Za-z0-9+/=_-]{64,}/

/**
 * Estimate LLM token count for mixed Chinese/Japanese/Korean, English, and
 * source code text with zero dictionary overhead.
 * @param {string} rawText
 * @returns {{ tokens: number, chars: number, cjkCount: number, isCodeHeavy: boolean, highEntropy: boolean, warnLarge: boolean }}
 */
export function estimateMixedTokens(rawText) {
  const text = String(rawText ?? '')
  const chars = text.length
  if (chars === 0) {
    return { tokens: 0, chars: 0, cjkCount: 0, isCodeHeavy: false, highEntropy: false, warnLarge: false }
  }
  const cjkMatches = text.match(CJK_RE)
  const cjkCount = cjkMatches ? cjkMatches.length : 0
  const nonCjk = cjkCount > 0 ? text.replace(CJK_RE, '') : text
  const nonCjkChars = nonCjk.length

  let nonCjkTokens = 0
  let isCodeHeavy = false
  if (nonCjkChars > 0) {
    const symMatches = nonCjk.match(CODE_SYMBOL_RE)
    const symDensity = symMatches ? symMatches.length / nonCjkChars : 0
    isCodeHeavy = symDensity > 0.25
    if (isCodeHeavy) {
      nonCjkTokens = nonCjkChars / 3.1
    } else {
      const words = nonCjk.trim().split(/\s+/).filter(Boolean).length
      const byChars = nonCjkChars / 4.0
      const byWords = words > 0 ? words * 1.3 : byChars
      nonCjkTokens = Math.min(byChars, byWords)
    }
  }

  const highEntropy = HIGH_ENTROPY_RE.test(nonCjk)
  const tokens = Math.max(1, Math.round(nonCjkTokens + cjkCount * 0.95))
  return {
    tokens,
    chars,
    cjkCount,
    isCodeHeavy,
    highEntropy,
    warnLarge: tokens >= LARGE_TOKEN_WARN_THRESHOLD,
  }
}

/**
 * Format compact composer badge string for estimated tokens & characters.
 * Returns empty string below `minChars` to stay invisible during short replies.
 */
export function formatTokenPillText(metrics, minChars = 12) {
  if (!metrics || metrics.chars < minChars) return ''
  const tokStr = metrics.tokens >= 1000
    ? `${(metrics.tokens / 1000).toFixed(metrics.tokens >= 10000 ? 0 : 1)}k`
    : String(metrics.tokens)
  const charStr = metrics.chars >= 1000
    ? `${(metrics.chars / 1000).toFixed(1)}k`
    : String(metrics.chars)
  return `${metrics.warnLarge ? '⚠️ ' : ''}~${tokStr} tok · ${charStr} 字`
}

/**
 * Build the storage key for a per-session draft, returning '' for an empty
 * session id so callers can NEVER read or write a shared `__new__` slot.
 */
export function draftKeyFor(sessionId) {
  const id = String(sessionId ?? '').trim()
  if (!id) return ''
  return `${DRAFT_VAULT_PREFIX}${id}`
}

/**
 * Pure state-machine decision for switching sessions (or first entering one).
 * Keeps an old conversation's text from leaking into another conversation when
 * the host reuses the same textarea DOM node across navigation.
 *
 * @returns {{ action: 'noop'|'clear'|'restore', text: string, showNotice: boolean }}
 */
export function reconcileSessionDraftSwitch({
  prevSessionId,
  nextSessionId,
  prevCachedText,
  currentComposerText,
  nextSavedDraft,
}) {
  const nextSid = String(nextSessionId ?? '').trim()
  if (!nextSid) return { action: 'noop', text: '', showNotice: false }

  const prevSid = String(prevSessionId ?? '').trim()
  const current = String(currentComposerText ?? '')
  const cached = String(prevCachedText ?? '')
  const saved = String(nextSavedDraft ?? '')

  if (prevSid && prevSid !== nextSid) {
    if (!current.trim()) {
      return saved.trim()
        ? { action: 'restore', text: saved, showNotice: true }
        : { action: 'noop', text: '', showNotice: false }
    }
    if (current.trim() === cached.trim()) {
      return saved.trim()
        ? { action: 'restore', text: saved, showNotice: true }
        : { action: 'clear', text: '', showNotice: false }
    }
    return { action: 'noop', text: '', showNotice: false }
  }

  if (!prevSid) {
    if (!current.trim() && saved.trim()) {
      return { action: 'restore', text: saved, showNotice: true }
    }
    return { action: 'noop', text: '', showNotice: false }
  }

  return { action: 'noop', text: '', showNotice: false }
}

function resolveStorage(customStorage) {
  if (customStorage) return customStorage
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

/**
 * Prune expired (> 14 days) or overflow (> 30 sessions) draft entries.
 */
export function pruneExpiredDrafts(storage, now = Date.now(), maxEntries = DRAFT_MAX_ENTRIES, maxAgeMs = DRAFT_MAX_AGE_MS) {
  const store = resolveStorage(storage)
  if (!store || typeof store.length !== 'number' || typeof store.key !== 'function') return 0
  const entries = []
  let removed = 0
  const keys = []
  for (let i = 0; i < store.length; i += 1) {
    const k = store.key(i)
    if (typeof k === 'string' && k.startsWith(DRAFT_VAULT_PREFIX)) keys.push(k)
  }
  for (const key of keys) {
    let parsed = null
    try {
      parsed = JSON.parse(store.getItem(key) || 'null')
    } catch {
      parsed = null
    }
    const updatedAt = Number(parsed?.updatedAt)
    const text = typeof parsed?.text === 'string' ? parsed.text : ''
    if (!text.trim() || !Number.isFinite(updatedAt) || now - updatedAt > maxAgeMs) {
      try { store.removeItem(key) } catch { /* ignore */ }
      removed += 1
    } else {
      entries.push({ key, updatedAt })
    }
  }
  if (entries.length > maxEntries) {
    entries.sort((a, b) => b.updatedAt - a.updatedAt)
    for (let i = maxEntries; i < entries.length; i += 1) {
      try { store.removeItem(entries[i].key) } catch { /* ignore */ }
      removed += 1
    }
  }
  return removed
}

export function saveSessionDraft(sessionId, text, storage, now = Date.now()) {
  const key = draftKeyFor(sessionId)
  if (!key) return false
  const store = resolveStorage(storage)
  if (!store) return false
  const str = String(text ?? '')
  if (!str.trim()) {
    try { store.removeItem(key) } catch { /* ignore */ }
    return false
  }
  try {
    store.setItem(key, JSON.stringify({ text: str.slice(0, 120_000), updatedAt: Math.round(now) }))
    pruneExpiredDrafts(store, now)
    return true
  } catch {
    return false
  }
}

export function loadSessionDraft(sessionId, storage, now = Date.now()) {
  const key = draftKeyFor(sessionId)
  if (!key) return ''
  const store = resolveStorage(storage)
  if (!store) return ''
  try {
    const raw = store.getItem(key)
    if (!raw) return ''
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed.text !== 'string' || !parsed.text.trim()) return ''
    const updatedAt = Number(parsed.updatedAt)
    if (!Number.isFinite(updatedAt) || now - updatedAt > DRAFT_MAX_AGE_MS) {
      store.removeItem(key)
      return ''
    }
    return parsed.text
  } catch {
    return ''
  }
}

export function clearSessionDraft(sessionId, storage) {
  const key = draftKeyFor(sessionId)
  if (!key) return false
  const store = resolveStorage(storage)
  if (!store) return false
  try {
    store.removeItem(key)
    return true
  } catch {
    return false
  }
}

function readComposerText(el) {
  if (!el) return ''
  return String(el.tagName || '').toUpperCase() === 'TEXTAREA'
    ? String(el.value ?? '')
    : String(el.innerText ?? el.textContent ?? '')
}

function writeComposerText(el, nextVal, doc = typeof document !== 'undefined' ? document : null) {
  if (!el) return false
  try {
    if (String(el.tagName || '').toUpperCase() === 'TEXTAREA') {
      const nativeSetter = typeof HTMLTextAreaElement !== 'undefined'
        ? Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
        : null
      if (typeof nativeSetter === 'function') nativeSetter.call(el, nextVal)
      else el.value = nextVal
    } else {
      if (typeof el.focus === 'function') el.focus()
      // DSH 0.3.0+ uses Lexical (`[data-composer-input]`); route through
      // `execCommand('insertText')` so Lexical reconciles the restored text
      // into its EditorState instead of discarding raw `textContent` writes.
      if (doc && typeof doc.execCommand === 'function') {
        try {
          const sel = typeof window !== 'undefined' && typeof window.getSelection === 'function'
            ? window.getSelection()
            : null
          if (sel && typeof doc.createRange === 'function') {
            const range = doc.createRange()
            range.selectNodeContents(el)
            sel.removeAllRanges()
            sel.addRange(range)
          }
        } catch {
          // Best-effort selection setup
        }
        if (doc.execCommand('insertText', false, nextVal)) return true
      }
      el.textContent = nextVal
    }
    if (typeof Event === 'function' && typeof el.dispatchEvent === 'function') {
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
    return true
  } catch {
    return false
  }
}

/**
 * Combined composer hook managing per-session draft persistence and live
 * token estimation with zero layout mutation on host elements.
 */
export function useComposerAssist({ sessionId, draftVaultEnabled, tokenEstimateEnabled }) {
  const [metrics, setMetrics] = useState(() => estimateMixedTokens(''))
  const [restoredNotice, setRestoredNotice] = useState('')
  const restoredForSessionRef = useRef('')
  const prevTextRef = useRef('')
  const activeSessionRef = useRef('')
  const sessionTextCacheRef = useRef(new Map())

  useEffect(() => {
    if ((!draftVaultEnabled && !tokenEstimateEnabled) || typeof document === 'undefined') {
      setMetrics(estimateMixedTokens(''))
      setRestoredNotice('')
      return undefined
    }

    let saveTimer = null
    let noticeTimer = null
    const sid = String(sessionId || '').trim()
    const cache = sessionTextCacheRef.current

    const updateMetrics = val => {
      if (tokenEstimateEnabled) setMetrics(estimateMixedTokens(val))
      else setMetrics(estimateMixedTokens(''))
    }

    const purgeCurrentDraft = () => {
      if (!sid) return
      if (draftVaultEnabled) clearSessionDraft(sid)
      cache.delete(sid)
    }

    const syncFromComposer = () => {
      const el = locateComposerInput(document)
      const val = readComposerText(el)
      updateMetrics(val)
      if (draftVaultEnabled && sid) {
        if (!val.trim() && prevTextRef.current.trim()) {
          // Composer just became empty (e.g. user clicked Send button) -> purge immediately.
          clearTimeout(saveTimer)
          purgeCurrentDraft()
        } else if (val.trim()) {
          clearTimeout(saveTimer)
          saveTimer = setTimeout(() => saveSessionDraft(sid, val), 400)
          cache.set(sid, val)
        } else if (!val.trim()) {
          cache.delete(sid)
        }
      } else if (sid) {
        cache.set(sid, val)
      }
      prevTextRef.current = val
    }

    const persistPrevSession = prevSid => {
      if (!draftVaultEnabled || !prevSid) return
      const prevText = cache.has(prevSid) ? String(cache.get(prevSid) ?? '') : prevTextRef.current
      if (String(prevText).trim()) saveSessionDraft(prevSid, prevText)
      else clearSessionDraft(prevSid)
      prevTextRef.current = prevText
    }

    const applyDecision = (el, current, decision) => {
      if (decision.action === 'restore') {
        const wrote = el ? writeComposerText(el, decision.text) : false
        if (wrote || el) {
          prevTextRef.current = decision.text
          cache.set(sid, decision.text)
          updateMetrics(decision.text)
          setRestoredNotice('已恢复本会话草稿')
          noticeTimer = setTimeout(() => setRestoredNotice(''), 2600)
          return
        }
        prevTextRef.current = current
        cache.set(sid, current)
        updateMetrics(current)
        return
      }
      if (decision.action === 'clear') {
        if (el) writeComposerText(el, '')
        prevTextRef.current = ''
        cache.set(sid, '')
        updateMetrics('')
        return
      }
      prevTextRef.current = current
      cache.set(sid, current)
      updateMetrics(current)
    }

    const prevSid = activeSessionRef.current
    const el = locateComposerInput(document)
    const current = readComposerText(el)

    if (sid && prevSid && prevSid !== sid) {
      // Persist the previous session's unsent text before leaving it.
      persistPrevSession(prevSid)
      const prevCached = cache.has(prevSid) ? String(cache.get(prevSid) ?? '') : prevTextRef.current
      const nextSaved = draftVaultEnabled ? loadSessionDraft(sid) : ''
      const decision = reconcileSessionDraftSwitch({
        prevSessionId: prevSid,
        nextSessionId: sid,
        prevCachedText: prevCached,
        currentComposerText: current,
        nextSavedDraft: nextSaved,
      })
      activeSessionRef.current = sid
      restoredForSessionRef.current = sid
      applyDecision(el, current, decision)
    } else if (sid && restoredForSessionRef.current !== sid) {
      // First entry into a valid session: restore only when composer is empty.
      const nextSaved = draftVaultEnabled ? loadSessionDraft(sid) : ''
      const decision = reconcileSessionDraftSwitch({
        prevSessionId: '',
        nextSessionId: sid,
        prevCachedText: '',
        currentComposerText: current,
        nextSavedDraft: nextSaved,
      })
      activeSessionRef.current = sid
      restoredForSessionRef.current = sid
      applyDecision(el, current, decision)
    } else if (sid) {
      activeSessionRef.current = sid
      syncFromComposer()
    } else {
      // No valid session id: never touch shared draft storage keys.
      prevTextRef.current = current
      updateMetrics(current)
    }

    const onInput = event => {
      const target = event?.target
      if (!target) return
      const isTextarea = String(target.tagName || '').toUpperCase() === 'TEXTAREA'
      const isEditable = target.getAttribute?.('contenteditable') === 'true'
      if (!isTextarea && !isEditable) return
      if (target.closest?.('[class*="dsh-powertoys-"]')) return
      syncFromComposer()
    }

    const onKeyDown = event => {
      if (!draftVaultEnabled || !event) return
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        const target = event.target
        if (!target || target.closest?.('[class*="dsh-powertoys-"]')) return
        const isTextarea = String(target.tagName || '').toUpperCase() === 'TEXTAREA'
        const isEditable = target.getAttribute?.('contenteditable') === 'true'
        if (isTextarea || isEditable) {
          clearTimeout(saveTimer)
          purgeCurrentDraft()
          prevTextRef.current = ''
          updateMetrics('')
        }
      }
    }

    const onSendButtonClick = event => {
      if (!draftVaultEnabled || !sid) return
      const target = event?.target
      if (!target || typeof target.closest !== 'function') return
      // Ignore PowerToys' own UI buttons.
      if (target.closest('[class*="dsh-powertoys-"]') !== null) return
      const button = typeof target.closest === 'function' ? target.closest('button') : null
      if (button === null) return
      const label = `${button.getAttribute?.('aria-label') ?? ''} ${button.getAttribute?.('title') ?? ''}`
      const isSubmit = button.getAttribute?.('type') === 'submit'
      const isSendLabel = /发送|Send/i.test(label)
      if (!isSubmit && !isSendLabel) return
      // Wait one tick for DSH to clear the composer after sending, then purge
      // the persisted draft so switching away and back can never resurrect it.
      setTimeout(() => {
        const composer = locateComposerInput(document)
        const after = readComposerText(composer)
        if (after.trim() !== '') return
        clearTimeout(saveTimer)
        purgeCurrentDraft()
        prevTextRef.current = ''
        updateMetrics('')
      }, 120)
    }

    document.addEventListener('input', onInput, true)
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('click', onSendButtonClick, true)
    return () => {
      clearTimeout(saveTimer)
      clearTimeout(noticeTimer)
      document.removeEventListener('input', onInput, true)
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('click', onSendButtonClick, true)
    }
  }, [sessionId, draftVaultEnabled, tokenEstimateEnabled])

  return {
    metrics,
    pillText: tokenEstimateEnabled ? formatTokenPillText(metrics) : '',
    restoredNotice: draftVaultEnabled ? restoredNotice : '',
  }
}
