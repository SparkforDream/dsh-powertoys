// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Host module: authenticated DSH lifecycle route (`/powertoys/lifecycle`).
 *
 * Allows the header reload dropdown (and Command Hub) to quit or restart DSH:
 *   - Desktop (Windows `DeepSeek Harness.exe`): writes a pair of self-deleting
 *     ASCII-safe WSH JScript (`.js`) helpers to `os.tmpdir()` and launches the
 *     bootstrapper via GUI-subsystem `wscript.exe //B //Nologo`. The bootstrapper
 *     uses WMI `Win32_Process.Create` (with `ShowWindow = 0`) to spawn the real
 *     `wscript.exe` worker under `WmiPrvSE.exe` (100% outside Electron's Job
 *     Object & process tree), which terminates DSH via pure WMI `.Terminate(0)`
 *     and relaunches the desktop binary via `WScript.Shell.Run`.
 *     Because NO console binary (`powershell.exe`, `cmd.exe`, `taskkill.exe`) is
 *     ever invoked, Windows 11 NEVER opens a Windows Terminal window and the
 *     restarted Electron app NEVER inherits a ConPTY handle.
 *   - Web (`dsh web` / Node host): graceful process exit for `quit`; `restart`
 *     is explicitly reported as unsupported so the UI greys it out cleanly.
 *
 * Safety:
 *   - Enforces DSH's `connection.requestRejection` / `connection.admit`.
 *   - Zero shell interpolation: paths and IDs are serialized with strict
 *     ASCII-only JS string escapes (`\uXXXX`).
 *   - Respects `DSH_POWERTOYS_NO_LIFECYCLE=1` kill switch for safe verification.
 */
import { spawn as defaultSpawn } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { probeWshCached } from './capabilities.js'

const LIFECYCLE_ROUTE = '/powertoys/lifecycle'
const LIFECYCLE_ACTIONS = ['quit', 'restart']

