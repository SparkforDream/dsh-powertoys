// SPDX-License-Identifier: AGPL-3.0-only
/**
 * dsh-powertoys — host half.
 *
 * Thin Cordis entry point composing the host modules under `lib/host/`:
 *   - `lib/host/stats-projection.js` — `powertoysStats` session timing fold
 *   - `lib/host/shutdown.js`         — authenticated `/powertoys/shutdown` route
 *   - `lib/host/lifecycle.js`        — authenticated `/powertoys/lifecycle` route
 *   - `lib/host/export-md.js`        — authenticated `/powertoys/export-md` route (MD / HTML / JSON + turn range)
 *   - `lib/host/watchdog.js`         — read-only Watchdog + `/powertoys/watchdog/*` SSE routes
 *   - `lib/host/updater.js`          — authenticated `/powertoys/update` self-update route
 *   - `lib/host/taskbar-badge.js`    — authenticated `/powertoys/badge` Windows taskbar dot route
 *   - `lib/host/capabilities.js`     — authenticated `/powertoys/diagnostics` environment report
 *   - `lib/host/remote-notify.js`    — authenticated `/powertoys/remote-notify` mobile push fan-out
 *   - `lib/host/stats-summary.js`    — authenticated `/powertoys/stats-summary` 7-day efficiency rollup
 *   - `lib/host/keep-awake.js`       — authenticated `/powertoys/keep-awake` long-task system keep-awake lock
 *
 * @module dsh-powertoys
 */
import {
  detectEnvironmentCapabilities,
  registerDiagnosticsRoute,
  resetWshProbeCache,
} from './host/capabilities.js'
import {
  registerExportMdRoute,
  registerObsidianExportRoute,
  renderObsidianHandoffMarkdown,
  renderSessionExport,
  renderSessionHtml,
  renderSessionJson,
  renderSessionMarkdown,
  sanitizeObsidianFilename,
  resolveUniqueObsidianPath,
} from './host/export-md.js'
import { registerLifecycleRoute } from './host/lifecycle.js'
import {
  createKeepAwakeController,
  detectKeepAwakeCapability,
  registerKeepAwakeRoute,
} from './host/keep-awake.js'
import { dispatchRemoteChannel, registerRemoteNotifyRoute } from './host/remote-notify.js'
import { registerShutdownRoute } from './host/shutdown.js'
import { powertoysStatsDefinition } from './host/stats-projection.js'
import { computeStatsSummary, registerStatsSummaryRoute } from './host/stats-summary.js'
import { registerTaskbarBadgeRoute } from './host/taskbar-badge.js'
import { registerUpdateRoute } from './host/updater.js'
import { createWatchdogMonitor, evaluateContextHealth, registerWatchdogRoutes } from './host/watchdog.js'

export const name = 'powertoys'

/** The projection registry is the whole point; without it this fiber waits. */
export const inject = ['sessionProjections']

export {
  computeStatsSummary,
  createKeepAwakeController,
  createWatchdogMonitor,
  detectEnvironmentCapabilities,
  detectKeepAwakeCapability,
  dispatchRemoteChannel,
  evaluateContextHealth,
  powertoysStatsDefinition,
  registerDiagnosticsRoute,
  registerExportMdRoute,
  registerObsidianExportRoute,
  registerKeepAwakeRoute,
  registerLifecycleRoute,
  registerRemoteNotifyRoute,
  registerShutdownRoute,
  registerStatsSummaryRoute,
  registerTaskbarBadgeRoute,
  registerUpdateRoute,
  registerWatchdogRoutes,
  renderObsidianHandoffMarkdown,
  renderSessionExport,
  renderSessionHtml,
  renderSessionJson,
  renderSessionMarkdown,
  resetWshProbeCache,
  resolveUniqueObsidianPath,
  sanitizeObsidianFilename,
}

// Isolate each subsystem registration so one failure does not block the rest.
function registerIsolated(label, register, ctx) {
  try {
    register(ctx)
    return true
  } catch (error) {
    console.warn(`[powertoys] ${label} 注册失败：${String(error?.message ?? error)}`)
    return false
  }
}

/**
 * Register the projection unit and host routes.
 * Only `sessionProjections` is injected at the top level; other services are
 * injected lazily inside each module.
 */
export async function apply_(ctx) {
  // Register HTTP/SSE routes synchronously inside the Cordis fiber first so
  // route availability never blocks on or fails with async projection setup.
  // Each subsystem is isolated: a host that rejects one registration shape must
  // still get every other feature.
  registerIsolated('shutdown', registerShutdownRoute, ctx)
  registerIsolated('lifecycle', registerLifecycleRoute, ctx)
  registerIsolated('export-md', registerExportMdRoute, ctx)
  registerIsolated('obsidian-export', registerObsidianExportRoute, ctx)
  registerIsolated('watchdog', registerWatchdogRoutes, ctx)
  registerIsolated('updater', registerUpdateRoute, ctx)
  registerIsolated('badge', registerTaskbarBadgeRoute, ctx)
  registerIsolated('diagnostics', registerDiagnosticsRoute, ctx)
  registerIsolated('remote-notify', registerRemoteNotifyRoute, ctx)
  registerIsolated('stats-summary', registerStatsSummaryRoute, ctx)
  registerIsolated('keep-awake', registerKeepAwakeRoute, ctx)
  await ctx.sessionProjections.register(powertoysStatsDefinition)
}

// Cordis reads `apply` as the plugin body.
export { apply_ as apply }
