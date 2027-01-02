/**
 * Unit tests for host Markdown exporter (`lib/host/export-md.js`).
 *
 * Covers:
 *   - Pure renderer: clean dialogue default, thinking toggle, folded tool
 *     details & truncation, `ask_user_question` Q&A preservation, compaction
 *     dividers, non-human user source filtering, and AI working duration header.
 *   - Session log readers across DSH 0.1.x (`events`) and 0.2.x
 *     (`snapshotEvents` / `eventAt` + `seq`).
 *   - Authenticated `/powertoys/export-md` route: auth rejection, method check,
 *     sessionId validation, 404 handling, JSON vs Markdown download format,
 *     and RFC 5987 UTF-8 Chinese filename header.
 *
 * Usage: node test/export-md-route.mjs
 */
import assert from 'node:assert/strict'
import {
  buildExportFilename,
  readSessionEvents,
  registerExportMdRoute,
  renderObsidianHandoffMarkdown,
  renderSessionHtml,
  renderSessionMarkdown,
  resolveUniqueObsidianPath,
  sanitizeObsidianFilename,
} from '../lib/host/export-md.js'

let passed = 0
function test(name, fn) {
  return Promise.resolve().then(fn).then(() => {
    passed += 1
    console.log(`PASS  ${name}`)
  })
}

const t0 = 1_764_800_000_000
const sampleEvents = [
  { type: 'turn/start', time: t0, data: { turn: 1 } },
  {
    type: 'user/message',
    time: t0 + 100,
    data: {
      source: { kind: 'skill-invocation', name: 'internal' },
      content: 'INTERNAL SKILL PROMPT MUST NOT LEAK',
    },
  },
  {
    type: 'user/message',
    time: t0 + 200,
    data: {
      source: { kind: 'user' },
      content: [{ type: 'text', text: '帮我排查登录接口 500 报错' }],
    },
  },
  { type: 'step/start', time: t0 + 300, data: { turn: 1, step: 1 } },
  {
    type: 'assistant/message',
    time: t0 + 5_300,
    data: {
      turn: 1,
      step: 1,
      message: {
        content: [
          { type: 'reasoning', text: '先检查 auth.js 的空指针分支。' },
          { type: 'text', text: '我先查看一下登录处理函数的实现。' },
        ],
      },
    },
  },
  {
    type: 'tool/call',
    time: t0 + 5_400,
    data: { callId: 'c1', name: 'read_file', arguments: JSON.stringify({ path: 'src/auth.js' }) },
  },
  {
    type: 'tool/result',
    time: t0 + 8_400,
    data: {
      message: {
        source: { callId: 'c1' },
        toolCallId: 'c1',
        content: [{ type: 'tool-result', toolCallId: 'c1', isError: false, content: 'A'.repeat(4500) }],
      },
    },
  },
  {
    type: 'tool/call',
    time: t0 + 8_500,
    data: {
      callId: 'q1',
      name: 'ask_user_question',
      arguments: JSON.stringify({
        questions: [{ id: 'mode', header: '修复策略', question: '希望返回 401 还是自动刷新？' }],
      }),
    },
  },
  {
    type: 'tool/result',
    time: t0 + 68_500,
    data: {
      message: {
        source: { callId: 'q1' },
        toolCallId: 'q1',
        content: [{ type: 'tool-result', toolCallId: 'q1', isError: false, content: JSON.stringify({ answers: { mode: '返回 401' } }) }],
      },
    },
  },
  { type: 'step/end', time: t0 + 69_000, data: { turn: 1, step: 1 } },
  { type: 'compaction/done', time: t0 + 70_000, data: {} },
  { type: 'step/start', time: t0 + 71_000, data: { turn: 1, step: 2 } },
  {
    type: 'assistant/message',
    time: t0 + 74_000,
    data: {
      turn: 1,
      step: 2,
      message: {
        content: [{ type: 'text', text: '已修复空指针并统一返回 401。' }],
      },
    },
  },
  { type: 'step/end', time: t0 + 74_500, data: { turn: 1, step: 2 } },
  { type: 'turn/end', time: t0 + 75_000, data: { turn: 1 } },
]

