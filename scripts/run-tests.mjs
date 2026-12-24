/**
 * Zero-dependency test runner for `dsh-powertoys`.
 * Runs every test suite in order without hitting Windows cmd line-length limits.
 */
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const suites = [
  'test/client-build.mjs',
  'test/client-registration.mjs',
  'test/client-render.mjs',
  'test/ask-fold.mjs',
  'test/verify.mjs',
  'test/shutdown-route.mjs',
  'test/export-md-route.mjs',
  'test/watchdog-detector.mjs',
  'test/watchdog-route.mjs',
  'test/hub-and-snippets.mjs',
  'test/update-route.mjs',
  'test/v090-features.mjs',
  'test/capabilities.mjs',
  'test/v100-remote-notify.mjs',
  'test/v100-stats-summary.mjs',
  'test/probe-encoding.mjs',
  'test/v100-t0-foundation.mjs',
  'test/v100-t1-pack.mjs',
  'test/v100-dsh030-compat.mjs',
  'test/v100-keep-awake.mjs',
  'test/v110-issue1-and-snippets.mjs',
  'test/v110-batch2-features.mjs',
]

for (const suite of suites) {
  const res = spawnSync(process.execPath, [join(root, suite)], {
    cwd: root,
    stdio: 'inherit',
  })
  if (res.status !== 0) {
    process.exit(res.status ?? 1)
  }
}
console.log(`\nALL ${suites.length} TEST SUITES PASSED`)
