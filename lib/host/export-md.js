// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Host module: authenticated Markdown session exporter (`/powertoys/export-md`).
 *
 * Reads the complete durable session event log via `ctx.sessions.get(sessionId)`
 * (so even un-scrolled history in long sessions exports in full), reuses
 * `powertoysStatsDefinition` for honest AI working time metadata, and renders
 * clean human-readable Markdown with optional thinking / folded tool blocks.
 */
import { powertoysStatsDefinition } from './stats-projection.js'

const EXPORT_MD_ROUTE = '/powertoys/export-md'
const MAX_TOOL_ARGS_CHARS = 1200
const MAX_TOOL_RESULT_CHARS = 4000
const ASK_TOOLS = new Set(['ask_user_question', 'request_user_input'])
const NON_HUMAN_USER_SOURCES = new Set([
  'skill-invocation',
  'system',
  'compaction',
  'internal',
  'runtime-context',
])

function sendJson(res, statusCode, body) {
  res.statusCode = statusCode
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

function formatDurationMs(ms) {
  const safe = Math.max(0, Math.round(Number(ms) || 0))
  const totalSec = Math.round(safe / 1000)
  if (totalSec < 60) return `${totalSec}s`
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  if (h > 0) return `${h}h${String(m).padStart(2, '0')}m${String(s).padStart(2, '0')}s`
  return `${m}m${String(s).padStart(2, '0')}s`
}

function formatTimestamp(ms) {
  const d = new Date(ms)
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function formatFilenameStamp(ms) {
  const d = new Date(ms)
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
}

/**
 * Sanitize a session title into a safe cross-platform `.md` filename.
 */
export function buildExportFilename(title, now = Date.now()) {
  const cleaned = String(title || 'dsh-session')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48)
    .trim()
  const base = cleaned || 'dsh-session'
  return `${base}-${formatFilenameStamp(now)}.md`
}

function encodeContentDisposition(filename) {
  const asciiFallback = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_') || 'session.md'
  const rfc5987 = encodeURIComponent(filename)
    .replace(/['()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${rfc5987}`
}

/**
 * Read a DSH session's durable event log in chronological order across 0.1.x & 0.2.x hosts.
 */
export function readSessionEvents(session) {
  if (session === null || session === undefined || typeof session !== 'object') return []
  if (typeof session.snapshotEvents === 'function') {
    const snap = session.snapshotEvents()
    return Array.isArray(snap) ? snap : []
  }
  if (Array.isArray(session.events)) {
    return session.events
  }
  if (typeof session.eventAt === 'function') {
    const out = []
    let top = 0
    try {
      top = Number(session.seq)
    } catch {
      return out
    }
    if (!Number.isSafeInteger(top) || top <= 0) return out
    for (let i = 0; i < top; i += 1) {
      try {
        const ev = session.eventAt(i)
        if (ev !== undefined && ev !== null) out.push(ev)
      } catch {
        break
      }
    }
    return out
  }
  return []
}

function extractTextFromContent(content) {
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (typeof block === 'string') {
      if (block.trim()) parts.push(block.trim())
      continue
    }
    if (block === null || typeof block !== 'object') continue
    if (block.type === 'text' && typeof block.text === 'string') {
      if (block.text.trim()) parts.push(block.text.trim())
    } else if (block.type === 'image' || block.type === 'image_url') {
      parts.push('*[图片附件]*')
    } else if (block.type === 'file') {
      const name = block.name || block.filename || '附件'
      parts.push(`*[文件：${name}]*`)
    }
  }
  return parts.join('\n\n').trim()
}

function truncateText(text, maxChars) {
  const str = String(text ?? '')
  if (str.length <= maxChars) return str
  return `${str.slice(0, maxChars)}\n\n…（已截断，原文共 ${str.length} 字符）`
}

function escapeSummary(text) {
  return String(text ?? '').replace(/[<>&]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[ch]))
}

function fenceCode(text, lang = '') {
  const body = String(text ?? '')
  const ticks = body.includes('```') ? '````' : '```'
  return `${ticks}${lang}\n${body}\n${ticks}`
}

function parseJsonLoose(raw) {
  if (raw !== null && typeof raw === 'object') return raw
  if (typeof raw !== 'string') return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function formatAskQuestionPair(callArgs, resultContent) {
  const lines = []
  const parsedArgs = parseJsonLoose(callArgs)
  const parsedResult = parseJsonLoose(resultContent)

  const questions = Array.isArray(parsedArgs?.questions) ? parsedArgs.questions : []
  if (questions.length > 0 && parsedResult !== null && typeof parsedResult === 'object') {
    const answers = parsedResult.answers ?? parsedResult
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i]
      const label = (typeof q?.header === 'string' && q.header.trim())
        || (typeof q?.question === 'string' && q.question.trim())
        || `问题 ${i + 1}`
      let ans = ''
      if (Array.isArray(answers)) {
        const entry = answers[i]
        ans = typeof entry === 'string' ? entry : (entry?.answer ?? entry?.value ?? '')
      } else if (answers !== null && typeof answers === 'object') {
        ans = answers[q?.id] ?? answers[q?.header] ?? answers[q?.question] ?? answers[String(i)] ?? ''
      }
      const ansText = Array.isArray(ans) ? ans.join('、') : String(ans ?? '').trim()
      if (ansText) lines.push(`- **${label}**：${ansText}`)
    }
  }

  if (lines.length > 0) return lines.join('\n')

  // Fallback: render readable question prompt + raw answer text
  const qTexts = questions
    .map(q => (typeof q?.question === 'string' ? q.question.trim() : ''))
    .filter(Boolean)
  const rawAns = typeof resultContent === 'string'
    ? resultContent.trim()
    : extractTextFromContent(resultContent)
  if (qTexts.length > 0 && rawAns) {
    return `> ${qTexts.join(' / ')}\n\n${rawAns}`
  }
  return rawAns
}

