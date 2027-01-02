// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Host module: authenticated Markdown session exporter (`/powertoys/export-md`).
 *
 * Reads the complete durable session event log via `ctx.sessions.get(sessionId)`
 * (so even un-scrolled history in long sessions exports in full), reuses
 * `powertoysStatsDefinition` for honest AI working time metadata, and renders
 * clean human-readable Markdown with optional thinking / folded tool blocks.
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { join, isAbsolute, extname } from 'node:path'
import { powertoysStatsDefinition } from './stats-projection.js'
import { rejectUnauthorizedHostRequest } from './auth.js'

const EXPORT_MD_ROUTE = '/powertoys/export-md'
const EXPORT_OBSIDIAN_ROUTE = '/powertoys/export-obsidian'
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
const OBSIDIAN_FILENAME_ILLEGAL_RE = /[\\/:*?"<>|\x00-\x1f]/g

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
 * Sanitize a session title into a safe cross-platform export filename.
 * @param {string} title
 * @param {number} [now]
 * @param {'md'|'html'|'json'} [ext]
 * @param {string} [rangeSuffix]
 */
export function buildExportFilename(title, now = Date.now(), ext = 'md', rangeSuffix = '') {
  const cleaned = String(title || 'dsh-session')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48)
    .trim()
  const base = cleaned || 'dsh-session'
  const safeExt = ext === 'html' || ext === 'json' ? ext : 'md'
  const suffix = rangeSuffix ? `-${rangeSuffix}` : ''
  return `${base}${suffix}-${formatFilenameStamp(now)}.${safeExt}`
}

