// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Authenticated host route for multi-channel mobile / remote push notifications
 * (`/powertoys/remote-notify`).
 *
 * Zero external dependencies: uses Node 20+ native `fetch` and `node:crypto`.
 * Supported providers:
 *   - `bark`     — iOS Bark push (`https://api.day.app/<key>/` or custom server)
 *   - `feishu`   — Feishu / Lark custom bot interactive card (+ optional HMAC-SHA256 sign)
 *   - `dingtalk` — DingTalk custom bot markdown (+ optional SEC HMAC-SHA256 sign)
 *   - `wecom`    — WeCom (Enterprise WeChat) custom bot markdown
 *   - `telegram` — Telegram Bot API (`sendMessage`, HTML parse mode)
 *   - `ntfy`     — ntfy.sh or self-hosted ntfy topic push
 *   - `webhook`  — Generic JSON POST webhook with optional custom headers
 */
import { createHmac } from 'node:crypto'
import { rejectUnauthorizedHostRequest } from './auth.js'

export const REMOTE_NOTIFY_ROUTE = '/powertoys/remote-notify'
export const SUPPORTED_PROVIDERS = ['bark', 'feishu', 'dingtalk', 'wecom', 'telegram', 'ntfy', 'webhook']
const DEFAULT_TIMEOUT_MS = 8000
const MAX_BODY_BYTES = 32 * 1024
const MAX_DELIVERY_LOG = 15

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function readJsonBody(req, limitBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    let settled = false
    req.on('data', chunk => {
      if (settled) return
      total += chunk.length
      if (total > limitBytes) {
        settled = true
        req.resume()
        reject(new Error('Request body too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (settled) return
      settled = true
      if (total === 0) {
        resolve({})
        return
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        resolve(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {})
      } catch {
        reject(new Error('Invalid JSON body'))
      }
    })
    req.on('error', err => {
      if (settled) return
      settled = true
      reject(err)
    })
  })
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function computeFeishuSign(secret, timestampSec) {
  const stringToSign = `${timestampSec}\n${secret}`
  return createHmac('sha256', stringToSign).update('').digest('base64')
}

function computeDingTalkSign(secret, timestampMs) {
  const stringToSign = `${timestampMs}\n${secret}`
  return encodeURIComponent(createHmac('sha256', secret).update(stringToSign).digest('base64'))
}

function normalizeHttpUrl(raw, label = 'URL') {
  const value = String(raw ?? '').trim()
  if (!value) throw new Error(`缺少 ${label}`)
  let parsed
  try {
    parsed = new URL(value)
  } catch {
    throw new Error(`${label} 格式无效`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`${label} 仅支持 http:// 或 https://`)
  }
  return parsed.href
}

/**
 * Pure request builder for all 7 supported providers.
 * Separated from `fetch` for deterministic unit testing.
 */
export function buildProviderRequest(channel, event, nowMs = Date.now()) {
  const provider = String(channel?.provider ?? '').trim().toLowerCase()
  if (!SUPPORTED_PROVIDERS.includes(provider)) {
    throw new Error(`不支持的推送通道：${provider || '(空)'}`)
  }

  const title = String(event?.title ?? 'DeepSeek Harness 提醒').trim().slice(0, 120) || 'DeepSeek Harness 提醒'
  const body = String(event?.body ?? '').trim().slice(0, 600)
  const level = event?.level === 'critical' || event?.level === 'warn' || event?.level === 'ok'
    ? event.level
    : 'info'
  const eventType = String(event?.type ?? 'info')
  const urgent = level === 'critical' || eventType === 'approval-needed' || eventType === 'watchdog-alert'

  if (provider === 'bark') {
    let endpoint = String(channel.url ?? '').trim()
    const key = String(channel.key ?? '').trim()
    if (!endpoint && key) {
      endpoint = `https://api.day.app/${encodeURIComponent(key)}`
    }
    const baseUrl = normalizeHttpUrl(endpoint, 'Bark URL').replace(/\/+$/, '')
    const payload = {
      title,
      body: body || title,
      group: String(channel.group || 'DSH PowerToys').slice(0, 40),
      level: urgent ? 'timeSensitive' : 'active',
    }
    if (channel.sound) payload.sound = String(channel.sound).trim().slice(0, 40)
    return {
      url: baseUrl,
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
    }
  }

  if (provider === 'feishu') {
    const url = normalizeHttpUrl(channel.url, '飞书 Webhook URL')
    const templateColor = level === 'critical' ? 'red' : (level === 'warn' ? 'orange' : (level === 'ok' ? 'green' : 'blue'))
    const payload = {
      msg_type: 'interactive',
      card: {
        header: {
          template: templateColor,
          title: { tag: 'plain_text', content: title },
        },
        elements: [
          {
            tag: 'markdown',
            content: body || title,
          },
        ],
      },
    }
    const secret = String(channel.secret ?? '').trim()
    if (secret) {
      const ts = String(Math.floor(nowMs / 1000))
      payload.timestamp = ts
      payload.sign = computeFeishuSign(secret, ts)
    }
    return {
      url,
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
    }
  }

  if (provider === 'dingtalk') {
    let url = normalizeHttpUrl(channel.url, '钉钉 Webhook URL')
    const secret = String(channel.secret ?? '').trim()
    if (secret) {
      const sep = url.includes('?') ? '&' : '?'
      const sign = computeDingTalkSign(secret, nowMs)
      url = `${url}${sep}timestamp=${nowMs}&sign=${sign}`
    }
    const payload = {
      msgtype: 'markdown',
      markdown: {
        title,
        text: `### ${title}\n\n${body || title}`,
      },
    }
    return {
      url,
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
    }
  }

  if (provider === 'wecom') {
    const url = normalizeHttpUrl(channel.url, '企业微信 Webhook URL')
    const payload = {
      msgtype: 'markdown',
      markdown: {
        content: `**${title}**\n${body || title}`,
      },
    }
    return {
      url,
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
    }
  }

  if (provider === 'telegram') {
    const token = String(channel.botToken ?? channel.token ?? '').trim()
    const chatId = String(channel.chatId ?? '').trim()
    if (!token) throw new Error('缺少 Telegram Bot Token')
    if (!chatId) throw new Error('缺少 Telegram Chat ID')
    const apiBase = String(channel.apiBase ?? 'https://api.telegram.org').trim().replace(/\/+$/, '')
    const baseUrl = normalizeHttpUrl(apiBase, 'Telegram API Base').replace(/\/+$/, '')
    const text = `<b>${escapeHtml(title)}</b>${body ? `\n${escapeHtml(body)}` : ''}`
    return {
      url: `${baseUrl}/bot${encodeURIComponent(token)}/sendMessage`,
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    }
  }

  if (provider === 'ntfy') {
    const server = String(channel.url || 'https://ntfy.sh').trim().replace(/\/+$/, '')
    const topic = String(channel.topic ?? '').trim().replace(/^\/+/, '')
    if (!topic && server === 'https://ntfy.sh') throw new Error('缺少 ntfy Topic')
    const target = topic ? `${server}/${encodeURIComponent(topic)}` : server
    const url = normalizeHttpUrl(target, 'ntfy URL')
    const cleanTitle = title.replace(/[\r\n]+/g, ' ')
    // Node native fetch (undici) rejects non-ASCII ByteStrings in HTTP headers;
    // ntfy natively decodes RFC 2047 UTF-8 Base64 `Title` headers.
    const safeTitleHeader = /^[\x20-\x7E]+$/.test(cleanTitle)
      ? cleanTitle
      : `=?UTF-8?B?${Buffer.from(cleanTitle, 'utf8').toString('base64')}?=`
    const headers = {
      'content-type': 'text/plain; charset=utf-8',
      Title: safeTitleHeader,
      Priority: urgent ? '4' : '3',
    }
    if (channel.token) {
      headers.Authorization = `Bearer ${String(channel.token).trim()}`
    }
    return {
      url,
      method: 'POST',
      headers,
      body: body || title,
    }
  }

  // Generic JSON webhook
  const url = normalizeHttpUrl(channel.url, 'Webhook URL')
  const headers = { 'content-type': 'application/json; charset=utf-8' }
  if (channel.headers && typeof channel.headers === 'object' && !Array.isArray(channel.headers)) {
    for (const [k, v] of Object.entries(channel.headers)) {
      if (typeof k === 'string' && k.trim() && typeof v === 'string') {
        headers[k.trim()] = v
      }
    }
  }
  return {
    url,
    method: 'POST',
    headers,
    body: JSON.stringify({
      source: 'dsh-powertoys',
      type: eventType,
      level,
      title,
      body,
      sessionId: typeof event?.sessionId === 'string' ? event.sessionId : '',
      sessionTitle: typeof event?.sessionTitle === 'string' ? event.sessionTitle : '',
      timestamp: nowMs,
    }),
  }
}

/**
 * Dispatch one notification payload to a single remote channel with bounded timeout.
 */
export async function dispatchRemoteChannel(channel, event, options = {}) {
  const fetchFn = options.fetch ?? globalThis.fetch
  const timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs : DEFAULT_TIMEOUT_MS
  const nowMs = Number.isFinite(options.nowMs) ? options.nowMs : Date.now()
  const startedAt = Date.now()
  const provider = String(channel?.provider ?? 'unknown')
  const name = String(channel?.name ?? provider).slice(0, 48)

  try {
    const reqSpec = buildProviderRequest(channel, event, nowMs)
    const signal = typeof AbortSignal?.timeout === 'function'
      ? AbortSignal.timeout(timeoutMs)
      : undefined
    const res = await fetchFn(reqSpec.url, {
      method: reqSpec.method,
      headers: reqSpec.headers,
      body: reqSpec.body,
      signal,
    })
    const durationMs = Date.now() - startedAt
    const ok = Boolean(res && res.ok)
    let detail = ''
    if (!ok && res && typeof res.text === 'function') {
      try {
        detail = (await res.text()).slice(0, 180)
      } catch { /* ignore */ }
    }
    return {
      ok,
      provider,
      name,
      status: res?.status ?? 0,
      durationMs,
      error: ok ? '' : `HTTP ${res?.status ?? 0}${detail ? `: ${detail}` : ''}`,
      timestamp: Date.now(),
    }
  } catch (err) {
    return {
      ok: false,
      provider,
      name,
      status: 0,
      durationMs: Date.now() - startedAt,
      error: err?.message ? String(err.message).slice(0, 200) : '网络请求失败',
      timestamp: Date.now(),
    }
  }
}

export function registerRemoteNotifyRoute(ctx, options = {}) {
  const deliveryLog = []
  const recordLog = entry => {
    deliveryLog.unshift(entry)
    if (deliveryLog.length > MAX_DELIVERY_LOG) deliveryLog.length = MAX_DELIVERY_LOG
  }

  ctx.inject(['connection', 'webServer'], scope => {
    const dispose = scope.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: REMOTE_NOTIFY_ROUTE,
      async handler(req, res, peer) {
        try {
          if (rejectUnauthorizedHostRequest(req, res, scope.connection, peer, { json: true })) return

          if (req.method === 'GET') {
            sendJson(res, 200, {
              ok: true,
              providers: SUPPORTED_PROVIDERS,
              recent: deliveryLog.slice(0, MAX_DELIVERY_LOG),
            })
            return
          }

          if (req.method !== 'POST') {
            sendJson(res, 405, { ok: false, error: 'Method Not Allowed' })
            return
          }

          let payload
          try {
            payload = await readJsonBody(req)
          } catch (err) {
            sendJson(res, 400, { ok: false, error: err?.message || 'Invalid JSON' })
            return
          }

          const channels = Array.isArray(payload.channels)
            ? payload.channels.filter(c => c && typeof c === 'object')
            : (payload.channel && typeof payload.channel === 'object' ? [payload.channel] : [])

          if (channels.length === 0) {
            sendJson(res, 400, { ok: false, error: '未提供有效的远程推送通道配置' })
            return
          }

          const event = payload.action === 'test'
            ? {
                type: 'test',
                level: 'ok',
                title: payload.event?.title || 'DSH PowerToys 远程推送测试',
                body: payload.event?.body || '测试推送已送达。任务完成或需要确认时会推送到这里。',
              }
            : (payload.event && typeof payload.event === 'object' ? payload.event : {})

          const results = await Promise.all(
            channels.slice(0, 6).map(ch => dispatchRemoteChannel(ch, event, options)),
          )
          for (const r of results) recordLog(r)

          const anyOk = results.some(r => r.ok)
          sendJson(res, 200, {
            ok: anyOk,
            results,
            recent: deliveryLog.slice(0, MAX_DELIVERY_LOG),
          })
        } catch (err) {
          sendJson(res, 500, { ok: false, error: err?.message || '远程推送路由异常' })
        }
      },
    })
    scope.effect(() => dispose)
  })
}
