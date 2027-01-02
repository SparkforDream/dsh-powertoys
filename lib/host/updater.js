// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Host module: authenticated self-update route (`/powertoys/update`).
 *
 * Allows the user to check for newer `dsh-powertoys` releases and download/
 * install an update for this plugin alone right from Settings → DSH PowerToys:
 *   - `GET /powertoys/update`          — returns current version & install context.
 *   - `GET /powertoys/update?check=1`  — queries npmjs (with npmmirror fallback)
 *                                        and compares SemVer against current.
 *   - `POST /powertoys/update`         — downloads & installs the latest version
 *                                        into the active DSH profile via pnpm/npm.
 *
 * Safety:
 *   - Enforces host route authentication via `./auth.js`.
 *   - Strictly validates SemVer strings; zero shell interpolation (array argv).
 *   - Detects local developer junctions / symlinks / git workspaces and refuses
 *     in-place overwrite so live development directories are never clobbered.
 *   - Respects `DSH_POWERTOYS_NO_UPDATE=1` kill switch for safe dry-run tests.
 */
import { spawn as defaultSpawn } from 'node:child_process'
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rejectUnauthorizedHostRequest } from './auth.js'

const UPDATE_ROUTE = '/powertoys/update'
const PKG_NAME = 'dsh-powertoys'
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/
const SAFE_REGISTRY_RE = /^https:\/\/[A-Za-z0-9._:/-]+$/i
const REGISTRIES = [
  { id: 'npmjs', base: 'https://registry.npmjs.org' },
  { id: 'npmmirror', base: 'https://registry.npmmirror.com' },
]

