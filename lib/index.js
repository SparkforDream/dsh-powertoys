// SPDX-License-Identifier: AGPL-3.0-only
/**
 * dsh-powertoys — host half.
 *
 * Thin Cordis entry point composing the host modules under `lib/host/`:
 *   - `lib/host/stats-projection.js` — `powertoysStats` session timing fold
 *   - `lib/host/shutdown.js`         — authenticated `/powertoys/shutdown` route
 *   - `lib/host/lifecycle.js`        — authenticated `/powertoys/lifecycle` route
 *   - `lib/host/export-md.js`        — authenticated `/powertoys/export-md` route
 *   - `lib/host/watchdog.js`         — read-only Watchdog + `/powertoys/watchdog/*` SSE routes
 *   - `lib/host/updater.js`          — authenticated `/powertoys/update` self-update route
 *
 * @module dsh-powertoys
 */
import { registerExportMdRoute, renderSessionMarkdown } from './host/export-md.js'
import { registerLifecycleRoute } from './host/lifecycle.js'
import { registerShutdownRoute } from './host/shutdown.js'
import { powertoysStatsDefinition } from './host/stats-projection.js'
import { registerUpdateRoute } from './host/updater.js'
import { createWatchdogMonitor, registerWatchdogRoutes } from './host/watchdog.js'

export const name = 'powertoys'

/** The projection registry is the whole point; without it this fiber waits. */
export const inject = ['sessionProjections']

export {
  createWatchdogMonitor,
  powertoysStatsDefinition,
  registerExportMdRoute,
  registerLifecycleRoute,
  registerShutdownRoute,
  registerUpdateRoute,
  registerWatchdogRoutes,
  renderSessionMarkdown,
}

/**
 * Register the projection unit and host routes.
 * @param ctx - registrant context carrying the projection registry.
 * @returns when the unit is registered.
 */
export async function apply_(ctx) {
  // Register HTTP/SSE routes synchronously inside the Cordis fiber first so
  // route availability never blocks on or fails with async projection setup.
  registerShutdownRoute(ctx)
  registerLifecycleRoute(ctx)
  registerExportMdRoute(ctx)
  registerWatchdogRoutes(ctx)
  registerUpdateRoute(ctx)
  await ctx.sessionProjections.register(powertoysStatsDefinition)
}

// Cordis reads `apply` as the plugin body.
export { apply_ as apply }
