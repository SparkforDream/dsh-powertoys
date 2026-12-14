/**
 * Verify modular source integrity:
 *   1. Every source file under `src/client/` and `lib/` parses cleanly (`node --check`).
 *   2. `scripts/build-client.mjs` DAG & symbol checks pass and `lib/client.js`
 *      matches the generated output byte-for-byte.
 *   3. Pure client modules (`format.js`, `constants.js`) can be imported directly
 *      as standard ESM for unit testing.
 *
 * Usage: node test/client-build.mjs
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildClientSource, MANIFEST } from '../scripts/build-client.mjs'
import { MODULES, sanitizeFeatures } from '../src/client/constants.js'
import { precise, span } from '../src/client/format.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// 1. Native Node syntax check on every source & host file.
const filesToCheck = [
  'lib/index.js',
  'lib/host/export-md.js',
  'lib/host/lifecycle.js',
  'lib/host/shutdown.js',
  'lib/host/stats-projection.js',
  'lib/host/updater.js',
  'lib/host/watchdog-detector.js',
  'lib/host/watchdog.js',
  'lib/client.js',
  'scripts/build-client.mjs',
  ...MANIFEST.map(rel => `src/client/${rel}`),
]
for (const rel of filesToCheck) {
  execFileSync(process.execPath, ['--check', join(root, rel)], { stdio: 'pipe' })
}
console.log(`PASS  syntax-check (${filesToCheck.length} files)`)

// 2. Byte-for-byte parity between `src/client/**` and generated `lib/client.js`.
const generated = buildClientSource()
const onDisk = readFileSync(join(root, 'lib/client.js'), 'utf8').replace(/\r\n/g, '\n')
assert.equal(onDisk, generated, 'lib/client.js is out of sync with src/client/** — run `npm run build`')
console.log(`PASS  bundle-parity (${MANIFEST.length} client modules -> lib/client.js)`)

// 3. Pure ESM direct unit checks on extracted modules.
assert.equal(span(0), '0s')
assert.equal(span(65_000), '1m05s')
assert.equal(precise(3_661_000), '1:01:01')
assert.deepEqual(
  MODULES.map(m => m.id),
  ['duration', 'explorer', 'find', 'exportMd', 'reload', 'alert', 'turnEnd', 'watchdog', 'snippets', 'commandPalette', 'reminders', 'remoteNotify'],
)
assert.equal(sanitizeFeatures({ find: false, bogus: true }).find, false)
assert.equal(sanitizeFeatures({ find: false, bogus: true }).turnEnd, true)
console.log('PASS  direct-esm-imports (format.js, constants.js)')

console.log('\nALL BUILD CHECKS PASSED')
