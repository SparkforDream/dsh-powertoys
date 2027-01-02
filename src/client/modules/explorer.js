// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Workspace folder opener button (`explorer`).
 */
import { React, useCallback, useEffect, useRef, useState } from '../react.js'
import { hostRouteUrl } from '../constants.js'
import { FolderIcon } from '../icons.js'
import { useFeatureEnabled, useHubMode } from '../stores/config.js'
import { useSlotConcealed } from '../stores/hub-bridge.js'

/* ---------------- ① workspace explorer ---------------- */

/**
 * Open the Session's absolute workspace directory in the OS file manager.
 *
 * The shipped `open-in-app` host plugin already owns this: it registers the
 * `explorer` launcher (a `shell-open` handoff, because spawning
 * `explorer.exe <dir>` directly does not reliably raise a window) and fences
 * the route with the connection's Host/Origin check plus the login cookie.
 * So this button posts to that route rather than reimplementing it.
 *
 * @param root0 - standard Session props.
 * @param root0.useSessions - Session list snapshot (holds each row's cwd).
 * @param root0.sessionId - the Session this header belongs to.
 */
let fileManagerAppPromise = null
export function resolveFileManagerApp() {
  if (fileManagerAppPromise === null) {
    const preferred = ['explorer', 'finder', 'files']
    const pending = fetch(hostRouteUrl('open-in-app/apps'))
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then(data => {
        const apps = Array.isArray(data?.apps) ? data.apps : []
        return preferred.find(id => apps.includes(id)) ?? 'explorer'
      })
      .catch(() => {
        if (fileManagerAppPromise === pending) fileManagerAppPromise = null
        return 'explorer'
      })
    fileManagerAppPromise = pending
  }
  return fileManagerAppPromise
}

export function ExplorerButton({ useSessions, sessionId }) {
  const enabled = useFeatureEnabled('explorer')
  const hubMode = useHubMode()
  const concealed = useSlotConcealed('explorer')
  const cwd = useSessions(s => {
    const row = s?.byId?.[sessionId]
    const projected = row?.projectionValues?.workingDirectory
    return typeof projected === 'string' && projected ? projected : row?.cwd
  })
  const [state, setState] = useState('idle')
  const resetTimerRef = useRef(null)
  useEffect(() => () => {
    if (resetTimerRef.current !== null) clearTimeout(resetTimerRef.current)
  }, [])
  const title = cwd === undefined
    ? '工作区路径未知，暂不能打开'
    : `在资源管理器中打开：${cwd}`

  const open = useCallback(() => {
    if (cwd === undefined || state === 'busy') return
    setState('busy')
    // Relative route: the browser half must stay same-origin so the Host's
    // trust fence accepts the request.
    resolveFileManagerApp().then(app => fetch(hostRouteUrl('open-in-app/open'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app, path: cwd }),
    })).then(
      response => setState(response.ok ? 'idle' : 'error'),
      () => setState('error'),
    ).then(() => {
      // Clear a transient failure mark so one bad click is not permanent.
      if (resetTimerRef.current !== null) clearTimeout(resetTimerRef.current)
      resetTimerRef.current = setTimeout(() => {
        resetTimerRef.current = null
        setState(current => (current === 'error' ? 'idle' : current))
      }, 2600)
    })
  }, [cwd, state])

  if (!enabled || hubMode) return null

  return React.createElement('button', {
    type: 'button',
    className: 'dsh-powertoys-icon',
    'data-pt-flight-id': 'explorer',
    style: concealed ? { visibility: 'hidden' } : undefined,
    title,
    'aria-label': title,
    'data-busy': state === 'busy' ? 'true' : 'false',
    'data-state': state,
    disabled: cwd === undefined,
    onClick: open,
  }, React.createElement(FolderIcon))
}
