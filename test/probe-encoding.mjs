/**
 * Regression test: the probe must not lie when the temp path is non-ASCII.
 *
 * The bug this guards: `probeWsh` wrote its JScript with encoding `'ascii'`
 * while embedding `os.tmpdir()` verbatim. On a zh-CN Windows install `%TEMP%`
 * is `C:\Users\<中文名>\AppData\Local\Temp`, so the path was mangled, wscript
 * wrote no flag file, and the probe reported "script host disabled or blocked
 * by security software". The lifecycle route then answered 409 and refused a
 * restart the machine could perform fine.
 *
 * Both sides matter: a probe that always passes would hide a genuinely broken
 * script host, so the ASCII case is checked too.
 */
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { probeWsh } from '../lib/host/capabilities.js'

let failures = 0
function check(label, pass, detail = '') {
  if (pass) {
    console.log(`  PASS  ${label}`)
  } else {
    failures += 1
    console.log(`  FAIL  ${label}${detail ? ' — ' + detail : ''}`)
  }
}

console.log('non-ASCII temp path (probe must not lie):')

const base = join(process.cwd(), '_probe-encoding-test')

/**
 * Run the probe with `os.tmpdir()` pointed at `dir`.
 *
 * `os.tmpdir()` reads TEMP at call time, so setting it around the call is
 * enough — but the module caches nothing about the directory, so one import
 * serves every case. The probe's own verdict cache is not touched here because
 * `probeWsh` (not `probeWshCached`) is called directly.
 */
async function probeIn(dir) {
  mkdirSync(dir, { recursive: true })
  const prevTemp = process.env.TEMP
  const prevTmp = process.env.TMP
  process.env.TEMP = dir
  process.env.TMP = dir
  try {
    return await probeWsh()
  } finally {
    process.env.TEMP = prevTemp
    process.env.TMP = prevTmp
  }
}

{
  const r = await probeIn(join(base, 'ascii'))
  check('ASCII temp dir: probe passes', r.ok === true, r.detail)
}

{
  const r = await probeIn(join(base, '张三', 'AppData', 'Local', 'Temp'))
  check('Chinese temp dir: probe passes', r.ok === true, r.detail)
  check('Chinese temp dir: WMI hop also passes', r.wmi?.ok === true, r.wmi?.detail)
}

{
  const r = await probeIn(join(base, '张 三　（全角）', 'Temp'))
  check('Chinese + spaces + full-width: probe passes', r.ok === true, r.detail)
}

{
  // Guard against over-correction: a missing interpreter must still fail.
  const r = await probeWsh('C:\\definitely-not-a-real\\wscript.exe')
  check('missing interpreter still reports failure', r.ok === false, r.detail)
}

rmSync(base, { recursive: true, force: true })

console.log('')
console.log(failures === 0
  ? 'ALL PROBE ENCODING CHECKS PASSED'
  : `${failures} PROBE ENCODING CHECK(S) FAILED`)
process.exit(failures === 0 ? 0 : 1)
