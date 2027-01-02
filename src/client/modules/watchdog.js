// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Watchdog alert overlay (`watchdog`).
 *
 * Subscribes to `/powertoys/watchdog/stream` (SSE) while enabled, syncs user
 * preferences to `/powertoys/watchdog/config`, renders Liquid Glass alert cards
 * with matched evidence excerpts, and reuses `playAlert` + optional browser
 * notifications. Intentionally NEVER offers an auto-abort or one-click stop
 * button — jumping to the session lets the user decide with DSH's native Stop.
 */
import { React, useCallback, useEffect, useRef, useState } from '../react.js'
import { hostRouteUrl } from '../constants.js'
import { WatchdogIcon } from '../icons.js'
import { playSemanticEarcon } from '../audio.js'
import { notifyBus } from '../stores/notify-bus.js'
import { claimCrossTabNotification } from '../utils/tab-sync.js'
import {
  exportPrefsStore,
  useFeatureEnabled,
  useNotifyConfig,
  useWatchdogPrefs,
} from '../stores/config.js'
import { triggerMarkdownDownload } from './export-md.js'

/**
 * In-memory bridge of the currently active watchdog alerts (written by
 * `WatchdogOverlay` on every SSE snapshot). Sibling runtimes — most notably
 * `RemindersRuntime`'s Win11 taskbar progress bar — subscribe read-only instead
 * of opening a second SSE connection.
 */
let watchdogAlertsSnapshot = { value: [] }
const watchdogAlertsListeners = new Set()

export const watchdogAlertsStore = {
  getSnapshot: () => watchdogAlertsSnapshot,
  subscribe(listener) {
    watchdogAlertsListeners.add(listener)
    return () => watchdogAlertsListeners.delete(listener)
  },
  set(alerts) {
    const next = Array.isArray(alerts) ? alerts.slice() : []
    const prev = watchdogAlertsSnapshot.value
    if (
      prev.length === next.length
      && prev.every((item, i) => item?.id === next[i]?.id && item?.severity === next[i]?.severity)
    ) {
      return
    }
    watchdogAlertsSnapshot = { value: next }
    for (const listener of [...watchdogAlertsListeners]) {
      try { listener() } catch { /* isolate subscriber failures */ }
    }
  },
  clear() {
    watchdogAlertsStore.set([])
  },
  hasCritical() {
    return watchdogAlertsSnapshot.value.some(alert => alert?.severity === 'critical')
  },
}

function syncWatchdogConfigToHost(enabled, prefs) {
  if (typeof fetch !== 'function') return Promise.resolve(false)
  return fetch(hostRouteUrl('powertoys/watchdog/config'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      enabled: enabled === true,
      sensitivity: prefs.sensitivity,
      budgetTokens: prefs.budgetTokens,
      ringOnCritical: prefs.ringOnCritical,
      ringOnWarning: prefs.ringOnWarning,
      desktopNotify: prefs.desktopNotify,
      detectTextLoop: prefs.detectTextLoop !== false,
      detectToolLoop: prefs.detectToolLoop !== false,
      detectTurnChurn: prefs.detectTurnChurn !== false,
      contextRotEnabled: prefs.contextRotEnabled !== false,
    }),
  })
    .then(res => res.ok)
    .catch(() => false)
}

function dismissWatchdogAlertOnHost(sessionId, alertId, scope = 'step') {
  if (typeof fetch !== 'function') return Promise.resolve(false)
  return fetch(hostRouteUrl('powertoys/watchdog/dismiss'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId, alertId, scope }),
  })
    .then(res => res.ok)
    .catch(() => false)
}

function watchdogCategoryLabel(alert) {
  const cat = alert?.category || ''
  const kind = String(alert?.kind || '')
  if (cat === 'context_rot' || kind.startsWith('context-')) return '上下文健康'
  if (cat === 'text' || kind.startsWith('text-')) return '正文复读'
  if (cat === 'tool' || kind.startsWith('tool-')) return '工具循环'
  if (cat === 'turn' || kind.startsWith('turn-')) return '整轮空转'
  return '思考监控'
}

