// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { evaluateHostRouteAuth, rejectUnauthorizedHostRequest } from '../lib/host/auth.js'
import { registerDiagnosticsRoute } from '../lib/host/capabilities.js'
import { registerExportMdRoute } from '../lib/host/export-md.js'
import { registerKeepAwakeRoute } from '../lib/host/keep-awake.js'
import { registerLifecycleRoute } from '../lib/host/lifecycle.js'
import { registerRemoteNotifyRoute } from '../lib/host/remote-notify.js'
import { registerSearchRoute } from '../lib/host/search.js'
import { registerShutdownRoute } from '../lib/host/shutdown.js'
import { registerStatsSummaryRoute } from '../lib/host/stats-summary.js'
import { registerTaskbarBadgeRoute } from '../lib/host/taskbar-badge.js'
import { registerUpdateRoute } from '../lib/host/updater.js'
import { registerWatchdogRoutes } from '../lib/host/watchdog.js'
import { locateComposerInput } from '../src/client/modules/composer-assist.js'
import { insertTextIntoComposer } from '../src/client/modules/snippets.js'

const OWNER_PEER = { principal: { kind: 'owner' } }
const GUEST_PEER = { principal: { kind: 'guest' } }

function makeRes() {
  const headers = {}
  let body = ''
  let ended = false
  return {
    statusCode: 200,
    headers,
    setHeader(k, v) { headers[k.toLowerCase()] = v },
    end(chunk = '') { body += String(chunk ?? ''); ended = true },
    get body() { return body },
    get ended() { return ended },
  }
}

function makeDsh030Host({ admitResult = { peer: OWNER_PEER } } = {}) {
  const routes = new Map()
  const scope = {
    webServer: {
      register(route) {
        routes.set(route.path, route)
        return () => routes.delete(route.path)
      },
    },
    // Real DSH 0.3.0-rc.2 connection service: NO `requestRejection`, ONLY `admit()`.
    connection: {
      admit() {
        return admitResult
      },
    },
    sessions: {
      get() { return undefined },
      list() { return [] },
    },
    effect(fn) { fn() },
    on() { return () => {} },
  }
  const ctx = {
    inject(_deps, cb) { cb(scope) },
    effect(fn) { fn() },
    on() { return () => {} },
  }
  return { ctx, routes }
}

// 1. Unit tests for `evaluateHostRouteAuth` / `rejectUnauthorizedHostRequest`
{
  const dsh030Conn = { admit: () => ({ peer: OWNER_PEER }) }
  assert.equal(evaluateHostRouteAuth({}, dsh030Conn, OWNER_PEER), null)
  assert.deepEqual(evaluateHostRouteAuth({}, dsh030Conn, GUEST_PEER), { status: 403, message: 'owner access required' })

  // Direct admit() without forwarded peer (DSH 0.3.0-rc.2 PeerAdmission shapes)
  assert.equal(evaluateHostRouteAuth({}, { admit: () => ({ peer: OWNER_PEER }) }, undefined), null)
  assert.deepEqual(
    evaluateHostRouteAuth({}, { admit: () => ({ peer: GUEST_PEER }) }, undefined),
    { status: 403, message: 'owner access required' },
  )
  assert.deepEqual(
    evaluateHostRouteAuth({}, { admit: () => ({ rejection: 401 }) }, undefined),
    { status: 401, message: 'Unauthorized' },
  )
  assert.deepEqual(
    evaluateHostRouteAuth({}, { admit: () => ({ rejection: 403 }) }, undefined),
    { status: 403, message: 'Forbidden' },
  )

  // Backward compatibility: DSH 0.2.x requestRejection()
  assert.equal(evaluateHostRouteAuth({}, { requestRejection: () => undefined }, undefined), null)
  assert.deepEqual(
    evaluateHostRouteAuth({}, { requestRejection: () => 403 }, undefined),
    { status: 403, message: 'Forbidden' },
  )
  assert.deepEqual(
    evaluateHostRouteAuth({}, { requestRejection: () => ({ status: 401, message: 'login required' }) }, undefined),
    { status: 401, message: 'login required' },
  )

  // JSON error field formatting check
  const r = makeRes()
  const denied = rejectUnauthorizedHostRequest({}, r, dsh030Conn, GUEST_PEER, { json: true, errorField: 'message' })
  assert.equal(denied, true)
  assert.equal(r.statusCode, 403)
  assert.deepEqual(JSON.parse(r.body), { ok: false, message: 'owner access required' })
}

