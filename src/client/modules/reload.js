/**
 * Module ②: Full-document reload button (`reload`).
 */
import { React, useCallback, useState } from '../react.js'
import { ReloadIcon } from '../icons.js'
import { useFeatureEnabled } from '../stores/config.js'

/* ---------------- ② reload the page ---------------- */

/**
 * Re-fetch the whole document.
 *
 * A client plugin hot-reloads, but the boot manifest that decides WHICH
 * plugin bundles to fetch is baked into the served HTML. After a plugin
 * rename that manifest still names the old bundle, so the page keeps asking
 * for a route that no longer resolves until the document is reloaded. The
 * reload button is the shortest way back to a working UI from here.
 */
export function ReloadButton() {
  const enabled = useFeatureEnabled('reload')
  const [busy, setBusy] = useState(false)

  const reload = useCallback(() => {
    setBusy(true)
    // `cache: 'reload'` would need a fetch first; location.reload() already
    // revalidates the document, which is the part that carries the manifest.
    window.location.reload()
  }, [])

  if (!enabled) return null

  return React.createElement('button', {
    type: 'button',
    className: 'dsh-powertoys-icon',
    title: '刷新页面（重新加载插件清单）',
    'aria-label': '刷新页面',
    'data-busy': busy ? 'true' : 'false',
    onClick: reload,
  }, React.createElement(ReloadIcon))
}
