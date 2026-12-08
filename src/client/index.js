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
  TURNEND_ID,
  WATCHDOG_ID,
} from './constants.js'
import { ensureStyle } from './styles.js'
import { isFeatureEnabled, layoutPrefsStore } from './stores/config.js'
import { openCommandHub } from './stores/hub-bridge.js'
import { ExplorerButton } from './modules/explorer.js'
import { ReloadButton } from './modules/reload.js'
import { FindBar, FindButton, openFindBar, scope_onKeydown } from './modules/find.js'
import { ExportMdButton } from './modules/export-md.js'
import { PowerToysBadge } from './modules/duration.js'
import { AlertRuntime } from './modules/alert.js'
import { TurnEndComposerControls, TurnEndRuntime } from './modules/turn-end.js'
import { WatchdogOverlay } from './modules/watchdog.js'
import { SnippetsComposerButton } from './modules/snippets.js'
import { CommandHubModal, HubComposerButton, SessionHeaderBridge, scope_onHubKeydown } from './modules/hub.js'
import { LayoutFlightOverlay } from './modules/layout-flight.js'
import { PowerToysSettings } from './settings.js'

/**
 * @param ctx - client root context.
 */
export function apply(ctx) {
  ensureStyle()
  ctx.slots.inject('conversation.session.header.utilities', function* () {
    // A fresh id per entry adds a cell beside the shipped utilities rather
    // than replacing one. Ascending order puts explorer left of the badge.
    yield ctx.slots.register(
      { name: 'conversation.session.header.utilities', id: HEADER_BRIDGE_ID, order: 45 },
      SessionHeaderBridge,
    )
    yield ctx.slots.register(
      { name: 'conversation.session.header.utilities', id: EXPLORER_ID, order: 50 },
      ExplorerButton,
    )
    yield ctx.slots.register(
      { name: 'conversation.session.header.utilities', id: BADGE_ID, order: 60 },
      PowerToysBadge,
    )
    yield ctx.slots.register(
      { name: 'conversation.session.header.utilities', id: FIND_ID, order: 70 },
      FindButton,
    )
    yield ctx.slots.register(
      { name: 'conversation.session.header.utilities', id: EXPORT_MD_ID, order: 75 },
      ExportMdButton,
    )
    // Last in the row, so it reads as "and one more thing" rather than
    // competing with the feature buttons.
    yield ctx.slots.register(
      { name: 'conversation.session.header.utilities', id: RELOAD_ID, order: 80 },
      ReloadButton,
    )
  })
  // Two overlay entries in ONE activation: `slots.inject` is a one-shot
  // activation per slot, so two separate calls would race for the same slot
  // instead of adding a second cell to it.
  ctx.slots.inject('shell.overlay', function* () {
    yield ctx.slots.register(
      { name: 'shell.overlay', id: FIND_BAR_ID },
      FindBar,
    )
    // Renders nothing; its job is to keep the alert timer alive frame-wide
    // rather than inside one session view.
    yield ctx.slots.register(
      { name: 'shell.overlay', id: ALERT_ID },
      AlertRuntime,
    )
    // Same reason, different trigger: this one watches every Session's
    // running flag so a turn ending anywhere rings the reminder.
    yield ctx.slots.register(
      { name: 'shell.overlay', id: TURNEND_ID },
      TurnEndRuntime,
    )
    // Read-only Watchdog alert stack for reasoning loops and tool stalls.
    const WatchdogBound = () => WatchdogOverlay({
      openSession: sessionId => {
        if (typeof ctx.uiWorkspace?.openSession === 'function') {
          ctx.uiWorkspace.openSession(sessionId)
        }
      },
    })
    yield ctx.slots.register(
      { name: 'shell.overlay', id: WATCHDOG_ID },
      WatchdogBound,
    )
    // Unified Command Hub palette (always reachable via shortcut or Hub button).
    yield ctx.slots.register(
      { name: 'shell.overlay', id: HUB_OVERLAY_ID },
      CommandHubModal,
    )
    // Full-screen FLIP paper-box Pack / Burst flight overlay across real UI slots.
    yield ctx.slots.register(
      { name: 'shell.overlay', id: FLIGHT_OVERLAY_ID },
      LayoutFlightOverlay,
    )
  })

  // One activation yielding all composer-bar cells (order keeps TurnEnd, Snippets,
  // and the Hub Box button neatly aligned; in Hub Mode only HubComposerButton renders).
  ctx.slots.inject('conversation.input.right', function* () {
    yield ctx.slots.register(
      { name: 'conversation.input.right', id: COMPOSER_TURNEND_ID, order: 50 },
      TurnEndComposerControls,
    )
    yield ctx.slots.register(
      { name: 'conversation.input.right', id: COMPOSER_SNIPPETS_ID, order: 55 },
      SnippetsComposerButton,
    )
    yield ctx.slots.register(
      { name: 'conversation.input.right', id: COMPOSER_HUB_ID, order: 60 },
      HubComposerButton,
    )
  })

  ctx.slots.inject('settings.section', () => ctx.slots.register(
    { name: 'settings.section', id: 'powertoys', order: 88, label: () => 'DSH PowerToys' },
    PowerToysSettings,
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

  // Belt and braces: document-level listeners for Find and Command Hub.
  scope_onKeydown(ctx)
  scope_onHubKeydown(ctx)
}
