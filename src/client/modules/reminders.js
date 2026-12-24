// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Module ⑪: Background completion notifications & customizable taskbar/favicon badge (`reminders`).
 *
 * Bridges DSH's native session status snapshot (`completionUnread` & `pendingInteraction`)
 * into three complementary channels via `notifyBus`:
 *   1. Native OS toast notification (`new Notification`, opt-in so it never collides with `dsh-pet`).
 *   2. Web dynamic Canvas Favicon dot + document title marker (custom color & size).
 *   3. Windows Desktop taskbar overlay dot via authenticated `POST /powertoys/badge`
 *      (`ITaskbarList3::SetOverlayIcon`, custom color & size, zero terminal flash).
 */
import { useEffect, useRef, useState } from '../react.js'
import { hostRouteUrl } from '../constants.js'
import {
  isFeatureEnabled,
  remindersPrefsStore,
  useFeatureEnabled,
  useRemindersPrefs,
} from '../stores/config.js'
import { hubBridgeStore } from '../stores/hub-bridge.js'
import { notifyBus } from '../stores/notify-bus.js'
import { claimCrossTabNotification } from '../utils/tab-sync.js'
import { watchdogAlertsStore } from './watchdog.js'

const BADGE_SIZE_DIAMETER = { sm: 14, md: 20, lg: 26 }
const FAVICON_SIZE_RATIO = { sm: 0.30, md: 0.42, lg: 0.54 }

let originalFaviconHref = null
let originalDocTitle = null
let faviconApplied = false

function resolveBadgePx(size) {
  if (typeof size === 'string' && size in BADGE_SIZE_DIAMETER) return BADGE_SIZE_DIAMETER[size]
  const n = Number(size)
  if (Number.isFinite(n)) return Math.max(10, Math.min(30, Math.round(n)))
  return 20
}

function resolveFaviconRatio(size) {
  if (typeof size === 'string' && size in FAVICON_SIZE_RATIO) return FAVICON_SIZE_RATIO[size]
  const px = resolveBadgePx(size)
  return Math.max(0.24, Math.min(0.58, px / 48))
}

function getOrCreateFaviconLink() {
  if (typeof document === 'undefined' || !document.head) return null
  let link = document.querySelector('link[rel~="icon"]')
  if (link === null) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
  }
  return link
}

/**
 * Draw a crisp customizable circle badge onto the page's favicon (Web / tab fallback)
 * and prepend a subtle `●` marker to `document.title`.
 */
export function applyFaviconBadge(active, color = '#22c55e', size = 'md') {
  if (typeof document === 'undefined') return false
  const link = getOrCreateFaviconLink()

  if (!active) {
    if (faviconApplied) {
      if (link !== null && originalFaviconHref !== null) {
        link.href = originalFaviconHref
      }
      if (originalDocTitle !== null && document.title.startsWith('● ')) {
        document.title = document.title.slice(2)
      }
      faviconApplied = false
    }
    return true
  }

  if (!faviconApplied) {
    originalFaviconHref = link ? link.getAttribute('href') || '' : ''
    originalDocTitle = document.title || ''
  }

  if (typeof document.title === 'string' && !document.title.startsWith('● ')) {
    document.title = `● ${document.title}`
  }

  if (link === null || typeof document.createElement !== 'function') {
    faviconApplied = true
    return false
  }

  try {
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 64
    const ctx = canvas.getContext?.('2d')
    if (!ctx) {
      faviconApplied = true
      return false
    }
    const drawDot = () => {
      const r = Math.round(64 * resolveFaviconRatio(size) * 0.5)
      const cx = 64 - r - 4
      const cy = 64 - r - 4
      ctx.beginPath()
      ctx.arc(cx, cy, r + 3, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255,255,255,0.92)'
      ctx.fill()
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
      link.href = canvas.toDataURL('image/png')
      faviconApplied = true
    }

    if (originalFaviconHref && typeof Image === 'function') {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => {
        ctx.clearRect(0, 0, 64, 64)
        ctx.drawImage(img, 0, 0, 64, 64)
        drawDot()
      }
      img.onerror = () => {
        ctx.clearRect(0, 0, 64, 64)
        drawDot()
      }
      img.src = originalFaviconHref
    } else {
      ctx.clearRect(0, 0, 64, 64)
      drawDot()
    }
    return true
  } catch {
    faviconApplied = true
    return false
  }
}

