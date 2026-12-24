// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Module ③: In-conversation find bar, CSS Highlight API painting, and shortcuts (`find`).
 */
import { React, useCallback, useEffect, useMemo, useRef, useState } from '../react.js'
import { FIND_DISMISS_EVENT, FIND_OPEN_EVENT, HIGHLIGHT_ALL, HIGHLIGHT_CURRENT, hostRouteUrl } from '../constants.js'
import { OutlineIcon, SearchIcon, StarIcon } from '../icons.js'
import { bookmarksStore, findPrefsStore, isFeatureEnabled, useBookmarks, useFeatureEnabled, useFindPrefs, useHubMode } from '../stores/config.js'
import { useSlotConcealed } from '../stores/hub-bridge.js'

/* ---------------- in-conversation find ---------------- */

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'svg'])

/**
 * The chat's own scrollport, used for SCROLLING only.
 *
 * It is NOT a valid search root: the composer seat is a sibling of the chat
 * column inside this same scroll body, so walking its text also matches
 * whatever the user is currently typing (measured: 1 of 23 hits landed in
 * the composer). Search uses {@link findChatColumn} instead.
 * @returns the scrollable chat container, or null.
 */
function findScroller() {
  const column = findChatColumn()
  if (column === null) return null
  let el = column.parentElement
  while (el !== null && el !== document.documentElement) {
    const style = getComputedStyle(el)
    if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 8) {
      return el
    }
    el = el.parentElement
  }
  return null
}

/**
 * The chat column itself — the only element whose text is conversation
 * content. The composer, the sidebar and the shell chrome are all outside it.
 * @returns the chat column, or null while no conversation is mounted.
 */
function findChatColumn() {
  return document.querySelector('[data-chat-flow]:not([data-step-process-content])')
    ?? document.querySelector('[data-chat-flow]')
}

/**
 * Whether a text node is actually visible to the reader.
 *
 * `getClientRects()` is NOT enough: a collapsed reasoning block clips its
 * body with an ancestor's overflow/max-height, and the text still reports
 * two client rects. Measured on a real collapsed think row:
 * `rects: 2, height: 17, checkVisibility: false`. Searching that text made
 * the counter promise hits the reader could never see, and navigation then
 * "did nothing" for several presses.
 *
 * `checkVisibility` is the authority when present; the rect check stays as
 * the fallback for older engines.
 * @param node - candidate text node.
 * @returns whether at least part of it is rendered and visible.
 */
function isVisibleText(node) {
  const parent = node.parentElement
  if (parent === null) return false
  if (typeof parent.checkVisibility === 'function') {
    if (!parent.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })) return false
  }
  const range = document.createRange()
  range.selectNodeContents(node)
  const rects = range.getClientRects()
  for (const rect of rects) {
    if (rect.height > 0 && rect.width > 0) return true
  }
  return false
}

// Per-root cached list of searchable text nodes so typing in the find bar does
// not re-walk the entire DOM tree on every keystroke. Invalidated whenever the
// MutationObserver bumps `textNodeCacheGeneration`.
let textNodeCacheGeneration = 0
const textNodeCache = new WeakMap() // Element -> { generation, nodes }

function invalidateTextNodeCache() {
  textNodeCacheGeneration += 1
}

function getSearchableTextNodes(root) {
  if (root === null) return []
  const cached = textNodeCache.get(root)
  if (cached && cached.generation === textNodeCacheGeneration) {
    return cached.nodes
  }
  const nodes = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement
      if (parent === null) return NodeFilter.FILTER_REJECT
      if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT
      if (parent.closest('.dsh-powertoys-bar') !== null) return NodeFilter.FILTER_REJECT
      if ((node.nodeValue ?? '').trim() === '') return NodeFilter.FILTER_REJECT
      return NodeFilter.FILTER_ACCEPT
    },
  })
  let node = walker.nextNode()
  while (node !== null) {
    nodes.push(node)
    node = walker.nextNode()
  }
  textNodeCache.set(root, { generation: textNodeCacheGeneration, nodes })
  return nodes
}

/**
 * Create a lightweight range for `CSS.highlights`.
 * Uses `StaticRange` when available so Chromium does not pay live DOM-mutation
 * tracking overhead for hundreds of background highlights; geometry callers
 * materialize a single live `Range` on demand via `toLiveRange()`.
 */
function createHighlightRange(node, startOffset, endOffset) {
  const StaticRangeCtor = typeof window !== 'undefined' ? window.StaticRange : undefined
  if (typeof StaticRangeCtor === 'function') {
    try {
      return new StaticRangeCtor({
        startContainer: node,
        startOffset,
        endContainer: node,
        endOffset,
      })
    } catch {
      // Fall back to live Range below.
    }
  }
  const range = document.createRange()
  range.setStart(node, startOffset)
  range.setEnd(node, endOffset)
  return range
}

/** Convert a `StaticRange` (which has no `getBoundingClientRect`) into a live `Range`. */
function toLiveRange(range) {
  if (range === null || range === undefined) return null
  if (typeof range.getBoundingClientRect === 'function') return range
  try {
    const live = document.createRange()
    live.setStart(range.startContainer, range.startOffset)
    live.setEnd(range.endContainer, range.endOffset)
    return live
  } catch {
    return null
  }
}

/**
 * Collect every painted match of `query` inside `root`, in document order.
 * @param root - scope element.
 * @param query - literal needle (case-insensitive).
 * @param limit - hard cap so a one-letter query cannot freeze the tab.
 * @returns ranges, ready for the CSS Custom Highlight API.
 */
function collectRanges(root, query, limit) {
  const ranges = []
  if (root === null || query === '') return ranges
  const needle = query.toLowerCase()
  const nodes = getSearchableTextNodes(root)
  for (let i = 0; i < nodes.length && ranges.length < limit; i += 1) {
    const node = nodes[i]
    if (node.isConnected === false) continue
    const haystack = (node.nodeValue ?? '').toLowerCase()
    if (haystack.includes(needle) && isVisibleText(node)) {
      let from = haystack.indexOf(needle)
      while (from !== -1 && ranges.length < limit) {
        ranges.push(createHighlightRange(node, from, from + needle.length))
        from = haystack.indexOf(needle, from + needle.length)
      }
    }
  }
  return ranges
}

/**
 * Painter for the matches; `current` also gets its own later-registered
 * highlight so it can be styled differently.
 *
 * The API is read off `window` explicitly, never as a bare `CSS`: inside the
 * plugin module scope a bare `CSS` resolves to something other than the
 * `window.CSS` namespace (verified — `CSS.highlights` read as undefined there
 * while `window.CSS.highlights` worked in the same document).
 * @param ranges - match ranges in document order.
 * @param current - index of the focused match.
 * @returns whether the runtime can paint at all.
 */
function paint(ranges, current) {
  const api = typeof window !== 'undefined' ? window.CSS : undefined
  const HighlightCtor = typeof window !== 'undefined' ? window.Highlight : undefined
  if (api === undefined || api === null || api.highlights === undefined || typeof HighlightCtor !== 'function') {
    return false
  }
  if (ranges.length === 0) {
    api.highlights.delete(HIGHLIGHT_ALL)
    api.highlights.delete(HIGHLIGHT_CURRENT)
    return true
  }
  // A runtime can expose the API and still refuse a range (a detached node
  // between re-renders). Paint is decoration: swallowing that keeps the
  // counter and navigation working instead of blanking the bar.
  try {
    api.highlights.set(HIGHLIGHT_ALL, new HighlightCtor(...ranges))
    const one = ranges[current]
    if (one === undefined) api.highlights.delete(HIGHLIGHT_CURRENT)
    else api.highlights.set(HIGHLIGHT_CURRENT, new HighlightCtor(one))
  } catch {
    return false
  }
  return true
}

