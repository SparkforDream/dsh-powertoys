// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Module ②: Header Reload & DSH Lifecycle menu (`reload`).
 *
 * Clicking the top-right reload icon opens a Liquid Glass dropdown with:
 *   1. 刷新页面 — immediate `window.location.reload()`
 *   2. 重启 DSH — desktop-only (greyed out in Web mode), requires 2-step confirm
 *   3. 关闭 DSH — graceful host/app exit, requires 2-step confirm
 */
import { React, useCallback, useEffect, useRef, useState } from '../react.js'
import { hostRouteUrl } from '../constants.js'
import { PowerIcon, ReloadIcon, RestartIcon } from '../icons.js'
import { useFeatureEnabled, useHubMode } from '../stores/config.js'
import { useSlotConcealed } from '../stores/hub-bridge.js'

const DEFAULT_LIFECYCLE = {
  mode: 'web',
  capabilities: {
    reload: { supported: true, reason: '' },
    restart: { supported: false, reason: '仅桌面端支持一键重启，Web 端请刷新页面或在终端重启' },
    quit: { supported: true, reason: '' },
  },
}

const STALE_LIFECYCLE = {
  mode: 'stale',
  capabilities: {
    reload: { supported: true, reason: '' },
    restart: { supported: false, reason: '宿主路由尚未加载，请先手动重启一次 DSH 生效' },
    quit: { supported: false, reason: '宿主路由尚未加载，请先手动重启一次 DSH 生效' },
  },
}

export async function fetchLifecycleInfo() {
  try {
    const res = await fetch(hostRouteUrl('powertoys/lifecycle'))
    if (res.status === 404) return STALE_LIFECYCLE
    if (!res.ok) return null
    const body = await res.json().catch(() => null)
    if (body === null || typeof body !== 'object') return null
    return {
      mode: body.mode === 'desktop' ? 'desktop' : 'web',
      capabilities: {
        reload: body.capabilities?.reload ?? DEFAULT_LIFECYCLE.capabilities.reload,
        restart: body.capabilities?.restart ?? DEFAULT_LIFECYCLE.capabilities.restart,
        quit: body.capabilities?.quit ?? DEFAULT_LIFECYCLE.capabilities.quit,
      },
    }
  } catch {
    return null
  }
}

/* ---------------- ② reload & lifecycle menu ---------------- */

