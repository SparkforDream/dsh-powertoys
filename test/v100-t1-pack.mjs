// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Unit tests for v1.0.0 T1 productivity pack (all 6 features):
 *   - #13 Offline HTML Export 2.0 (dark/light toggle, code copy script, print break-inside)
 *   - #15 Command Hub Frecency ranking (48h half-life + stable fallback)
 *   - #43 Dual-MIME ClipboardItem rich copy + plain fallback
 *   - #16 RFC 4180 Table -> CSV export with UTF-8 BOM
 *   - #42 Per-session Draft Vault isolation, immediate clear, and LRU/TTL pruning
 *   - #38 Mixed CJK / English / Code Token Estimator heuristic
 */
import assert from 'node:assert/strict'
import { renderSessionHtml } from '../lib/host/export-md.js'
import { computeFrecencyScore, sortHubCommandsByFrecency } from '../src/client/modules/hub.js'
import {
  copyRichContentToClipboard,
  escapeCsvCell,
  extractRichFromElement,
  serializeTableToCsv,
} from '../src/client/modules/content-tools.js'
import {
  clearSessionDraft,
  estimateMixedTokens,
  formatTokenPillText,
  loadSessionDraft,
  pruneExpiredDrafts,
  saveSessionDraft,
} from '../src/client/modules/composer-assist.js'

console.log('v1.0.0 T1 productivity pack checks:')

let passed = 0
function ok(name) {
  passed += 1
  console.log(`PASS  ${name}`)
}