function extractToolResultInfo(eventData) {
  const msg = eventData?.message
  const blocks = Array.isArray(msg?.content) ? msg.content : []
  const toolResultBlock = blocks.find(b => b !== null && typeof b === 'object' && b.type === 'tool-result')
  const callId = String(
    toolResultBlock?.toolCallId
    ?? msg?.toolCallId
    ?? msg?.source?.callId
    ?? eventData?.callId
    ?? ''
  )
  const isError = toolResultBlock?.isError === true || msg?.isError === true || eventData?.isError === true
  const rawContent = toolResultBlock?.content ?? msg?.content ?? eventData?.content ?? eventData?.output ?? ''
  const text = typeof rawContent === 'string'
    ? rawContent.trim()
    : (extractTextFromContent(rawContent) || (rawContent ? JSON.stringify(rawContent, null, 2) : ''))
  return { callId, isError, text }
}

/**
 * Pure renderer: fold a DSH event list into clean Markdown + summary metadata.
 *
 * @param {Array} events - chronological session events.
 * @param {object} [options]
 * @param {string} [options.title] - explicit session title (falls back to first user message).
 * @param {boolean} [options.includeThinking=false] - include folded `<details>` reasoning blocks.
 * @param {boolean} [options.includeTools=false] - include folded `<details>` tool calls/results.
 * @param {boolean} [options.includeStats=true] - include honest AI working duration summary header.
 * @param {number} [options.now] - export timestamp ms.
 */