function encodeContentDisposition(filename) {
  const asciiFallback = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_') || 'session.md'
  const rfc5987 = encodeURIComponent(filename)
    .replace(/['()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${rfc5987}`
}

/**
 * Read a DSH session's durable event log in chronological order.
 */
export function readSessionEvents(session) {
  return collectSessionEvents(session).events
}

/**
 * Collect session events, reporting truncation if `eventAt` throws past the loaded window.
 * @returns `{ events, truncated, reason }`.
 */
export function collectSessionEvents(session) {
  if (session === null || session === undefined || typeof session !== 'object') {
    return { events: [], truncated: false, reason: 'session-missing' }
  }
  if (typeof session.snapshotEvents === 'function') {
    const snap = session.snapshotEvents()
    return { events: Array.isArray(snap) ? snap : [], truncated: false, reason: '' }
  }
  if (Array.isArray(session.events)) {
    return { events: session.events, truncated: false, reason: '' }
  }
  if (typeof session.eventAt !== 'function') {
    return { events: [], truncated: false, reason: 'session-exposes-no-events' }
  }
  const out = []
  let top = 0
  try {
    top = Number(session.seq)
  } catch {
    return { events: out, truncated: false, reason: 'seq-unreadable' }
  }
  if (!Number.isSafeInteger(top) || top <= 0) {
    return { events: out, truncated: false, reason: 'seq-unreadable' }
  }
  for (let i = 0; i < top; i += 1) {
    try {
      const ev = session.eventAt(i)
      if (ev !== undefined && ev !== null) out.push(ev)
    } catch {
      // Keep what was read, but never pretend it is the whole session.
      return {
        events: out,
        truncated: true,
        reason: `部分历史消息未能读取（已导出 ${i}/${top}），内容可能不完整`,
      }
    }
  }
  return { events: out, truncated: false, reason: '' }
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
  let longest = 0
  const matches = body.match(/`+/g)
  if (matches) {
    for (const run of matches) {
      if (run.length > longest) longest = run.length
    }
  }
  const ticks = '`'.repeat(Math.max(3, longest + 1))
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

function parsePositiveIntParam(value) {
  if (value === null || value === undefined || value === '') return null
  const n = Number.parseInt(String(value), 10)
  return Number.isFinite(n) && n >= 1 ? n : null
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Group linear conversation blocks into 1-based turns (each `user` block starts
 * a new turn) and apply optional `fromTurn` / `toTurn` / `lastTurns` slicing.
 */
export function sliceBlocksByTurnRange(blocks, options = {}) {
  const turns = []
  let current = null
  for (const block of blocks) {
    if (block.role === 'user') {
      current = { index: turns.length + 1, blocks: [block] }
      turns.push(current)
    } else if (current !== null) {
      current.blocks.push(block)
    } else {
      current = { index: 1, blocks: [block] }
      turns.push(current)
    }
  }
  const totalTurns = turns.length
  if (totalTurns === 0) {
    return {
      turns: [],
      blocks: [],
      range: { totalTurns: 0, exportedTurns: 0, fromTurn: null, toTurn: null, sliced: false },
    }
  }

  const lastTurns = parsePositiveIntParam(options.lastTurns ?? options.last)
  let fromTurn = parsePositiveIntParam(options.fromTurn ?? options.from)
  let toTurn = parsePositiveIntParam(options.toTurn ?? options.to)

  if (lastTurns !== null) {
    fromTurn = Math.max(1, totalTurns - lastTurns + 1)
    toTurn = totalTurns
  } else {
    if (fromTurn !== null) fromTurn = Math.min(totalTurns, Math.max(1, fromTurn))
    if (toTurn !== null) toTurn = Math.min(totalTurns, Math.max(1, toTurn))
    if (fromTurn !== null && toTurn !== null && fromTurn > toTurn) {
      const swap = fromTurn
      fromTurn = toTurn
      toTurn = swap
    }
  }

  const start = fromTurn ?? 1
  const end = toTurn ?? totalTurns
  const sliced = start > 1 || end < totalTurns
  const keptTurns = turns.filter(t => t.index >= start && t.index <= end)
  const keptBlocks = keptTurns.flatMap(t => t.blocks)

  return {
    turns: keptTurns,
    blocks: keptBlocks,
    range: {
      totalTurns,
      exportedTurns: keptTurns.length,
      fromTurn: start,
      toTurn: end,
      sliced,
    },
  }
}

function renderMarkdownInlineToHtml(raw) {
  let out = escapeHtml(raw)
  out = out.replace(/`([^`\n]+)`/g, '<code>$1</code>')
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  out = out.replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
  return out
}

function renderBlockTextToHtml(text) {
  const src = String(text ?? '')
  const detailsParts = []
  const placeholderText = src.replace(/<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g, (_, sum, inner) => {
    const idx = detailsParts.length
    detailsParts.push(
      `<details class="pt-details"><summary>${escapeHtml(sum)}</summary><div class="pt-details-body">${renderBlockTextToHtml(inner.trim())}</div></details>`,
    )
    return `\u0000DETAILS_${idx}\u0000`
  })

  const lines = placeholderText.split(/\r?\n/)
  const out = []
  let inCode = false
  let openFenceLen = 0
  let codeLang = ''
  let codeBuf = []

  const flushCode = () => {
    const langAttr = codeLang ? ` data-lang="${escapeHtml(codeLang)}"` : ''
    out.push(`<pre class="pt-pre"${langAttr}><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`)
    inCode = false
    openFenceLen = 0
    codeLang = ''
    codeBuf = []
  }

  for (const line of lines) {
    const fence = line.match(/^(`{3,})(.*)$/)
    if (fence) {
      if (!inCode) {
        inCode = true
        openFenceLen = fence[1].length
        codeLang = fence[2].trim()
        continue
      }
      if (fence[1].length >= openFenceLen && fence[2].trim() === '') {
        flushCode()
        continue
      }
    }
    if (inCode) {
      codeBuf.push(line)
      continue
    }
    const trimmed = line.trim()
    if (!trimmed) continue
    const dm = trimmed.match(/^\u0000DETAILS_(\d+)\u0000$/)
    if (dm) {
      out.push(detailsParts[Number(dm[1])])
      continue
    }
    if (trimmed === '---') {
      out.push('<hr class="pt-hr" />')
      continue
    }
    const h = trimmed.match(/^(#{1,4})\s+(.+)$/)
    if (h) {
      const level = Math.min(6, h[1].length + 2)
      out.push(`<h${level}>${renderMarkdownInlineToHtml(h[2])}</h${level}>`)
      continue
    }
    if (trimmed.startsWith('> ')) {
      out.push(`<blockquote>${renderMarkdownInlineToHtml(trimmed.slice(2))}</blockquote>`)
      continue
    }
    out.push(`<p>${renderMarkdownInlineToHtml(line)}</p>`)
  }
  if (inCode) flushCode()
  return out.join('\n')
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
  const slicedResult = sliceBlocksByTurnRange(blocks, options)
  const finalBlocks = slicedResult.blocks
  const range = slicedResult.range
  const rangeSuffix = range.sliced ? `turns-${range.fromTurn}-${range.toTurn}` : ''

  const lines = [`# ${resolvedTitle}`]

  const metaItems = [`导出时间：${formatTimestamp(now)}`]
  if (range.sliced) {
    metaItems.push(`轮次范围：第 ${range.fromTurn}～${range.toTurn} 轮（共 ${range.totalTurns} 轮）`)
  }
  if (includeStats) {
    const turns = Math.max(timing.turns, userMessages)
    if (turns > 0 && !range.sliced) metaItems.push(`轮次：${turns}`)
    if (timing.aiWorkingMs > 0 || timing.busyMs > 0) {
      const waitMs = timing.approvalMs + timing.askMs
      const waitNote = waitMs > 0 ? ` · 已扣除等待 ${formatDurationMs(waitMs)}` : ''
      metaItems.push(`AI 实际工作时长：${formatDurationMs(timing.aiWorkingMs)}（模型 ${formatDurationMs(timing.llmMs)} · 工具 ${formatDurationMs(timing.toolMs)}${waitNote}）`)
    }
  }
  lines.push('', `> ${metaItems.join(' ｜ ')}`)

  if (finalBlocks.length === 0) {
    lines.push('', '*当前会话暂无可导出的对话内容。*')
  } else {
    for (const block of finalBlocks) {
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
  const filename = buildExportFilename(resolvedTitle, now, 'md', rangeSuffix)
  const stats = {
    turns: Math.max(timing.turns, userMessages),
    exportedTurns: range.exportedTurns,
    userMessages,
    assistantMessages,
    toolCalls: timing.toolCalls,
    toolBlocksRendered,
    thinkingBlocksRendered,
    aiWorkingMs: timing.aiWorkingMs,
    chars: markdown.length,
  }

  return {
    title: resolvedTitle,
    filename,
    markdown,
    metaItems,
    turns: slicedResult.turns,
    range,
    stats,
  }
}

/**
 * Render a self-contained printable HTML archive of a session.
 */
export function renderSessionHtml(events, options = {}) {
  const now = options.now ?? Date.now()
  const base = renderSessionMarkdown(events, options)
  const rangeSuffix = base.range.sliced ? `turns-${base.range.fromTurn}-${base.range.toTurn}` : ''
  const filename = buildExportFilename(base.title, now, 'html', rangeSuffix)

  const turnsHtml = base.turns.length === 0
    ? '<p class="pt-empty">当前会话暂无可导出的对话内容。</p>'
    : base.turns.map(turn => {
        const inner = turn.blocks.map(block => {
          if (block.role === 'meta') {
            return `<div class="pt-meta-banner">${renderBlockTextToHtml(block.text)}</div>`
          }
          const isUser = block.role === 'user'
          return `<article class="pt-msg ${isUser ? 'is-user' : 'is-assistant'}">` +
            `<header class="pt-role">${isUser ? '👤 提问' : '🤖 助手'} <span class="pt-turn-tag">#${turn.index}</span></header>` +
            `<div class="pt-body">${renderBlockTextToHtml(block.text)}</div>` +
            `</article>`
        }).join('\n')
        return `<section class="pt-turn" data-turn="${turn.index}">${inner}</section>`
      }).join('\n')

  const html = `<!doctype html>
<html lang="zh-CN" data-theme="light">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(base.title)}</title>
<style>
  :root {
    color-scheme: light;
    --pt-bg: #f8f5ef;
    --pt-card: #fffdf9;
    --pt-border: #e6dfd3;
    --pt-divider: #ebe4d8;
    --pt-text: #1f242d;
    --pt-muted: #636b78;
    --pt-msg-user: #f4efe6;
    --pt-msg-user-border: #e4d9c8;
    --pt-msg-ai: #ffffff;
    --pt-code-bg: #f5f2eb;
    --pt-inline-code: #f2ede4;
    --pt-details-bg: #faf7f2;
    --pt-btn-bg: #efe9de;
    --pt-btn-hover: #e4dccd;
    --pt-shadow: rgba(31,36,45,.06);
  }
  html[data-theme="dark"] {
    color-scheme: dark;
    --pt-bg: #12151c;
    --pt-card: #191e28;
    --pt-border: #2a3140;
    --pt-divider: #262d3b;
    --pt-text: #e6ebf5;
    --pt-muted: #98a3b8;
    --pt-msg-user: #202838;
    --pt-msg-user-border: #313d54;
    --pt-msg-ai: #171c26;
    --pt-code-bg: #0f131a;
    --pt-inline-code: #232a38;
    --pt-details-bg: #1e2430;
    --pt-btn-bg: #273042;
    --pt-btn-hover: #334057;
    --pt-shadow: rgba(0,0,0,.35);
  }
  body { margin: 0; padding: 32px 20px 64px; background: var(--pt-bg); color: var(--pt-text); font: 15px/1.7 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; transition: background .2s ease, color .2s ease; }
  .pt-doc { max-width: 860px; margin: 0 auto; background: var(--pt-card); border: 1px solid var(--pt-border); border-radius: 16px; padding: 32px 36px; box-shadow: 0 12px 36px var(--pt-shadow); }
  .pt-head { border-bottom: 1px solid var(--pt-divider); padding-bottom: 16px; margin-bottom: 24px; display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
  .pt-head-main { min-width: 0; flex: 1; }
  .pt-head h1 { margin: 0 0 8px; font-size: 24px; line-height: 1.3; }
  .pt-meta { color: var(--pt-muted); font-size: 13px; }
  .pt-toolbar { display: inline-flex; gap: 8px; flex-shrink: 0; }
  .pt-tool-btn { appearance: none; border: 1px solid var(--pt-border); background: var(--pt-btn-bg); color: var(--pt-text); border-radius: 8px; padding: 6px 11px; font-size: 12px; font-weight: 600; cursor: pointer; }
  .pt-tool-btn:hover { background: var(--pt-btn-hover); }
  .pt-turn { margin-bottom: 20px; }
  .pt-msg { border-radius: 12px; padding: 14px 18px; margin-bottom: 12px; border: 1px solid var(--pt-border); }
  .pt-msg.is-user { background: var(--pt-msg-user); border-color: var(--pt-msg-user-border); }
  .pt-msg.is-assistant { background: var(--pt-msg-ai); }
  .pt-role { font-size: 12px; font-weight: 700; color: var(--pt-muted); margin-bottom: 8px; display: flex; justify-content: space-between; }
  .pt-turn-tag { font-weight: 500; opacity: .7; }
  .pt-body p { margin: 0 0 10px; white-space: pre-wrap; word-break: break-word; }
  .pt-body p:last-child { margin-bottom: 0; }
  .pt-pre-wrap { position: relative; margin: 10px 0; }
  .pt-pre { background: var(--pt-code-bg); border: 1px solid var(--pt-border); border-radius: 8px; padding: 12px 14px; overflow-x: auto; font: 13px/1.55 Consolas, "Cascadia Code", monospace; margin: 0; }
  .pt-copy-btn { position: absolute; top: 8px; right: 8px; appearance: none; border: 1px solid var(--pt-border); background: var(--pt-btn-bg); color: var(--pt-text); border-radius: 6px; padding: 3px 8px; font-size: 11px; cursor: pointer; opacity: .82; }
  .pt-copy-btn:hover { opacity: 1; background: var(--pt-btn-hover); }
  .pt-body code { background: var(--pt-inline-code); padding: 1px 5px; border-radius: 4px; font: 13px Consolas, monospace; }
  .pt-pre code { background: none; padding: 0; }
  .pt-details { margin: 10px 0; border: 1px solid var(--pt-border); border-radius: 8px; padding: 8px 12px; background: var(--pt-details-bg); }
  .pt-details summary { cursor: pointer; font-weight: 600; font-size: 13px; color: var(--pt-muted); }
  .pt-details-body { margin-top: 8px; }
  .pt-meta-banner { text-align: center; color: var(--pt-muted); font-size: 13px; margin: 14px 0; }
  .pt-hr { border: none; border-top: 1px dashed var(--pt-border); margin: 12px 0; }
  @media print {
    :root, html[data-theme="dark"] { color-scheme: light; --pt-bg: #fff; --pt-card: #fff; --pt-text: #111; --pt-muted: #555; --pt-border: #d5d9e0; --pt-msg-user: #f7f7f9; --pt-msg-ai: #fff; --pt-code-bg: #f6f8fa; }
    body { background: #fff !important; color: #111 !important; padding: 0; }
    .pt-doc { border: none; box-shadow: none; padding: 0; max-width: none; }
    .pt-toolbar, .pt-copy-btn { display: none !important; }
    .pt-pre, pre, table, blockquote { break-inside: avoid; page-break-inside: avoid; white-space: pre-wrap; word-break: break-word; }
    .pt-msg { break-inside: avoid-page; }
  }
</style>
</head>
<body>
  <main class="pt-doc">
    <header class="pt-head">
      <div class="pt-head-main">
        <h1>${escapeHtml(base.title)}</h1>
        <div class="pt-meta">${escapeHtml(base.metaItems.join(' ｜ '))}</div>
      </div>
      <div class="pt-toolbar" role="toolbar" aria-label="文档工具">
        <button type="button" class="pt-tool-btn" id="pt-theme-toggle">深色模式</button>
        <button type="button" class="pt-tool-btn" id="pt-print-btn">打印 / PDF</button>
      </div>
    </header>
    ${turnsHtml}
  </main>
<script>
(function () {
  var root = document.documentElement;
  var themeBtn = document.getElementById('pt-theme-toggle');
  function applyTheme(next) {
    root.setAttribute('data-theme', next);
    if (themeBtn) themeBtn.textContent = next === 'dark' ? '浅色模式' : '深色模式';
  }
  try {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      applyTheme('dark');
    }
  } catch (e) {}
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  }
  var printBtn = document.getElementById('pt-print-btn');
  if (printBtn) {
    printBtn.addEventListener('click', function () { window.print(); });
  }
  function copyText(text, btn) {
    function done() {
      var prev = btn.textContent;
      btn.textContent = '已复制';
      setTimeout(function () { btn.textContent = prev; }, 1400);
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
      return;
    }
    fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      ta.remove();
    }
  }
  var pres = document.querySelectorAll('pre.pt-pre');
  for (var i = 0; i < pres.length; i++) {
    (function (pre) {
      var wrap = document.createElement('div');
      wrap.className = 'pt-pre-wrap';
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(pre);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pt-copy-btn';
      btn.textContent = '复制';
      btn.addEventListener('click', function () {
        var code = pre.querySelector('code');
        copyText(code ? code.textContent : pre.textContent, btn);
      });
      wrap.appendChild(btn);
    })(pres[i]);
  }
})();
</script>
</body>
</html>
`

  return {
    title: base.title,
    filename,
    html,
    content: html,
    mimeType: 'text/html; charset=utf-8',
    range: base.range,
    stats: { ...base.stats, chars: html.length },
  }
}

/**
 * Render a structured schema-versioned JSON archive of a session.
 */
export function renderSessionJson(events, options = {}) {
  const now = options.now ?? Date.now()
  const base = renderSessionMarkdown(events, options)
  const rangeSuffix = base.range.sliced ? `turns-${base.range.fromTurn}-${base.range.toTurn}` : ''
  const filename = buildExportFilename(base.title, now, 'json', rangeSuffix)

  const payload = {
    schemaVersion: 1,
    exporter: 'dsh-powertoys',
    exportedAt: new Date(now).toISOString(),
    title: base.title,
    range: base.range,
    stats: base.stats,
    turns: base.turns.map(t => ({
      turn: t.index,
      messages: t.blocks.map(b => ({ role: b.role, text: b.text })),
    })),
  }
  const json = `${JSON.stringify(payload, null, 2)}\n`

  return {
    title: base.title,
    filename,
    json,
    content: json,
    mimeType: 'application/json; charset=utf-8',
    range: base.range,
    stats: { ...base.stats, chars: json.length },
  }
}

/**
 * Unified export renderer supporting `md` | `html` | `json` + turn range slicing.
 */
export function renderSessionExport(events, options = {}) {
  const exportFormat = String(options.exportFormat ?? 'md').toLowerCase()
  if (exportFormat === 'html') {
    const out = renderSessionHtml(events, options)
    return { exportFormat: 'html', ...out }
  }
  if (exportFormat === 'json') {
    const out = renderSessionJson(events, options)
    return { exportFormat: 'json', ...out }
  }
  const out = renderSessionMarkdown(events, options)
  return {
    exportFormat: 'md',
    title: out.title,
    filename: out.filename,
    markdown: out.markdown,
    content: out.markdown,
    mimeType: 'text/markdown; charset=utf-8',
    range: out.range,
    stats: out.stats,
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
 * Sanitize an arbitrary string into a safe single-segment filename (no path
 * separators, no Windows-reserved characters, no traversal sequences).
 */
export function sanitizeObsidianFilename(raw) {
  let name = String(raw ?? '')
    .replace(OBSIDIAN_FILENAME_ILLEGAL_RE, ' ')
    .replace(/\.{2,}/g, '.')
    .replace(/[<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+/, '')
    .replace(/[.\s]+$/, '')
  if (name === '' || name === '.' || name === '..') name = 'dsh-handoff'
  const stemCheck = name.toLowerCase().endsWith('.md') ? name.slice(0, -3).trim() : name
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(stemCheck)) {
    name = `note-${name}`
  }
  const hasExt = extname(name).toLowerCase() === '.md'
  if (!hasExt) name = `${name}.md`
  if (name.length > 80) {
    const base = name.slice(0, -3).slice(0, 77).replace(/[.\s]+$/, '')
    name = `${base || 'dsh-handoff'}.md`
  }
  return name
}

/**
 * Resolve a collision-free filename inside `dir`: if `baseFilename` already
 * exists, append `-2`, `-3`, … so an archive never overwrites an older note.
 */
export function resolveUniqueObsidianPath(dir, baseFilename, existsImpl = existsSync) {
  const safeDir = String(dir ?? '')
  const safeName = sanitizeObsidianFilename(baseFilename)
  const stem = safeName.toLowerCase().endsWith('.md') ? safeName.slice(0, -3) : safeName
  let candidate = safeName
  let candidatePath = join(safeDir, candidate)
  let suffix = 1
  while (existsImpl(candidatePath)) {
    suffix += 1
    candidate = `${stem}-${suffix}.md`
    candidatePath = join(safeDir, candidate)
  }
  return { filename: candidate, filePath: candidatePath }
}

function sanitizeYamlScalar(value) {
  return String(value ?? '')
    .replace(/[\r\n\u0085\u2028\u2029]+/g, ' ')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .trim()
}

function summarizeUserQuestion(text, maxChars = 42) {
  const firstLine = String(text ?? '')
    .split(/\r?\n/)
    .map(line => line.trim())
    .find(Boolean) ?? ''
  const clean = firstLine.replace(/^[#>*\-\s]+/, '').replace(/\s+/g, ' ').trim()
  return clean.length > maxChars ? `${clean.slice(0, maxChars)}…` : clean
}

/**
 * Render a complete Obsidian **handoff note** for a session:
 *   - standard YAML frontmatter (`title`, `date`, `session_id`, `workspace`,
 *     `turns`, `tags: [dsh-handoff, powertoys]`, `source: dsh-powertoys`)
 *   - an extractive Q&A table of contents (one row per user turn)
 *   - the full session markdown body (rendered by `renderSessionMarkdown`)
 *
 * @param {object} payload
 * @param {Array} payload.events - chronological session events.
 * @param {string} [payload.title] - explicit session title.
 * @param {string} [payload.sessionId] - session id.
 * @param {string} [payload.workspace] - session cwd / workspace.
 * @param {number} [payload.now] - export timestamp.
 */
export function renderObsidianHandoffMarkdown(payload = {}) {
  const events = Array.isArray(payload.events) ? payload.events : []
  const now = Number.isFinite(payload.now) ? payload.now : Date.now()
  const sessionId = String(payload.sessionId ?? '').trim()
  const workspace = String(payload.workspace ?? '').trim()
  const rendered = renderSessionMarkdown(events, {
    title: payload.title,
    includeThinking: payload.includeThinking === true,
    includeTools: payload.includeTools === true,
    includeStats: payload.includeStats !== false,
    now,
  })
  const turns = rendered.turns
  const resolvedTitle = rendered.title
  const dateStamp = new Date(now).toISOString()

  const tocRows = []
  for (const turn of turns) {
    const firstUser = turn.blocks.find(block => block.role === 'user')
    const summary = summarizeUserQuestion(firstUser?.text ?? '') || `（第 ${turn.index} 轮）`
    const escaped = summary.replace(/\|/g, '\\|')
    tocRows.push(`| ${turn.index} | ${escaped} |`)
  }
  if (tocRows.length === 0) {
    tocRows.push('| 1 | （暂无可归档的提问内容） |')
  }

  const frontmatter = [
    '---',
    `title: "${sanitizeYamlScalar(resolvedTitle)}"`,
    `date: ${dateStamp}`,
    `session_id: "${sanitizeYamlScalar(sessionId)}"`,
    `workspace: "${sanitizeYamlScalar(workspace)}"`,
    `turns: ${turns.length}`,
    'tags: [dsh-handoff, powertoys]',
    'source: dsh-powertoys',
    '---',
  ].join('\n')

  const toc = [
    '## 🗂 关键问答目录',
    '',
    '| 轮次 | 用户提问摘要 |',
    '| --- | --- |',
    ...tocRows,
  ].join('\n')

  const body = rendered.markdown.replace(/^#\s+[^\n]*\n+/, '').trim()
  const markdown = `${frontmatter}\n\n# ${resolvedTitle}\n\n${toc}\n\n---\n\n${body}\n`

  return {
    title: resolvedTitle,
    markdown,
    turns: turns.length,
    sessionId,
    workspace,
    stats: rendered.stats,
  }
}

/**
 * Register the authenticated `POST /powertoys/export-obsidian` route that
 * writes a rendered handoff note straight into the user's Obsidian vault.
 */
export function registerObsidianExportRoute(ctx, options = {}) {
  const nowFn = options.now ?? (() => Date.now())
  const mkdirImpl = options.mkdirSync ?? mkdirSync
  const writeImpl = options.writeFileSync ?? writeFileSync
  const existsImpl = options.existsSync ?? existsSync

  ctx.inject(['webServer', 'connection', 'sessions'], scope => {
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: EXPORT_OBSIDIAN_ROUTE,
      handler: async (req, res, peer) => {
        if (rejectUnauthorizedHostRequest(req, res, scope.connection, peer, { json: true })) return

        if (req.method !== 'POST') {
          res.statusCode = 405
          res.setHeader('allow', 'POST')
          res.end()
          return
        }

        const chunks = []
        let total = 0
        let tooLarge = false
        const MAX_BODY = 32 * 1024
        await new Promise(resolveBody => {
          let settled = false
          const done = () => {
            if (settled) return
            settled = true
            resolveBody()
          }
          req.on('data', chunk => {
            total += chunk.length
            if (total > MAX_BODY) {
              tooLarge = true
              return
            }
            chunks.push(chunk)
          })
          req.on('end', done)
          req.on('error', done)
        })
        if (tooLarge) {
          sendJson(res, 413, { ok: false, code: 'payload-too-large', message: 'request body too large' })
          return
        }
        const rawBody = Buffer.concat(chunks).toString('utf8').trim()
        let body = {}
        if (rawBody !== '') {
          try {
            const parsed = JSON.parse(rawBody)
            if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
              sendJson(res, 400, { ok: false, code: 'bad-json', message: 'JSON body must be an object' })
              return
            }
            body = parsed
          } catch {
            sendJson(res, 400, { ok: false, code: 'bad-json', message: 'invalid JSON body' })
            return
          }
        }

        const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim() : ''
        if (!isValidSessionId(sessionId)) {
          sendJson(res, 400, { ok: false, code: 'invalid-session-id', message: 'sessionId is required' })
          return
        }

        const targetDirRaw = typeof body?.targetDir === 'string' ? body.targetDir : ''
        const targetDir = targetDirRaw.trim()
        if (targetDirRaw.includes('\0') || targetDir === '' || !isAbsolute(targetDir)) {
          sendJson(res, 400, {
            ok: false,
            code: 'invalid-target-dir',
            message: 'targetDir must be an absolute directory path',
          })
          return
        }

        const session = scope.sessions?.get?.(sessionId)
        if (session === undefined || session === null) {
          sendJson(res, 404, { ok: false, code: 'session-not-found', message: `session not found: ${sessionId}` })
          return
        }

        const collected = collectSessionEvents(session)
        const sessionTitle = (typeof body?.title === 'string' && body.title.trim())
          || (typeof session.title === 'string' ? session.title : '')
          || (typeof session.meta?.title === 'string' ? session.meta.title : '')
          || (typeof session.header?.title === 'string' ? session.header.title : '')
        const workspace = (typeof session.cwd === 'string' && session.cwd)
          || (typeof session.meta?.cwd === 'string' && session.meta.cwd)
          || (typeof session.header?.cwd === 'string' && session.header.cwd)
          || ''

        const rendered = renderObsidianHandoffMarkdown({
          events: collected.events,
          title: sessionTitle,
          sessionId,
          workspace,
          now: nowFn(),
        })

        try {
          mkdirImpl(targetDir, { recursive: true })
        } catch (error) {
          sendJson(res, 500, {
            ok: false,
            code: 'mkdir-failed',
            message: `cannot create target directory: ${String(error?.message ?? error)}`,
          })
          return
        }

        const baseName = sanitizeObsidianFilename(
          `DSH-Handoff-${rendered.title || sessionId}-${formatFilenameStamp(nowFn())}`,
        )
        const unique = resolveUniqueObsidianPath(targetDir, baseName, existsImpl)
        try {
          writeImpl(unique.filePath, rendered.markdown, 'utf8')
        } catch (error) {
          sendJson(res, 500, {
            ok: false,
            code: 'write-failed',
            message: `cannot write handoff note: ${String(error?.message ?? error)}`,
          })
          return
        }

        sendJson(res, 200, {
          ok: true,
          filePath: unique.filePath,
          filename: unique.filename,
          bytes: Buffer.byteLength(rendered.markdown, 'utf8'),
          turns: rendered.turns,
        })
      },
    }))
  })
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
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: EXPORT_MD_ROUTE,
      handler: async (req, res, peer) => {
        if (rejectUnauthorizedHostRequest(req, res, scope.connection, peer)) return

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
        const exportFormatRaw = (url.searchParams.get('exportFormat') ?? '').toLowerCase()
        const exportFormat = exportFormatRaw === 'html' || exportFormatRaw === 'json' ? exportFormatRaw : 'md'
        const fromTurn = parsePositiveIntParam(url.searchParams.get('from'))
        const toTurn = parsePositiveIntParam(url.searchParams.get('to'))
        const lastTurns = parsePositiveIntParam(url.searchParams.get('last'))
        const titleOverride = (url.searchParams.get('title') ?? '').trim()

        const collected = collectSessionEvents(session)
        const events = collected.events
        const sessionTitle = titleOverride
          || (typeof session.title === 'string' ? session.title : '')
          || (typeof session.meta?.title === 'string' ? session.meta.title : '')

        const rendered = renderSessionExport(events, {
          title: sessionTitle,
          includeThinking,
          includeTools,
          includeStats,
          exportFormat,
          fromTurn,
          toTurn,
          lastTurns,
          now: nowFn(),
        })

        if (format === 'md' || format === 'markdown' || format === 'raw') {
          res.statusCode = 200
          res.setHeader('content-type', rendered.mimeType)
          res.setHeader('cache-control', 'no-store')
          res.setHeader('content-disposition', encodeContentDisposition(rendered.filename))
          // A truncated log is still worth downloading, but the caller must be
          // able to tell. A header keeps the file body byte-identical while
          // making the gap visible to the client.
          if (collected.truncated) {
            res.setHeader('x-powertoys-export-truncated', '1')
            res.setHeader('x-powertoys-export-reason', encodeURIComponent(collected.reason))
          }
          res.end(rendered.content)
          return
        }

        sendJson(res, 200, {
          ok: true,
          sessionId,
          truncated: collected.truncated,
          truncatedReason: collected.reason,
          ...rendered,
        })
      },
    }))
  })
}