function makeRes() {
  const headers = {}
  let body = ''
  return {
    statusCode: 200,
    setHeader(k, v) { headers[String(k).toLowerCase()] = v },
    getHeader(k) { return headers[String(k).toLowerCase()] },
    end(chunk = '') { body += String(chunk) },
    headers,
    get text() { return body },
    get json() { return JSON.parse(body) },
  }
}

await test('clean default export strips thinking, ordinary tools, and skill-invocation, preserves ask_user_question', () => {
  const out = renderSessionMarkdown(sampleEvents, { now: t0 })
  assert.match(out.markdown, /^# 帮我排查登录接口 500 报错/)
  assert.ok(!out.markdown.includes('INTERNAL SKILL PROMPT'), 'must strip non-human skill prompt')
  assert.ok(!out.markdown.includes('先检查 auth.js'), 'thinking hidden by default')
  assert.ok(!out.markdown.includes('🔧 工具调用'), 'tools hidden by default')
  assert.ok(out.markdown.includes('**修复策略**：返回 401'), 'ask_user_question Q&A must be preserved')
  assert.ok(out.markdown.includes('此处发生了一次上下文压缩'), 'compaction divider kept')
  assert.ok(out.markdown.includes('AI 实际工作时长'), 'honest AI duration summary included by default')
  assert.ok(out.markdown.includes('已扣除等待'), 'human ask wait subtracted in header')
  assert.equal(out.stats.thinkingBlocksRendered, 0)
  assert.equal(out.stats.toolBlocksRendered, 0)
})

await test('optional thinking & folded tool blocks render cleanly with truncation', () => {
  const out = renderSessionMarkdown(sampleEvents, {
    includeThinking: true,
    includeTools: true,
    includeStats: false,
    now: t0,
  })
  assert.ok(out.markdown.includes('💭 思考过程'), 'thinking details included')
  assert.ok(out.markdown.includes('先检查 auth.js'), 'thinking body present')
  assert.ok(out.markdown.includes('🔧 工具调用：<code>read_file</code>（✅ 成功）'), 'folded tool call included')
  assert.ok(out.markdown.includes('已截断，原文共 4500 字符'), 'oversized tool output truncated')
  assert.ok(!out.markdown.includes('AI 实际工作时长'), 'stats omitted when includeStats=false')
  assert.equal(out.stats.thinkingBlocksRendered, 1)
  assert.equal(out.stats.toolBlocksRendered, 1)
})

await test('readSessionEvents supports snapshotEvents, legacy events array, and eventAt/seq', () => {
  assert.equal(readSessionEvents({ snapshotEvents: () => [{ type: 'a' }] }).length, 1)
  assert.equal(readSessionEvents({ events: [{ type: 'a' }, { type: 'b' }] }).length, 2)
  assert.equal(readSessionEvents({ seq: 2, eventAt: i => ({ type: `e${i}` }) }).length, 2)
  assert.equal(readSessionEvents(null).length, 0)
})

await test('buildExportFilename sanitizes unsafe characters and appends timestamp', () => {
  const name = buildExportFilename('修复: foo/bar?baz', Date.UTC(2026, 11, 4, 1, 5))
  assert.ok(!/[\\/:*?"<>|]/.test(name))
  assert.ok(name.endsWith('.md'))
})

await test('route enforces auth, method, sessionId validation, 404, json & RFC 5987 md download', async () => {
  let registered = null
  let rejectCode = undefined
  const sessions = new Map([
    ['sess-1', { title: '中文标题测试', snapshotEvents: () => sampleEvents }],
  ])
  const ctx = {
    inject(deps, factory) {
      assert.deepEqual(deps, ['webServer', 'connection', 'sessions'])
      factory({
        connection: { requestRejection: () => rejectCode },
        sessions,
        effect: fn => fn(),
        webServer: {
          register(entry) {
            registered = entry
            return () => {}
          },
        },
      })
    },
  }

  registerExportMdRoute(ctx, { now: () => t0 })
  assert.equal(registered?.path, '/powertoys/export-md')

  // Auth rejection
  rejectCode = 403
  let res = makeRes()
  await registered.handler({ method: 'GET', url: '/powertoys/export-md?sessionId=sess-1' }, res)
  assert.equal(res.statusCode, 403)
  rejectCode = undefined

  // Method check
  res = makeRes()
  await registered.handler({ method: 'POST', url: '/powertoys/export-md?sessionId=sess-1' }, res)
  assert.equal(res.statusCode, 405)

  // Invalid / path-traversal sessionId
  for (const bad of ['', '../secret', 'a/b']) {
    res = makeRes()
    await registered.handler({ method: 'GET', url: `/powertoys/export-md?sessionId=${encodeURIComponent(bad)}` }, res)
    assert.equal(res.statusCode, 400)
  }

  // Unknown session -> 404
  res = makeRes()
  await registered.handler({ method: 'GET', url: '/powertoys/export-md?sessionId=missing' }, res)
  assert.equal(res.statusCode, 404)

  // JSON format
  res = makeRes()
  await registered.handler({
    method: 'GET',
    url: '/powertoys/export-md?sessionId=sess-1&includeThinking=1&includeTools=0&includeStats=1&format=json',
  }, res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.json.ok, true)
  assert.equal(res.json.title, '中文标题测试')
  assert.ok(res.json.markdown.includes('💭 思考过程'))
  assert.ok(!res.json.markdown.includes('🔧 工具调用'))

  // Markdown attachment download format with RFC 5987 filename
  res = makeRes()
  await registered.handler({
    method: 'GET',
    url: '/powertoys/export-md?sessionId=sess-1&format=md',
  }, res)
  assert.equal(res.statusCode, 200)
  assert.match(res.getHeader('content-type'), /text\/markdown/)
  assert.match(res.getHeader('content-disposition'), /filename\*=UTF-8''/)
  assert.ok(res.text.startsWith('# 中文标题测试'))
})

await test('nested 4-backtick tool output fences safely in Markdown & HTML without premature close', () => {
  const nestedEvents = [
    { type: 'user/message', time: t0, data: { source: { kind: 'user' }, content: '检查嵌套围栏' } },
    { type: 'tool/call', time: t0 + 10, data: { callId: 'c4', name: 'read_file', arguments: '{}' } },
    {
      type: 'tool/result',
      time: t0 + 20,
      data: {
        message: {
          toolCallId: 'c4',
          content: [{ type: 'tool-result', toolCallId: 'c4', content: 'before\n````js\nconsole.log(1)\n````\nafter' }],
        },
      },
    },
  ]
  const md = renderSessionMarkdown(nestedEvents, { includeTools: true, now: t0 }).markdown
  assert.ok(md.includes('`````text\nbefore\n````js\nconsole.log(1)\n````\nafter\n`````'), 'uses 5-backtick outer fence')
  const html = renderSessionHtml(nestedEvents, { includeTools: true, now: t0 }).html
  assert.ok(html.includes('before\n````js\nconsole.log(1)\n````\nafter'), 'HTML code block keeps inner 4-backtick fence intact')
})

await test('Obsidian YAML escapes Windows backslashes, blocks reserved names, and honors existsImpl', () => {
  const handoff = renderObsidianHandoffMarkdown({
    events: [{ type: 'user/message', data: { content: '测试路径转义' } }],
    title: 'Win "path" \\test',
    workspace: 'C:\\Users\\new\\tab\\repo',
    now: t0,
  })
  assert.ok(handoff.markdown.includes('workspace: "C:\\\\Users\\\\new\\\\tab\\\\repo"'))
  assert.ok(handoff.markdown.includes('title: "Win \\"path\\" \\\\test"'))
  assert.equal(sanitizeObsidianFilename('CON'), 'note-CON.md')
  assert.equal(sanitizeObsidianFilename('nul.md'), 'note-nul.md')
  const seen = new Set(['C:\\vault\\demo.md'])
  const resolved = resolveUniqueObsidianPath('C:\\vault', 'demo', p => seen.has(p))
  assert.equal(resolved.filename, 'demo-2.md')
})

console.log(`\nALL EXPORT-MD ROUTE CHECKS PASSED (${passed})`)