// 2. All 10 host modules registered against a DSH 0.3.0-rc.2 mock host (NO requestRejection!)
{
  const { ctx, routes } = makeDsh030Host()
  registerDiagnosticsRoute(ctx, { probeWsh: async () => ({ ok: true, detail: 'ok' }) })
  registerExportMdRoute(ctx)
  registerKeepAwakeRoute(ctx, { env: { DSH_POWERTOYS_NO_KEEP_AWAKE: '1' } })
  registerLifecycleRoute(ctx, { probeWsh: async () => ({ ok: true, detail: 'ok' }), env: { DSH_POWERTOYS_NO_LIFECYCLE: '1' } })
  registerRemoteNotifyRoute(ctx)
  registerSearchRoute(ctx, { sessionsDir: '' })
  registerShutdownRoute(ctx, { platform: 'win32', statSync: () => ({}) })
  registerStatsSummaryRoute(ctx, { sessionsDir: '' })
  registerTaskbarBadgeRoute(ctx, { env: { DSH_POWERTOYS_NO_BADGE: '1' } })
  registerUpdateRoute(ctx, { env: { DSH_POWERTOYS_NO_UPDATE: '1' } })
  registerWatchdogRoutes(ctx, { heartbeatMs: 0 })

  const expectedPaths = [
    '/powertoys/diagnostics',
    '/powertoys/export-md',
    '/powertoys/keep-awake',
    '/powertoys/lifecycle',
    '/powertoys/remote-notify',
    '/powertoys/search',
    '/powertoys/shutdown',
    '/powertoys/stats-summary',
    '/powertoys/badge',
    '/powertoys/update',
    '/powertoys/watchdog/state',
    '/powertoys/watchdog/stream',
    '/powertoys/watchdog/config',
    '/powertoys/watchdog/dismiss',
  ]

  for (const p of expectedPaths) {
    const route = routes.get(p)
    assert.ok(route, `route ${p} must be registered`)
    assert.equal(route.kind, 'exact', `route ${p} must use kind: 'exact'`)
    assert.equal(route.auth, 'required', `route ${p} must declare auth: 'required'`)
  }

  // Every GET-capable route must return 200 for an owner peer on DSH 0.3.0-rc.2
  const getCheckPaths = [
    '/powertoys/diagnostics',
    '/powertoys/keep-awake',
    '/powertoys/lifecycle',
    '/powertoys/remote-notify',
    '/powertoys/search?q=',
    '/powertoys/shutdown',
    '/powertoys/stats-summary?days=7',
    '/powertoys/badge',
    '/powertoys/update',
    '/powertoys/watchdog/state',
  ]

  for (const fullUrl of getCheckPaths) {
    const pathname = fullUrl.split('?')[0]
    const route = routes.get(pathname)

    // 2a. With DSH 0.3.0-rc.2 pre-authenticated owner peer
    const resOwner = makeRes()
    await route.handler({ method: 'GET', url: fullUrl, headers: {} }, resOwner, OWNER_PEER)
    assert.equal(resOwner.statusCode, 200, `${pathname} should return 200 for owner peer (got ${resOwner.statusCode}: ${resOwner.body})`)

    // 2b. Without peer arg (falls back to conn.admit() returning { peer: OWNER_PEER })
    const resAdmit = makeRes()
    await route.handler({ method: 'GET', url: fullUrl, headers: {} }, resAdmit)
    assert.equal(resAdmit.statusCode, 200, `${pathname} should return 200 via conn.admit({ peer }) (got ${resAdmit.statusCode})`)

    // 2c. With non-owner guest peer -> must be rejected with 403!
    const resGuest = makeRes()
    await route.handler({ method: 'GET', url: fullUrl, headers: {} }, resGuest, GUEST_PEER)
    assert.equal(resGuest.statusCode, 403, `${pathname} must reject non-owner peer with 403 (got ${resGuest.statusCode})`)
  }
}

// 3. DSH 0.3.0-rc.2 Lexical `[data-composer-input]` detection & snippet insertion
{
  const unrelatedTextarea = {
    tagName: 'TEXTAREA',
    value: 'side panel note',
    getBoundingClientRect: () => ({ width: 200, height: 80 }),
    closest: () => null,
  }
  const inertLexical = {
    tagName: 'DIV',
    contentEditable: 'false',
    getAttribute: k => (k === 'contenteditable' ? 'false' : ''),
    getBoundingClientRect: () => ({ width: 500, height: 60 }),
    closest: () => null,
  }
  const activeLexical = {
    tagName: 'DIV',
    contentEditable: 'true',
    isContentEditable: true,
    textContent: '',
    focused: false,
    focus() { this.focused = true },
    getAttribute: k => (k === 'contenteditable' ? 'true' : ''),
    getBoundingClientRect: () => ({ width: 500, height: 60 }),
    closest: () => null,
  }
  const execCalls = []
  const mockDoc = {
    querySelectorAll(sel) {
      if (sel === '[data-composer-input]') return [inertLexical, activeLexical]
      if (sel === 'textarea') return [unrelatedTextarea]
      if (sel === '[contenteditable="true"]') return [activeLexical]
      return []
    },
    execCommand(cmd, showUi, val) {
      execCalls.push({ cmd, showUi, val })
      activeLexical.textContent += val
      return true
    },
  }

  // Must prefer active [data-composer-input] over unrelated <textarea> and inert composer
  assert.equal(locateComposerInput(mockDoc), activeLexical)

  // Inserting snippet text must focus and invoke execCommand('insertText', ...) for Lexical
  const res = await insertTextIntoComposer('请帮我做代码审查', mockDoc)
  assert.equal(res.ok, true)
  assert.equal(res.mode, 'contenteditable')
  assert.equal(activeLexical.focused, true)
  assert.equal(execCalls.length, 1)
  assert.equal(execCalls[0].cmd, 'insertText')
  assert.equal(execCalls[0].val, '请帮我做代码审查')
}

console.log('test/v100-dsh030-compat.mjs: all assertions passed')
