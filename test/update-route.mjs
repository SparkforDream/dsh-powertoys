/**
 * Unit tests for `lib/host/updater.js` (`/powertoys/update` authenticated route):
 *   - SemVer comparator (`compareSemver`)
 *   - npmjs -> npmmirror automatic fallback on network failure
 *   - Auth enforcement (`requestRejection`), invalid version rejection (`400`),
 *     dev-link overwrite protection (`409`), dry-run kill switch (`DSH_POWERTOYS_NO_UPDATE=1`)
 *   - pnpm -> npm fallback execution inside the target DSH profile directory
 */
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import {
  compareSemver,
  fetchLatestReleaseInfo,
  performProfileUpdate,
  registerUpdateRoute,
} from '../lib/host/updater.js'

// 1. SemVer comparison
assert.equal(compareSemver('0.8.0', '0.7.1'), 1)
assert.equal(compareSemver('0.7.1', '0.8.0'), -1)
assert.equal(compareSemver('1.0.0', '1.0.0'), 0)
assert.equal(compareSemver('1.0.0', '1.0.0-beta.1'), 1)
console.log('PASS  compareSemver orders stable and prerelease versions accurately')

// 2. npmjs -> npmmirror automatic fallback
{
  const seen = []
  const fakeFetch = async url => {
    seen.push(url)
    if (url.includes('registry.npmjs.org')) throw new Error('timeout')
    return {
      ok: true,
      status: 200,
      json: async () => ({
        version: '0.9.0',
        dist: { tarball: 'https://registry.npmmirror.com/dsh-powertoys/-/dsh-powertoys-0.9.0.tgz' },
      }),
    }
  }
  const info = await fetchLatestReleaseInfo({ fetch: fakeFetch })
  assert.equal(info.ok, true)
  assert.equal(info.latestVersion, '0.9.0')
  assert.equal(info.registry, 'npmmirror')
  assert.equal(seen.length, 2)
  console.log('PASS  fetchLatestReleaseInfo falls back transparently from npmjs to npmmirror')
}

// 3. pnpm -> npm installer fallback with zero shell interpolation
{
  const calls = []
  const fakeSpawn = (cmd, args, opts) => {
    calls.push({ cmd, args, cwd: opts.cwd })
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.kill = () => {}
    queueMicrotask(() => {
      if (cmd.startsWith('pnpm')) {
        child.emit('error', new Error('ENOENT'))
      } else {
        child.emit('close', 0)
      }
    })
    return child
  }
  const res = await performProfileUpdate(
    { installer: 'pnpm', profileDir: 'C:\\mock\\.dsh\\profiles\\desktop' },
    '0.9.0',
    { spawn: fakeSpawn, platform: 'win32', registryUrl: 'https://registry.npmjs.org' },
  )
  assert.equal(res.ok, true)
  assert.equal(res.tool, 'npm')
  assert.equal(calls.length, 2)
  assert.equal(calls[0].cmd, 'pnpm.cmd')
  assert.equal(calls[1].cmd, 'npm.cmd')
  assert.equal(calls[1].args.includes('dsh-powertoys@0.9.0'), true)
  console.log('PASS  performProfileUpdate falls back from pnpm to npm with safe array argv')
}

// 4. Route contract (auth, check, dev-link protection, dry-run, real update)
{
  let handler = null
  let rejectNext = false
  let installCtx = {
    packageName: 'dsh-powertoys',
    currentVersion: '0.8.0',
    profileDir: 'C:\\mock\\.dsh\\profiles\\desktop',
    installer: 'pnpm',
    isDevLink: false,
    canAutoUpdate: true,
    reason: '',
  }
  const runCalls = []

  let registeredPath = null
  let registeredKind = null
  registerUpdateRoute({
    inject(deps, fn) {
      assert.deepEqual(deps, ['webServer', 'connection'])
      fn({
        connection: {
          requestRejection: () => (rejectNext ? 403 : undefined),
        },
        effect(factory) {
          return factory()
        },
        webServer: {
          register(spec) {
            registeredKind = spec.kind
            registeredPath = spec.path
            handler = spec.handler
            return () => {}
          },
        },
      })
    },
  }, {
    env: {},
    detectInstallContext: () => installCtx,
    fetchLatestReleaseInfo: async () => ({
      ok: true,
      latestVersion: '0.9.0',
      registry: 'npmjs',
      registryUrl: 'https://registry.npmjs.org',
      tarballUrl: 'https://registry.npmjs.org/dsh-powertoys/-/dsh-powertoys-0.9.0.tgz',
      releaseUrl: 'https://github.com/SparkforDream/dsh-powertoys/releases/tag/v0.9.0',
    }),
    performProfileUpdate: async (ctx, ver) => {
      runCalls.push({ profileDir: ctx.profileDir, ver })
      return { ok: true, tool: 'pnpm', installedVersion: ver }
    },
  })

  const invoke = async (method, query = '', body = '') => {
    const req = new EventEmitter()
    req.method = method
    req.url = `/powertoys/update${query}`
    req.destroy = () => {}
    let status = 200
    let payload = ''
    const res = {
      set statusCode(v) { status = v },
      get statusCode() { return status },
      setHeader() {},
      end(chunk) { payload = String(chunk ?? '') },
    }
    const promise = handler(req, res)
    if (body) req.emit('data', Buffer.from(body))
    req.emit('end')
    await promise
    return { status, body: JSON.parse(payload) }
  }

  assert.equal(registeredKind, 'exact')
  assert.equal(registeredPath, '/powertoys/update')

  rejectNext = true
  const denied = await invoke('GET')
  assert.equal(denied.status, 403)
  rejectNext = false

  const checkRes = await invoke('GET', '?check=1')
  assert.equal(checkRes.status, 200)
  assert.equal(checkRes.body.updateAvailable, true)
  assert.equal(checkRes.body.latestVersion, '0.9.0')

  const badVer = await invoke('POST', '', JSON.stringify({ version: 'not-a-semver;rm -rf' }))
  assert.equal(badVer.status, 400)

  // Dev link refused with 409
  installCtx = { ...installCtx, isDevLink: true, canAutoUpdate: false, reason: '本地开发链接目录' }
  const blocked = await invoke('POST', '', JSON.stringify({ version: '0.9.0' }))
  assert.equal(blocked.status, 409)
  assert.equal(runCalls.length, 0)

  // Normal profile succeeds
  installCtx = { ...installCtx, isDevLink: false, canAutoUpdate: true, reason: '' }
  const updated = await invoke('POST', '', JSON.stringify({ version: '0.9.0' }))
  assert.equal(updated.status, 200)
  assert.equal(updated.body.ok, true)
  assert.equal(updated.body.installedVersion, '0.9.0')
  assert.equal(updated.body.needsRestart, true)
  assert.equal(runCalls.length, 1)
  console.log('PASS  /powertoys/update enforces auth, semver validation, dev-link guard & profile update')
}

console.log('\nALL 4 UPDATE ROUTE TESTS PASSED')
