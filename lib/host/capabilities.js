// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Host module: real environment capability probing (`/powertoys/diagnostics`).
 *
 * Every external dependency this package relies on is detected here by
 * *running* it, not by assuming it exists:
 *   - Windows Script Host (`wscript.exe`) — restart / quit lifecycle
 *   - .NET Framework 4 `csc.exe`          — taskbar overlay badge helper
 *   - `powershell.exe`                    — the sleep power action
 *   - `shutdown.exe`                      — shutdown / hibernate
 *   - `node:zlib.zstdDecompressSync`       — cold cross-session search
 *
 * The point of probing rather than checking a path: a present `wscript.exe`
 * can still be disabled by policy, blocked by AV, or have its `.js`
 * association hijacked. Only a real run plus a flag file written by the
 * script itself distinguishes "ran fine" from "exited quietly having done
 * nothing" — the exact failure mode that made restart/quit look successful
 * while nothing happened.
 *
 * @module dsh-powertoys/capabilities
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdDecompressSync } from 'node:zlib'

const DIAGNOSTICS_ROUTE = '/powertoys/diagnostics'
const PROBE_TIMEOUT_MS = 5000

/** First existing path, or null. */
function firstExisting(paths) {
  for (const candidate of paths) {
    try {
      if (existsSync(candidate)) return candidate
    } catch {
      // Keep looking; a permission error on one candidate is not fatal.
    }
  }
  return null
}

/**
 * Serialize a string as a pure-ASCII JScript string literal.
 *
 * The probe scripts below are written with encoding `'ascii'` and are then
 * re-parsed by `wscript.exe` under the system ANSI code page. Embedding a raw
 * path is therefore unsafe: `os.tmpdir()` follows `%TEMP%`, which on a zh-CN
 * Windows install is `C:\Users\<中文名>\AppData\Local\Temp`, and writing that
 * as `'ascii'` silently mangles every non-ASCII character. The script then
 * points at a path that does not exist, writes no flag file, and the probe
 * reports "script host disabled or blocked by security software" — a false
 * negative that blocks a restart the machine could have performed fine.
 *
 * Escaping to `\uXXXX` keeps the file 7-bit while the JScript parser restores
 * the original characters at runtime, so the path survives any code page.
 * `lifecycle.js` already escapes its helper scripts this way; this is the same
 * rule applied to the probe.
 *
 * @param value - any value; coerced to string.
 * @returns a quoted, ASCII-only JScript string literal.
 */
function jsAsciiString(value) {
  return JSON.stringify(String(value ?? '')).replace(/[^\x20-\x7e]/g, ch =>
    `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`)
}

/**
 * Resolve `wscript.exe`, preferring the native architecture copy.
 * @param env - environment providing `SystemRoot` / `WINDIR`.
 * @returns absolute path when found, else the bare command name.
 */
export function resolveWscriptExe(env = process.env) {
  const root = String(env.SystemRoot || env.WINDIR || 'C:\\Windows')
  return firstExisting([
    join(root, 'System32', 'wscript.exe'),
    join(root, 'SysWOW64', 'wscript.exe'),
  ]) ?? 'wscript.exe'
}

/**
 * Resolve a .NET Framework 4 C# compiler, checking both architectures.
 * A 32-bit-only install is common enough that assuming `Framework64` is a
 * real compatibility bug, not a theoretical one.
 * @param env - environment providing `SystemRoot` / `WINDIR`.
 * @returns absolute path, or null when .NET Framework 4 is absent.
 */