// 1. #13 Offline HTML Export 2.0
{
  const events = [
    { type: 'user/message', timestamp: 1000, data: { content: '写一段示例代码' } },
    { type: 'assistant/message', timestamp: 2000, data: { content: '```js\nconst ok = true;\n```' } },
  ]
  const out = renderSessionHtml(events, { title: '离线导出 2.0 测试', now: Date.UTC(2026, 11, 13, 4, 0) })
  assert.match(out.html, /id="pt-theme-toggle"/, 'HTML must include dark/light theme toggle')
  assert.match(out.html, /id="pt-print-btn"/, 'HTML must include print/PDF trigger')
  assert.match(out.html, /pt-copy-btn/, 'HTML must inject inline code copy buttons')
  assert.match(out.html, /break-inside:\s*avoid/, 'HTML print CSS must prevent mid-block splits')
  assert.doesNotMatch(out.html, /https?:\/\//, 'offline HTML must not reference external URLs')
  ok('#13 Offline HTML Export 2.0 renders dark/light toggle, code copy, and print break-inside rules')
}

// 2. #15 Command Hub Frecency ranking
{
  const now = 1_700_000_000_000
  const commands = [
    { id: 'cmd-a', title: 'A' },
    { id: 'cmd-b', title: 'B' },
    { id: 'cmd-c', title: 'C' },
    { id: 'cmd-d', title: 'D' },
  ]
  const usage = {
    'cmd-c': { count: 2, lastUsedAt: now - 10 * 60 * 1000 },         // recent: ~2.0
    'cmd-b': { count: 5, lastUsedAt: now - 14 * 24 * 3600 * 1000 }, // 14d old: 5 / (1 + 7) = 0.625
  }
  assert.ok(computeFrecencyScore(usage['cmd-c'], now) > computeFrecencyScore(usage['cmd-b'], now))
  const sorted = sortHubCommandsByFrecency(commands, usage, now)
  assert.deepEqual(sorted.map(x => x.id), ['cmd-c', 'cmd-b', 'cmd-a', 'cmd-d'], 'recent frequent commands bubble up while unused stay in original order')
  ok('#15 Command Hub Frecency ranks recent frequent commands first with stable unused order')
}

// 3. #16 Table CSV export with RFC 4180 escaping & UTF-8 BOM
{
  assert.equal(escapeCsvCell('普通'), '普通')
  assert.equal(escapeCsvCell('含,逗号'), '"含,逗号"')
  assert.equal(escapeCsvCell('含"引号"'), '"含""引号"""')
  const { csv, rows, cols } = serializeTableToCsv({
    rows: [
      ['模块', '状态', '说明'],
      ['remoteNotify', '通过', '支持 "Bark", 飞书'],
    ],
  }, { bom: true })
  assert.equal(rows, 2)
  assert.equal(cols, 3)
  assert.equal(csv.charCodeAt(0), 0xFEFF, 'CSV must begin with UTF-8 BOM for Windows Excel')
  assert.ok(csv.includes('"支持 ""Bark"", 飞书"'), 'quotes and commas must follow RFC 4180')
  ok('#16 Table CSV serialization prepends UTF-8 BOM and escapes RFC 4180 cells')
}

// 4. #43 Dual-MIME rich text copy & plain fallback
{
  let writtenItems = null
  class FakeBlob {
    constructor(parts, opts) {
      this.text = parts.join('')
      this.type = opts?.type || ''
    }
  }
  class FakeClipboardItem {
    constructor(map) { this.map = map }
  }
  const richRes = await copyRichContentToClipboard(
    { html: '<h2>周报</h2><table><tr><td>完成</td></tr></table>', plainText: '周报\n完成' },
    {
      navigator: { clipboard: { write: async items => { writtenItems = items } } },
      ClipboardItem: FakeClipboardItem,
      Blob: FakeBlob,
    },
  )
  assert.equal(richRes.ok, true)
  assert.equal(richRes.mode, 'rich')
  assert.ok(writtenItems[0].map['text/html'].text.includes('<h2>周报</h2>'))
  assert.equal(writtenItems[0].map['text/plain'].text, '周报\n完成')

  let plainWritten = ''
  const fallbackRes = await copyRichContentToClipboard(
    { html: '<p>Hi</p>', plainText: 'Hi' },
    {
      navigator: { clipboard: { writeText: async txt => { plainWritten = txt } } },
      ClipboardItem: undefined,
      Blob: undefined,
    },
  )
  assert.equal(fallbackRes.ok, true)
  assert.equal(fallbackRes.mode, 'plain')
  assert.equal(plainWritten, 'Hi')

  const stripped = extractRichFromElement({ innerText: '纯净文本' })
  assert.equal(stripped.plainText, '纯净文本')
  ok('#43 Dual-MIME ClipboardItem writes text/html + text/plain and falls back cleanly')
}

// 5. #42 Per-session Draft Vault isolation, clear, and TTL/LRU pruning
{
  const map = new Map()
  const fakeStorage = {
    get length() { return map.size },
    key: i => Array.from(map.keys())[i] ?? null,
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)) },
    removeItem: k => { map.delete(k) },
  }
  const t0 = 1_700_000_000_000
  saveSessionDraft('sess-A', '这是会话 A 的未发送草稿', fakeStorage, t0)
  saveSessionDraft('sess-B', '这是会话 B 的草稿', fakeStorage, t0 + 1000)
  assert.equal(loadSessionDraft('sess-A', fakeStorage, t0 + 2000), '这是会话 A 的未发送草稿')
  assert.equal(loadSessionDraft('sess-B', fakeStorage, t0 + 2000), '这是会话 B 的草稿')

  clearSessionDraft('sess-A', fakeStorage)
  assert.equal(loadSessionDraft('sess-A', fakeStorage, t0 + 2000), '')
  assert.equal(loadSessionDraft('sess-B', fakeStorage, t0 + 2000), '这是会话 B 的草稿')

  // Expire after 15 days
  const tExpired = t0 + 15 * 24 * 60 * 60 * 1000
  assert.equal(loadSessionDraft('sess-B', fakeStorage, tExpired), '', 'expired drafts must auto-clear')

  // LRU pruning cap
  for (let i = 0; i < 35; i += 1) {
    saveSessionDraft(`sess-${i}`, `draft ${i}`, fakeStorage, t0 + i * 100)
  }
  pruneExpiredDrafts(fakeStorage, t0 + 5000, 30)
  assert.ok(map.size <= 30, `draft vault must stay capped at <= 30 sessions, got ${map.size}`)
  ok('#42 Per-session Draft Vault isolates sessions, clears on send, and enforces TTL/LRU caps')
}

// 6. #38 Mixed CJK / English / Code Token Estimator
{
  const cn = estimateMixedTokens('请帮我审查一下这段跨会话搜索代码有没有潜在的竞态条件。')
  assert.ok(cn.cjkCount >= 20 && cn.tokens >= 20 && cn.tokens <= 35, `CJK tokens should be ~0.95/char, got ${cn.tokens}`)

  const code = estimateMixedTokens('const fn = (a, b) => { return [a + b, { x: a * b, y: (a - b) / 2 }]; };')
  assert.equal(code.isCodeHeavy, true)
  assert.ok(code.tokens >= 18 && code.tokens <= 30)

  const huge = estimateMixedTokens('日志内容测试'.repeat(4000))
  assert.equal(huge.warnLarge, true)
  const pill = formatTokenPillText(huge)
  assert.match(pill, /^⚠️ ~\d+k tok · /)
  assert.equal(formatTokenPillText(estimateMixedTokens('短句')), '', 'short drafts stay invisible')
  ok('#38 Mixed CJK/English/Code Token Estimator handles scripts, code density, and 20k warnings')
}

console.log(`\nALL V1.0.0 T1 PRODUCTIVITY CHECKS PASSED (${passed})`)