function formatWatchdogTurnStats(turnStats) {
  if (!turnStats || typeof turnStats !== 'object') return ''
  const parts = []
  const tok = Number(turnStats.reasoningTokens) || 0
  const steps = Number(turnStats.reasoningSteps) || 0
  const tools = Number(turnStats.toolCalls) || 0
  const errs = Number(turnStats.errorCalls) || 0
  if (tok > 0) {
    const label = tok >= 1000 ? `${(tok / 1000).toFixed(1)}k tok` : `${tok} tok`
    parts.push(steps > 1 ? `思考 ${label}（${steps} 步）` : `思考 ${label}`)
  }
  if (tools > 0) parts.push(`工具 ${tools} 次`)
  if (errs > 0) parts.push(`失败 ${errs} 次`)
  return parts.join(' · ')
}

function fireDesktopNotification(alert, onOpenSession) {
  if (typeof window.Notification !== 'function') return
  if (window.Notification.permission !== 'granted') return
  if (!claimCrossTabNotification(`watchdog:${alert.sessionId || 'global'}:${alert.id || alert.severity}`, 10000)) return
  try {
    const prefix = alert.severity === 'critical' ? '⚠️ ' : '💭 '
    const body = alert.excerpt
      ? `${alert.summary}\n「${alert.excerpt}」`
      : alert.summary
    const n = new window.Notification(`${prefix}${alert.title}`, {
      body,
      tag: `dsh-powertoys-watchdog:${alert.sessionId}`,
    })
    n.onclick = () => {
      try { window.focus() } catch {}
      if (typeof onOpenSession === 'function' && alert.sessionId) {
        onOpenSession(alert.sessionId)
      }
      try { n.close() } catch {}
    }
  } catch {
    // Notification constructor may throw in restricted webviews.
  }
}

/**
 * One-click context handoff archive for `context_rot` alerts.
 *
 * - With `exportPrefs.obsidianDir` configured: writes the handoff note straight
 *   into the Obsidian vault via `POST /powertoys/export-obsidian`.
 * - Otherwise: falls back to a plain Markdown download from `/powertoys/export-md`
 *   and returns a gentle hint telling the user to configure the vault path.
 */
async function archiveWatchdogHandoff(alert) {
  const sessionId = String(alert?.sessionId || '').trim()
  if (!sessionId) return { ok: false, message: '当前告警没有可归档的会话' }
  const obsidianDir = String(exportPrefsStore.getSnapshot().value.obsidianDir || '').trim()
  if (typeof fetch !== 'function') return { ok: false, message: '当前环境不支持导出' }
  if (obsidianDir) {
    try {
      const res = await fetch(hostRouteUrl('powertoys/export-obsidian'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId, targetDir: obsidianDir }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok || !body?.ok) {
        return { ok: false, message: body?.message || body?.error || `写入失败（HTTP ${res.status}）` }
      }
      return {
        ok: true,
        message: `已写入 Obsidian：${body.filename || body.filePath || '交接笔记.md'}`,
      }
    } catch (error) {
      return { ok: false, message: `写入失败：${String(error?.message ?? error)}` }
    }
  }
  try {
    const url = hostRouteUrl(`powertoys/export-md?sessionId=${encodeURIComponent(sessionId)}&format=raw`)
    const res = await fetch(url)
    if (!res.ok) return { ok: false, message: `导出失败（HTTP ${res.status}）` }
    const markdown = await res.text()
    const filename = `dsh-handoff-${sessionId.slice(0, 12)}.md`
    triggerMarkdownDownload(filename, markdown)
    return { ok: true, message: '未配置 Obsidian 目录，已改为下载 Markdown 交接笔记' }
  } catch (error) {
    return { ok: false, message: `导出失败：${String(error?.message ?? error)}` }
  }
}

/**
 * Pure presentation + SSE runtime component mounted in `shell.overlay`.
 */
