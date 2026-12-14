// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Unit tests for v1.0.0 multi-channel remote push (`lib/host/remote-notify.js`),
 * Schema v2 config migration & default secret redaction, and client forwarding gates.
 */
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { buildProviderRequest, dispatchRemoteChannel, registerRemoteNotifyRoute } from '../lib/host/remote-notify.js'

console.log('v1.0.0 remoteNotify & Schema v2 checks:')

// 1. All 7 provider request builders (including HMAC signatures & HTML escaping)
{
  const nowMs = 1765166400000
  const ev = { type: 'approval-needed', level: 'warn', title: '等待确认 <bash>', body: '需要审批执行命令' }

  const bark = buildProviderRequest({ provider: 'bark', key: 'myKey123', group: 'DSH', sound: 'bell' }, ev, nowMs)
  assert.equal(bark.url, 'https://api.day.app/myKey123')
  const barkBody = JSON.parse(bark.body)
  assert.equal(barkBody.level, 'timeSensitive')
  assert.equal(barkBody.sound, 'bell')

  const feishu = buildProviderRequest({ provider: 'feishu', url: 'https://open.feishu.cn/open-apis/bot/v2/hook/abc', secret: 'feishu-fixture-key' }, ev, nowMs)
  const feishuBody = JSON.parse(feishu.body)
  assert.equal(feishuBody.msg_type, 'interactive')
  assert.equal(feishuBody.card.header.template, 'orange')
  assert.ok(typeof feishuBody.sign === 'string' && feishuBody.sign.length > 10)

  const ding = buildProviderRequest({ provider: 'dingtalk', url: 'https://oapi.dingtalk.com/robot/send?access_token=t', secret: 'SECabc' }, ev, nowMs)
  assert.ok(ding.url.includes('&timestamp=1765166400000&sign='))
  assert.equal(JSON.parse(ding.body).msgtype, 'markdown')

  const wecom = buildProviderRequest({ provider: 'wecom', url: 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=k' }, ev, nowMs)
  assert.equal(JSON.parse(wecom.body).msgtype, 'markdown')

  const tg = buildProviderRequest({ provider: 'telegram', botToken: '123:ABC', chatId: '99999' }, ev, nowMs)
  assert.equal(tg.url, 'https://api.telegram.org/bot123%3AABC/sendMessage')
  const tgBody = JSON.parse(tg.body)
  assert.equal(tgBody.parse_mode, 'HTML')
  assert.ok(tgBody.text.includes('&lt;bash&gt;'))

  const ntfy = buildProviderRequest({ provider: 'ntfy', topic: 'dsh-alerts', token: 'tk_1' }, ev, nowMs)
  assert.equal(ntfy.url, 'https://ntfy.sh/dsh-alerts')
  assert.equal(ntfy.headers.Priority, '4')
  assert.equal(ntfy.headers.Authorization, 'Bearer tk_1')
  // RFC 2047 UTF-8 header must pass Node undici `new Headers(...)` ByteString validation
  assert.doesNotThrow(() => new Headers(ntfy.headers), 'ntfy headers with CJK title must be valid ByteStrings')
  assert.ok(ntfy.headers.Title.startsWith('=?UTF-8?B?'), 'non-ASCII ntfy Title must be RFC 2047 encoded')

  const wh = buildProviderRequest({ provider: 'webhook', url: 'https://example.com/hook', headers: { 'X-Custom': 'yes' } }, ev, nowMs)
  assert.equal(wh.headers['X-Custom'], 'yes')
  assert.equal(JSON.parse(wh.body).source, 'dsh-powertoys')
  for (const req of [bark, feishu, ding, wecom, tg, ntfy, wh]) {
    assert.doesNotThrow(() => new Headers(req.headers))
  }

  assert.throws(() => buildProviderRequest({ provider: 'webhook', url: 'file:///etc/passwd' }, ev), /http/)
  console.log('PASS  all 7 remote push providers build signed/escaped requests and reject non-HTTP URLs')
}

// 2. Host route contract: auth rejection, test action, GET delivery log, error isolation
{
  let route = null
  let rejectNext = undefined
  const calls = []
  registerRemoteNotifyRoute({
    inject(_deps, fn) {
      fn({
        connection: { requestRejection: () => rejectNext },
        webServer: {
          register(entry) {
            route = entry
            return () => {}
          },
        },
        effect(cb) { cb() },
      })
    },
  }, {
    fetch: async (url, init) => {
      calls.push({ url, init })
      return { ok: true, status: 200, text: async () => 'ok' }
    },
  })

  const callRoute = async (method, payload) => {
    const req = new EventEmitter()
    req.method = method
    let statusCode = 0
    let body = ''
    const p = route.handler(req, {
      set statusCode(v) { statusCode = v },
      get statusCode() { return statusCode },
      setHeader() {},
      end: chunk => { body = String(chunk ?? '') },
    })
    if (payload !== undefined) req.emit('data', Buffer.from(JSON.stringify(payload)))
    req.emit('end')
    await p
    return { statusCode, data: JSON.parse(body) }
  }

  rejectNext = { status: 401, message: 'Unauthorized' }
  const denied = await callRoute('POST', { action: 'test', channel: { provider: 'bark', key: 'k' } })
  assert.equal(denied.statusCode, 401)
  rejectNext = undefined

  const sent = await callRoute('POST', { action: 'test', channel: { provider: 'bark', key: 'k1' } })
  assert.equal(sent.statusCode, 200)
  assert.equal(sent.data.ok, true)
  assert.equal(calls.length, 1)

  const state = await callRoute('GET')
  assert.equal(state.statusCode, 200)
  assert.equal(state.data.recent.length, 1)
  assert.equal(state.data.recent[0].provider, 'bark')

  const badDispatch = await dispatchRemoteChannel(
    { provider: 'webhook', url: 'https://down.invalid/hook' },
    { title: 't', body: 'b' },
    { fetch: async () => { throw new Error('ETIMEDOUT') } },
  )
  assert.equal(badDispatch.ok, false)
  assert.ok(badDispatch.error.includes('ETIMEDOUT'))
  console.log('PASS  /powertoys/remote-notify enforces auth, records delivery log, and isolates network failures')
}

// 3. Schema v2 export redacts secrets by default & imports v1 backups seamlessly
{
  const { exportAllConfig, importAllConfig, remoteNotifyStore, resetAllConfig } = await import('../src/client/stores/config.js')
  const { shouldForwardRemoteEvent } = await import('../src/client/modules/remote-notify.js')
  resetAllConfig()
  remoteNotifyStore.set({
    provider: 'telegram',
    botToken: '999:SECRET_TOKEN',
    chatId: '424242',
    onlyWhenHidden: true,
    minDurationSec: 20,
  })
  const safeExport = exportAllConfig(1765166400000)
  assert.equal(safeExport.schemaVersion, 2)
  assert.equal(safeExport.secretsRedacted, true)
  assert.equal(safeExport.data.remoteNotifyPrefs.botToken, '')
  assert.equal(safeExport.data.remoteNotifyPrefs.chatId, '')
  assert.equal(safeExport.data.remoteNotifyPrefs.provider, 'telegram')

  const fullExport = exportAllConfig(1765166400000, { includeSecrets: true })
  assert.equal(fullExport.secretsRedacted, false)
  assert.equal(fullExport.data.remoteNotifyPrefs.botToken, '999:SECRET_TOKEN')

  // Importing redacted backup preserves existing local secrets
  const impRedacted = importAllConfig(safeExport)
  assert.equal(impRedacted.ok, true)
  assert.equal(remoteNotifyStore.getSnapshot().value.botToken, '999:SECRET_TOKEN')

  // v1 backup still imports cleanly under Schema v2
  const v1Res = importAllConfig({ plugin: 'dsh-powertoys', schemaVersion: 1, data: { layoutPrefs: { hubMode: true } } })
  assert.equal(v1Res.ok, true)

  // Client anti-spam gates
  const prefs = remoteNotifyStore.getSnapshot().value
  assert.equal(shouldForwardRemoteEvent({ type: 'turn-completed', durationSec: 5 }, prefs, { isForeground: false }), false)
  assert.equal(shouldForwardRemoteEvent({ type: 'turn-completed', durationSec: 35 }, prefs, { isForeground: false }), true)
  assert.equal(shouldForwardRemoteEvent({ type: 'approval-needed', durationSec: 2 }, prefs, { isForeground: false }), true)
  assert.equal(shouldForwardRemoteEvent({ type: 'turn-completed', durationSec: 40 }, prefs, { isForeground: true }), false)
  resetAllConfig()
  console.log('PASS  Schema v2 redacts remote secrets on export, migrates v1 backups, and enforces forwarding gates')
}

console.log('\nALL V1.0.0 REMOTE-NOTIFY CHECKS PASSED (3)')
