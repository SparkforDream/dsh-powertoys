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

function draftKeyFor(sessionId) {
  const id = String(sessionId || '').trim()
  return `${DRAFT_VAULT_PREFIX}${id || '__new__'}`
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
  const store = resolveStorage(storage)
  if (!store) return false
  const key = draftKeyFor(sessionId)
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
  const store = resolveStorage(storage)
  if (!store) return ''
  const key = draftKeyFor(sessionId)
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
  const store = resolveStorage(storage)
  if (!store) return
  try {
    store.removeItem(draftKeyFor(sessionId))
  } catch { /* ignore */ }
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

  useEffect(() => {
    if ((!draftVaultEnabled && !tokenEstimateEnabled) || typeof document === 'undefined') {
      setMetrics(estimateMixedTokens(''))
      setRestoredNotice('')
      return undefined
    }

    let saveTimer = null
    let noticeTimer = null
    const sid = String(sessionId || '').trim()

    const syncFromComposer = () => {
      const el = locateComposerInput(document)
      const val = readComposerText(el)
      if (tokenEstimateEnabled) {
        setMetrics(estimateMixedTokens(val))
      } else {
        setMetrics(estimateMixedTokens(''))
      }
      if (draftVaultEnabled) {
        if (!val.trim() && prevTextRef.current.trim()) {
          // Composer just became empty (e.g. user clicked Send button) -> purge immediately.
          clearTimeout(saveTimer)
          clearSessionDraft(sid)
        } else if (val.trim()) {
          clearTimeout(saveTimer)
          saveTimer = setTimeout(() => saveSessionDraft(sid, val), 400)
        }
      }
      prevTextRef.current = val
    }

    // Attempt per-session draft restoration once when switching to a session whose composer is empty.
    if (draftVaultEnabled && restoredForSessionRef.current !== sid) {
      restoredForSessionRef.current = sid
      const el = locateComposerInput(document)
      const current = readComposerText(el)
      if (el && !current.trim()) {
        const saved = loadSessionDraft(sid)
        if (saved.trim() && writeComposerText(el, saved)) {
          prevTextRef.current = saved
          if (tokenEstimateEnabled) setMetrics(estimateMixedTokens(saved))
          setRestoredNotice('已恢复草稿')
          noticeTimer = setTimeout(() => setRestoredNotice(''), 2600)
        }
      } else {
        prevTextRef.current = current
        if (tokenEstimateEnabled) setMetrics(estimateMixedTokens(current))
      }
    } else {
      syncFromComposer()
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
          clearSessionDraft(sid)
          prevTextRef.current = ''
          if (tokenEstimateEnabled) setMetrics(estimateMixedTokens(''))
        }
      }
    }

    document.addEventListener('input', onInput, true)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      clearTimeout(saveTimer)
      clearTimeout(noticeTimer)
      document.removeEventListener('input', onInput, true)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [sessionId, draftVaultEnabled, tokenEstimateEnabled])

  return {
    metrics,
    pillText: tokenEstimateEnabled ? formatTokenPillText(metrics) : '',
    restoredNotice: draftVaultEnabled ? restoredNotice : '',
  }
}
