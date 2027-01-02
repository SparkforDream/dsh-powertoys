// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Multi-channel mobile remote push runtime (`remoteNotify`).
 */
import { useEffect, useRef } from '../react.js'
import { hostRouteUrl } from '../constants.js'
import { remoteNotifyStore, useFeatureEnabled, useRemoteNotifyPrefs } from '../stores/config.js'
import { notifyBus } from '../stores/notify-bus.js'
import { claimCrossTabNotification } from '../utils/tab-sync.js'

function hasChannelCredentials(prefs) {
  if (!prefs || typeof prefs !== 'object') return false
  if (prefs.provider === 'bark') return Boolean(prefs.url || prefs.key)
  if (prefs.provider === 'telegram') return Boolean(prefs.botToken && prefs.chatId)
  if (prefs.provider === 'ntfy') return Boolean(prefs.topic || (prefs.url && prefs.url !== 'https://ntfy.sh'))
  return Boolean(prefs.url)
}

export function buildRemoteChannelPayload(prefs) {
  return {
    provider: prefs.provider,
    name: prefs.provider,
    url: prefs.url,
    key: prefs.key,
    secret: prefs.secret,
    botToken: prefs.botToken,
    chatId: prefs.chatId,
    topic: prefs.topic,
    token: prefs.token,
    group: prefs.group,
    sound: prefs.sound,
  }
}

export async function postRemoteNotify({ action = 'send', prefs, event, fetchFn } = {}) {
  const fn = fetchFn ?? (typeof fetch === 'function' ? fetch : null)
  if (typeof fn !== 'function') return { ok: false, error: '当前环境不支持网络请求' }
  const cfg = prefs ?? remoteNotifyStore.getSnapshot().value
  if (!hasChannelCredentials(cfg)) {
    return { ok: false, error: '请先填写对应推送通道的 URL / Token 等凭据' }
  }
  try {
    const res = await fn(hostRouteUrl('powertoys/remote-notify'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action,
        channel: buildRemoteChannelPayload(cfg),
        event,
      }),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      return { ok: false, error: data?.error || `HTTP ${res.status}` }
    }
    return data ?? { ok: true }
  } catch (err) {
    return { ok: false, error: err?.message || '推送请求失败' }
  }
}

export function shouldForwardRemoteEvent(entry, prefs, env = {}) {
  if (!entry || !prefs) return false
  if (!hasChannelCredentials(prefs)) return false
  const isUrgent = entry.type === 'approval-needed' || entry.type === 'watchdog-alert'
  if (entry.type === 'turn-completed' && !prefs.notifyOnComplete) return false
  if (entry.type === 'approval-needed' && !prefs.notifyOnApproval) return false
  if (entry.type === 'watchdog-alert' && !prefs.notifyOnWatchdog) return false
  if (entry.type !== 'turn-completed' && entry.type !== 'approval-needed' && entry.type !== 'watchdog-alert') {
    return false
  }
  if (prefs.onlyWhenHidden && env.isForeground === true) return false
  if (!isUrgent && Number.isFinite(entry.durationSec) && entry.durationSec < prefs.minDurationSec) {
    return false
  }
  return true
}

export function RemoteNotifyRuntime() {
  const enabled = useFeatureEnabled('remoteNotify')
  const prefs = useRemoteNotifyPrefs()
  const cooldownRef = useRef(new Map())
  const prefsRef = useRef(prefs)
  prefsRef.current = prefs

  useEffect(() => {
    if (!enabled) return undefined
    const unsubscribe = notifyBus.subscribe(entry => {
      const cfg = prefsRef.current
      const isForeground = typeof document !== 'undefined'
        && document.visibilityState === 'visible'
        && (typeof document.hasFocus !== 'function' || document.hasFocus())
      if (!shouldForwardRemoteEvent(entry, cfg, { isForeground })) return

      const dedupeKey = `${entry.sessionId || 'global'}:${entry.type}`
      const now = Date.now()
      const lastSent = cooldownRef.current.get(dedupeKey) ?? 0
      if (cfg.cooldownSec > 0 && now - lastSent < cfg.cooldownSec * 1000) return
      const crossTabTtl = Math.max(10000, (Number(cfg.cooldownSec) || 0) * 1000)
      if (!claimCrossTabNotification(`remote:${dedupeKey}`, crossTabTtl)) return
      cooldownRef.current.set(dedupeKey, now)
      if (cooldownRef.current.size > 256) {
        const ttlMs = Math.max(10000, (Number(cfg.cooldownSec) || 0) * 1000)
        for (const [k, ts] of cooldownRef.current.entries()) {
          if (now - ts >= ttlMs || cooldownRef.current.size > 256) {
            cooldownRef.current.delete(k)
          }
        }
      }

      const title = entry.title || (entry.sessionTitle ? `${entry.sessionTitle} · 状态提醒` : 'DeepSeek Harness 提醒')
      const body = cfg.privacyMode === 'with-summary' && entry.summary
        ? entry.summary
        : (entry.sessionTitle ? `会话：${entry.sessionTitle}` : title)

      void postRemoteNotify({
        action: 'send',
        prefs: cfg,
        event: {
          type: entry.type,
          level: entry.level,
          title,
          body,
          sessionId: entry.sessionId,
          sessionTitle: entry.sessionTitle,
        },
      })
    })
    return unsubscribe
  }, [enabled])

  return null
}
