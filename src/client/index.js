// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Client plugin assembly: registers slots, overlays, settings, and shortcuts.
 */
import {
  ALERT_ID,
  BADGE_ID,
  COMPOSER_HUB_ID,
  COMPOSER_SNIPPETS_ID,
  COMPOSER_TURNEND_ID,
  EXPLORER_ID,
  EXPORT_MD_ID,
  FIND_BAR_ID,
  FIND_ID,
  FLIGHT_OVERLAY_ID,
  HEADER_BRIDGE_ID,
  HUB_OVERLAY_ID,
  RELOAD_ID,
  REMINDERS_ID,
  REMOTE_NOTIFY_ID,
  TURNEND_ID,
  WATCHDOG_ID,
} from './constants.js'
import { ensureStyle } from './styles.js'
import { isFeatureEnabled, layoutPrefsStore } from './stores/config.js'
import { openCommandHub } from './stores/hub-bridge.js'
import { ExplorerButton } from './modules/explorer.js'
import { ReloadButton } from './modules/reload.js'
import { FindBar, FindButton, openFindBar, scope_onKeydown, scope_onWorkspaceSearchSync } from './modules/find.js'
import { ExportMdButton } from './modules/export-md.js'
import { PowerToysBadge } from './modules/duration.js'
import { AlertRuntime } from './modules/alert.js'
import { TurnEndComposerControls, TurnEndRuntime } from './modules/turn-end.js'
import { WatchdogOverlay } from './modules/watchdog.js'
import { SnippetsComposerButton } from './modules/snippets.js'
import { RemindersRuntime } from './modules/reminders.js'
import { RemoteNotifyRuntime } from './modules/remote-notify.js'
import { CommandHubModal, HubComposerButton, SessionHeaderBridge, scope_onHubKeydown } from './modules/hub.js'
import { LayoutFlightOverlay } from './modules/layout-flight.js'
import { withSlotErrorBoundary } from './components/error-boundary.js'
import { PowerToysSettings } from './settings.js'

/**
 * Timer of the currently visible notice, so a new message can retire the old
 * one instead of stacking a second fixed-position div on top of it.
 */
let noticeTimer = null

/**
 * Show a short visible notice so a failed action is never silent.
 * Pure DOM, no dependency on any host service (which may be the thing that
 * failed). Falls back to the console when there is no document.
 *
 * Only one notice is ever on screen: the previous element (if any) is removed
 * before the new one is inserted, together with its dismissal timer. Without
 * that, two failures in quick succession leave two identical fixed divs at
 * `bottom:32px`, overlapping into an unreadable smear.
 *
 * @param message - text to show.
 */
function showPowertoysNotice(message) {
  try {
    if (typeof document === 'undefined' || !document.body) return
    // Retire the previous notice and its timer first, so a rapid second
    // failure replaces the message rather than doubling the banner.
    try {
      if (noticeTimer !== null) {
        clearTimeout(noticeTimer)
        noticeTimer = null
      }
      const previous = typeof document.querySelectorAll === 'function'
        ? document.querySelectorAll('[data-powertoys-notice]')
        : null
      if (previous) {
        for (const stale of Array.from(previous)) {
          try { stale.remove() } catch { /* already gone */ }
        }
      }
    } catch { /* a hostile DOM must not block the new notice */ }
    const el = document.createElement('div')
    el.setAttribute('data-powertoys-notice', 'true')
    el.setAttribute('role', 'alert')
    el.textContent = `PowerToys：${String(message).slice(0, 300)}`
    el.style.cssText = 'position:fixed;left:50%;bottom:32px;transform:translateX(-50%);z-index:2147483000;max-width:min(560px,86vw);padding:10px 16px;border-radius:10px;background:#3b1d1d;color:#ffd9d9;border:1px solid #a94442;font:13px/1.5 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35)'
    document.body.appendChild(el)
    noticeTimer = setTimeout(() => {
      noticeTimer = null
      try { el.remove() } catch { /* gone */ }
    }, 6000)
  } catch { /* never let the notice itself throw */ }
}
/**
 * @param ctx - client root context.
 */