/** Nearest scrollable ancestor of `node` that is not `stopAt`. */
function innerScroller(node, stopAt) {
  let el = node instanceof Element ? node : node?.parentElement ?? null
  while (el !== null && el !== stopAt && el !== document.documentElement) {
    const style = getComputedStyle(el)
    if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 4) {
      return el
    }
    el = el.parentElement
  }
  return null
}

/**
 * Centre `range` inside one scrollport.
 * @param scroller - the scrollport to move.
 * @param range - match to centre.
 * @param smooth - animate.
 */
function centreIn(scroller, range, smooth) {
  const live = toLiveRange(range)
  if (live === null) return
  const rect = live.getBoundingClientRect()
  const box = scroller.getBoundingClientRect()
  if (rect.height === 0 && rect.width === 0) return
  // Release the app's follow pin. Its reading policy only needs the gesture
  // to have happened; `deltaY: 0` carries no scrolling of its own.
  scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: 0, bubbles: true, cancelable: true }))
  const desired = scroller.scrollTop + (rect.top - box.top) - (box.height - rect.height) / 2
  const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
  const clamped = Math.max(0, Math.min(desired, max))
  if (smooth) scroller.scrollTo({ top: clamped, behavior: 'smooth' })
  else scroller.scrollTop = clamped
}

/**
 * Bring one range into view, handling BOTH scrollports it can sit in.
 *
 * The chat has its own scrollport, and a match can also be buried inside a
 * nested one — a Markdown table gets `overflow: auto` and its own scroll
 * box, so centring the chat alone leaves the hit clipped inside the table.
 * Innermost first, then the chat, because moving the inner box changes what
 * the outer measurement should centre on.
 *
 * A bare `scrollTop` write does not survive a frame in this shell: the chat
 * restores its pinned position unless its reading policy saw a reader
 * gesture. `centreIn` dispatches one before writing.
 *
 * `scrollIntoView` is not used: it walks every scrollable ancestor and the
 * shell nests several, so it would drag the outer panel along.
 *
 * @param container - the chat scrollport.
 * @param range - the match to reveal.
 * @param smooth - animate (pointer navigation animates; a re-scan
 * correction does not).
 * @returns whether the chat scrollport was repositioned.
 */
function reveal(container, range, smooth) {
  if (container === null || range === null) return false
  const inner = innerScroller(range.startContainer, container)
  if (inner !== null) centreIn(inner, range, smooth)
  centreIn(container, range, smooth)
  return true
}

function summarizeOutlineText(el, fallback) {
  const raw = String(el?.innerText ?? el?.textContent ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!raw) return fallback
  return raw.length > 58 ? `${raw.slice(0, 57)}…` : raw
}

function isNestedInAny(el, accepted) {
  for (const parent of accepted) {
    if (parent !== el && typeof parent.contains === 'function' && parent.contains(el)) {
      return true
    }
  }
  return false
}

function isInsidePowerToysChrome(el) {
  if (el === null || el === undefined || typeof el.closest !== 'function') return false
  return el.closest('.dsh-powertoys-find-wrap, .dsh-powertoys-alarm-card, .dsh-powertoys-tray, .dsh-powertoys-glass-popover') !== null
}

/**
 * Scan the active chat column for conversation outline anchors:
 *   - user questions (`[data-chat-flow-kind="user"]` / `[data-role="user"]`)
 *   - tool / runtime error cards (`[data-tool-status="error"]` / `[data-error="true"]` / `[role="alert"]`)
 */
function collectOutlineItems(root) {
  if (root === null || root === undefined || typeof root.querySelectorAll !== 'function') return []
  const items = []

  const userEls = []
  const userCandidates = Array.from(root.querySelectorAll(
    '[data-chat-flow-kind="user"], [data-role="user"], [data-message-role="user"]',
  ))
  for (const el of userCandidates) {
    if (isInsidePowerToysChrome(el) || isNestedInAny(el, userEls)) continue
    userEls.push(el)
    items.push({
      kind: 'question',
      index: userEls.length,
      tag: `#${userEls.length}`,
      label: summarizeOutlineText(el, `第 ${userEls.length} 轮提问`),
      el,
      flowKey: el.getAttribute?.('data-chat-flow-key') || el.getAttribute?.('data-chat-anchor-key') || '',
    })
  }

  const errEls = []
  const errCandidates = Array.from(root.querySelectorAll(
    '[data-tool-status="error"], [data-status="error"], [data-error="true"], [data-is-error="true"], [role="alert"]',
  ))
  for (const el of errCandidates) {
    if (isInsidePowerToysChrome(el) || isNestedInAny(el, errEls)) continue
    errEls.push(el)
    const toolName = el.getAttribute?.('data-tool')
      || el.getAttribute?.('data-tool-name')
      || el.closest?.('[data-tool]')?.getAttribute?.('data-tool')
      || ''
    const summary = summarizeOutlineText(el, toolName ? `${toolName} 执行报错` : '执行报错')
    const label = toolName && !summary.toLowerCase().includes(toolName.toLowerCase())
      ? `${toolName}: ${summary}`
      : summary
    items.push({
      kind: 'error',
      index: errEls.length,
      tag: `报错 ${errEls.length}`,
      label,
      el,
      flowKey: el.getAttribute?.('data-chat-flow-key') || el.getAttribute?.('data-chat-anchor-key') || '',
    })
  }

  // Keep chronological order across interleaved questions and errors.
  items.sort((a, b) => {
    if (a.el === b.el) return 0
    if (typeof a.el?.compareDocumentPosition === 'function') {
      const pos = a.el.compareDocumentPosition(b.el)
      if (pos & 4) return -1
      if (pos & 2) return 1
    }
    return 0
  })

  return items
}

let outlineFlashTimer = null
let outlineFlashedEl = null

