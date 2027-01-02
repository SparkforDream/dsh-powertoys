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
assert.equal(precise(NaN), '0:00')
assert.equal(precise(-5_000), '0:00')
assert.equal(precise(Infinity), '0:00')
assert.deepEqual(
  MODULES.map(m => m.id),
  ['duration', 'explorer', 'find', 'exportMd', 'reload', 'alert', 'turnEnd', 'watchdog', 'snippets', 'commandPalette', 'reminders', 'remoteNotify'],
)
assert.equal(sanitizeFeatures({ find: false, bogus: true }).find, false)
assert.equal(sanitizeFeatures({ find: false, bogus: true }).turnEnd, true)
console.log('PASS  direct-esm-imports (format.js, constants.js)')

// 4. Client hardening regressions (audio ESM import, foldNodes NaN/proto, watchdog deps, explorer retry).
{
  const prevWindow = globalThis.window
  const prevFetch = globalThis.fetch
  try {
    globalThis.window = {}
    const { clipGet, playAlert } = await import('../src/client/audio.js')
    assert.equal(await clipGet(), null, 'clipGet() must work in standalone ESM without ReferenceError')
    await playAlert({ sound: 'file', volume: NaN })

    const { foldNodes } = await import('../src/client/modules/duration.js')
    const folded = foldNodes([
      { kind: 'tool-result', name: 'constructor', callTime: 1000, time: 1500, isError: false },
      { kind: 'tool-result', name: 'toString', callTime: 1000, time: undefined, isError: true },
      { kind: 'assistant', turn: 1, timing: { stepStartTime: 2000, completedTime: undefined } },
    ])
    assert.equal(folded.tools.constructor.calls, 1)
    assert.equal(folded.tools.constructor.ms, 500)
    assert.equal(folded.tools.toString.calls, 1)
    assert.equal(folded.tools.toString.ms, 0)
    assert.equal(Number.isFinite(folded.aiWorkingMs), true)
    assert.equal(folded.llmMs, 0)

    const { resolveFileManagerApp } = await import('../src/client/modules/explorer.js')
    let calls = 0
    globalThis.fetch = async () => {
      calls += 1
      if (calls === 1) throw new Error('transient network error')
      return { ok: true, json: async () => ({ apps: ['finder'] }) }
    }
    assert.equal(await resolveFileManagerApp(), 'explorer')
    assert.equal(await resolveFileManagerApp(), 'finder', 'resolveFileManagerApp must retry after transient failure')

    const watchdogSrc = readFileSync(join(root, 'src/client/modules/watchdog.js'), 'utf8')
    const syncBlock = watchdogSrc.match(/syncWatchdogConfigToHost\(enabled,\s*prefs\)[\s\S]*?\]\)/)?.[0] ?? ''
    assert.ok(syncBlock.includes('prefs.detectTextLoop'), 'watchdog sync effect missing prefs.detectTextLoop')
    assert.ok(syncBlock.includes('prefs.detectToolLoop'), 'watchdog sync effect missing prefs.detectToolLoop')
    assert.ok(syncBlock.includes('prefs.detectTurnChurn'), 'watchdog sync effect missing prefs.detectTurnChurn')

    // Round 2 deep hardening regressions: StaticRange guard, snippets proto lookup, host stats proto & 0-byte zstd
    const findSrc = readFileSync(join(root, 'src/client/modules/find.js'), 'utf8')
    assert.ok(findSrc.includes('const liveTarget = toLiveRange(target)'), 'find.js must convert StaticRange via toLiveRange() before getBoundingClientRect()')

    const { resolveSnippetTemplate } = await import('../src/client/modules/snippets.js')
    const protoSnippet = resolveSnippetTemplate('Hi {{toString}} {{constructor}}', {}, {})
    assert.equal(protoSnippet.text, 'Hi  ', 'resolveSnippetTemplate must not read Object.prototype keys')

    const { powertoysStatsDefinition } = await import('../lib/host/stats-projection.js')
    let st = powertoysStatsDefinition.init()
    st = powertoysStatsDefinition.apply(st, { type: 'tool/call', time: 1000, data: { callId: 'c1', name: 'toString' } })
    st = powertoysStatsDefinition.apply(st, { type: 'tool/result', time: 1400, data: { message: { source: { callId: 'c1' }, isError: false } } })
    st = powertoysStatsDefinition.apply(st, { type: 'approval/asked', time: 1500, data: { id: 'a1', toolName: 'constructor' } })
    st = powertoysStatsDefinition.apply(st, { type: 'approval/decided', time: 1900, data: { id: 'a1' } })
    powertoysStatsDefinition.stateSchema.parse(st)
    assert.equal(st.tools.toString.calls, 1)
    assert.equal(st.approvalByTool.constructor.count, 1)

    const { decompressAllZstdFrames, decompressAllZstdFramesAsync } = await import('../lib/host/zstd-sessions.js')
    assert.equal(decompressAllZstdFrames(Buffer.alloc(0)), '')
    assert.equal(await decompressAllZstdFramesAsync(Buffer.alloc(0)), '')

    const releaseSrc = readFileSync(join(root, 'scripts/release.mjs'), 'utf8')
    assert.ok(!releaseSrc.includes('\\Z'), 'scripts/release.mjs must not use non-JS \\Z anchor')
  } finally {
    if (prevWindow === undefined) delete globalThis.window
    else globalThis.window = prevWindow
    if (prevFetch === undefined) delete globalThis.fetch
    else globalThis.fetch = prevFetch
  }
}
console.log('PASS  client-hardening-regressions (audio, duration, explorer, watchdog)')

console.log('\nALL BUILD CHECKS PASSED')