export function apply(ctx) {
  ensureStyle()
  // Optional child injection captures the live Cordis `sessions` service when
  // available (matching `dsh-conversation-navigator`) without blocking plugin
  // activation when running in minimal or mocked environments.
  let injectedSessions = null
  if (typeof ctx.inject === 'function') {
    try {
      ctx.inject(['sessions'], scope => {
        injectedSessions = scope.sessions ?? scope.get?.('sessions') ?? null
        if (typeof scope.effect === 'function') {
          scope.effect(() => () => { injectedSessions = null })
        }
      })
    } catch { /* ignore */ }
  }
  const getSessionsService = () => injectedSessions ?? ctx.get?.('sessions') ?? null
  /**
   * Read a Cordis service without ever touching the context proxy's direct
   * property access.
   *
   * `ctx.<service>` is a proxy trap that THROWS `cannot get property "x"
   * without inject` when the fiber did not declare it in `inject`. Inside a
   * React event handler that throw is swallowed by React and the button simply
   * does nothing — the exact "跳转会话没有反应" symptom. `ctx.get()` reads the
   * same store without that requirement and returns undefined instead.
   *
   * @param name - service name.
   * @returns the service, or null when absent.
   */
  const getService = name => {
    try {
      const viaGet = ctx.get?.(name)
      if (viaGet !== undefined && viaGet !== null) return viaGet
    } catch {
      // `ctx.get` itself is absent or refused; fall through to the guarded read.
    }
    // Last resort for hosts/stubs that expose the service as a plain property.
    // The direct read is wrapped because on a real Cordis context it throws
    // when the fiber did not declare `inject`.
    try {
      return ctx[name] ?? null
    } catch {
      return null
    }
  }
  /**
   * Inject a slot, isolating its failure.
   *
   * `engines.dsh` already blocks hosts older than 0.2.2 before this code runs,
   * so this is not old-host tolerance. Slot names are UI contracts with no
   * version bound: a *newer* host may rename or drop one, and an unrelated
   * plugin bug can throw here too. Without isolation that aborts `apply` and
   * the entire plugin UI disappears — including the settings page, which is
   * exactly where the user would go to find out why. Losing one slot's buttons
   * is acceptable; losing all of them is not.
   *
   * @param name - slot name.
   * @param factory - generator/function yielding registrations.
   */
  const injectSlot = (name, factory) => {
    try {
      ctx.slots.inject(name, factory)
    } catch (error) {
      console.warn(`[powertoys] 插槽 ${name} 注入失败，该处按钮将不显示，其余功能继续：${String(error?.message ?? error)}`)
    }
  }
  const registerIsolatedSlot = (spec, component, opts) => ctx.slots.register(
    spec,
    withSlotErrorBoundary(spec.id, component, opts),
  )
  injectSlot('conversation.session.header.utilities', function* () {
    // A fresh id per entry adds a cell beside the shipped utilities rather
    // than replacing one. Ascending order puts explorer left of the badge.
    yield registerIsolatedSlot(
      { name: 'conversation.session.header.utilities', id: HEADER_BRIDGE_ID, order: 45 },
      SessionHeaderBridge,
    )
    yield registerIsolatedSlot(
      { name: 'conversation.session.header.utilities', id: EXPLORER_ID, order: 50 },
      ExplorerButton,
    )
    yield registerIsolatedSlot(
      { name: 'conversation.session.header.utilities', id: BADGE_ID, order: 60 },
      PowerToysBadge,
    )
    yield registerIsolatedSlot(
      { name: 'conversation.session.header.utilities', id: FIND_ID, order: 70 },
      FindButton,
    )
    yield registerIsolatedSlot(
      { name: 'conversation.session.header.utilities', id: EXPORT_MD_ID, order: 75 },
      ExportMdButton,
    )
    // Last in the row, so it reads as "and one more thing" rather than
    // competing with the feature buttons.
    yield registerIsolatedSlot(
      { name: 'conversation.session.header.utilities', id: RELOAD_ID, order: 80 },
      ReloadButton,
    )
  })
  // Two overlay entries in ONE activation: `slots.inject` is a one-shot
  // activation per slot, so two separate calls would race for the same slot
  // instead of adding a second cell to it.
  injectSlot('shell.overlay', function* () {
    /**
     * Jump to a workspace session through whatever `uiWorkspace` exposes.
     *
     * Every failure path is made visible (notice + console warning); there is
     * deliberately no return value. It used to return `{ ok, reason }`, but no
     * caller — the watchdog button, the native-notification click, and the
     * completion/approval reminders — ever read it, and the reminder paths
     * `await` this function, so a resolved object only ever looked like a
     * result nobody consumed.
     *
     * @param sessionId - target session id.
     */
    const openWorkspaceSession = sessionId => {
      if (!sessionId) return
      const ws = getService('uiWorkspace')
      const opener = typeof ws?.openSession === 'function'
        ? 'openSession'
        : (typeof ws?.open === 'function' ? 'open' : null)
      if (!opener) {
        const reason = ws ? 'uiWorkspace 服务存在，但没有 openSession 方法（可能被其他插件替换或宿主版本变更）' : '未找到 uiWorkspace 服务（宿主未提供或尚未就绪）'
        console.warn(`[powertoys] 跳转会话失败：${reason}`)
        showPowertoysNotice(`无法跳转到该会话：${reason}`)
        return
      }
      try {
        ws[opener](sessionId)
      } catch (error) {
        const reason = String(error?.message ?? error)
        console.warn(`[powertoys] 跳转会话抛出异常：${reason}`)
        showPowertoysNotice(`跳转会话失败：${reason}`)
      }
    }
    const resolveSessionTitle = sessionId => {
      if (!sessionId) return ''
      const sessionsSvc = getSessionsService()
      const row = sessionsSvc?.list?.getSnapshot?.()?.byId?.[sessionId]
      const title = typeof row?.title === 'string' ? row.title.trim() : ''
      return title
    }
    const resolveSessionMeta = sessionId => {
      if (!sessionId) return null
      const sessionsSvc = getSessionsService()
      const byId = sessionsSvc?.list?.getSnapshot?.()?.byId ?? null
      const row = byId?.[sessionId] ?? null
      const wsSvc = getService('workspaces')
      const archivedList = wsSvc?.list?.getSnapshot?.()?.archivedSessionIds
      const archived = Array.isArray(archivedList) && archivedList.includes(sessionId)
      return {
        exists: byId === null ? true : row !== null,
        title: typeof row?.title === 'string' ? row.title.trim() : '',
        archived,
      }
    }
    const unarchiveAndOpenSession = async (sessionId, isArchived) => {
      if (!sessionId) return
      if (isArchived) {
        const wsSvc = getService('workspaces')
        if (typeof wsSvc?.unarchiveSession === 'function') {
          try {
            await wsSvc.unarchiveSession(sessionId)
          } catch { /* ignore */ }
        }
      }
      openWorkspaceSession(sessionId)
    }

    const loadSessionHistory = async (sessionId, opts = {}) => {
      if (!sessionId) return { ok: false, hasMore: false, reason: 'no-session-id' }
      const mode = typeof opts === 'number' ? 'through' : (opts?.mode || 'older')
      const targetSeq = typeof opts === 'number' ? opts : opts?.seq
      const sessionsSvc = getSessionsService()
      if (typeof sessionsSvc?.binding !== 'function') {
        return { ok: false, hasMore: false, reason: 'no-sessions' }
      }
      let liveSession = null
      for (let i = 0; i < 32; i += 1) {
        const binding = sessionsSvc.binding(sessionId)
        if (binding?.session) {
          liveSession = binding.session
          break
        }
        await new Promise(r => setTimeout(r, 90))
      }
      if (!liveSession) return { ok: false, hasMore: false, reason: 'binding-timeout' }

      // Wait briefly if initial session snapshot is still loading
      for (let w = 0; w < 22; w += 1) {
        const snap = liveSession.getSnapshot?.()
        if (!snap || snap.loading !== true) break
        await new Promise(r => setTimeout(r, 100))
      }

      if (mode === 'through' && Number.isFinite(targetSeq) && typeof liveSession.loadThrough === 'function') {
        try {
          await liveSession.loadThrough(targetSeq)
          const snap = liveSession.getSnapshot?.()
          return { ok: true, method: 'loadThrough', hasMore: snap ? snap.hasMore !== false : true }
        } catch {
          // Fall through to loadOlder below
        }
      }
      if (typeof liveSession.loadOlder === 'function') {
        const beforeSnap = liveSession.getSnapshot?.()
        if (beforeSnap && beforeSnap.hasMore === false) {
          return { ok: true, method: 'loadOlder', hasMore: false }
        }
        await liveSession.loadOlder()
        const afterSnap = liveSession.getSnapshot?.()
        return { ok: true, method: 'loadOlder', hasMore: afterSnap ? afterSnap.hasMore !== false : true }
      }
      return { ok: false, hasMore: false, reason: 'no-loader' }
    }

    const FindBarBound = () => FindBar({
      openSession: unarchiveAndOpenSession,
      getSessionMeta: resolveSessionMeta,
      loadSessionHistory,
    })
    yield registerIsolatedSlot(
      { name: 'shell.overlay', id: FIND_BAR_ID },
      FindBarBound,
    )
    // Renders nothing; its job is to keep the alert timer alive frame-wide
    // rather than inside one session view.
    yield registerIsolatedSlot(
      { name: 'shell.overlay', id: ALERT_ID },
      AlertRuntime,
    )
    // Same reason, different trigger: this one watches every Session's
    // running flag so a turn ending anywhere rings the reminder.
    yield registerIsolatedSlot(
      { name: 'shell.overlay', id: TURNEND_ID },
      TurnEndRuntime,
    )

    // Read-only Watchdog alert stack for reasoning loops and tool stalls.
    const WatchdogBound = () => WatchdogOverlay({
      openSession: openWorkspaceSession,
    })
    yield registerIsolatedSlot(
      { name: 'shell.overlay', id: WATCHDOG_ID },
      WatchdogBound,
    )
    // Unified Command Hub palette (always reachable via shortcut or Hub button).
    yield registerIsolatedSlot(
      { name: 'shell.overlay', id: HUB_OVERLAY_ID },
      CommandHubModal,
    )
    // Full-screen FLIP paper-box Pack / Burst flight overlay across real UI slots.
    yield registerIsolatedSlot(
      { name: 'shell.overlay', id: FLIGHT_OVERLAY_ID },
      LayoutFlightOverlay,
    )
    // Background completion native toast + customizable taskbar / favicon badge runtime.
    const RemindersBound = slotProps => RemindersRuntime({
      ...slotProps,
      openSession: openWorkspaceSession,
      getSessionTitle: resolveSessionTitle,
    })
    yield registerIsolatedSlot(
      { name: 'shell.overlay', id: REMINDERS_ID },
      RemindersBound,
    )
    // Multi-channel mobile remote push subscriber wired onto `notifyBus`.
    yield registerIsolatedSlot(
      { name: 'shell.overlay', id: REMOTE_NOTIFY_ID },
      RemoteNotifyRuntime,
    )
  })

  // One activation yielding all composer-bar cells (order keeps TurnEnd, Snippets,
  // and the Hub Box button neatly aligned; in Hub Mode only HubComposerButton renders).
  injectSlot('conversation.input.right', function* () {
    yield registerIsolatedSlot(
      { name: 'conversation.input.right', id: COMPOSER_TURNEND_ID, order: 50 },
      TurnEndComposerControls,
    )
    yield registerIsolatedSlot(
      { name: 'conversation.input.right', id: COMPOSER_SNIPPETS_ID, order: 55 },
      SnippetsComposerButton,
    )
    yield registerIsolatedSlot(
      { name: 'conversation.input.right', id: COMPOSER_HUB_ID, order: 60 },
      HubComposerButton,
    )
  })

  injectSlot('settings.section', () => registerIsolatedSlot(
    { name: 'settings.section', id: 'powertoys', order: 88, label: () => 'DSH PowerToys' },
    PowerToysSettings,
    { showFallback: true },
  ))

  // A rebindable command instead of a raw DOM listener, so the combination
  // shows up in Settings → Shortcuts and is the user's to change.
  //
  // The binding MUST avoid everything already claimed, and it must avoid it
  // on EVERY runtime/platform profile, not just this one: `register()`
  // walks all six combinations and THROWS on an overlapping default. Taken
  // already: `deja.search-session` (desktop primary+KeyF),
  // `session.fork` (web primary+shift+KeyF), `session.new` (web primary+alt+
  // KeyN). Three modifiers is the one shape that is both web-admissible
  // (>=3 modifiers on macOS/Windows) and unclaimed.
  //
  // `web:linux` is omitted on purpose: the Web allowlist there admits only
  // three exact combinations, so any other default would throw.
  //
  // Even so, the call is guarded: a throw here used to take down
  // `dsh-client-ui-workspace` and blank the whole UI, because registration
  // runs inside that plugin's fiber. A refused shortcut must cost the
  // shortcut, nothing more.
  ctx.inject(['shortcuts'], scope => {
    try {
      scope.effect(() => scope.shortcuts.register({
        id: 'powertoys.find',
        label: () => '在会话中查找',
        aliases: ['find in conversation', 'search conversation'],
        defaults: {
          'desktop:windows': { code: 'KeyF', modifiers: ['primary', 'alt', 'shift'] },
          'desktop:macos': { code: 'KeyF', modifiers: ['primary', 'alt', 'shift'] },
          'desktop:linux': { code: 'KeyF', modifiers: ['primary', 'alt', 'shift'] },
          'web:windows': { code: 'KeyF', modifiers: ['primary', 'alt', 'shift'] },
          'web:macos': { code: 'KeyF', modifiers: ['primary', 'alt', 'shift'] },
        },
        regions: ['page', 'editable'],
        modals: [],
        resolve: () => (isFeatureEnabled('find')
          ? { status: 'handled', run() { openFindBar() } }
          : { status: 'unhandled' }),
      }), 'powertoys: find shortcut')
    } catch (error) {
      console.warn('[powertoys] find shortcut refused; the header button and Ctrl+Shift+F still work:', error)
    }

    try {
      scope.effect(() => scope.shortcuts.register({
        id: 'powertoys.hub',
        label: () => '打开 PowerToys 命令总控台',
        aliases: ['powertoys hub', 'command palette', 'powertoys palette'],
        defaults: {
          'desktop:windows': { code: 'KeyP', modifiers: ['primary', 'alt', 'shift'] },
          'desktop:macos': { code: 'KeyP', modifiers: ['primary', 'alt', 'shift'] },
          'desktop:linux': { code: 'KeyP', modifiers: ['primary', 'alt', 'shift'] },
          'web:windows': { code: 'KeyP', modifiers: ['primary', 'alt', 'shift'] },
          'web:macos': { code: 'KeyP', modifiers: ['primary', 'alt', 'shift'] },
        },
        regions: ['page', 'editable'],
        modals: [],
        resolve: () => ((isFeatureEnabled('commandPalette') || layoutPrefsStore.getSnapshot().value.hubMode === true)
          ? { status: 'handled', run() { openCommandHub({ source: 'shortcut' }) } }
          : { status: 'unhandled' }),
      }), 'powertoys: hub shortcut')
    } catch (error) {
      console.warn('[powertoys] hub shortcut refused; fallback keybinding still works:', error)
    }
  })

  // Belt and braces: document-level listeners for Find, Workspace Search Sync, and Command Hub.
  scope_onKeydown(ctx)
  scope_onWorkspaceSearchSync(ctx)
  scope_onHubKeydown(ctx)
}