function jumpToOutlineItem(item) {
  let target = item?.el ?? null
  if ((target === null || target.isConnected === false) && item?.flowKey) {
    const col = findChatColumn() ?? document.body
    if (col !== null && typeof col.querySelector === 'function') {
      const escaped = item.flowKey.replace(/["\\]/g, '\\$&')
      target = col.querySelector(`[data-chat-flow-key="${escaped}"], [data-chat-anchor-key="${escaped}"]`)
    }
  }
  if (target === null) return

  const scroller = findScroller()
  if (scroller !== null && typeof target.getBoundingClientRect === 'function' && typeof scroller.getBoundingClientRect === 'function') {
    const rect = target.getBoundingClientRect()
    const box = scroller.getBoundingClientRect()
    const top = scroller.scrollTop + (rect.top - box.top) - Math.max(48, Math.round(scroller.clientHeight * 0.25))
    scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
  } else if (typeof target.scrollIntoView === 'function') {
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  if (outlineFlashedEl !== null) {
    outlineFlashedEl.classList?.remove('dsh-powertoys-outline-flash')
    outlineFlashedEl.removeAttribute?.('data-flash-kind')
  }
  clearTimeout(outlineFlashTimer)
  if (target.classList !== undefined) {
    target.classList.remove('dsh-powertoys-outline-flash')
    void target.offsetWidth
    if (item.kind === 'error') target.setAttribute?.('data-flash-kind', 'error')
    else target.removeAttribute?.('data-flash-kind')
    target.classList.add('dsh-powertoys-outline-flash')
    outlineFlashedEl = target
    outlineFlashTimer = setTimeout(() => {
      target.classList?.remove('dsh-powertoys-outline-flash')
      target.removeAttribute?.('data-flash-kind')
      if (outlineFlashedEl === target) outlineFlashedEl = null
    }, 1250)
  }
}

function renderHighlightedSnippet(snippet, query) {
  const text = String(snippet ?? '')
  const q = String(query ?? '').trim()
  if (!q) return text
  const lower = text.toLowerCase()
  const qLower = q.toLowerCase()
  const idx = lower.indexOf(qLower)
  if (idx === -1) return text
  return [
    text.slice(0, idx),
    React.createElement('mark', { key: 'm', className: 'dsh-powertoys-cross-mark' }, text.slice(idx, idx + q.length)),
    text.slice(idx + q.length),
  ]
}

export function FindBar({ openSession, getSessionMeta, loadSessionHistory } = {}) {
  const enabled = useFeatureEnabled('find')
  const findPrefs = useFindPrefs()
  const bookmarks = useBookmarks()
  const outlineAllowed = enabled && findPrefs.outlineEnabled !== false
  const [open, setOpen] = useState(false)
  const [outlineOpen, setOutlineOpen] = useState(false)
  const [crossOpen, setCrossOpen] = useState(false)
  const [crossIncludeArchived, setCrossIncludeArchived] = useState(true)
  const [crossItems, setCrossItems] = useState([])
  const [crossBusy, setCrossBusy] = useState(false)
  const [crossError, setCrossError] = useState('')
  const [crossHasMore, setCrossHasMore] = useState(false)
  const [expandedCrossId, setExpandedCrossId] = useState('')
  const [jumpStatus, setJumpStatus] = useState('')
  const [outlineFilter, setOutlineFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const [count, setCount] = useState(0)
  // True when `[data-chat-flow]` no longer matches and the search fell back to
  // the whole body — a signal that this DSH version moved the chat column.
  const [scopeFallback, setScopeFallback] = useState(false)
  const [wholePage, setWholePage] = useState(false)
  const [paintable, setPaintable] = useState(true)
  const [revision, setRevision] = useState(0)
  // Bumped only by an explicit navigation (step, new query, opening a bar
  // with a seed). Scrolling is driven by this counter alone, so a re-scan
  // caused by the reader's own scrolling cannot pull the view back.
  const [navigation, setNavigation] = useState(0)
  const queryRef = useRef('')
  queryRef.current = query
  const inputRef = useRef(null)
  const rangesRef = useRef([])
  const openSessionRef = useRef(openSession)
  const getSessionMetaRef = useRef(getSessionMeta)
  const loadSessionHistoryRef = useRef(loadSessionHistory)
  const jumpTokenRef = useRef(0)
  openSessionRef.current = openSession
  getSessionMetaRef.current = getSessionMeta
  loadSessionHistoryRef.current = loadSessionHistory

  // The shortcut and the header button both publish this event; a seed
  // carries the text the user already had selected, so opening the bar over
  // a highlighted phrase searches for it immediately.
  useEffect(() => {
    if (!enabled) return undefined
    const onOpen = event => {
      if (!isFeatureEnabled('find')) return
      const seed = typeof event.detail?.seed === 'string' ? event.detail.seed : ''
      setOpen(true)
      if (event.detail?.openOutline === true && outlineAllowed) {
        setOutlineOpen(true)
        setRevision(value => value + 1)
      }
      if (seed !== '') {
        setQuery(seed)
        setIndex(0)
      }
      // Opening is a navigation: centre the first (or seeded) hit once.
      setNavigation(value => value + 1)
    }
    window.addEventListener(FIND_OPEN_EVENT, onOpen)
    return () => window.removeEventListener(FIND_OPEN_EVENT, onOpen)
  }, [enabled, outlineAllowed])

  // Toggling the find module off closes the bar immediately and clears
  // any painted CSS Custom Highlights without requiring a reload.
  useEffect(() => {
    if (enabled) return
    if (open) setOpen(false)
    if (outlineOpen) setOutlineOpen(false)
    if (crossOpen) setCrossOpen(false)
    rangesRef.current = []
    paint([], 0)
  }, [enabled, open, outlineOpen, crossOpen])

  // Debounced cross-session full-text search via `/powertoys/search` (reuses
  // DSH's native `sessionQuery`, including archived sessions and body text).
  useEffect(() => {
    if (!enabled || !open || !crossOpen) return undefined
    const q = query.trim()
    if (!q) {
      setCrossItems([])
      setCrossBusy(false)
      setCrossError('')
      setCrossHasMore(false)
      return undefined
    }
    let cancelled = false
    setCrossBusy(true)
    setCrossError('')
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q, limit: '25' })
        const res = await fetch(hostRouteUrl(`powertoys/search?${params.toString()}`))
        if (cancelled) return
        if (!res.ok) {
          setCrossItems([])
          setCrossError(res.status === 404 ? '请重启 DSH 以启用跨会话搜索后端路由' : `搜索失败（HTTP ${res.status}）`)
          setCrossBusy(false)
          return
        }
        const body = await res.json().catch(() => null)
        if (cancelled) return
        if (body && Array.isArray(body.items)) {
          const enriched = []
          for (const raw of body.items) {
            const meta = typeof getSessionMetaRef.current === 'function'
              ? getSessionMetaRef.current(raw.sessionId)
              : null
            const realTitle = (meta?.title || '').trim()
            enriched.push({
              ...raw,
              title: realTitle || (raw.title && raw.title !== '未命名会话' ? raw.title : (raw.snippet ? raw.snippet.replace(/^…/, '').slice(0, 32) : '未命名会话')),
              archived: meta ? meta.archived === true : raw.archived === true,
            })
          }
          setCrossItems(enriched)
          setCrossHasMore(body.hasMore === true)
          // Cold-session scanning needs `zlib.zstdDecompressSync`. When the
          // runtime lacks it, only open sessions are searchable and an empty
          // result would otherwise read as "no matches anywhere".
          setCrossError(
            body.coldSearchSupported === false
              ? '当前运行时不支持 zstd 解压，仅搜索已打开的会话（未打开的历史会话不参与）'
              : '',
          )
        } else {
          setCrossItems([])
          setCrossError('跨会话搜索返回格式异常')
        }
      } catch {
        if (!cancelled) {
          setCrossItems([])
          setCrossError('跨会话搜索请求失败')
        }
      } finally {
        if (!cancelled) setCrossBusy(false)
      }
    }, 200)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [enabled, open, crossOpen, query])

  // Disabling the outline sub-toggle closes only the outline drawer while
  // keeping in-conversation find running undisturbed.
  useEffect(() => {
    if (!outlineAllowed && outlineOpen) setOutlineOpen(false)
  }, [outlineAllowed, outlineOpen])

  /**
   * Outline items plus the selector-mismatch signal, computed in ONE DOM pass.
   *
   * `[data-chat-flow]` is a host implementation detail. When it stops matching
   * the outline falls back to the whole body, which may still find nodes — the
   * user then sees an outline that works but is not scoped to the conversation,
   * or an empty drawer, with no clue the plugin is out of step with this DSH
   * version. `scopeFallback` reports that, and is only true when the fallback
   * actually found conversation nodes: an empty page stays silent.
   *
   * Scanning twice (once for items, once for the flag) would double the DOM
   * walk on every mutation, so both come out of this one computation.
   */
  const outlineScan = useMemo(() => {
    if (!enabled || !open || !outlineAllowed || !outlineOpen) {
      return { items: [], scopeFallback: false }
    }
    const column = findChatColumn()
    if (column !== null) return { items: collectOutlineItems(column), scopeFallback: false }
    const fallbackItems = collectOutlineItems(document.body)
    return { items: fallbackItems, scopeFallback: fallbackItems.length > 0 }
  }, [enabled, open, outlineAllowed, outlineOpen, revision])
  const outlineItems = outlineScan.items
  const outlineScopeFallback = outlineScan.scopeFallback

  useEffect(() => {
    if (!enabled || !open) return undefined
    const el = inputRef.current
    if (el !== null) {
      el.focus()
      el.select()
    }
    return undefined
  }, [enabled, open])

  // Re-collect whenever the flow mutates (a streaming reply, a new turn) so
  // the count never describes a stale DOM. Debounced: a token stream fires
  // mutations far faster than anyone can read a counter.
  useEffect(() => {
    if (!enabled || !open) return undefined
    let timer
    const observer = new MutationObserver(() => {
      invalidateTextNodeCache()
      clearTimeout(timer)
      timer = setTimeout(() => setRevision(value => value + 1), 220)
    })
    observer.observe(document.body, { childList: true, subtree: true, characterData: true })
    return () => {
      clearTimeout(timer)
      observer.disconnect()
    }
  }, [enabled, open])

  // Collect, paint, and reveal in ONE effect.
  //
  // Splitting them (collect on [query, revision], reveal on [index]) breaks
  // as soon as the flow mutates: scrolling itself lazy-loads more history,
  // which changes the match list while `index` stays put, so the reveal
  // would run against the previous array and leave the focused hit
  // thousands of pixels off screen (measured: -2576 px).
  useEffect(() => {
    if (!enabled || !open || crossOpen) {
      rangesRef.current = []
      setCount(0)
      setScopeFallback(false)
      paint([], 0)
      return
    }
    // Search scope is the CHAT COLUMN, never its scroll body: the composer
    // lives in the same scroll body, so using it matched the user's draft.
    const column = wholePage ? null : findChatColumn()
    const root = wholePage ? document.body : (column ?? document.body)
    const ranges = collectRanges(root, query, 2000)
    // Selector-mismatch signal: `[data-chat-flow]` is a host implementation
    // detail. When it stops matching, the fallback searches the whole body —
    // which can still find hits — so the user would see results in the wrong
    // places (sidebar, composer) or none at all, with no clue that the plugin
    // is out of step with this DSH version. Report it only when the fallback
    // actually matched something: an empty page has no conversation either way.
    setScopeFallback(!wholePage && column === null && ranges.length > 0)
    rangesRef.current = ranges
    setCount(ranges.length)
    const next = ranges.length === 0 ? 0 : Math.min(index, ranges.length - 1)
    if (next !== index) {
      setIndex(next)
      return
    }
    setPaintable(paint(ranges, next))
    // Deliberately NO reveal here. `revision` bumps on every DOM mutation —
    // including the paging that scrolling itself triggers — so revealing on
    // it re-centres the hit continuously and the reader cannot scroll away.
    // Only `navigation` (an explicit step, a new query, or the bar opening)
    // is allowed to move the viewport.
  }, [enabled, open, crossOpen, query, wholePage, revision, index])

  const close = useCallback(() => {
    jumpTokenRef.current += 1
    setJumpStatus('')
    setOpen(false)
    setOutlineOpen(false)
    setCrossOpen(false)
    invalidateTextNodeCache()
    paint([], 0)
    rangesRef.current = []
    // Manually closing FindBar must dismiss workspace-search auto-open for
    // the current sidebar query until the user actually changes it.
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent(FIND_DISMISS_EVENT, {
          detail: { query: String(queryRef.current ?? '') },
        }))
      } catch { /* ignore */ }
    }
  }, [])

  const totalRef = useRef(0)

  const step = useCallback(direction => {
    setIndex(current => {
      const total = rangesRef.current.length
      if (total === 0) {
        totalRef.current = 0
        return 0
      }
      // The match list GROWS underneath us as scrolling lazily loads older
      // history. Wrapping there is wrong: the reader pressed "next" at hit
      // 4 of 4 because that was the end a moment ago, and wrapping to 0
      // teleports them to the bottom of a list they never saw. Only wrap
      // around a list that did not change since the previous step.
      const grew = total > totalRef.current
      totalRef.current = total
      const next = current + direction
      if (next < 0) return total - 1
      if (next >= total) return grew ? total - 1 : 0
      return next
    })
    setNavigation(value => value + 1)
  }, [])

  // The one place that scrolls. Runs on an explicit navigation only, never on
  // a re-scan, so the reader's own scrolling is never fought.
  //
  // One corrective re-check follows, because a query change can force the
  // chat to lazily load history, which shifts everything the first reveal
  // measured. The correction is abandoned the moment the reader scrolls, so
  // it can never pull the viewport back out from under them.
  const readerMovedRef = useRef(false)
  const indexRef = useRef(index)
  indexRef.current = index
  useEffect(() => {
    if (!enabled || !open || navigation === 0) return undefined
    const container = wholePage ? document.scrollingElement : (findScroller() ?? findChatColumn())
    reveal(container, rangesRef.current[indexRef.current] ?? null, true)
    if (container === null) return undefined
    const generation = navigation
    readerMovedRef.current = false
    const markMoved = () => { readerMovedRef.current = true }
    container.addEventListener('wheel', markMoved, { passive: true })
    container.addEventListener('touchstart', markMoved, { passive: true })
    const timer = setTimeout(() => {
      if (readerMovedRef.current) return
      if (generation !== navigation) return
      const target = rangesRef.current[indexRef.current] ?? null
      if (target === null) return
      const rect = target.getBoundingClientRect()
      const box = container.getBoundingClientRect()
      if (rect.bottom >= box.top && rect.top <= box.bottom) return
      reveal(container, target, false)
    }, 420)
    return () => {
      clearTimeout(timer)
      container.removeEventListener('wheel', markMoved)
      container.removeEventListener('touchstart', markMoved)
    }
  }, [enabled, open, navigation])

  const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks])
  const outlineWithKeys = useMemo(
    () => outlineItems.map(item => ({
      ...item,
      bookmarkKey: item.flowKey || `${item.kind}:${String(item.label || '').slice(0, 64)}`,
    })),
    [outlineItems],
  )

  if (!enabled || !open) return null

  const onKeyDown = event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      step(event.shiftKey ? -1 : 1)
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'F3') {
      event.preventDefault()
      step(1)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      step(-1)
    }
  }

  const questionCount = outlineWithKeys.filter(item => item.kind === 'question').length
  const errorCount = outlineWithKeys.filter(item => item.kind === 'error').length
  const bookmarkCount = outlineWithKeys.filter(item => bookmarkSet.has(item.bookmarkKey)).length
  const visibleOutline = outlineFilter === 'all'
    ? outlineWithKeys
    : outlineFilter === 'bookmark'
      ? outlineWithKeys.filter(item => bookmarkSet.has(item.bookmarkKey))
      : outlineWithKeys.filter(item => item.kind === outlineFilter)

  const visibleCrossItems = crossIncludeArchived
    ? crossItems
    : crossItems.filter(item => !item.archived)

  return React.createElement('div', { className: 'dsh-powertoys-find-wrap' },
    React.createElement('div', {
      className: 'dsh-powertoys-bar',
      role: 'search',
      'aria-label': '在会话中查找',
      onKeyDown,
    },
      React.createElement('input', {
        ref: inputRef,
        type: 'text',
        value: query,
        placeholder: crossOpen
          ? '跨会话全文搜索（含正文与已归档）…'
          : (wholePage ? '在当前页面查找…' : '在当前会话中查找…'),
        'aria-label': '查找内容',
        onChange: event => {
          jumpTokenRef.current += 1
          setJumpStatus('')
          setQuery(event.target.value)
          setIndex(0)
          setNavigation(value => value + 1)
        },
      }),
      React.createElement('span', {
        className: 'dsh-powertoys-count',
        'data-empty': query !== '' && !jumpStatus && (crossOpen ? crossItems.length === 0 && !crossBusy : count === 0) ? 'true' : 'false',
        title: scopeFallback
          ? '未找到聊天区容器 [data-chat-flow]：已退回全页搜索，结果可能包含侧栏或输入框内容。当前 DSH 版本可能已更改该结构。'
          : (paintable ? undefined : '当前运行时没有 CSS Custom Highlight API：计数与跳转可用，高亮不可用'),
      }, query === ''
        ? ''
        : (crossOpen
            ? (crossBusy ? '搜…' : `${crossItems.length} 话`)
            : (jumpStatus || `${count === 0 ? 0 : index + 1}/${count}${scopeFallback ? ' · 全页' : ''}`))),
      React.createElement('button', {
        type: 'button',
        className: 'dsh-powertoys-btn',
        title: '上一处（Shift+Enter / ↑）',
        disabled: crossOpen || count === 0,
        onClick: () => step(-1),
      }, '↑'),
      React.createElement('button', {
        type: 'button',
        className: 'dsh-powertoys-btn',
        title: '下一处（Enter / ↓）',
        disabled: crossOpen || count === 0,
        onClick: () => step(1),
      }, '↓'),
      React.createElement('button', {
        type: 'button',
        className: 'dsh-powertoys-scope',
        title: wholePage ? '只搜当前会话' : '搜整个页面',
        onClick: () => {
          setCrossOpen(false)
          setWholePage(value => !value)
          setIndex(0)
          setNavigation(value => value + 1)
        },
      }, wholePage ? '整页' : '会话'),
      React.createElement('button', {
        type: 'button',
        className: 'dsh-powertoys-outline-btn',
        'data-powertoys-cross-toggle': 'true',
        'data-active': crossOpen ? 'true' : 'false',
        'aria-expanded': crossOpen ? 'true' : 'false',
        title: '跨会话全文搜索（搜全部会话正文与标题，点击直达并高亮）',
        onClick: () => {
          setCrossOpen(value => {
            const next = !value
            if (next) setOutlineOpen(false)
            return next
          })
          inputRef.current?.focus()
        },
      }, '跨会话'),
      outlineAllowed
        ? React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-outline-btn',
            'data-powertoys-outline-toggle': 'true',
            'data-active': outlineOpen ? 'true' : 'false',
            'aria-expanded': outlineOpen ? 'true' : 'false',
            title: '长会话大纲导航（跳提问 / 跳报错）',
            onClick: () => {
              setOutlineOpen(value => {
                const next = !value
                if (next) setCrossOpen(false)
                return next
              })
              setRevision(value => value + 1)
            },
          },
            React.createElement(OutlineIcon),
            '大纲',
          )
        : null,
      React.createElement('button', {
        type: 'button',
        className: 'dsh-powertoys-btn',
        title: '关闭（Esc）',
        onClick: () => close(),
      }, '✕'),
    ),
    crossOpen
      ? React.createElement('div', {
          className: 'dsh-powertoys-glass-popover dsh-powertoys-outline-drawer dsh-powertoys-cross-drawer',
          role: 'region',
          'aria-label': '跨会话全文搜索结果',
          'data-powertoys-cross-drawer': 'true',
        },
          React.createElement('div', { className: 'dsh-powertoys-glass-head' },
            React.createElement('span', { className: 'dsh-powertoys-glass-title' }, '跨会话全文搜索'),
            React.createElement('span', { className: 'dsh-powertoys-glass-pill' },
              crossBusy ? '检索中…' : `${visibleCrossItems.length}${crossHasMore ? '+' : ''} 条会话`),
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-outline-filter',
              'data-active': crossIncludeArchived ? 'true' : 'false',
              title: crossIncludeArchived ? '点击隐藏已归档会话' : '点击显示已归档会话',
              onClick: () => setCrossIncludeArchived(v => !v),
            }, '含已归档'),
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-glass-close',
              'aria-label': '关闭跨会话搜索',
              onClick: () => setCrossOpen(false),
            }, '×'),
          ),
          crossError
            ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' }, crossError)
            : query.trim() === ''
              ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' }, '输入关键词即可检索全部会话正文（含标题未包含与已归档会话）')
              : crossBusy
                ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' }, '正在检索历史会话…')
                : visibleCrossItems.length === 0
                  ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' }, `未找到包含「${query.trim()}」的会话`)
                  : (() => {
    const jumpToCrossHit = async (item, specificMatch = null) => {
      const token = ++jumpTokenRef.current
      const targetQuery = query.trim()
      const targetSeq = Number.isFinite(specificMatch?.seq)
        ? Number(specificMatch.seq)
        : (Number.isFinite(item.matchSeq) ? Number(item.matchSeq) : null)
      const anchorPhrase = typeof specificMatch?.anchorPhrase === 'string'
        ? specificMatch.anchorPhrase.trim().toLowerCase()
        : ''
      const prevCol = findChatColumn()
      const prevColText = prevCol ? (prevCol.textContent || '').slice(0, 120) : ''
      if (typeof openSessionRef.current === 'function') {
        await openSessionRef.current(item.sessionId, item.archived === true)
      }
      setCrossOpen(false)
      setWholePage(false)
      setIndex(0)
      setJumpStatus('切换会话…')

      const wait = ms => new Promise(r => setTimeout(r, ms))
      const probeDomLoadOlderBtn = () => {
        const col = findChatColumn() ?? document.body
        const buttons = col.querySelectorAll('button')
        for (const btn of buttons) {
          const txt = (btn.textContent || '').trim()
          if (txt.includes('加载更早') || /load\s+older/i.test(txt)) {
            if (btn.disabled || txt.includes('正在加载') || /loading/i.test(txt)) {
              return { status: 'busy', btn }
            }
            return { status: 'ready', btn }
          }
        }
        return { status: 'none', btn: null }
      }
      const pickBestHitIndex = hits => {
        if (!Array.isArray(hits) || hits.length === 0) return -1
        if (anchorPhrase) {
          for (let i = hits.length - 1; i >= 0; i -= 1) {
            const container = hits[i]?.startContainer?.parentElement?.closest?.('[data-chat-anchor-key], [data-reader-turn], [data-reader-anchor], p, div, li')
              ?? hits[i]?.startContainer?.parentElement
            const txt = (container?.textContent || '').replace(/\s+/g, ' ').toLowerCase()
            if (txt.includes(anchorPhrase)) return i
          }
          return -1
        }
        return hits.length - 1
      }
      const focusMatchedHit = async (hits, chosenIdx) => {
        if (jumpTokenRef.current !== token) return
        setJumpStatus('')
        const targetIdx = chosenIdx >= 0 && chosenIdx < hits.length ? chosenIdx : Math.max(0, hits.length - 1)
        const hitRange = hits[targetIdx]
        const scroller = findScroller()
        if (scroller) {
          scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: 0, bubbles: true, cancelable: true }))
        }
        setIndex(targetIdx)
        setRevision(v => v + 1)
        await wait(70)
        if (jumpTokenRef.current !== token) return
        setNavigation(v => v + 1)
        const anchorEl = hitRange?.startContainer?.parentElement?.closest?.('[data-chat-anchor-key], [data-reader-turn], [data-reader-anchor]')
        if (anchorEl && anchorEl.classList) {
          anchorEl.classList.remove('dsh-powertoys-outline-flash')
          void anchorEl.offsetWidth
          anchorEl.classList.add('dsh-powertoys-outline-flash')
          setTimeout(() => anchorEl.classList.remove('dsh-powertoys-outline-flash'), 1800)
        }
      }

      const locateExactMatch = async () => {
        // 1. Wait until the target session FINISHES its initial cold load
        //    (not merely mounting a "正在读取会话…" placeholder before the
        //    "加载更早记录" button appears — fixes the "need 2 clicks" race!).
        let sawReadySession = false
        for (let i = 0; i < 28; i += 1) {
          await wait(i < 4 ? 60 : 85)
          if (jumpTokenRef.current !== token) return
          const curCol = findChatColumn()
          if (!curCol) continue
          const fullSample = (curCol.textContent || '').slice(0, 220)
          const stillLoadingPlaceholder = fullSample.includes('正在读取会话') || fullSample.trim().length < 8
          const switched = curCol !== prevCol || fullSample.slice(0, 120) !== prevColText || i >= 3
          if (!switched || stillLoadingPlaceholder) continue

          const initialHits = collectRanges(curCol, targetQuery, 2000)
          const matchedIdx = pickBestHitIndex(initialHits)
          if (matchedIdx !== -1) {
            await focusMatchedHit(initialHits, matchedIdx)
            return
          }
          const btnProbe = probeDomLoadOlderBtn()
          if (btnProbe.status === 'ready' || btnProbe.status === 'busy') {
            sawReadySession = true
            break
          }
          if (i >= 16) {
            sawReadySession = true
            break
          }
        }

        const loader = loadSessionHistoryRef.current
        let canUseApi = typeof loader === 'function'
        let hasMore = true

        // 2. Direct jump via `loadThrough(targetSeq)` if available
        if (canUseApi && targetSeq !== null) {
          setJumpStatus('跳载历史…')
          try {
            const res = await loader(item.sessionId, { mode: 'through', seq: targetSeq })
            if (res && res.ok === false) canUseApi = false
            else if (res && res.hasMore === false) hasMore = false
          } catch { /* fallback to paging loop */ }
          for (let k = 0; k < 12; k += 1) {
            await wait(110)
            if (jumpTokenRef.current !== token) return
            const col = findChatColumn() ?? document.body
            const hits = collectRanges(col, targetQuery, 2000)
            const matchedIdx = pickBestHitIndex(hits)
            if (matchedIdx !== -1) {
              await focusMatchedHit(hits, matchedIdx)
              return
            }
          }
        }

        // 3. Deterministic paging loop (API `loadOlder` or DOM "加载更早记录" button)
        for (let page = 1; page <= 45 && hasMore; page += 1) {
          if (jumpTokenRef.current !== token) return
          setJumpStatus(`翻历史 ${page}…`)
          let usedDom = false
          if (canUseApi) {
            try {
              const res = await loader(item.sessionId, { mode: 'older' })
              if (res?.ok) {
                hasMore = res.hasMore !== false
              } else {
                canUseApi = false
              }
            } catch {
              canUseApi = false
            }
          }
          if (!canUseApi) {
            // Wait if initial cold load or previous page load is still in flight
            let probe = probeDomLoadOlderBtn()
            const waitLimit = (page === 1 && !sawReadySession) ? 24 : 42
            for (let w = 0; w < waitLimit && (probe.status === 'busy' || (page === 1 && probe.status === 'none' && w < 14)); w += 1) {
              await wait(70)
              if (jumpTokenRef.current !== token) return
              const col = findChatColumn() ?? document.body
              const quickHits = collectRanges(col, targetQuery, 2000)
              const qIdx = pickBestHitIndex(quickHits)
              if (qIdx !== -1) {
                await focusMatchedHit(quickHits, qIdx)
                return
              }
              probe = probeDomLoadOlderBtn()
            }
            if (probe.status !== 'ready') break
            probe.btn.click()
            usedDom = true
          }
          for (let k = 0; k < (usedDom ? 48 : 10); k += 1) {
            await wait(65)
            if (jumpTokenRef.current !== token) return
            const col = findChatColumn() ?? document.body
            const hits = collectRanges(col, targetQuery, 2000)
            const matchedIdx = pickBestHitIndex(hits)
            if (matchedIdx !== -1) {
              await focusMatchedHit(hits, matchedIdx)
              return
            }
            if (usedDom && k >= 2 && probeDomLoadOlderBtn().status !== 'busy') {
              break
            }
          }
        }

        // If an exact anchorPhrase wasn't matched (e.g. text formatting split across nodes),
        // still focus any available match in the loaded conversation.
        if (jumpTokenRef.current !== token) return
        const finalCol = findChatColumn() ?? document.body
        const fallbackHits = collectRanges(finalCol, targetQuery, 2000)
        if (fallbackHits.length > 0) {
          await focusMatchedHit(fallbackHits, fallbackHits.length - 1)
          return
        }
        setRevision(v => v + 1)
        setNavigation(v => v + 1)
        setJumpStatus('已载完毕')
        setTimeout(() => {
          if (jumpTokenRef.current === token) setJumpStatus('')
        }, 2200)
      }
      void locateExactMatch()
    }

    return React.createElement('div', {
      className: 'dsh-powertoys-cross-drawer-list-wrap',
    },
      React.createElement('div', { className: 'dsh-powertoys-outline-list' },
        ...visibleCrossItems.map(item => {
          const subMatches = Array.isArray(item.matches) ? item.matches : []
          const totalHits = Number.isInteger(item.matchCount) && item.matchCount > 0 ? item.matchCount : subMatches.length
          const hasMulti = subMatches.length > 1
          const isExpanded = expandedCrossId === item.sessionId
          return React.createElement('div', {
            key: item.sessionId,
            className: 'dsh-powertoys-cross-group',
            'data-expanded': isExpanded ? 'true' : 'false',
          },
            React.createElement('div', { className: 'dsh-powertoys-cross-row-wrap' },
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-cross-row',
                'data-powertoys-cross-item': item.sessionId,
                onClick: () => { void jumpToCrossHit(item, subMatches[0] ?? null) },
              },
                React.createElement('div', { className: 'dsh-powertoys-cross-head' },
                  React.createElement('b', { className: 'dsh-powertoys-cross-title' }, item.title || '未命名会话'),
                  item.archived
                    ? React.createElement('span', { className: 'dsh-powertoys-cross-badge is-archived' }, '已归档·点此恢复并跳转')
                    : null,
                  item.workspace
                    ? React.createElement('span', { className: 'dsh-powertoys-cross-badge' }, item.workspace)
                    : null,
                ),
                React.createElement('div', { className: 'dsh-powertoys-cross-snippet' },
                  renderHighlightedSnippet(item.snippet, query),
                ),
              ),
              hasMulti
                ? React.createElement('button', {
                    type: 'button',
                    className: 'dsh-powertoys-cross-expand',
                    'data-expanded': isExpanded ? 'true' : 'false',
                    'data-powertoys-cross-expand': item.sessionId,
                    title: isExpanded ? '收起该会话内全部命中位置' : `展开查看该会话内的 ${totalHits} 处命中上下文`,
                    onClick: event => {
                      event.stopPropagation()
                      setExpandedCrossId(cur => (cur === item.sessionId ? '' : item.sessionId))
                    },
                  }, `${isExpanded ? '▾' : '▸'} ${totalHits} 处`)
                : null,
            ),
            hasMulti && isExpanded
              ? React.createElement('div', {
                  className: 'dsh-powertoys-cross-sublist',
                  'data-powertoys-cross-sublist': item.sessionId,
                },
                  ...subMatches.map((m, mIdx) => React.createElement('button', {
                    key: `${item.sessionId}-m-${m.seq ?? mIdx}`,
                    type: 'button',
                    className: 'dsh-powertoys-cross-subrow',
                    onClick: () => { void jumpToCrossHit(item, m) },
                  },
                    React.createElement('span', { className: 'dsh-powertoys-cross-submeta' },
                      `${Number.isFinite(m.turn) ? `第 ${m.turn} 轮` : `#${mIdx + 1}`} · ${m.role === 'user' ? '提问' : '回复'}`,
                    ),
                    React.createElement('span', { className: 'dsh-powertoys-cross-subsnip' },
                      renderHighlightedSnippet(m.snippet, query),
                    ),
                  )),
                )
              : null,
          )
        }),
      ),
    )
                  })(),
        )
      : null,
    outlineAllowed && outlineOpen
      ? React.createElement('div', {
          className: 'dsh-powertoys-glass-popover dsh-powertoys-outline-drawer',
          role: 'region',
          'aria-label': '长会话大纲导航',
          'data-powertoys-outline-drawer': 'true',
        },
          React.createElement('div', { className: 'dsh-powertoys-glass-head' },
            React.createElement('span', { className: 'dsh-powertoys-glass-title' }, '会话大纲'),
            React.createElement('span', { className: 'dsh-powertoys-glass-pill' }, `${outlineItems.length} 项`),
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-glass-close',
              'aria-label': '收起大纲',
              onClick: () => setOutlineOpen(false),
            }, '×'),
          ),
          React.createElement('div', { className: 'dsh-powertoys-outline-filters' },
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-outline-filter',
              'data-powertoys-outline-filter': 'all',
              'data-active': outlineFilter === 'all' ? 'true' : 'false',
              onClick: () => setOutlineFilter('all'),
            }, `全部 (${outlineItems.length})`),
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-outline-filter',
              'data-powertoys-outline-filter': 'question',
              'data-active': outlineFilter === 'question' ? 'true' : 'false',
              onClick: () => setOutlineFilter('question'),
            }, `提问 (${questionCount})`),
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-outline-filter',
              'data-powertoys-outline-filter': 'error',
              'data-kind': 'error',
              'data-active': outlineFilter === 'error' ? 'true' : 'false',
              onClick: () => setOutlineFilter('error'),
            }, `报错 (${errorCount})`),
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-outline-filter',
              'data-powertoys-outline-filter': 'bookmark',
              'data-kind': 'bookmark',
              'data-active': outlineFilter === 'bookmark' ? 'true' : 'false',
              onClick: () => setOutlineFilter('bookmark'),
            }, `★ 书签 (${bookmarkCount})`),
          ),
          visibleOutline.length === 0
            ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' },
                outlineScopeFallback
                  ? '未找到聊天区容器 [data-chat-flow]，无法定位提问与报错节点。当前 DSH 版本可能已更改该结构，请升级插件。'
                  : outlineFilter === 'bookmark'
                    ? '暂无书签，点右侧星标即可收藏关键节点'
                    : outlineFilter === 'error'
                      ? '当前已加载消息中无报错节点'
                      : '当前会话暂无可导航的提问或报错节点',
              )
            : React.createElement('div', { className: 'dsh-powertoys-outline-list' },
                ...visibleOutline.map((item, idx) => {
                  const starred = bookmarkSet.has(item.bookmarkKey)
                  return React.createElement('div', {
                    key: `${item.kind}-${item.index}-${idx}`,
                    className: 'dsh-powertoys-outline-row',
                    'data-starred': starred ? 'true' : 'false',
                  },
                    React.createElement('button', {
                      type: 'button',
                      className: 'dsh-powertoys-outline-item',
                      'data-powertoys-outline-item': item.kind,
                      'data-kind': item.kind,
                      title: item.label,
                      onClick: () => jumpToOutlineItem(item),
                    },
                      React.createElement('span', { className: 'dsh-powertoys-outline-tag' }, item.tag),
                      React.createElement('span', { className: 'dsh-powertoys-outline-text' }, item.label),
                    ),
                    React.createElement('button', {
                      type: 'button',
                      className: 'dsh-powertoys-outline-star',
                      'data-powertoys-outline-star': item.bookmarkKey,
                      'data-starred': starred ? 'true' : 'false',
                      'aria-label': starred ? '取消书签' : '收藏到书签',
                      title: starred ? '取消书签' : '收藏到书签',
                      onClick: () => bookmarksStore.toggle(item.bookmarkKey),
                    }, React.createElement(StarIcon, { filled: starred })),
                  )
                }),
              ),
        )
      : null,
  )
}