export function renderSessionMarkdown(events, options = {}) {
  const list = Array.isArray(events) ? events : []
  const includeThinking = options.includeThinking === true
  const includeTools = options.includeTools === true
  const includeStats = options.includeStats !== false
  const now = Number.isFinite(options.now) ? options.now : Date.now()

  // Fold honest AI working time using the exact same projection reducer.
  let statsState = powertoysStatsDefinition.init()
  for (const ev of list) {
    if (ev !== null && typeof ev === 'object' && typeof ev.type === 'string') {
      statsState = powertoysStatsDefinition.apply(statsState, ev)
    }
  }
  const timing = powertoysStatsDefinition.wire.view(statsState)

  const callsById = new Map()
  const blocks = [] // { role: 'user' | 'assistant' | 'meta', text: string }
  let firstUserLine = ''
  let userMessages = 0
  let assistantMessages = 0
  let toolBlocksRendered = 0
  let thinkingBlocksRendered = 0

  const pushRole = (role, text) => {
    const trimmed = String(text || '').trim()
    if (!trimmed) return
    const prev = blocks[blocks.length - 1]
    if (prev && prev.role === role && role === 'assistant') {
      prev.text = `${prev.text}\n\n${trimmed}`
    } else {
      blocks.push({ role, text: trimmed })
    }
  }

  for (const ev of list) {
    if (ev === null || typeof ev !== 'object' || typeof ev.type !== 'string') continue
    if ('surfaceOp' in ev && ev.surfaceOp !== 'append') continue
    const data = ev.data ?? {}

    if (ev.type === 'user/message') {
      const sourceKind = data.source?.kind
      if (typeof sourceKind === 'string' && NON_HUMAN_USER_SOURCES.has(sourceKind)) continue
      const content = data.content !== undefined ? data.content : data.message?.content
      const text = extractTextFromContent(content)
      if (!text) continue
      if (!firstUserLine) {
        firstUserLine = text.split(/\r?\n/)[0].trim().slice(0, 60)
      }
      userMessages += 1
      pushRole('user', text)
      continue
    }

    if (ev.type === 'assistant/message') {
      const rawContent = data.message?.content ?? data.content
      const parts = []
      if (typeof rawContent === 'string') {
        if (rawContent.trim()) parts.push(rawContent.trim())
      } else if (Array.isArray(rawContent)) {
        for (const item of rawContent) {
          if (item === null || typeof item !== 'object') continue
          if (item.type === 'reasoning' || item.type === 'thinking') {
            const thought = String(item.text ?? item.thinking ?? '').trim()
            if (includeThinking && thought) {
              thinkingBlocksRendered += 1
              parts.push(`<details>\n<summary>💭 思考过程（${thought.length} 字）</summary>\n\n${thought}\n\n</details>`)
            }
          } else if (item.type === 'text' && typeof item.text === 'string') {
            if (item.text.trim()) parts.push(item.text.trim())
          }
        }
      }
      if (parts.length > 0) {
        assistantMessages += 1
        pushRole('assistant', parts.join('\n\n'))
      }
      continue
    }

    if (ev.type === 'tool/call') {
      const callId = String(data.callId ?? '')
      if (callId) {
        callsById.set(callId, {
          name: String(data.name ?? '(tool)'),
          arguments: data.arguments,
        })
      }
      continue
    }

    if (ev.type === 'tool/result') {
      const info = extractToolResultInfo(data)
      const call = info.callId ? callsById.get(info.callId) : null
      const toolName = call?.name || String(data.name || '(tool)')

      if (ASK_TOOLS.has(toolName)) {
        const qa = formatAskQuestionPair(call?.arguments, info.text)
        if (qa) {
          userMessages += 1
          pushRole('user', qa)
        }
        continue
      }

      if (!includeTools) continue
      toolBlocksRendered += 1
      const statusBadge = info.isError ? '❌ 失败' : '✅ 成功'
      const bodyParts = []
      if (call?.arguments !== undefined && call.arguments !== null && call.arguments !== '') {
        const argStr = typeof call.arguments === 'string'
          ? call.arguments
          : JSON.stringify(call.arguments, null, 2)
        bodyParts.push(`**参数**\n\n${fenceCode(truncateText(argStr, MAX_TOOL_ARGS_CHARS), 'json')}`)
      }
      if (info.text) {
        bodyParts.push(`**输出**\n\n${fenceCode(truncateText(info.text, MAX_TOOL_RESULT_CHARS), 'text')}`)
      }
      const detailBody = bodyParts.length > 0 ? bodyParts.join('\n\n') : '*（无输出）*'
      pushRole(
        'assistant',
        `<details>\n<summary>🔧 工具调用：<code>${escapeSummary(toolName)}</code>（${statusBadge}）</summary>\n\n${detailBody}\n\n</details>`,
      )
      continue
    }

    if (ev.type.startsWith('compaction/')) {
      blocks.push({ role: 'meta', text: '---\n\n> *此处发生了一次上下文压缩*\n\n---' })
    }
  }

  const resolvedTitle = String(options.title || '').trim() || firstUserLine || 'DSH 会话记录'
  const lines = [`# ${resolvedTitle}`]

  const metaItems = [`导出时间：${formatTimestamp(now)}`]
  if (includeStats) {
    const turns = Math.max(timing.turns, userMessages)
    if (turns > 0) metaItems.push(`轮次：${turns}`)
    if (timing.aiWorkingMs > 0 || timing.busyMs > 0) {
      const waitMs = timing.approvalMs + timing.askMs
      const waitNote = waitMs > 0 ? ` · 已扣除等待 ${formatDurationMs(waitMs)}` : ''
      metaItems.push(`AI 实际工作时长：${formatDurationMs(timing.aiWorkingMs)}（模型 ${formatDurationMs(timing.llmMs)} · 工具 ${formatDurationMs(timing.toolMs)}${waitNote}）`)
    }
  }
  lines.push('', `> ${metaItems.join(' ｜ ')}`)

  if (blocks.length === 0) {
    lines.push('', '*当前会话暂无可导出的对话内容。*')
  } else {
    for (const block of blocks) {
      if (block.role === 'meta') {
        lines.push('', block.text)
      } else if (block.role === 'user') {
        lines.push('', '## 👤 用户', '', block.text)
      } else {
        lines.push('', '## 🤖 助手', '', block.text)
      }
    }
  }

  const markdown = `${lines.join('\n')}\n`
  const filename = buildExportFilename(resolvedTitle, now)
  return {
    title: resolvedTitle,
    filename,
    markdown,
    stats: {
      turns: Math.max(timing.turns, userMessages),
      userMessages,
      assistantMessages,
      toolCalls: timing.toolCalls,
      toolBlocksRendered,
      thinkingBlocksRendered,
      aiWorkingMs: timing.aiWorkingMs,
      chars: markdown.length,
    },
  }
}