export function WatchdogOverlay({ openSession }) {
  const enabled = useFeatureEnabled('watchdog')
  const prefs = useWatchdogPrefs()
  const notifyConfig = useNotifyConfig()
  const [alerts, setAlerts] = useState([])
  const [handoffMsg, setHandoffMsg] = useState({ id: '', tone: '', text: '' })
  const notifiedIdsRef = useRef(new Set())
  const notifyConfigRef = useRef(notifyConfig)
  const prefsRef = useRef(prefs)
  const openSessionRef = useRef(openSession)

  notifyConfigRef.current = notifyConfig
  prefsRef.current = prefs
  openSessionRef.current = openSession

  const applyIncomingAlerts = useCallback(nextList => {
    const list = Array.isArray(nextList) ? nextList : []
    setAlerts(list)
    watchdogAlertsStore.set(list)
    const activeIds = new Set(list.map(a => a.id))
    // Keep notifiedIds bounded to active alerts
    for (const id of notifiedIdsRef.current) {
      if (!activeIds.has(id)) notifiedIdsRef.current.delete(id)
    }
    const p = prefsRef.current
    const nCfg = notifyConfigRef.current
    for (const alert of list) {
      if (!alert || !alert.id || notifiedIdsRef.current.has(alert.id)) continue
      notifiedIdsRef.current.add(alert.id)
      notifyBus.emit({
        type: 'watchdog-alert',
        sessionId: alert.sessionId || '',
        title: alert.title || '思考看门狗告警',
        summary: alert.summary || alert.evidence || '',
        level: alert.severity === 'critical' ? 'critical' : 'warn',
      })
      const shouldRing = alert.severity === 'critical'
        ? p.ringOnCritical !== false
        : p.ringOnWarning === true
      if (shouldRing) {
        try {
          playSemanticEarcon('watchdog-alert', nCfg)
        } catch {
          // ignore audio failures in locked autoplay contexts
        }
      }
      if (p.desktopNotify !== false && (alert.severity === 'critical' || p.ringOnWarning === true)) {
        fireDesktopNotification(alert, openSessionRef.current)
      }
    }
  }, [])

  // Sync user config to host whenever feature switch or watchdog prefs change
  useEffect(() => {
    syncWatchdogConfigToHost(enabled, prefs)
  }, [
    enabled,
    prefs.sensitivity,
    prefs.budgetTokens,
    prefs.ringOnCritical,
    prefs.ringOnWarning,
    prefs.desktopNotify,
    prefs.contextRotEnabled,
    prefs.detectTextLoop,
    prefs.detectToolLoop,
    prefs.detectTurnChurn,
  ])

  // Subscribe to SSE stream only while feature is enabled
  useEffect(() => {
    if (!enabled) {
      setAlerts([])
      watchdogAlertsStore.clear()
      notifiedIdsRef.current.clear()
      return undefined
    }

    let disposed = false
    let source = null
    let pollTimer = null

    const fetchStateOnce = () => {
      if (typeof fetch !== 'function') return Promise.resolve(false)
      return fetch(hostRouteUrl('powertoys/watchdog/state'))
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (disposed || !data || data.ok !== true) return false
          applyIncomingAlerts(data.alerts)
          return true
        })
        .catch(() => false)
    }

    if (typeof window.EventSource === 'function') {
      try {
        source = new window.EventSource(hostRouteUrl('powertoys/watchdog/stream'))
        const onSnapshot = event => {
          if (disposed) return
          try {
            const payload = JSON.parse(event.data)
            if (payload && Array.isArray(payload.alerts)) {
              applyIncomingAlerts(payload.alerts)
            }
          } catch {
            // ignore malformed frame
          }
        }
        source.addEventListener('snapshot', onSnapshot)
        source.onmessage = onSnapshot
        // A stream that dies after the handshake (host restart, session
        // rotation, proxy idle timeout) leaves `source` non-null forever, so
        // the polling fallback below would never start and the watchdog would
        // go silent with no visible symptom. Drop back to polling instead:
        // EventSource reconnects on its own only while the host is reachable,
        // and this keeps alerts flowing even when it is not.
        source.onerror = () => {
          if (disposed) return
          try { source?.close() } catch { /* already closed */ }
          source = null
          if (pollTimer === null) {
            pollTimer = window.setInterval(() => {
              if (!disposed) fetchStateOnce()
            }, 4000)
          }
        }
        // Also fetch initial state in case SSE handshake is delayed behind a proxy
        fetchStateOnce()
      } catch {
        source = null
      }
    }

    if (source === null) {
      fetchStateOnce()
      pollTimer = window.setInterval(() => {
        if (!disposed) fetchStateOnce()
      }, 4000)
    }

    return () => {
      disposed = true
      if (source !== null) {
        try { source.close() } catch {}
      }
      if (pollTimer !== null) window.clearInterval(pollTimer)
    }
  }, [enabled, applyIncomingAlerts])

  const handleDismiss = useCallback(alert => {
    setAlerts(prev => prev.filter(item => item.id !== alert.id))
    dismissWatchdogAlertOnHost(alert.sessionId, alert.id, 'step')
  }, [])

  const handleMuteTurn = useCallback(alert => {
    setAlerts(prev => prev.filter(item => item.sessionId !== alert.sessionId))
    dismissWatchdogAlertOnHost(alert.sessionId, alert.id, 'turn')
  }, [])

  const handleJump = useCallback(alert => {
    if (typeof openSessionRef.current === 'function' && alert.sessionId) {
      openSessionRef.current(alert.sessionId)
    }
  }, [])

  const handleArchiveHandoff = useCallback(async alert => {
    setHandoffMsg({ id: alert.id, tone: '', text: '正在归档交接笔记…' })
    const result = await archiveWatchdogHandoff(alert)
    setHandoffMsg({ id: alert.id, tone: result.ok ? 'ok' : 'warn', text: result.message })
  }, [])

  if (!enabled || alerts.length === 0) return null

  const visible = alerts.slice(0, 3)

  return React.createElement('div', {
    className: 'dsh-powertoys-wd-stack',
    'data-powertoys-watchdog': 'true',
    role: 'region',
    'aria-label': '思考看门狗告警',
  },
    visible.map(alert => {
      const isCritical = alert.severity === 'critical'
      return React.createElement('section', {
        key: alert.id,
        className: 'dsh-powertoys-wd-card',
        'data-severity': alert.severity,
        'data-kind': alert.kind,
        role: isCritical ? 'alert' : 'status',
      },
        React.createElement('div', { className: 'dsh-powertoys-wd-head' },
          React.createElement('span', { className: 'dsh-powertoys-wd-ico', 'aria-hidden': 'true' },
            React.createElement(WatchdogIcon),
          ),
          React.createElement('div', { className: 'dsh-powertoys-wd-title-wrap' },
            React.createElement('strong', { className: 'dsh-powertoys-wd-title' }, alert.title),
            React.createElement('div', { className: 'dsh-powertoys-wd-meta' },
              React.createElement('span', { className: 'dsh-powertoys-wd-session', title: alert.sessionTitle },
                alert.sessionTitle || alert.sessionId),
              React.createElement('span', { className: 'dsh-powertoys-wd-tag' }, watchdogCategoryLabel(alert)),
              alert.isSubagent
                ? React.createElement('span', { className: 'dsh-powertoys-wd-tag' }, '子代理')
                : null,
            ),
          ),
          React.createElement('span', {
            className: 'dsh-powertoys-wd-badge',
            'data-severity': alert.severity,
          }, isCritical ? '异常告警' : '提醒'),
        ),
        React.createElement('div', { className: 'dsh-powertoys-wd-summary' }, alert.summary),
        (() => {
          const turnLine = formatWatchdogTurnStats(alert.turnStats)
          return turnLine
            ? React.createElement('div', { className: 'dsh-powertoys-wd-metrics' }, `本轮累计：${turnLine}`)
            : null
        })(),
        alert.excerpt
          ? React.createElement('blockquote', { className: 'dsh-powertoys-wd-excerpt' }, `「${alert.excerpt}」`)
          : null,
        alert.category === 'context_rot'
          ? React.createElement('div', { className: 'dsh-powertoys-wd-actions' },
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-wd-btn',
                'data-action': 'archive-handoff',
                title: '导出当前会话为交接笔记（Obsidian 或 Markdown）',
                onClick: () => { void handleArchiveHandoff(alert) },
              }, '归档交接笔记'),
              handoffMsg.id === alert.id && handoffMsg.text !== ''
                ? React.createElement('span', {
                    className: 'dsh-powertoys-wd-status-bar',
                    'data-tone': handoffMsg.tone,
                    'data-wd-handoff-msg': 'true',
                  }, handoffMsg.text)
                : null,
            )
          : null,
        React.createElement('div', { className: 'dsh-powertoys-wd-actions' },
          typeof openSession === 'function'
            ? React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-wd-btn',
              'data-primary': 'true',
              'data-action': 'jump',
              onClick: () => handleJump(alert),
            }, '跳转该会话')
            : null,
          React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-wd-btn',
            'data-action': 'mute-turn',
            title: '本轮内不再提醒此会话，下一轮提问自动恢复',
            onClick: () => handleMuteTurn(alert),
          }, '本轮静音'),
          React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-wd-btn',
            'data-action': 'dismiss',
            onClick: () => handleDismiss(alert),
          }, '忽略本步'),
        ),
      )
    }),
  )
}