/** Header magnifier that opens the find bar by pointer. */
export function FindButton() {
  const enabled = useFeatureEnabled('find')
  const hubMode = useHubMode()
  const concealed = useSlotConcealed('find')
  if (!enabled || hubMode) return null
  return React.createElement('button', {
    type: 'button',
    className: 'dsh-powertoys-icon',
    'data-pt-flight-id': 'find',
    style: concealed ? { visibility: 'hidden' } : undefined,
    title: '在会话中查找（Ctrl+Alt+Shift+F，或 Ctrl+Shift+F）',
    'aria-label': '在会话中查找',
    // Seed from the current selection so a highlighted phrase becomes the
    // query. The bar picks it up and selects the field for replacement.
    onClick: () => openFindBar(),
  }, React.createElement(SearchIcon))
}

/** Publish the find-open event, seeding from the current selection. */
export function openFindBar(opts = {}) {
  if (!isFeatureEnabled('find')) return
  const seed = typeof opts?.seed === 'string'
    ? opts.seed
    : (window.getSelection()?.toString() ?? '')
  window.dispatchEvent(new CustomEvent(FIND_OPEN_EVENT, {
    detail: { seed, openOutline: opts?.openOutline === true },
  }))
}

/**
 * Document-level Ctrl/Cmd+Shift+F fallback.
 *
 * Deliberately NOT routed through the shortcut registry: this listener needs
 * no registration, so the feature keeps working when a default binding is
 * refused, when the profile is web:linux (whose allowlist admits only three
 * combinations), or when another plugin claims the same chord later.
 * @param ctx - client root context, used for the effect's lifetime.
 */