export function ReloadButton() {
  const enabled = useFeatureEnabled('reload')
  const hubMode = useHubMode()
  const concealed = useSlotConcealed('reload')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState('')
  const [confirming, setConfirming] = useState('')
  const [status, setStatus] = useState({ tone: '', text: '' })
  const [lifecycle, setLifecycle] = useState(DEFAULT_LIFECYCLE)
  const wrapRef = useRef(null)
  const recoveryTimerRef = useRef(null)

  useEffect(() => () => {
    if (recoveryTimerRef.current !== null) clearTimeout(recoveryTimerRef.current)
  }, [])

  const closeMenu = useCallback(() => {
    setOpen(false)
    setConfirming('')
  }, [])

  // Close on click-outside or Escape, and reset any armed 2-step confirmation.
  useEffect(() => {
    if (!open) return undefined
    const onPointerDown = event => {
      if (wrapRef.current !== null && !wrapRef.current.contains(event.target)) {
        closeMenu()
      }
    }
    const onKeyDown = event => {
      if (event.key === 'Escape') closeMenu()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, closeMenu])

  // Refresh Desktop vs Web lifecycle capabilities whenever the menu opens.
  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    fetchLifecycleInfo().then(info => {
      if (!cancelled && info !== null) setLifecycle(info)
    })
    return () => { cancelled = true }
  }, [open])

  const onToggleMenu = useCallback(() => {
    setOpen(prev => {
      const next = !prev
      if (!next) setConfirming('')
      else setStatus({ tone: '', text: '' })
      return next
    })
  }, [])

  const onReloadPage = useCallback(() => {
    setBusy('reload')
    setConfirming('')
    window.location.reload()
  }, [])

  const onLifecycleAction = useCallback(async action => {
    if (busy !== '') return
    if (lifecycle.capabilities[action]?.supported !== true) return
    if (confirming !== action) {
      setConfirming(action)
      setStatus({ tone: '', text: '' })
      return
    }
    setBusy(action)
    setConfirming('')
    setStatus({ tone: '', text: action === 'restart' ? '正在重启 DSH…' : '正在关闭 DSH…' })
    try {
      const res = await fetch(hostRouteUrl('powertoys/lifecycle'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setBusy('')
        setStatus({
          tone: 'warn',
          text: body.message || `操作失败（HTTP ${res.status}）`,
        })
        return
      }
      if (body.dryRun === true) {
        setBusy('')
        setStatus({
          tone: '',
          text: body.message || `演练模式：已拦截${action === 'restart' ? '重启' : '关闭'}操作。`,
        })
        return
      }
      setStatus({
        tone: '',
        text: action === 'restart'
          ? '已发出重启指令，窗口即将重新打开…'
          : '已发出关闭指令，服务即将退出…',
      })
      // Never leave buttons permanently greyed out if the OS/app failed to close.
      if (recoveryTimerRef.current !== null) clearTimeout(recoveryTimerRef.current)
      recoveryTimerRef.current = setTimeout(() => {
        recoveryTimerRef.current = null
        setBusy('')
        setStatus({
          tone: 'warn',
          text: action === 'restart'
            ? '未检测到窗口自动重启，可重试或从托盘手动重启'
            : '未检测到窗口自动关闭，可重试或从托盘退出',
        })
      }, 10000)
    } catch (error) {
      setBusy('')
      setStatus({ tone: 'warn', text: `操作失败：${String(error?.message ?? error)}` })
    }
  }, [busy, confirming, lifecycle])

  if (!enabled || hubMode) return null

  const restartSupported = lifecycle.capabilities.restart.supported === true
  const quitSupported = lifecycle.capabilities.quit.supported === true
  const restartReason = lifecycle.capabilities.restart.reason || '仅桌面端支持'
  const quitReason = lifecycle.capabilities.quit.reason || ''
  const modeLabel = lifecycle.mode === 'desktop'
    ? '桌面端'
    : lifecycle.mode === 'stale'
      ? '需重启生效'
      : 'Web 端'

  return React.createElement('div', {
    ref: wrapRef,
    className: 'dsh-powertoys-menu-wrap',
    'data-pt-flight-id': 'reload',
    style: concealed ? { visibility: 'hidden' } : undefined,
  },
    React.createElement('button', {
      type: 'button',
      className: 'dsh-powertoys-icon',
      title: '刷新 / 重启 / 关闭 DSH',
      'aria-label': '刷新与控制菜单',
      'aria-haspopup': 'menu',
      'aria-expanded': open ? 'true' : 'false',
      'data-role': 'reload-menu-trigger',
      'data-open': open ? 'true' : 'false',
      'data-busy': busy !== '' ? 'true' : 'false',
      onClick: onToggleMenu,
    }, React.createElement(ReloadIcon)),

    !open
      ? null
      : React.createElement('div', {
        className: 'dsh-powertoys-glass-popover dsh-powertoys-glass-menu',
        role: 'menu',
        'aria-label': 'DSH 刷新与电源控制',
        'data-role': 'reload-menu',
      },
        React.createElement('div', { className: 'dsh-powertoys-glass-head' },
          React.createElement('span', { className: 'dsh-powertoys-glass-title' }, '界面与进程'),
          React.createElement('span', { className: 'dsh-powertoys-glass-pill' }, modeLabel),
        ),

        React.createElement('button', {
          type: 'button',
          role: 'menuitem',
          className: 'dsh-powertoys-menu-item',
          'data-role': 'reload-action-refresh',
          onClick: onReloadPage,
        },
          React.createElement('span', { className: 'dsh-powertoys-menu-ico' }, React.createElement(ReloadIcon)),
          React.createElement('span', { className: 'dsh-powertoys-menu-copy' },
            React.createElement('b', null, '刷新页面'),
            React.createElement('small', null, '重新拉取页面文档与插件清单'),
          ),
        ),

        React.createElement('button', {
          type: 'button',
          role: 'menuitem',
          className: 'dsh-powertoys-menu-item',
          'data-role': 'reload-action-restart',
          'data-confirm': confirming === 'restart' ? 'true' : 'false',
          disabled: !restartSupported || busy !== '',
          title: restartSupported ? '温和关闭并重新启动 DSH 桌面端' : restartReason,
          onClick: () => { void onLifecycleAction('restart') },
        },
          React.createElement('span', { className: 'dsh-powertoys-menu-ico' }, React.createElement(RestartIcon)),
          React.createElement('span', { className: 'dsh-powertoys-menu-copy' },
            React.createElement('b', null, confirming === 'restart' ? '确认重启 DSH？' : '重启 DSH'),
            React.createElement('small', null,
              !restartSupported
                ? restartReason
                : confirming === 'restart'
                  ? '再次点击将重启应用，请留意未完成任务'
                  : '关闭当前窗口并自动重新打开'),
          ),
        ),

        React.createElement('button', {
          type: 'button',
          role: 'menuitem',
          className: 'dsh-powertoys-menu-item',
          'data-role': 'reload-action-quit',
          'data-danger': 'true',
          'data-confirm': confirming === 'quit' ? 'true' : 'false',
          disabled: !quitSupported || busy !== '',
          title: quitSupported ? undefined : quitReason,
          onClick: () => { void onLifecycleAction('quit') },
        },
          React.createElement('span', { className: 'dsh-powertoys-menu-ico' }, React.createElement(PowerIcon)),
          React.createElement('span', { className: 'dsh-powertoys-menu-copy' },
            React.createElement('b', null, confirming === 'quit' ? '确认关闭 DSH？' : '关闭 DSH'),
            React.createElement('small', null,
              !quitSupported
                ? quitReason
                : confirming === 'quit'
                  ? '再次点击立即退出，请确认没有运行中长任务'
                  : lifecycle.mode === 'desktop' ? '优雅关闭桌面端主进程' : '优雅停止当前 DSH Web 服务'),
          ),
        ),

        status.text === ''
          ? null
          : React.createElement('div', {
            className: 'dsh-powertoys-menu-status',
            'data-tone': status.tone,
            'data-role': 'reload-menu-status',
          }, status.text),
      ),
  )
}