function lifecycleDisabled(env = process.env) {
  const raw = env.DSH_POWERTOYS_NO_LIFECYCLE
  if (raw === undefined) return false
  return !['', '0', 'false', 'no', 'off'].includes(String(raw).trim().toLowerCase())
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function readBoundedBody(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', chunk => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function jsAsciiString(value) {
  return JSON.stringify(String(value ?? '')).replace(/[^\x20-\x7e]/g, ch =>
    `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`)
}

function resolveWindowsBinary(relativeUnderSystem32, fallback, env = process.env) {
  const root = String(env.SystemRoot || env.WINDIR || 'C:\\Windows')
  const full = join(root, 'System32', relativeUnderSystem32)
  try {
    if (existsSync(full)) return full
  } catch {
    // fall through
  }
  return fallback
}

/**
 * Build the self-deleting WSH JScript (ES3) worker that runs inside GUI-subsystem
 * `wscript.exe` under `WmiPrvSE.exe`. Uses pure WMI `Win32_Process.Terminate(0)`
 * so zero console/Windows Terminal processes are ever created.
 */
export function buildDesktopWorkerScript({ action, targetPid, exePath, logPath = '' }) {
  const safePid = Math.max(0, Math.floor(Number(targetPid) || 0))
  const logFileExpr = logPath
    ? jsAsciiString(logPath)
    : 'fso.GetSpecialFolder(2) + "\\\\dsh-powertoys-lifecycle.log"'

  const lines = [
    'var fso = new ActiveXObject("Scripting.FileSystemObject");',
    'var sh = new ActiveXObject("WScript.Shell");',
    `var TARGET_PID = ${safePid};`,
    `var EXE_PATH = ${jsAsciiString(exePath)};`,
    'var EXE_LOWER = EXE_PATH.toLowerCase();',
    `var ACTION = ${jsAsciiString(action)};`,
    `var LOG_PATH = ${logFileExpr};`,
    'var SELF_SCRIPT = WScript.ScriptFullName;',
    'var SELF_LOWER = SELF_SCRIPT.toLowerCase();',
    'function pad2(n) { return n < 10 ? "0" + n : "" + n; }',
    'function pad3(n) { return n < 10 ? "00" + n : (n < 100 ? "0" + n : "" + n); }',
    'function writeLog(m) {',
    '  try {',
    '    var d = new Date();',
    '    var t = pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds()) + "." + pad3(d.getMilliseconds());',
    '    var f = fso.OpenTextFile(LOG_PATH, 8, true);',
    '    f.WriteLine("[" + t + "] " + m);',
    '    f.Close();',
    '  } catch (e) {}',
    '}',
    'function wqlEscape(s) { return s.replace(/\\\\/g, "\\\\\\\\").replace(/\'/g, "\\\\\'"); }',
    'function killTargetTree(wmi) {',
    '  var list = [];',
    '  var byParent = {};',
    '  var byPid = {};',
    '  var e = new Enumerator(wmi.ExecQuery("SELECT ProcessId, ParentProcessId, ExecutablePath FROM Win32_Process"));',
    '  for (; !e.atEnd(); e.moveNext()) {',
    '    var p = e.item();',
    '    var pid = p.ProcessId;',
    '    var ppid = p.ParentProcessId;',
    '    var exe = p.ExecutablePath ? ("" + p.ExecutablePath).toLowerCase() : "";',
    '    if (exe.indexOf("\\\\wscript.exe") !== -1) continue;',
    '    var rec = { pid: pid, ppid: ppid, exe: exe, item: p };',
    '    list.push(rec);',
    '    byPid[pid] = rec;',
    '    if (!byParent[ppid]) byParent[ppid] = [];',
    '    byParent[ppid].push(rec);',
    '  }',
    '  var seen = {};',
    '  var ordered = [];',
    '  var queue = [];',
    '  if (TARGET_PID > 0 && byPid[TARGET_PID]) {',
    '    seen[TARGET_PID] = true;',
    '    queue.push(TARGET_PID);',
    '  }',
    '  for (var i = 0; i < list.length; i++) {',
    '    var r = list[i];',
    '    if (EXE_LOWER && r.exe === EXE_LOWER && !seen[r.pid]) {',
    '      seen[r.pid] = true;',
    '      queue.push(r.pid);',
    '    }',
    '  }',
    '  var head = 0;',
    '  while (head < queue.length) {',
    '    var cur = queue[head++];',
    '    ordered.push(cur);',
    '    var kids = byParent[cur];',
    '    if (kids) {',
    '      for (var k = 0; k < kids.length; k++) {',
    '        var kp = kids[k].pid;',
    '        if (!seen[kp]) {',
    '          seen[kp] = true;',
    '          queue.push(kp);',
    '        }',
    '      }',
    '    }',
    '  }',
    '  var killed = 0;',
    '  // Terminate root Electron window FIRST so the UI vanishes within ~0.3s,',
    '  // then sweep any remaining children/MCP processes from the snapshot.',
    '  for (var j = 0; j < ordered.length; j++) {',
    '    var rec2 = byPid[ordered[j]];',
    '    if (!rec2) continue;',
    '    try {',
    '      if (rec2.item.Terminate(0) === 0) killed++;',
    '    } catch (err) {}',
    '  }',
    '  return killed;',
    '}',
    'function sweepExe(wmi) {',
    '  if (!EXE_PATH) return 0;',
    '  var alive = 0;',
    '  var e = new Enumerator(wmi.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE ExecutablePath = \'" + wqlEscape(EXE_PATH) + "\'"));',
    '  for (; !e.atEnd(); e.moveNext()) {',
    '    var p = e.item();',
    '    alive++;',
    '    try { p.Terminate(0); } catch (err) {}',
    '  }',
    '  return alive;',
    '}',
    'try {',
    '  writeLog("wsh worker start action=" + ACTION + " targetPid=" + TARGET_PID);',
    '  WScript.Sleep(120);',
    '  var wmi = GetObject("winmgmts:{impersonationLevel=impersonate}!\\\\\\\\.\\\\root\\\\cimv2");',
    '  var killed = killTargetTree(wmi);',
    '  writeLog("terminated count=" + killed);',
  ]

  if (action === 'restart') {
    lines.push(
      '  var deadline = new Date().getTime() + 6000;',
      '  while (new Date().getTime() < deadline) {',
      '    if (sweepExe(wmi) === 0) break;',
      '    WScript.Sleep(200);',
      '  }',
      '  WScript.Sleep(650);',
      '  if (EXE_PATH && fso.FileExists(EXE_PATH)) {',
      '    var workDir = fso.GetParentFolderName(EXE_PATH);',
      '    if (workDir) { try { sh.CurrentDirectory = workDir; } catch (e0) {} }',
      '    writeLog("relaunching " + EXE_PATH);',
      '    // Prefer the user pinned taskbar shortcut that points at this exe: launching',
      '    // through the .lnk lets Windows attach the pin identity (AppUserModelID,',
      '    // icon) so the new window groups under the pinned icon instead of adding',
      '    // a second one. Falls back to the plain exe when none is found.',
      '    var launchTarget = "\\"" + EXE_PATH + "\\"";',
      '    try {',
      '      var appData = sh.ExpandEnvironmentStrings("%APPDATA%");',
      '      if (appData && appData.indexOf("%") === -1) {',
      '        var pinDir = appData + "\\\\Microsoft\\\\Internet Explorer\\\\Quick Launch\\\\User Pinned\\\\TaskBar";',
      '        if (fso.FolderExists(pinDir)) {',
      '          var fe = new Enumerator(fso.GetFolder(pinDir).Files);',
      '          for (; !fe.atEnd(); fe.moveNext()) {',
      '            var lf = fe.item();',
      '            if (lf.Name.toLowerCase().slice(-4) !== ".lnk") continue;',
      '            var sc = sh.CreateShortcut(lf.Path);',
      '            if (("" + sc.TargetPath).toLowerCase() === EXE_PATH.toLowerCase()) {',
      '              launchTarget = "\\"" + lf.Path + "\\"";',
      '              writeLog("using pinned shortcut " + lf.Path);',
      '              break;',
      '            }',
      '          }',
      '        }',
      '      }',
      '    } catch (ePin) {',
      '      writeLog("pinned shortcut lookup failed: " + ePin.message);',
      '    }',
      '    var launched = false;',
      '    try {',
      '      sh.Run(launchTarget, 1, false);',
      '      launched = true;',
      '    } catch (e1) {',
      '      writeLog("sh.Run failed: " + e1.message);',
      '      try {',
      '        sh.Run("\\"" + EXE_PATH + "\\"", 1, false);',
      '        launched = true;',
      '      } catch (e1b) {',
      '        writeLog("sh.Run exe fallback failed: " + e1b.message);',
      '      }',
      '    }',
      '    if (!launched) {',
      '      try {',
      '        var app = new ActiveXObject("Shell.Application");',
      '        app.ShellExecute(EXE_PATH, "", workDir || "", "open", 1);',
      '      } catch (e2) {',
      '        writeLog("ShellExecute failed: " + e2.message);',
      '      }',
      '    }',
      '  } else {',
      '    writeLog("exePath missing: " + EXE_PATH);',
      '  }',
    )
  } else {
    lines.push(
      '  for (var s = 0; s < 3; s++) {',
      '    if (sweepExe(wmi) === 0) break;',
      '    WScript.Sleep(200);',
      '  }',
      '  writeLog("quit complete");',
    )
  }

  lines.push(
    '} catch (e) {',
    '  writeLog("worker error: " + e.message);',
    '} finally {',
    '  try { fso.DeleteFile(SELF_SCRIPT, true); } catch (e) {}',
    '}',
  )

  return lines.join('\r\n')
}

/**
 * Build the short-lived WSH JScript bootstrapper that spawns `workerPath` via
 * WMI `Win32_Process.Create` (completely outside Electron's Job Object and
 * process tree) with `ShowWindow = 0`, then deletes itself.
 */
export function buildDesktopBootstrapScript({ wscriptExe, workerPath }) {
  return [
    'var fso = new ActiveXObject("Scripting.FileSystemObject");',
    `var WSCRIPT = ${jsAsciiString(wscriptExe)};`,
    `var WORKER = ${jsAsciiString(workerPath)};`,
    'var CMD = "\\"" + WSCRIPT + "\\" //B //Nologo \\"" + WORKER + "\\"";',
    'try {',
    '  var launched = false;',
    '  try {',
    '    var wmi = GetObject("winmgmts:{impersonationLevel=impersonate}!\\\\\\\\.\\\\root\\\\cimv2");',
    '    var startup = wmi.Get("Win32_ProcessStartup").SpawnInstance_();',
    '    startup.ShowWindow = 0;',
    '    var proc = wmi.Get("Win32_Process");',
    '    var inP = proc.Methods_("Create").InParameters.SpawnInstance_();',
    '    inP.CommandLine = CMD;',
    '    inP.ProcessStartupInformation = startup;',
    '    var outP = proc.ExecMethod_("Create", inP);',
    '    if (outP && outP.ReturnValue === 0) launched = true;',
    '  } catch (e1) {}',
    '  if (!launched) {',
    '    var sh = new ActiveXObject("WScript.Shell");',
    '    sh.Run(CMD, 0, false);',
    '  }',
    '} finally {',
    '  try { fso.DeleteFile(WScript.ScriptFullName, true); } catch (e2) {}',
    '}',
  ].join('\r\n')
}

/**
 * Inspect the host runtime to determine whether we are inside DSH Desktop
 * (Electron child host whose parent is `DeepSeek Harness.exe`) or Web/CLI mode.
 */
export function detectLifecycleInfo(options = {}) {
  const platform = options.platform ?? process.platform
  const execPath = String(options.execPath ?? process.execPath ?? '')
  const argv = Array.isArray(options.argv) ? options.argv : process.argv
  const ppid = Number(options.ppid ?? process.ppid)
  const isDesktopBinary = /deepseek\s*harness\.exe$/i.test(execPath)
    || (argv.some(a => /dsh-desktop-host/i.test(String(a))) && /\.exe$/i.test(execPath) && !/node\.exe$/i.test(execPath))
  const isWinDesktop = platform === 'win32'
    && isDesktopBinary
    && Number.isInteger(ppid)
    && ppid > 0
  const mode = isWinDesktop ? 'desktop' : 'web'
  return {
    platform,
    mode,
    capabilities: {
      reload: { supported: true, reason: '' },
      restart: isWinDesktop
        ? { supported: true, reason: '' }
        : { supported: false, reason: '仅桌面端支持一键重启，Web 端请刷新页面或在终端重启' },
      quit: { supported: true, reason: '' },
    },
  }
}

function lifecyclePlanFor(action, info, options = {}) {
  const execPath = String(options.execPath ?? process.execPath ?? '')
  const ppid = Number(options.ppid ?? process.ppid)
  const env = options.env ?? process.env
  if (info.mode === 'desktop') {
    const wscriptExe = resolveWindowsBinary('wscript.exe', 'wscript.exe', env)
    const stamp = `${ppid}-${Date.now()}`
    const workerPath = join(tmpdir(), `dsh-powertoys-${action}-worker-${stamp}.js`)
    const bootPath = join(tmpdir(), `dsh-powertoys-${action}-boot-${stamp}.js`)
    const workerScript = buildDesktopWorkerScript({
      action,
      targetPid: ppid,
      exePath: execPath,
      logPath: options.logPath ?? '',
    })
    const bootScript = buildDesktopBootstrapScript({ wscriptExe, workerPath })
    return {
      kind: 'spawn',
      command: wscriptExe,
      bootPath,
      bootScript,
      workerPath,
      workerScript,
      argv: ['//B', '//Nologo', bootPath],
      extraEnv: action === 'restart'
        ? { DSH_POWERTOYS_TARGET_PID: String(ppid), DSH_POWERTOYS_RESTART_EXE: execPath }
        : { DSH_POWERTOYS_TARGET_PID: String(ppid) },
    }
  }
  return { kind: 'exit', code: 0 }
}

/**
 * Wait for `spawn` vs async `error`, then for a short bounded window for the
 * helper to actually exit, so ENOENT / EACCES / a non-zero exit report
 * honestly as a failure instead of silently returning 200 OK.
 *
 * Why the exit code matters: `wscript.exe` is a GUI-subsystem binary that
 * exits immediately when Windows Script Host is disabled, blocked by AV, or
 * has its `.js` association hijacked. In that case `spawn` still succeeds and
 * the old 120 ms timer reported success while nothing had run. Observing the
 * exit code turns that silent no-op into a real error.
 *
 * A helper that is still running after the window is treated as success: the
 * bootstrap is asynchronous by design and unref'd so it outlives this request.
 *
 * @param spawnImpl - `child_process.spawn` or a test double.
 * @param command - executable to start.
 * @param argv - argument vector (never a shell string).
 * @param spawnOpts - spawn options.
 * @param exitWindowMs - how long to wait for an exit verdict.
 * @returns `{ ok, error?, code? }`.
 */
function spawnChecked(spawnImpl, command, argv, spawnOpts, exitWindowMs = 3000) {
  return new Promise(resolveSpawn => {
    let child
    try {
      child = spawnImpl(command, argv, spawnOpts)
    } catch (error) {
      resolveSpawn({ ok: false, error: String(error?.message ?? error) })
      return
    }
    if (!child || typeof child.on !== 'function') {
      child?.unref?.()
      resolveSpawn({ ok: true })
      return
    }
    let settled = false
    const listen = (event, fn) => {
      if (typeof child.once === 'function') child.once(event, fn)
      else child.on(event, fn)
    }
    const done = result => {
      if (settled) return
      settled = true
      clearTimeout(spawnTimer)
      clearTimeout(exitTimer)
      child.unref?.()
      resolveSpawn(result)
    }
    listen('error', err => done({ ok: false, error: String(err?.message ?? err) }))
    // A non-zero exit is a real failure; a zero exit is the expected fast path.
    listen('exit', code => {
      const numeric = Number(code)
      if (Number.isFinite(numeric) && numeric !== 0) {
        done({ ok: false, code: numeric, error: `辅助进程退出码 ${numeric}` })
        return
      }
      done({ ok: true, code: Number.isFinite(numeric) ? numeric : 0 })
    })
    // `spawn` only proves the process object was created, so it no longer
    // settles the promise; it just stops the "never even started" wait.
    listen('spawn', () => {
      clearTimeout(spawnTimer)
    })
    const spawnTimer = setTimeout(() => done({ ok: true }), 120)
    const exitTimer = setTimeout(() => done({ ok: true }), exitWindowMs)
    spawnTimer.unref?.()
    exitTimer.unref?.()
  })
}

/**
 * Register the authenticated `/powertoys/lifecycle` route.
 * @param ctx - registrant context.
 * @param options - optional DI overrides for unit testing.
 */
export function registerLifecycleRoute(ctx, options = {}) {
  const spawnImpl = options.spawn ?? defaultSpawn
  const exitImpl = options.exit ?? (code => process.exit(code))
  const env = options.env ?? process.env
  const delayMs = options.delayMs ?? 150
  const writeFileImpl = options.writeFileSync ?? writeFileSync
  // Injectable so tests never touch the real script host; the default memoizes
  // the probe because a restart click must not pay for it every time.
  const probeImpl = options.probeWsh ?? (wscriptExe => probeWshCached(wscriptExe, options.forceProbe === true))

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
      path: LIFECYCLE_ROUTE,
      handler: async (req, res) => {
        if (rejected(req, res)) return

        const info = detectLifecycleInfo(options)

        if (req.method === 'GET') {
          sendJson(res, 200, info)
          return
        }

        if (req.method !== 'POST') {
          res.statusCode = 405
          res.setHeader('allow', 'GET, POST')
          res.end()
          return
        }

        const contentType = String(req.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase()
        if (contentType !== 'application/json') {
          sendJson(res, 415, { code: 'unsupported-media-type', message: 'content-type must be application/json' })
          return
        }

        let payload
        try {
          payload = JSON.parse(await readBoundedBody(req))
        } catch {
          sendJson(res, 400, { code: 'bad-request', message: 'body must be a JSON object' })
          return
        }
        if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
          sendJson(res, 400, { code: 'bad-request', message: 'body must be a JSON object' })
          return
        }

        const action = String(payload.action ?? '')
        if (!LIFECYCLE_ACTIONS.includes(action)) {
          sendJson(res, 400, {
            code: 'invalid-action',
            message: `action must be one of: ${LIFECYCLE_ACTIONS.join(', ')}`,
          })
          return
        }

        if (!info.capabilities[action]?.supported) {
          sendJson(res, 409, {
            code: `${action}-unsupported`,
            message: info.capabilities[action]?.reason || `${action} is not supported in ${info.mode} mode`,
            mode: info.mode,
          })
          return
        }

        const plan = lifecyclePlanFor(action, info, options)

        if (payload.dryRun === true) {
          sendJson(res, 200, {
            ok: true,
            dryRun: true,
            action,
            mode: info.mode,
            command: plan.command ?? null,
            argv: plan.argv ?? [],
          })
          return
        }

        if (lifecycleDisabled(env)) {
          sendJson(res, 200, {
            ok: true,
            dryRun: true,
            disabled: true,
            action,
            mode: info.mode,
            command: plan.command ?? null,
            argv: plan.argv ?? [],
            message: 'DSH_POWERTOYS_NO_LIFECYCLE is set; nothing was run.',
          })
          return
        }

        if (plan.kind === 'spawn') {
          // Preflight the script host before writing anything. A machine with
          // Windows Script Host disabled (policy, AV, hijacked .js
          // association) would otherwise accept the request, exit instantly,
          // and leave the UI to guess from a 10 s timeout.
          const wsh = await probeImpl(plan.command)
          if (wsh.ok !== true) {
            sendJson(res, 409, {
              ok: false,
              code: 'script-host-unavailable',
              action,
              mode: info.mode,
              message: `本机无法执行 Windows 脚本宿主，重启/关闭无法完成：${wsh.detail}`,
              detail: wsh.detail,
              hint: '可在设置页“环境诊断”复制完整报告；如需临时绕过，请在终端手动重启 DSH。',
            })
            return
          }
          if (wsh.wmi && wsh.wmi.ok === false) {
            // wscript itself runs, but the restart worker is started through
            // WMI Win32_Process.Create. Security suites that block that hop
            // would otherwise accept the request and silently do nothing.
            sendJson(res, 409, {
              ok: false,
              code: 'wmi-spawn-blocked',
              action,
              mode: info.mode,
              message: `本机拦截了脚本通过 WMI 启动子进程，重启/关闭无法完成：${wsh.wmi.detail}`,
              detail: wsh.wmi.detail,
              hint: '请在安全软件（如火绒）的防护记录中放行 wscript.exe，或在终端手动重启 DSH。',
            })
            return
          }
          try {
            // Pure 7-bit ASCII JScript (\uXXXX escaped) avoids all Windows codepage issues.
            writeFileImpl(plan.workerPath, plan.workerScript, 'ascii')
            writeFileImpl(plan.bootPath, plan.bootScript, 'ascii')
          } catch (error) {
            sendJson(res, 500, {
              ok: false,
              message: `写入临时重启脚本失败：${String(error?.message ?? error)}`,
            })
            return
          }
          // `wscript.exe` is a GUI-subsystem binary (no console, no Windows Terminal,
          // no ConPTY). `boot.js` immediately launches `worker.js` via WMI
          // `Win32_Process.Create` outside Electron's Job Object and exits.
          const spawned = await spawnChecked(spawnImpl, plan.command, plan.argv, {
            windowsHide: true,
            stdio: 'ignore',
            env: { ...env, ...plan.extraEnv },
          }, options.exitWindowMs ?? 3000)
          if (!spawned.ok) {
            sendJson(res, 500, {
              ok: false,
              code: 'helper-exit-failed',
              action,
              mode: info.mode,
              message: `系统辅助进程启动失败：${spawned.error}`,
              detail: spawned.error,
            })
            return
          }
          sendJson(res, 200, { ok: true, action, mode: info.mode })
          return
        }

        sendJson(res, 200, { ok: true, action, mode: info.mode })
        const timer = setTimeout(() => {
          exitImpl(plan.code)
        }, delayMs)
        timer.unref?.()
      },
    }), `powertoys: ${LIFECYCLE_ROUTE}`)
  })
}

export { LIFECYCLE_ROUTE, LIFECYCLE_ACTIONS }