export function scope_onKeydown(ctx) {
  ctx.effect(() => {
    const onKeyDown = event => {
      // When `find` is disabled, bail immediately without preventing default
      // or stopping propagation so native/host Ctrl/Cmd+Shift+F still works.
      if (!isFeatureEnabled('find')) return
      if (event.defaultPrevented) return
      if (event.isComposing || event.repeat) return
      const primary = event.ctrlKey || event.metaKey
      if (!primary || !event.shiftKey || event.altKey) return
      if (event.code !== 'KeyF') return
      event.preventDefault()
      event.stopPropagation()
      openFindBar()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, 'powertoys: find fallback binding')
}

/**
 * Whether a sidebar input is a usable, visible workspace-search candidate.
 * Hidden inputs (`type="hidden"`, `hidden` attr, `aria-hidden="true"`, CSS
 * display:none/visibility:hidden) must never contribute a query.
 */
function isUsableWorkspaceSearchInput(inp) {
  if (!inp) return false
  if (inp.hidden === true) return false
  const type = String(inp.getAttribute?.('type') ?? inp.type ?? '').trim().toLowerCase()
  if (type === 'hidden') return false
  if (typeof inp.getAttribute === 'function') {
    if (inp.getAttribute('hidden') !== null) return false
    if (String(inp.getAttribute('aria-hidden') ?? '').toLowerCase() === 'true') return false
  }
  const style = inp.style
  if (style && (style.display === 'none' || style.visibility === 'hidden')) return false
  return true
}

/**
 * Explicit search semantics: type="search" or placeholder/aria-label/title
 * containing 搜/找/search/filter.
 */
function workspaceInputHasSearchSemantics(inp) {
  if (!inp) return false
  const type = String(inp.getAttribute?.('type') ?? inp.type ?? '').trim().toLowerCase()
  if (type === 'search') return true
  const hint = `${String(inp.getAttribute?.('placeholder') ?? inp.placeholder ?? '')} ${String(inp.getAttribute?.('aria-label') ?? inp.getAttribute?.('title') ?? '')}`.toLowerCase()
  return /搜|找|search|filter/.test(hint)
}

/**
 * Extract the active query from DSH's native workspace sidebar search input
 * when a user clicks a search result item (`[role="treeitem"]` inside a
 * `[role="tree"]`). Returns `''` when the click is not on a search result.
 */
export function extractWorkspaceSearchQuery(targetEl, doc = document) {
  if (!targetEl || typeof targetEl.closest !== 'function') return ''
  if (targetEl.closest('button') !== null) return ''
  const item = targetEl.closest('[role="treeitem"]')
  if (item === null) return ''
  if (item.closest('.dsh-powertoys-find-wrap, .dsh-powertoys-hub-backdrop, .dsh-powertoys-glass-popover') !== null) {
    return ''
  }
  const tree = item.closest('[role="tree"]')
  if (tree === null) return ''

  const collectInputs = scope => {
    if (!scope || typeof scope.querySelectorAll !== 'function') return []
    const nodes = scope.querySelectorAll('input[type="search"], input[type="text"], input:not([type])')
    return Array.from(nodes).filter(inp => {
      if (inp.closest?.('.dsh-powertoys-find-wrap, .dsh-powertoys-hub-backdrop') !== null) return false
      return isUsableWorkspaceSearchInput(inp)
    })
  }

  const readNonEmpty = inputs => {
    const nonEmpty = inputs.filter(inp => typeof inp.value === 'string' && inp.value.trim() !== '')
    if (nonEmpty.length === 0) return ''
    if (nonEmpty.length > 1) {
      const semantic = nonEmpty.find(workspaceInputHasSearchSemantics)
      if (semantic) return semantic.value.trim()
    }
    return nonEmpty[0].value.trim()
  }

  let scope = tree.parentElement
  while (scope && scope !== doc.body && scope.tagName !== 'ASIDE' && scope.tagName !== 'NAV') {
    const inputs = collectInputs(scope)
    if (inputs.length > 0) {
      const value = readNonEmpty(inputs)
      if (value !== '') return value
      // An ancestor scope with inputs but no text yet: keep walking to the
      // sidebar container, which may already hold the real search field.
    }
    scope = scope.parentElement
  }
  if (scope) {
    return readNonEmpty(collectInputs(scope))
  }
  return ''
}

/**
 * Pure dismiss tracker for workspace-search -> FindBar auto-open suppression.
 * Ensures closing FindBar prevents the same sidebar query from immediately
 * re-opening it on the next session click until the user edits the search.
 */
export function createWorkspaceSearchDismissTracker() {
  // Track every dismissed query, not just the most recent one: the user can
  // close the FindBar after editing a query away from what the sidebar holds
  // (sidebar `foo`, FindBar edited to `bar` then closed). Dismissing both keeps
  // `foo` suppressed on the next session switch, while `getDismissedQuery()`
  // still reports the most recently dismissed query for compatibility.
  const dismissed = new Set()
  let lastDismissed = null

  const clearAll = () => {
    dismissed.clear()
    lastDismissed = null
  }

  return {
    isDismissed(query) {
      const q = String(query ?? '').trim()
      if (!q) return false
      return dismissed.has(q)
    },
    dismiss(query) {
      const q = String(query ?? '').trim()
      if (q === '') return null
      dismissed.add(q)
      lastDismissed = q
      return q
    },
    notifyInput(nextValue) {
      const v = String(nextValue ?? '').trim()
      if (v === '') {
        clearAll()
        return true
      }
      if (dismissed.size > 0 && !dismissed.has(v)) {
        clearAll()
        return true
      }
      return false
    },
    getDismissedQuery() {
      return lastDismissed
    },
    reset() {
      clearAll()
    },
  }
}

/**
 * Bridge DSH's native workspace sidebar search (`Ctrl+K`) into in-conversation
 * Find & Highlight: clicking any cross-session search result automatically
 * seeds the Find bar with the query once the target session renders, scrolls
 * to the match, and highlights every hit.
 */
export function scope_onWorkspaceSearchSync(ctx) {
  ctx.effect(() => {
    let pendingTimer = null
    let pendingObserver = null
    let pendingDeadline = 0
    const dismissTracker = createWorkspaceSearchDismissTracker()

    const cancelPending = () => {
      if (pendingTimer !== null) {
        clearTimeout(pendingTimer)
        pendingTimer = null
      }
      if (pendingObserver !== null) {
        try { pendingObserver.disconnect() } catch { /* ignore */ }
        pendingObserver = null
      }
    }

    const findSidebarSearchInput = () => {
      if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return null
      const inputs = Array.from(document.querySelectorAll('input[type="search"], input[type="text"], input:not([type])'))
        .filter(inp => isUsableWorkspaceSearchInput(inp))
      if (inputs.length === 0) return null
      const semantic = inputs.find(workspaceInputHasSearchSemantics)
      return semantic ?? inputs[0]
    }

    const onFindDismiss = event => {
      cancelPending()
      const eventQuery = typeof event?.detail?.query === 'string' ? event.detail.query.trim() : ''
      const sidebarInput = findSidebarSearchInput()
      const sidebarQuery = sidebarInput && typeof sidebarInput.value === 'string'
        ? sidebarInput.value.trim()
        : ''
      // Dismiss BOTH the FindBar query and the current sidebar search value:
      // the user may have edited the query inside FindBar (sidebar still holds
      // `foo`, FindBar closed with `bar`), and `foo` must stay suppressed when
      // switching sessions.
      if (eventQuery) dismissTracker.dismiss(eventQuery)
      if (sidebarQuery) dismissTracker.dismiss(sidebarQuery)
    }

    const onInputChanged = event => {
      const target = event?.target
      if (!target) return
      const tag = String(target.tagName || '').toUpperCase()
      if (tag !== 'INPUT') return
      if (target.closest?.('.dsh-powertoys-find-wrap, .dsh-powertoys-hub-backdrop')) return
      const value = typeof target.value === 'string' ? target.value : ''
      dismissTracker.notifyInput(value)
    }

    const scheduleSeedOpen = query => {
      if (dismissTracker.isDismissed(query)) return
      cancelPending()
      pendingDeadline = Date.now() + 2600
      const initialCol = findChatColumn()
      const initialLen = initialCol ? (initialCol.textContent?.length ?? 0) : 0

      const triggerNow = () => {
        cancelPending()
        if (dismissTracker.isDismissed(query)) return
        if (!isFeatureEnabled('find')) return
        if (findPrefsStore.getSnapshot().value.workspaceSync === false) return
        openFindBar({ seed: query, openOutline: false })
      }

      const tryCheck = () => {
        if (dismissTracker.isDismissed(query)) {
          cancelPending()
          return
        }
        const col = findChatColumn()
        const text = col?.textContent ?? ''
        const lower = text.toLowerCase()
        if (lower.includes(query.toLowerCase()) || Date.now() >= pendingDeadline) {
          triggerNow()
          return
        }
        if (col && text.length > 0 && text.length !== initialLen) {
          pendingTimer = setTimeout(triggerNow, 180)
          return
        }
        pendingTimer = setTimeout(tryCheck, 220)
      }

      if (typeof MutationObserver === 'function' && document.body) {
        try {
          pendingObserver = new MutationObserver(() => {
            if (dismissTracker.isDismissed(query)) {
              cancelPending()
              return
            }
            const col = findChatColumn()
            if (col && (col.textContent ?? '').toLowerCase().includes(query.toLowerCase())) {
              if (pendingTimer !== null) clearTimeout(pendingTimer)
              pendingTimer = setTimeout(triggerNow, 120)
            }
          })
          pendingObserver.observe(document.body, { childList: true, subtree: true })
        } catch {
          pendingObserver = null
        }
      }

      pendingTimer = setTimeout(tryCheck, 260)
    }

    const onClick = event => {
      if (!isFeatureEnabled('find')) return
      if (findPrefsStore.getSnapshot().value.workspaceSync === false) return
      const query = extractWorkspaceSearchQuery(event.target, document)
      if (!query) return
      if (dismissTracker.isDismissed(query)) return
      scheduleSeedOpen(query)
    }

    if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') {
      return undefined
    }
    document.addEventListener('click', onClick, true)
    document.addEventListener('input', onInputChanged, true)
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener(FIND_DISMISS_EVENT, onFindDismiss)
    }
    return () => {
      cancelPending()
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('input', onInputChanged, true)
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener(FIND_DISMISS_EVENT, onFindDismiss)
      }
    }
  }, 'powertoys: workspace search highlight bridge')
}