/**
 * Push a taskbar overlay dot / Win11 four-state progress bar update to the
 * Windows Desktop host (`/powertoys/badge`).
 * Fails silently on web / unsupported platforms.
 *
 * @param {'set'|'clear'|'state'|'focus'} action
 * @param {object} [prefs] reminders preferences
 * @param {string} [description] accessible description for the overlay icon
 * @param {object} [options] optional `{ color, progressState, progressValue, flash }`
 */
export async function syncHostTaskbarBadge(action, prefs = remindersPrefsStore.getSnapshot().value, description = 'DSH 后台提醒', options = {}) {
  const safeAction = action === 'clear'
    ? 'clear'
    : (action === 'focus' ? 'focus' : (action === 'state' ? 'state' : 'set'))
  const payload = {
    action: safeAction,
    color: options?.color !== undefined ? options.color : prefs.badgeColor,
    size: resolveBadgePx(prefs.badgeSize),
    description,
  }
  if (options?.progressState !== undefined) payload.progressState = options.progressState
  if (options?.progressValue !== undefined) payload.progressValue = options.progressValue
  if (options?.flash !== undefined) payload.flash = options.flash === true
  try {
    const res = await fetch(hostRouteUrl('powertoys/badge'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const body = await res.json().catch(() => null)
    return body ?? { ok: res.ok, supported: false }
  } catch {
    return { ok: false, supported: false, error: 'badge route unavailable' }
  }
}

/**
 * Pure decision function mapping the combined session state into the Win11
 * taskbar four-state progress bar (`TBPFLAG`) + gentle tray flash.
 *
 * Priority order (first match wins):
 *   1. progress bar disabled          -> none
 *   2. watchdog critical alert        -> error (100%)
 *   3. pending approval prompt        -> paused (100%) + optional gentle flash
 *   4. background running session     -> indeterminate
 *   5. idle                           -> none
 */
export function resolveTaskbarVisualState({
  hasWatchdogError = false,
  hasPendingApproval = false,
  hasRunningSession = false,
  progressEnabled = true,
  flashOnApproval = false,
} = {}) {
  if (progressEnabled === false) {
    return { progressState: 'none', progressValue: 0, flash: false }
  }
  if (hasWatchdogError) {
    return { progressState: 'error', progressValue: 100, flash: false }
  }
  if (hasPendingApproval) {
    return { progressState: 'paused', progressValue: 100, flash: Boolean(flashOnApproval) }
  }
  if (hasRunningSession) {
    return { progressState: 'indeterminate', progressValue: 0, flash: false }
  }
  return { progressState: 'none', progressValue: 0, flash: false }
}

/**
 * Fire a native OS toast notification (`window.Notification`), optionally
 * focusing the window and navigating to the target session on click.
 */
export async function sendNativeNotification({ title, body, sessionId, openSession, force = false }) {
  if (typeof window === 'undefined' || typeof window.Notification !== 'function') {
    return { ok: false, reason: 'unsupported' }
  }
  let perm = window.Notification.permission
  if (perm === 'default' && force) {
    try {
      perm = await window.Notification.requestPermission()
    } catch {
      return { ok: false, reason: 'denied' }
    }
  }
  if (perm !== 'granted') {
    return { ok: false, reason: perm }
  }
  try {
    // Do NOT pass a long or reused `tag`: Windows 10/11 ToastNotification silently
    // drops or replaces banners without re-popping when `tag` exceeds WinRT limits
    // or repeats across turns in the same session.
    const opts = {}
    if (body) opts.body = String(body).slice(0, 200)
    const n = new window.Notification(String(title || 'DSH PowerToys'), opts)
    n.onclick = () => {
      if (sessionId && typeof openSession === 'function') {
        try { openSession(sessionId) } catch { /* ignore */ }
      }
      try { window.focus() } catch { /* ignore */ }
      void syncHostTaskbarBadge('focus')
      try { n.close() } catch { /* ignore */ }
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, reason: String(err?.message ?? err) }
  }
}

/**
 * Manual test helpers exposed for Settings & Command Hub.
 */
export async function testReminderBadge(prefs = remindersPrefsStore.getSnapshot().value) {
  applyFaviconBadge(true, prefs.badgeColor, prefs.badgeSize)
  return syncHostTaskbarBadge('set', prefs, 'DSH PowerToys 测试圆点')
}

export async function clearReminderBadge(prefs = remindersPrefsStore.getSnapshot().value) {
  applyFaviconBadge(false, prefs.badgeColor, prefs.badgeSize)
  return syncHostTaskbarBadge('clear', prefs, '')
}

export function isWindowFocused() {
  if (typeof document === 'undefined') return true
  if (document.visibilityState === 'hidden') return false
  if (typeof document.hasFocus === 'function') {
    return document.hasFocus()
  }
  return true
}

/**
 * Pure transition detector for RemindersRuntime (exported for unit tests).
 *
 * Detects newly completed turns BOTH when DSH marks a non-active session as
 * `completionUnread` (even while DSH is focused in the foreground!) AND when
 * the currently viewed session finishes running (`running: true -> false`)
 * while the DSH window is blurred/minimized.
 */
export function evaluateReminderTransition({
  prevRunning,
  nowRunning,
  prevUnread,
  nowUnread,
  prevPending,
  nowPending,
  windowFocused,
}) {
  const finishedIds = []
  for (const id of prevRunning) {
    if (!nowRunning.has(id)) finishedIds.push(id)
  }
  for (const id of nowUnread) {
    if (!prevUnread.has(id) && !finishedIds.includes(id)) {
      finishedIds.push(id)
    }
  }
  const newPendingIds = []
  for (const id of nowPending) {
    if (!prevPending.has(id)) newPendingIds.push(id)
  }

  const finishedWhileBlurred = !windowFocused
    ? finishedIds.filter(id => !nowUnread.has(id))
    : []
  const finishedBackground = finishedIds.filter(id => nowUnread.has(id) || !windowFocused)
  return {
    finishedIds,
    finishedBackground,
    finishedWhileBlurred,
    newPendingIds,
    hasBackgroundAlert: finishedBackground.length > 0 || nowUnread.size > 0 || nowPending.size > 0,
  }
}

/**
 * Decide whether the taskbar / favicon dot should remain lit:
 *   - Stays lit as long as ANY DSH native unread green dot (`nowUnread`) or
 *     pending interaction (`nowPending`) exists, EVEN when DSH is focused.
 *   - Also stays lit for `blurredDone` (active session finished while window
 *     was blurred/minimized) until the user returns focus to DSH.
 */
export function shouldKeepBadgeLit({ nowUnread, nowPending, blurredDone }) {
  return (nowUnread?.size ?? 0) > 0
    || (nowPending?.size ?? 0) > 0
    || (blurredDone?.size ?? 0) > 0
}

/**
 * Headless runtime mounted in `shell.overlay`.
 * Watches DSH session status transitions (`running: true -> false`,
 * `completionUnread`, and `pendingInteraction`), emits normalized events on
 * `notifyBus`, fires opt-in OS toast notifications, and keeps Windows taskbar /
 * Web favicon badges synchronized with native unread dots.
 */
export function RemindersRuntime({ useSessionStatus, useSessions, openSession, getSessionTitle }) {
  const enabled = useFeatureEnabled('reminders')
  const prefs = useRemindersPrefs()
  const [watchdogCritical, setWatchdogCritical] = useState(() => watchdogAlertsStore.hasCritical())

  const statusSummary = useSessionStatus(snapshot => {
    const runningIds = []
    const unreadIds = []
    const pendingIds = []
    if (snapshot && typeof snapshot.entries === 'function') {
      for (const [id, st] of snapshot.entries()) {
        if (st?.running === true) runningIds.push(id)
        if (st?.completionUnread === true) unreadIds.push(id)
        if (st?.pendingInteraction !== undefined) pendingIds.push(id)
      }
    }
    runningIds.sort()
    unreadIds.sort()
    pendingIds.sort()
    return `${runningIds.join(',')}|${unreadIds.join(',')}|${pendingIds.join(',')}`
  })

  // Watchdog alerts are published by `WatchdogOverlay` into an in-memory
  // store; subscribe read-only so the taskbar progress bar can show the red
  // `error` state without opening a second SSE stream.
  useEffect(() => {
    const sync = () => setWatchdogCritical(watchdogAlertsStore.hasCritical())
    sync()
    return watchdogAlertsStore.subscribe(sync)
  }, [])

  const sessionsById = typeof useSessions === 'function'
    ? useSessions(state => state?.byId ?? null)
    : null

  const prevRunningRef = useRef(new Set())
  const prevUnreadRef = useRef(new Set())
  const prevPendingRef = useRef(new Set())
  const blurredDoneRef = useRef(new Set())
  const badgeActiveRef = useRef(false)
  const taskbarVisualRef = useRef(null)
  const focusedRef = useRef(isWindowFocused())
  const sessionsRef = useRef(sessionsById)
  const openSessionRef = useRef(openSession)
  const getSessionTitleRef = useRef(getSessionTitle)
  sessionsRef.current = sessionsById
  openSessionRef.current = openSession
  getSessionTitleRef.current = getSessionTitle

  const titleOf = sessionId => {
    if (typeof getSessionTitleRef.current === 'function') {
      const fromSvc = String(getSessionTitleRef.current(sessionId) || '').trim()
      if (fromSvc) return fromSvc
    }
    const row = sessionsRef.current?.[sessionId]
    const fromSessions = String(row?.title || row?.name || '').trim()
    if (fromSessions) return fromSessions
    const bridge = hubBridgeStore.getSnapshot()
    if (bridge.sessionId === sessionId && bridge.sessionTitle) return bridge.sessionTitle
    return '当前会话'
  }

  // Track window focus/blur accurately on Electron Desktop. Returning focus
  // clears ONLY `blurredDoneRef` (the active session the user is now viewing),
  // NEVER clearing the taskbar dot while any native unread green dot remains!
  useEffect(() => {
    const markFocused = () => {
      focusedRef.current = true
      if (blurredDoneRef.current.size > 0) {
        blurredDoneRef.current.clear()
      }
      if (!isFeatureEnabled('reminders')) return
      const curPrefs = remindersPrefsStore.getSnapshot().value
      if (!curPrefs.badgeEnabled) return
      const stillNeedsBadge = shouldKeepBadgeLit({
        nowUnread: prevUnreadRef.current,
        nowPending: prevPendingRef.current,
        blurredDone: blurredDoneRef.current,
      })
      if (!stillNeedsBadge && curPrefs.badgeAutoClearOnFocus && badgeActiveRef.current) {
        badgeActiveRef.current = false
        applyFaviconBadge(false, curPrefs.badgeColor, curPrefs.badgeSize)
        // Only clear the overlay dot; the four-state progress bar is re-synced
        // by the main effect from the live session/watchdog state.
        taskbarVisualRef.current = null
        void syncHostTaskbarBadge('clear', curPrefs, '')
      }
    }
    const markBlurred = () => {
      focusedRef.current = false
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') markBlurred()
      else if (isWindowFocused()) markFocused()
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('focus', markFocused)
      window.addEventListener('blur', markBlurred)
    }
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', onVisibility)
    }
    return () => {
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('focus', markFocused)
        window.removeEventListener('blur', markBlurred)
      }
      if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('visibilitychange', onVisibility)
      }
    }
  }, [])

  // Detect newly completed sessions (`running: true -> false` or `completionUnread`)
  // and newly opened pending prompts, and keep the taskbar dot strictly synced
  // with native unread green dots + pending prompts + blurred active completions.
  useEffect(() => {
    const [runningPart = '', unreadPart = '', pendingPart = ''] = String(statusSummary || '').split('|')
    const nowRunning = new Set(runningPart ? runningPart.split(',') : [])
    const nowUnread = new Set(unreadPart ? unreadPart.split(',') : [])
    const nowPending = new Set(pendingPart ? pendingPart.split(',') : [])

    const windowFocused = focusedRef.current && isWindowFocused()
    const transition = evaluateReminderTransition({
      prevRunning: prevRunningRef.current,
      nowRunning,
      prevUnread: prevUnreadRef.current,
      nowUnread,
      prevPending: prevPendingRef.current,
      nowPending,
      windowFocused,
    })

    for (const id of transition.finishedWhileBlurred) {
      blurredDoneRef.current.add(id)
    }
    for (const id of nowRunning) {
      blurredDoneRef.current.delete(id)
    }

    prevRunningRef.current = nowRunning
    prevUnreadRef.current = nowUnread
    prevPendingRef.current = nowPending

    if (!enabled) {
      blurredDoneRef.current.clear()
      if (badgeActiveRef.current) {
        badgeActiveRef.current = false
        applyFaviconBadge(false, prefs.badgeColor, prefs.badgeSize)
        void syncHostTaskbarBadge('clear', prefs, '', { progressState: 'none' })
      }
      taskbarVisualRef.current = null
      return
    }

    for (const id of transition.finishedIds) {
      const title = titleOf(id)
      const isBg = nowUnread.has(id) || !windowFocused
      notifyBus.emit({
        type: 'turn-completed',
        sessionId: id,
        sessionTitle: title,
        title: `${title} · 已完成`,
        summary: '本轮输出已完成，点击返回查看。',
        level: 'ok',
      })
      if (prefs.systemNotifyEnabled && (!prefs.systemNotifyOnlyHidden || isBg)) {
        if (claimCrossTabNotification(`toast:done:${id}`, 10000)) {
          void sendNativeNotification({
            title: `${title} · 已完成`,
            body: '本轮输出已完成，点击直达该会话。',
            sessionId: id,
            openSession: openSessionRef.current,
            force: true,
          })
        }
      }
    }

    for (const id of transition.newPendingIds) {
      const title = titleOf(id)
      const isBg = nowUnread.has(id) || !windowFocused
      notifyBus.emit({
        type: 'approval-needed',
        sessionId: id,
        sessionTitle: title,
        title: `${title} · 等待确认`,
        summary: '会话正在等待你确认审批或回答提问。',
        level: 'warn',
      })
      if (prefs.systemNotifyEnabled && (!prefs.systemNotifyOnlyHidden || isBg)) {
        if (claimCrossTabNotification(`toast:pending:${id}`, 10000)) {
          void sendNativeNotification({
            title: `${title} · 等待确认`,
            body: '会话正在等待你确认审批或回答提问，点击直达。',
            sessionId: id,
            openSession: openSessionRef.current,
            force: true,
          })
        }
      }
    }

    const wantBadge = prefs.badgeEnabled && shouldKeepBadgeLit({
      nowUnread,
      nowPending,
      blurredDone: blurredDoneRef.current,
    })

    if (wantBadge) {
      badgeActiveRef.current = true
      applyFaviconBadge(true, prefs.badgeColor, prefs.badgeSize)
    } else if (badgeActiveRef.current) {
      badgeActiveRef.current = false
      applyFaviconBadge(false, prefs.badgeColor, prefs.badgeSize)
    }

    // Win11 four-state taskbar progress bar + gentle approval flash. Host
    // spawns a helper process per update, so dedupe strictly on the combined
    // visual signature (dot + progress + flash).
    const visual = resolveTaskbarVisualState({
      hasWatchdogError: watchdogCritical,
      hasPendingApproval: nowPending.size > 0,
      hasRunningSession: nowRunning.size > 0,
      progressEnabled: prefs.taskbarProgressEnabled !== false,
      flashOnApproval: prefs.taskbarFlashOnApproval !== false,
    })
    const visualSignature = `${wantBadge ? 1 : 0}|${visual.progressState}|${visual.progressValue}|${visual.flash ? 1 : 0}|${prefs.badgeColor}|${prefs.badgeSize}`
    const isIdleInitial = taskbarVisualRef.current === null
      && !wantBadge
      && visual.progressState === 'none'
      && visual.flash !== true
    if (visualSignature !== taskbarVisualRef.current && !isIdleInitial) {
      taskbarVisualRef.current = visualSignature
      if (wantBadge) {
        void syncHostTaskbarBadge(
          'set',
          prefs,
          nowPending.size > 0 ? 'DSH 有待确认操作' : 'DSH 有未读完成会话',
          {
            progressState: visual.progressState,
            progressValue: visual.progressValue,
            flash: visual.flash,
          },
        )
      } else if (visual.progressState !== 'none' || visual.flash) {
        // No dot, but progress bar / flash still wanted: clear the dot and
        // keep the progress bar in sync via `state`.
        void syncHostTaskbarBadge('state', prefs, '', {
          color: 'clear',
          progressState: visual.progressState,
          progressValue: visual.progressValue,
          flash: visual.flash,
        })
      } else {
        void syncHostTaskbarBadge('clear', prefs, '', { progressState: 'none' })
      }
    } else if (isIdleInitial) {
      taskbarVisualRef.current = visualSignature
    }
  }, [
    enabled,
    statusSummary,
    watchdogCritical,
    prefs.systemNotifyEnabled,
    prefs.systemNotifyOnlyHidden,
    prefs.badgeEnabled,
    prefs.badgeColor,
    prefs.badgeSize,
    prefs.badgeAutoClearOnFocus,
    prefs.taskbarProgressEnabled,
    prefs.taskbarFlashOnApproval,
  ])

  // Clean up on unmount.
  useEffect(() => () => {
    if (badgeActiveRef.current) {
      badgeActiveRef.current = false
      applyFaviconBadge(false)
    }
    if (taskbarVisualRef.current !== null) {
      taskbarVisualRef.current = null
      void syncHostTaskbarBadge('clear', remindersPrefsStore.getSnapshot().value, '', { progressState: 'none' })
    }
  }, [])

  return null
}