export function resolveCscExe(env = process.env) {
  const root = String(env.SystemRoot || env.WINDIR || 'C:\\Windows')
  return firstExisting([
    join(root, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
    join(root, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
  ])
}

/**
 * Resolve `powershell.exe` (Windows PowerShell 5.1 is enough; pwsh 7 is not
 * required by any code path here).
 * @param env - environment providing `SystemRoot` / `WINDIR`.
 * @returns absolute path, or null.
 */
export function resolvePowershellExe(env = process.env) {
  const root = String(env.SystemRoot || env.WINDIR || 'C:\\Windows')
  return firstExisting([
    join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    join(root, 'SysWOW64', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
  ])
}

/**
 * Resolve `shutdown.exe`.
 * @param env - environment providing `SystemRoot` / `WINDIR`.
 * @returns absolute path, or null.
 */
export function resolveShutdownExe(env = process.env) {
  const root = String(env.SystemRoot || env.WINDIR || 'C:\\Windows')
  return firstExisting([join(root, 'System32', 'shutdown.exe')])
}

/**
 * Run `wscript.exe` on a throwaway script that must leave a flag file behind.
 *
 * Three outcomes are distinguishable, which is the entire reason this exists:
 *   - flag written            → the script host really executes JScript
 *   - exit without flag       → disabled / blocked / association hijacked
 *   - never exits             → a blocking dialog (host disabled UI)
 *
 * @param wscriptExe - the interpreter to exercise.
 * @param timeoutMs - give up after this long and treat it as blocked.
 * @returns `{ ok, code, detail }` where `detail` is user-facing Chinese text.
 */
export function probeWsh(wscriptExe = 'wscript.exe', timeoutMs = PROBE_TIMEOUT_MS) {
  return new Promise(resolve => {
    let dir = null
    const cleanup = () => {
      if (dir === null) return
      try {
        rmSync(dir, { recursive: true, force: true })
      } catch {
        // Best effort: a leftover temp dir is harmless.
      }
      dir = null
    }
    try {
      dir = mkdtempSync(join(tmpdir(), 'powertoys-wsh-'))
      const probePath = join(dir, 'probe.js')
      const flagPath = join(dir, 'flag.txt')
      // ASCII-only source: no codepage surprises on a zh-CN or other locale.
      const childPath = join(dir, 'child.js')
      const wmiFlagPath = join(dir, 'wmi.txt')
      // The child proves the exact chain the restart worker depends on:
      // wscript -> WMI Win32_Process.Create -> another wscript. Security
      // suites (e.g. Huorong) often allow the first hop and block this one.
      writeFileSync(childPath, [
        'var fso = new ActiveXObject("Scripting.FileSystemObject");',
        `var f = fso.CreateTextFile(${jsAsciiString(wmiFlagPath)}, true);`,
        'f.Write("ok");',
        'f.Close();',
      ].join('\r\n'), 'ascii')
      writeFileSync(probePath, [
        'var fso = new ActiveXObject("Scripting.FileSystemObject");',
        `var f = fso.CreateTextFile(${jsAsciiString(flagPath)}, true);`,
        'f.Write("ok");',
        'f.Close();',
        'try {',
        '  var wmi = GetObject("winmgmts:{impersonationLevel=impersonate}!\\\\\\\\.\\\\root\\\\cimv2");',
        '  var proc = wmi.Get("Win32_Process");',
        '  var inP = proc.Methods_("Create").InParameters.SpawnInstance_();',
        `  inP.CommandLine = ${jsAsciiString(`"${wscriptExe}" //B //Nologo "${childPath}"`)};`,
        '  var outP = proc.ExecMethod_("Create", inP);',
        '  if (!outP || outP.ReturnValue !== 0) throw new Error("Create returned " + (outP ? outP.ReturnValue : "null"));',
        '} catch (err) {',
        `  var ef = fso.CreateTextFile(${jsAsciiString(`${wmiFlagPath}.err`)}, true);`,
        '  ef.Write("" + (err.message || err));',
        '  ef.Close();',
        '}',
      ].join('\r\n'), 'ascii')
      const checkWmi = async () => {
        const deadline = Date.now() + 2500
        while (Date.now() < deadline) {
          try {
            if (readFileSync(wmiFlagPath, 'utf8') === 'ok') return { ok: true, detail: '' }
          } catch { /* not yet */ }
          await new Promise(r => setTimeout(r, 100))
        }
        let reason = ''
        try { reason = readFileSync(`${wmiFlagPath}.err`, 'utf8') } catch { /* none */ }
        return {
          ok: false,
          detail: reason
            ? `WMI 启动子进程失败：${reason}`
            : 'WMI 创建子进程没有生效（常见于安全软件拦截“脚本通过 WMI 启动进程”）',
        }
      }
      const child = spawn(wscriptExe, ['//B', '//Nologo', probePath], {
        windowsHide: true,
        stdio: 'ignore',
      })
      let settled = false
      const finish = (ok, code, detail) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        cleanup()
        resolve({ ok, code, detail })
      }
      child.once('error', error => finish(false, null, `无法启动 wscript.exe：${String(error?.message ?? error)}`))
      child.once('exit', code => {
        let wrote = false
        try {
          wrote = readFileSync(flagPath, 'utf8') === 'ok'
        } catch {
          wrote = false
        }
        if (wrote) {
          clearTimeout(timer)
          void checkWmi().then(wmi => {
            if (settled) return
            settled = true
            cleanup()
            resolve({ ok: true, code, detail: '', wmi })
          })
          return
        }
        finish(false, code, `wscript.exe 已退出（退出码 ${String(code)}）但没有执行脚本，通常是 Windows 脚本宿主被禁用或被安全软件拦截`)
      })
      const timer = setTimeout(() => {
        try {
          child.kill()
        } catch {
          // Already gone.
        }
        finish(false, null, `wscript.exe 在 ${timeoutMs} ms 内没有退出，可能停在“脚本宿主已禁用”的系统对话框上`)
      }, timeoutMs)
      timer.unref?.()
    } catch (error) {
      cleanup()
      resolve({ ok: false, code: null, detail: `探针准备失败：${String(error?.message ?? error)}` })
    }
  })
}

let cachedWshProbe = null

/**
 * Memoized `probeWsh` for the route hot path: a restart click should not pay
 * for a fresh probe every time, but a machine that changes state (AV updated,
 * policy pushed) must be able to re-probe through the diagnostics route.
 * @param wscriptExe - interpreter path.
 * @param force - ignore the cached verdict.
 * @returns probe result.
 */
export async function probeWshCached(wscriptExe, force = false) {
  if (force || cachedWshProbe === null) {
    cachedWshProbe = await probeWsh(wscriptExe)
  }
  return cachedWshProbe
}

/** Clear the memoized probe (diagnostics refresh). */
export function resetWshProbeCache() {
  cachedWshProbe = null
}

/**
 * Read a `REG_DWORD Enabled` value from the WSH settings key.
 * @param key - full hive path.
 * @returns 0/1 when present, null when unset or unreadable.
 */
function readEnabledDword(key) {
  return new Promise(resolve => {
    let child
    try {
      child = spawn('reg', ['query', key, '/v', 'Enabled'], { windowsHide: true })
    } catch {
      resolve(null)
      return
    }
    let out = ''
    child.stdout?.on('data', chunk => { out += chunk.toString('utf8') })
    child.once('error', () => resolve(null))
    child.once('exit', () => {
      const match = /Enabled\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(out)
      resolve(match === null ? null : Number.parseInt(match[1], 16))
    })
  })
}

/**
 * Detect every external capability this package depends on.
 * @param options - DI overrides for tests (`platform`, `env`, `force`).
 * @returns a serialisable report; safe to paste into an issue.
 */
export async function detectEnvironmentCapabilities(options = {}) {
  const platform = options.platform ?? process.platform
  const env = options.env ?? process.env
  const isWindows = platform === 'win32'

  const wscriptExe = options.wscriptExe ?? resolveWscriptExe(env)
  const cscExe = options.cscExe ?? resolveCscExe(env)
  const powershellExe = options.powershellExe ?? resolvePowershellExe(env)
  const shutdownExe = options.shutdownExe ?? resolveShutdownExe(env)

  const wshProbe = isWindows
    ? await probeWshCached(wscriptExe, options.force === true)
    : { ok: false, code: null, detail: '仅 Windows 提供脚本宿主' }

  const wshRegistryEnabled = isWindows
    ? (await readEnabledDword('HKLM\\SOFTWARE\\Microsoft\\Windows Script Host\\Settings')
      ?? await readEnabledDword('HKCU\\SOFTWARE\\Microsoft\\Windows Script Host\\Settings'))
    : null

  return {
    platform,
    arch: process.arch,
    node: {
      version: process.versions.node,
      electron: process.versions.electron ?? null,
      zstd: typeof zstdDecompressSync === 'function',
    },
    wscript: {
      path: wscriptExe,
      exists: isWindows ? existsSync(wscriptExe) : false,
      registryEnabled: wshRegistryEnabled,
      probe: wshProbe,
    },
    csc: { path: cscExe, exists: cscExe !== null },
    powershell: { path: powershellExe, exists: powershellExe !== null },
    shutdown: { path: shutdownExe, exists: shutdownExe !== null },
  }
}

/**
 * Register the authenticated `/powertoys/diagnostics` route.
 *
 * `GET` returns the capability report; `?refresh=1` re-probes instead of
 * using the memoized script-host verdict.
 *
 * @param ctx - registrant context.
 * @param options - DI overrides for tests.
 */
export function registerDiagnosticsRoute(ctx, options = {}) {
  ctx.inject(['webServer', 'connection'], scope => {
    const rejected = (req, res) => {
      const conn = scope.connection
      if (typeof conn?.requestRejection === 'function') {
        const rejection = conn.requestRejection(req)
        if (rejection === undefined || rejection === null) return false
        res.statusCode = typeof rejection === 'number' ? rejection : (rejection.status ?? 403)
        res.end()
        return true
      }
      if (typeof conn?.admit === 'function') {
        const verdict = conn.admit(req)
        if (verdict === true || verdict?.ok === true || verdict?.admitted === true) return false
        res.statusCode = verdict?.status ?? 403
        res.end()
        return true
      }
      return false
    }

    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: DIAGNOSTICS_ROUTE,
      handler: async (req, res) => {
        if (rejected(req, res)) return
        if (req.method !== 'GET') {
          res.statusCode = 405
          res.setHeader('allow', 'GET')
          res.end()
          return
        }
        const force = /[?&]refresh=1\b/.test(String(req.url ?? ''))
        const report = await detectEnvironmentCapabilities({ ...options, force })
        res.statusCode = 200
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.setHeader('cache-control', 'no-store')
        res.end(JSON.stringify({ ok: true, ...report }))
      },
    }), `powertoys: ${DIAGNOSTICS_ROUTE}`)
  })
}

export { DIAGNOSTICS_ROUTE }