function updateDisabled(env = process.env) {
  const raw = env.DSH_POWERTOYS_NO_UPDATE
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
  return new Promise((resolveBody, reject) => {
    let settled = false
    let size = 0
    const chunks = []
    const ok = val => {
      if (settled) return
      settled = true
      resolveBody(val)
    }
    const fail = err => {
      if (settled) return
      settled = true
      reject(err)
    }
    req.on('data', chunk => {
      if (settled) return
      size += chunk.length
      if (size > limit) {
        const err = new Error('body too large')
        err.statusCode = 413
        fail(err)
        req.destroy?.()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')))
    req.on('error', fail)
  })
}

/**
 * Pure SemVer comparison (`a` vs `b`): returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a, b) {
  const parse = v => {
    const clean = String(v ?? '').trim().replace(/^v/i, '')
    const [core, pre = ''] = clean.split('-', 2)
    const parts = core.split('.').map(n => Number.parseInt(n, 10) || 0)
    return { major: parts[0] || 0, minor: parts[1] || 0, patch: parts[2] || 0, pre }
  }
  const pa = parse(a)
  const pb = parse(b)
  for (const key of ['major', 'minor', 'patch']) {
    if (pa[key] !== pb[key]) return pa[key] > pb[key] ? 1 : -1
  }
  if (pa.pre === pb.pre) return 0
  if (pa.pre === '') return 1
  if (pb.pre === '') return -1
  return pa.pre > pb.pre ? 1 : -1
}

export function readCurrentPackageVersion(pkgDir) {
  try {
    const raw = readFileSync(join(pkgDir, 'package.json'), 'utf8')
    const parsed = JSON.parse(raw)
    return typeof parsed?.version === 'string' ? parsed.version.trim() : '0.0.0'
  } catch {
    return '0.0.0'
  }
}

/**
 * Inspect how this plugin is installed so updates target the exact DSH profile
 * directory and never overwrite a live developer checkout.
 */
export function detectInstallContext(options = {}) {
  const defaultPkgDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const pkgDir = resolve(options.pkgDir ?? defaultPkgDir)
  const currentVersion = options.currentVersion ?? readCurrentPackageVersion(pkgDir)

  let isSymlink = false
  try {
    isSymlink = lstatSync(pkgDir).isSymbolicLink()
  } catch {
    isSymlink = false
  }
  const hasGitDir = existsSync(join(pkgDir, '.git'))

  // Walk upward to see if we live inside `<profileDir>/node_modules/dsh-powertoys`
  const parent = dirname(pkgDir)
  let profileDir = null
  if (basename(parent).toLowerCase() === 'node_modules') {
    const candidate = dirname(parent)
    if (existsSync(join(candidate, 'package.json'))) {
      profileDir = candidate
    }
  }

  let profileSpec = ''
  let usesPnpm = false
  if (profileDir !== null) {
    usesPnpm = existsSync(join(profileDir, 'pnpm-lock.yaml'))
    try {
      const profilePkg = JSON.parse(readFileSync(join(profileDir, 'package.json'), 'utf8'))
      profileSpec = String(profilePkg?.dependencies?.[PKG_NAME] ?? profilePkg?.devDependencies?.[PKG_NAME] ?? '')
    } catch {
      profileSpec = ''
    }
  }

  const isLocalSpec = /^(file:|link:|workspace:)/i.test(profileSpec)
  const isDevLink = isSymlink || hasGitDir || isLocalSpec

  let canAutoUpdate = false
  let reason = ''
  let installer = usesPnpm ? 'pnpm' : 'npm'

  if (isDevLink) {
    canAutoUpdate = false
    reason = '当前为本地开发版本，请直接从源码更新'
  } else if (profileDir === null) {
    canAutoUpdate = false
    reason = '无法自动定位插件目录，请在插件页或终端手动更新'
  } else {
    canAutoUpdate = true
    installer = usesPnpm ? 'pnpm' : 'npm'
  }

  return {
    packageName: PKG_NAME,
    currentVersion,
    pkgDir,
    profileDir,
    profileSpec,
    installer,
    isDevLink,
    canAutoUpdate,
    reason,
  }
}

/**
 * Fetch latest published version metadata for `dsh-powertoys` from npmjs
 * (falling back automatically to npmmirror if npmjs is slow or blocked).
 */
export async function fetchLatestReleaseInfo(options = {}) {
  const fetchImpl = options.fetch ?? globalThis.fetch
  const timeoutMs = options.timeoutMs ?? 9000
  const registries = options.registries ?? REGISTRIES
  const errors = []

  for (const reg of registries) {
    const url = `${reg.base}/${PKG_NAME}/latest`
    try {
      const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(timeoutMs)
        : undefined
      const res = await fetchImpl(url, {
        headers: { accept: 'application/json' },
        signal,
      })
      if (!res.ok) {
        errors.push(`${reg.id}: HTTP ${res.status}`)
        continue
      }
      const data = await res.json()
      const version = typeof data?.version === 'string' ? data.version.trim() : ''
      if (!SEMVER_RE.test(version)) {
        errors.push(`${reg.id}: invalid version`)
        continue
      }
      return {
        ok: true,
        latestVersion: version,
        registry: reg.id,
        registryUrl: reg.base,
        tarballUrl: typeof data?.dist?.tarball === 'string' ? data.dist.tarball : '',
        releaseUrl: `https://github.com/SparkforDream/dsh-powertoys/releases/tag/v${version}`,
      }
    } catch (err) {
      errors.push(`${reg.id}: ${String(err?.message ?? err)}`)
    }
  }

  return {
    ok: false,
    error: `检查更新失败（${errors.join('；')}）`,
  }
}

function runCommandWithCapture(spawnImpl, command, args, cwd, timeoutMs = 120_000, platform = process.platform) {
  return new Promise(resolveRun => {
    let stdout = ''
    let stderr = ''
    let settled = false
    let timer = null
    const finish = result => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      resolveRun(result)
    }

    const spawnOpts = {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    }

    let child
    try {
      child = spawnImpl(command, args, spawnOpts)
    } catch (err) {
      // Node >=20.12 / v26 (CVE-2024-27980) throws EINVAL synchronously when spawning .cmd/.bat without shell.
      // Only after strict SemVer + safe-registry validation do we fall back to ComSpec /d /s /c (zero DEP0190).
      if (platform === 'win32' && /\.(?:cmd|bat)$/i.test(command) && err?.code === 'EINVAL') {
        try {
          child = spawnImpl(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', command, ...args], spawnOpts)
        } catch (err2) {
          finish({ ok: false, code: -1, error: String(err2?.message ?? err2), stdout, stderr })
          return
        }
      } else {
        finish({ ok: false, code: -1, error: String(err?.message ?? err), stdout, stderr })
        return
      }
    }

    const append = (buf, chunk) => {
      const next = buf + String(chunk)
      return next.length > 6000 ? next.slice(-6000) : next
    }
    child.stdout?.on('data', d => { stdout = append(stdout, d) })
    child.stderr?.on('data', d => { stderr = append(stderr, d) })
    child.on('error', err => finish({ ok: false, code: -1, error: String(err?.message ?? err), stdout, stderr }))
    child.on('close', code => finish({ ok: code === 0, code: code ?? -1, error: '', stdout, stderr }))

    timer = setTimeout(() => {
      try { child.kill() } catch { /* ignore */ }
      finish({ ok: false, code: -1, error: '安装更新超时（120 秒）', stdout, stderr })
    }, timeoutMs)
    timer.unref?.()
  })
}

/**
 * Install the target version into the active DSH profile using pnpm (preferred
 * when `pnpm-lock.yaml` is present) with automatic fallback to npm.
 */
export async function performProfileUpdate(context, targetVersion, options = {}) {
  const spawnImpl = options.spawn ?? defaultSpawn
  const platform = options.platform ?? process.platform
  const rawRegistry = typeof options.registryUrl === 'string' ? options.registryUrl.trim() : ''
  const registryUrl = SAFE_REGISTRY_RE.test(rawRegistry) ? rawRegistry : REGISTRIES[0].base
  const cleanVersion = typeof targetVersion === 'string' ? targetVersion.trim().replace(/^v/i, '') : ''
  if (!SEMVER_RE.test(cleanVersion)) {
    return { ok: false, error: '目标版本号格式无效' }
  }
  const spec = `${PKG_NAME}@${cleanVersion}`

  const binName = base => (platform === 'win32' ? `${base}.cmd` : base)
  const candidates = context.installer === 'pnpm'
    ? [
        { tool: 'pnpm', cmd: binName('pnpm'), args: ['add', spec, `--registry=${registryUrl}`] },
        { tool: 'npm', cmd: binName('npm'), args: ['install', '--no-audit', '--no-fund', spec, `--registry=${registryUrl}`] },
      ]
    : [
        { tool: 'npm', cmd: binName('npm'), args: ['install', '--no-audit', '--no-fund', spec, `--registry=${registryUrl}`] },
      ]

  const failures = []
  for (const plan of candidates) {
    const res = await runCommandWithCapture(spawnImpl, plan.cmd, plan.args, context.profileDir, options.timeoutMs ?? 120_000, platform)
    if (res.ok) {
      return { ok: true, tool: plan.tool, installedVersion: cleanVersion }
    }
    failures.push(`${plan.tool}: ${res.error || res.stderr.trim() || `exit ${res.code}`}`)
  }

  return {
    ok: false,
    error: `自动更新执行失败（${failures.join(' | ')}）`,
  }
}

/**
 * Mount `GET/POST /powertoys/update` on DSH's authenticated Cordis webServer.
 */
export function registerUpdateRoute(ctx, options = {}) {
  if (!ctx || typeof ctx.inject !== 'function') return

  const env = options.env ?? process.env
  const detect = options.detectInstallContext ?? (() => detectInstallContext(options))
  const fetchLatest = options.fetchLatestReleaseInfo ?? (opts => fetchLatestReleaseInfo({ ...options, ...opts }))
  const runUpdate = options.performProfileUpdate ?? ((c, v, opts) => performProfileUpdate(c, v, { ...options, ...opts }))

  let busy = false

  ctx.inject(['webServer', 'connection'], scope => {
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: UPDATE_ROUTE,
      handler: async (req, res, peer) => {
        if (rejectUnauthorizedHostRequest(req, res, scope.connection, peer, { json: true, errorField: 'message' })) return

        let url
        try {
          url = new URL(req.url ?? UPDATE_ROUTE, 'http://dsh.internal')
        } catch {
          sendJson(res, 400, { ok: false, message: '请求地址格式无效' })
          return
        }

        if (req.method === 'GET') {
          const info = detect()
          const shouldCheck = url.searchParams.get('check') === '1'
          if (!shouldCheck) {
            sendJson(res, 200, {
              ok: true,
              ...info,
              busy,
              releaseUrl: `https://github.com/SparkforDream/dsh-powertoys/releases/tag/v${info.currentVersion}`,
            })
            return
          }

          const remote = await fetchLatest()
          if (!remote.ok) {
            sendJson(res, 502, {
              ok: false,
              ...info,
              busy,
              message: remote.error,
            })
            return
          }

          const cmp = compareSemver(remote.latestVersion, info.currentVersion)
          sendJson(res, 200, {
            ok: true,
            ...info,
            busy,
            latestVersion: remote.latestVersion,
            updateAvailable: cmp > 0,
            registry: remote.registry,
            registryUrl: remote.registryUrl,
            tarballUrl: remote.tarballUrl,
            releaseUrl: remote.releaseUrl,
          })
          return
        }

        if (req.method !== 'POST') {
          res.setHeader('allow', 'GET, POST')
          sendJson(res, 405, { ok: false, message: 'method not allowed' })
          return
        }

        if (busy) {
          sendJson(res, 409, { ok: false, message: '插件正在更新中，请稍候…' })
          return
        }

        let body = {}
        try {
          const raw = await readBoundedBody(req)
          if (raw.trim() !== '') {
            const parsed = JSON.parse(raw)
            if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
              sendJson(res, 400, { ok: false, message: '请求体必须为 JSON 对象' })
              return
            }
            body = parsed
          }
        } catch (err) {
          const code = err?.statusCode === 413 ? 413 : 400
          sendJson(res, code, { ok: false, message: code === 413 ? '请求体超出大小限制' : '请求体格式无效' })
          return
        }

        const info = detect()
        let targetVersion = typeof body?.version === 'string' ? body.version.trim().replace(/^v/i, '') : ''
        const rawReg = typeof body?.registryUrl === 'string' ? body.registryUrl.trim() : ''
        let registryUrl = SAFE_REGISTRY_RE.test(rawReg) ? rawReg : REGISTRIES[0].base

        if (targetVersion !== '' && !SEMVER_RE.test(targetVersion)) {
          sendJson(res, 400, { ok: false, message: '目标版本号格式无效' })
          return
        }

        if (targetVersion === '') {
          const remote = await fetchLatest()
          if (!remote.ok) {
            sendJson(res, 502, { ok: false, message: remote.error })
            return
          }
          targetVersion = remote.latestVersion
          registryUrl = remote.registryUrl
        }

        if (compareSemver(targetVersion, info.currentVersion) <= 0 && body?.force !== true) {
          sendJson(res, 200, {
            ok: true,
            alreadyLatest: true,
            currentVersion: info.currentVersion,
            installedVersion: info.currentVersion,
            latestVersion: targetVersion,
            needsRestart: false,
            message: `当前已是最新版本（v${info.currentVersion}）`,
          })
          return
        }

        if (updateDisabled(env)) {
          sendJson(res, 200, {
            ok: true,
            dryRun: true,
            previousVersion: info.currentVersion,
            installedVersion: targetVersion,
            needsRestart: false,
            message: `演练模式：目标版本 v${targetVersion}（未执行写入）`,
          })
          return
        }

        if (!info.canAutoUpdate) {
          sendJson(res, 409, {
            ok: false,
            ...info,
            latestVersion: targetVersion,
            message: info.reason || '当前安装方式不支持自动更新',
          })
          return
        }

        if (busy) {
          sendJson(res, 409, { ok: false, message: '插件正在更新中，请稍候…' })
          return
        }

        busy = true
        try {
          const result = await runUpdate(info, targetVersion, { registryUrl })
          if (!result.ok) {
            sendJson(res, 500, { ok: false, message: result.error })
            return
          }
          sendJson(res, 200, {
            ok: true,
            previousVersion: info.currentVersion,
            installedVersion: result.installedVersion,
            tool: result.tool,
            needsRestart: true,
            releaseUrl: `https://github.com/SparkforDream/dsh-powertoys/releases/tag/v${result.installedVersion}`,
            message: `已下载并更新至 v${result.installedVersion}，重启 DSH 后生效`,
          })
        } catch (err) {
          sendJson(res, 500, { ok: false, message: String(err?.message ?? err) })
        } finally {
          busy = false
        }
      },
    }), `powertoys: ${UPDATE_ROUTE}`)
  })
}
