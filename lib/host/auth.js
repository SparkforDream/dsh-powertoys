// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Shared host-route authentication guard compatible with DSH 0.2.x and 0.3.0+.
 *
 * DSH 0.2.x:
 *   - Routes called `connection.requestRejection(req)` (`undefined | null` when
 *     admitted; numeric HTTP status or `{ status, message }` when denied).
 *
 * DSH 0.3.0+:
 *   - `webServer.register({ kind, path, auth: 'required', handler(req, res, peer) })`
 *     enforces Host/Origin trust and authentication before dispatch and passes the
 *     verified `peer` as the 3rd handler argument (matching `@deepseek-ai/dsh-host-open-in-app`).
 *   - `connection.requestRejection` was removed; `connection.admit(req)` returns
 *     `{ peer }` on admission or `{ rejection: 401 | 403 | 503 }` on denial.
 *   - Owner-only host routes also reject non-owner remote peers (`peer.principal.kind !== 'owner'`).
 */

function writeRejection(res, status, message, { json = false, errorField = 'error' } = {}) {
  res.statusCode = status
  if (json) {
    if (typeof res.setHeader === 'function') {
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
    }
    res.end(JSON.stringify({ ok: false, [errorField]: message }))
    return true
  }
  res.end()
  return true
}

/**
 * Evaluate request admission across DSH 0.2.x and 0.3.0+.
 *
 * @param {object} req - incoming HTTP request.
 * @param {object} [conn] - optional `ctx.connection` service.
 * @param {object} [peer] - optional 3rd handler arg supplied by DSH 0.3.0+ `webServer`.
 * @returns {{ status: number, message: string } | null} null when admitted, rejection descriptor otherwise.
 */
export function evaluateHostRouteAuth(req, conn, peer) {
  // 1. DSH 0.3.0+ pre-authenticated route: `webServer` already ran `webserver/authorize`.
  if (peer !== undefined && peer !== null) {
    const kind = peer?.principal?.kind
    if (typeof kind === 'string' && kind !== 'owner') {
      return { status: 403, message: 'owner access required' }
    }
    return null
  }

  // 2. DSH 0.2.x hosts (and unit tests providing `requestRejection`).
  if (typeof conn?.requestRejection === 'function') {
    const rejection = conn.requestRejection(req)
    if (rejection === undefined || rejection === null) return null
    const status = typeof rejection === 'number'
      ? rejection
      : (typeof rejection === 'object' && typeof rejection.status === 'number' ? rejection.status : 403)
    const message = (typeof rejection === 'object' && typeof rejection.message === 'string' && rejection.message)
      ? rejection.message
      : 'Forbidden'
    return { status, message }
  }

  // 3. DSH 0.3.0+ direct-call / test path where `peer` was not forwarded and `admit` exists.
  if (typeof conn?.admit === 'function') {
    const verdict = conn.admit(req)
    if (verdict === true || verdict?.ok === true || verdict?.admitted === true) return null
    if (
      verdict !== null
      && typeof verdict === 'object'
      && 'peer' in verdict
      && verdict.peer !== undefined
      && !('rejection' in verdict)
    ) {
      const kind = verdict.peer?.principal?.kind
      if (typeof kind === 'string' && kind !== 'owner') {
        return { status: 403, message: 'owner access required' }
      }
      return null
    }
    const status = typeof verdict?.rejection === 'number'
      ? verdict.rejection
      : (typeof verdict?.status === 'number' ? verdict.status : 403)
    const message = typeof verdict?.message === 'string' && verdict.message
      ? verdict.message
      : (status === 401 ? 'Unauthorized' : 'Forbidden')
    return { status, message }
  }

  // 4. Minimal stub without auth hooks.
  return null
}

/**
 * Enforce host-route auth and write the HTTP rejection response when denied.
 * Returns `true` when rejected (caller must return immediately).
 */
export function rejectUnauthorizedHostRequest(req, res, conn, peer, options = {}) {
  const denied = evaluateHostRouteAuth(req, conn, peer)
  if (denied === null) return false
  return writeRejection(res, denied.status, denied.message, options)
}
