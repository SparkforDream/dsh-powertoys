// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Host module: authenticated DSH lifecycle route (`/powertoys/lifecycle`).
 *
 * Allows the header reload dropdown to quit or restart DSH safely:
 *   - Desktop (Windows `DeepSeek Harness.exe`): graceful WM_CLOSE to parent
 *     Electron main process, optional detached relaunch after exit.
 *   - Web (`dsh web` / Node host): graceful process exit for `quit`; `restart`
 *     is explicitly reported as unsupported so the UI greys it out cleanly.
 *
 * Safety:
 *   - Enforces DSH's `connection.requestRejection` (Host/Origin + session cookie).
 *   - Zero shell interpolation: executable path and PID pass strictly via env vars.
 *   - Respects `DSH_POWERTOYS_NO_LIFECYCLE=1` kill switch for safe verification.
 */
import { spawn as defaultSpawn } from 'node:child_process'

const LIFECYCLE_ROUTE = '/powertoys/lifecycle'
const LIFECYCLE_ACTIONS = ['quit', 'restart']

const DESKTOP_QUIT_PS = [
  'Start-Sleep -Milliseconds 180',
  '$targetPid = [int]$env:DSH_POWERTOYS_TARGET_PID',
  '& taskkill.exe /PID $targetPid 2>$null | Out-Null',
  'Wait-Process -Id $targetPid -Timeout 3 -ErrorAction SilentlyContinue',
  'if (Get-Process -Id $targetPid -ErrorAction SilentlyContinue) { Stop-Process -Id $targetPid -Force -ErrorAction SilentlyContinue }',
].join('; ')

const DESKTOP_RESTART_PS = [
  'Start-Sleep -Milliseconds 180',
  '$targetPid = [int]$env:DSH_POWERTOYS_TARGET_PID',
  '$exePath = $env:DSH_POWERTOYS_RESTART_EXE',
  '& taskkill.exe /PID $targetPid 2>$null | Out-Null',
  'Wait-Process -Id $targetPid -Timeout 3 -ErrorAction SilentlyContinue',
  'if (Get-Process -Id $targetPid -ErrorAction SilentlyContinue) { Stop-Process -Id $targetPid -Force -ErrorAction SilentlyContinue; Wait-Process -Id $targetPid -Timeout 2 -ErrorAction SilentlyContinue }',
  'Start-Sleep -Milliseconds 350',
  'if ($exePath) { Start-Process -FilePath $exePath }',
].join('; ')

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
  if (info.mode === 'desktop') {
    const script = action === 'restart' ? DESKTOP_RESTART_PS : DESKTOP_QUIT_PS
    return {
      kind: 'spawn',
      command: 'powershell.exe',
      argv: ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', script],
      extraEnv: action === 'restart'
        ? { DSH_POWERTOYS_TARGET_PID: String(ppid), DSH_POWERTOYS_RESTART_EXE: execPath }
        : { DSH_POWERTOYS_TARGET_PID: String(ppid) },
    }
  }
  return { kind: 'exit', code: 0 }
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

  ctx.inject(['webServer', 'connection'], scope => {
    const rejected = (req, res) => {
      const rejection = scope.connection?.requestRejection?.(req)
      if (rejection === undefined) return false
      res.statusCode = rejection
      res.end()
      return true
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
          try {
            const child = spawnImpl(plan.command, plan.argv, {
              detached: true,
              windowsHide: true,
              stdio: 'ignore',
              env: { ...env, ...plan.extraEnv },
            })
            child?.unref?.()
          } catch (error) {
            sendJson(res, 500, {
              ok: false,
              message: String(error?.message ?? error),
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