function parseBoolParam(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback
  const lower = String(value).toLowerCase()
  if (lower === '1' || lower === 'true' || lower === 'yes') return true
  if (lower === '0' || lower === 'false' || lower === 'no') return false
  return fallback
}

function isValidSessionId(id) {
  if (typeof id !== 'string' || id.length === 0 || id.length > 128) return false
  if (/[\\/\0\r\n]/.test(id) || id.includes('..')) return false
  return true
}

/**
 * Register the authenticated `/powertoys/export-md` route.
 *
 * `webServer`, `connection`, and `sessions` are requested lazily so a headless
 * host without webServer still mounts the core timing projection cleanly.
 */
export function registerExportMdRoute(ctx, options = {}) {
  const nowFn = options.now ?? (() => Date.now())

  ctx.inject(['webServer', 'connection', 'sessions'], scope => {
    const rejected = (req, res) => {
      const rejection = scope.connection?.requestRejection?.(req)
      if (rejection === undefined) return false
      res.statusCode = rejection
      res.end()
      return true
    }

    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: EXPORT_MD_ROUTE,
      handler: async (req, res) => {
        if (rejected(req, res)) return

        if (req.method !== 'GET') {
          res.statusCode = 405
          res.setHeader('allow', 'GET')
          res.end()
          return
        }

        let url
        try {
          url = new URL(req.url || EXPORT_MD_ROUTE, 'http://localhost')
        } catch {
          sendJson(res, 400, { code: 'bad-request', message: 'invalid request url' })
          return
        }

        const sessionId = (url.searchParams.get('sessionId') ?? '').trim()
        if (!isValidSessionId(sessionId)) {
          sendJson(res, 400, { code: 'invalid-session-id', message: 'sessionId query parameter is required' })
          return
        }

        const session = scope.sessions?.get?.(sessionId)
        if (session === undefined || session === null) {
          sendJson(res, 404, { code: 'session-not-found', message: `session not found: ${sessionId}` })
          return
        }

        const includeThinking = parseBoolParam(url.searchParams.get('includeThinking'), false)
        const includeTools = parseBoolParam(url.searchParams.get('includeTools'), false)
        const includeStats = parseBoolParam(url.searchParams.get('includeStats'), true)
        const format = (url.searchParams.get('format') ?? 'json').toLowerCase()
        const titleOverride = (url.searchParams.get('title') ?? '').trim()

        const events = readSessionEvents(session)
        const sessionTitle = titleOverride
          || (typeof session.title === 'string' ? session.title : '')
          || (typeof session.meta?.title === 'string' ? session.meta.title : '')

        const rendered = renderSessionMarkdown(events, {
          title: sessionTitle,
          includeThinking,
          includeTools,
          includeStats,
          now: nowFn(),
        })

        if (format === 'md' || format === 'markdown') {
          res.statusCode = 200
          res.setHeader('content-type', 'text/markdown; charset=utf-8')
          res.setHeader('cache-control', 'no-store')
          res.setHeader('content-disposition', encodeContentDisposition(rendered.filename))
          res.end(rendered.markdown)
          return
        }

        sendJson(res, 200, {
          ok: true,
          sessionId,
          ...rendered,
        })
      },
    }))
  })
}
