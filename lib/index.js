/**
 * dsh-powertoys — host half.
 *
 * Thin Cordis entry point composing the host modules under `lib/host/`:
 *   - `lib/host/stats-projection.js` — `powertoysStats` session timing fold
 *   - `lib/host/shutdown.js`         — authenticated `/powertoys/shutdown` route
 *   - `lib/host/lifecycle.js`        — authenticated `/powertoys/lifecycle` route
 *
 * @module dsh-powertoys
 */
import { registerLifecycleRoute } from './host/lifecycle.js'
import { registerShutdownRoute } from './host/shutdown.js'
import { powertoysStatsDefinition } from './host/stats-projection.js'

export const name = 'powertoys'

/** The projection registry is the whole point; without it this fiber waits. */
export const inject = ['sessionProjections']

export { powertoysStatsDefinition, registerLifecycleRoute, registerShutdownRoute }

/**
 * Register the projection unit and host routes.
 * @param ctx - registrant context carrying the projection registry.
 * @returns when the unit is registered.
 */
export async function apply_(ctx) {
  await ctx.sessionProjections.register(powertoysStatsDefinition)
  registerShutdownRoute(ctx)
  registerLifecycleRoute(ctx)
}

// Cordis reads `apply` as the plugin body.
export { apply_ as apply }
