// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Session exporter (`exportMd`).
 *
 * Mounts a compact download button in the session header utility row. Clicking
 * opens a Liquid Glass popover with persisted checkboxes (thinking, folded
 * tool details, AI working time summary) and two actions: download `.md` or
 * copy to clipboard. Reads the complete session log from `/powertoys/export-md`
 * and falls back transparently to loaded client nodes if the host has not yet
 * been restarted after plugin upgrade.
 */
import { React, useCallback, useEffect, useRef, useState } from '../react.js'
import { hostRouteUrl } from '../constants.js'
import { span } from '../format.js'
import { DownloadIcon } from '../icons.js'
import {
  EXPORT_FORMAT_OPTIONS,
  exportPrefsStore,
  useExportPrefs,
  useFeatureEnabled,
  useHubMode,
} from '../stores/config.js'
import { useSlotConcealed } from '../stores/hub-bridge.js'
import { copyActiveConversationRichText, useTableCsvEnhancer } from './content-tools.js'

/* ---------------- ⑦ export markdown ---------------- */

function formatClientStamp(ms) {
  const d = new Date(ms)
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
}

export function buildClientExportFilename(title, now = Date.now(), ext = 'md') {
  const cleaned = String(title || 'dsh-session')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48)
    .trim()
  const safeExt = ext === 'html' || ext === 'json' ? ext : 'md'
  return `${cleaned || 'dsh-session'}-${formatClientStamp(now)}.${safeExt}`
}

function extractClientContentText(content) {
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const item of content) {
    if (typeof item === 'string') {
      if (item.trim()) parts.push(item.trim())
      continue
    }
    if (item === null || typeof item !== 'object') continue
    if (item.type === 'text' && typeof item.text === 'string' && item.text.trim()) {
      parts.push(item.text.trim())
    } else if (item.type === 'image' || item.type === 'image_url') {
      parts.push('*[图片附件]*')
    }
  }
  return parts.join('\n\n').trim()
}

/**
 * Client-side fallback renderer used only when `/powertoys/export-md` returns
 * HTTP 404 (e.g. frontend reloaded before host restart).
 */
export function renderLoadedNodesFallback(nodesIterable, { title, prefs, stats }) {
  const list = nodesIterable ? Array.from(nodesIterable) : []
  const now = Date.now()
  const blocks = []
  let firstUserLine = ''
  let userCount = 0

  const pushBlock = (role, text) => {
    const trimmed = String(text || '').trim()
    if (!trimmed) return
    const prev = blocks[blocks.length - 1]
    if (prev && prev.role === role && role === 'assistant') {
      prev.text = `${prev.text}\n\n${trimmed}`
    } else {
      blocks.push({ role, text: trimmed })
    }
  }

  for (const node of list) {
    if (node === null || typeof node !== 'object') continue
    if (node.kind === 'user') {
      const text = extractClientContentText(node.content ?? node.text ?? node.message?.content)
      if (!text) continue
      if (!firstUserLine) firstUserLine = text.split(/\r?\n/)[0].trim().slice(0, 60)
      userCount += 1
      pushBlock('user', text)
      continue
    }
    if (node.kind === 'assistant') {
      const raw = node.content ?? node.message?.content ?? node.text
      const parts = []
      if (typeof raw === 'string') {
        if (raw.trim()) parts.push(raw.trim())
      } else if (Array.isArray(raw)) {
        for (const item of raw) {
          if (item === null || typeof item !== 'object') continue
          if ((item.type === 'reasoning' || item.type === 'thinking') && prefs.includeThinking) {
            const thought = String(item.text ?? item.thinking ?? '').trim()
            if (thought) {
              parts.push(`<details>\n<summary>💭 思考过程（${thought.length} 字）</summary>\n\n${thought}\n\n</details>`)
            }
          } else if (item.type === 'text' && typeof item.text === 'string' && item.text.trim()) {
            parts.push(item.text.trim())
          }
        }
      }
      if (parts.length > 0) pushBlock('assistant', parts.join('\n\n'))
      continue
    }
    if (node.kind === 'tool-result' && prefs.includeTools) {
      const name = String(node.name || node.call?.name || '(tool)')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      const badge = node.isError === true ? '❌ 失败' : '✅ 成功'
      const text = extractClientContentText(node.content ?? node.output ?? '')
      const slice = text.slice(0, 4000)
      const fence = slice.includes('```') ? '~~~~' : '```'
      const body = slice ? `${fence}text\n${slice}\n${fence}` : '*（无输出）*'
      pushBlock('assistant', `<details>\n<summary>🔧 工具调用：<code>${name}</code>（${badge}）</summary>\n\n${body}\n\n</details>`)
    }
  }

  const resolvedTitle = String(title || '').trim() || firstUserLine || 'DSH 会话记录'
  const lines = [`# ${resolvedTitle}`]
  const meta = [`导出时间：${new Date(now).toLocaleString('zh-CN', { hour12: false })}`]
  if (prefs.includeStats && stats !== null && stats !== undefined) {
    const turns = Math.max(Number(stats.turns) || 0, userCount)
    if (turns > 0) meta.push(`轮次：${turns}`)
    if ((stats.aiWorkingMs ?? 0) > 0) {
      meta.push(`AI 实际工作时长：${span(stats.aiWorkingMs)}（模型 ${span(stats.llmMs ?? 0)} · 工具 ${span(stats.toolMs ?? 0)}）`)
    }
  }
  lines.push('', `> ${meta.join(' ｜ ')}`)

  if (blocks.length === 0) {
    lines.push('', '*当前会话暂无可导出的对话内容。*')
  } else {
    for (const block of blocks) {
      lines.push('', block.role === 'user' ? '## 👤 用户' : '## 🤖 助手', '', block.text)
    }
  }

  const markdown = `${lines.join('\n')}\n`
  return {
    filename: buildClientExportFilename(resolvedTitle, now),
    markdown,
    fallback: true,
  }
}

export function triggerMarkdownDownload(filename, content, mimeType = 'text/markdown;charset=utf-8') {
  if (typeof Blob !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return false
  }
  const blob = new Blob([content], { type: mimeType })
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => {
    try { URL.revokeObjectURL(href) } catch { /* ignore */ }
  }, 1500)
  return true
}

export async function copyMarkdownText(markdown) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(markdown)
    return true
  }
  if (typeof document === 'undefined' || typeof document.execCommand !== 'function') return false
  const area = document.createElement('textarea')
  area.value = markdown
  area.setAttribute('readonly', 'true')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } finally {
    area.remove()
  }
  return ok
}

export function ExportMdButton({ sessionId, useSessions, useChat, useProjection }) {
  const enabled = useFeatureEnabled('exportMd')
  const hubMode = useHubMode()
  const concealed = useSlotConcealed('exportMd')
  const prefs = useExportPrefs()
  const sessionTitle = typeof useSessions === 'function'
    ? useSessions(s => s?.byId?.[sessionId]?.title ?? '')
    : ''
  const nodes = typeof useChat === 'function'
    ? useChat(s => s?.legacy?.nodes ?? s?.nodes)
    : undefined
  const stats = typeof useProjection === 'function'
    ? useProjection('powertoysStats')
    : undefined

  let loadedUserTurns = 0
  if (nodes !== undefined && typeof nodes.values === 'function') {
    for (const node of nodes.values()) {
      if (node && (node.kind === 'user' || node.role === 'user')) loadedUserTurns += 1
    }
  }
  const totalTurns = Math.max(Number(stats?.turns) || 0, loadedUserTurns)

  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState('')
  const [status, setStatus] = useState({ tone: '', text: '' })
  const wrapRef = useRef(null)

  const closeMenu = useCallback(() => {
    setOpen(false)
  }, [])

  useTableCsvEnhancer(enabled && prefs.tableCsvEnabled !== false)

  useEffect(() => {
    if (!enabled && open) setOpen(false)
  }, [enabled, open])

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

  const resolveExportPayload = useCallback(async () => {
    const id = String(sessionId ?? '').trim()
    if (!id) {
      throw new Error('当前会话尚未就绪')
    }
    const exportFormat = prefs.format === 'html' || prefs.format === 'json' ? prefs.format : 'md'
    const params = new URLSearchParams({
      sessionId: id,
      includeThinking: prefs.includeThinking ? '1' : '0',
      includeTools: prefs.includeTools ? '1' : '0',
      includeStats: prefs.includeStats ? '1' : '0',
      format: 'json',
      exportFormat,
    })
    if (prefs.rangeMode === 'last') {
      params.set('last', String(prefs.lastTurns || 5))
    } else if (prefs.rangeMode === 'custom') {
      params.set('from', String(prefs.fromTurn || 1))
      params.set('to', String(prefs.toTurn || 10))
    }
    if (sessionTitle) params.set('title', String(sessionTitle))

    const mimeByFormat = {
      md: 'text/markdown;charset=utf-8',
      html: 'text/html;charset=utf-8',
      json: 'application/json;charset=utf-8',
    }

    try {
      const res = await fetch(hostRouteUrl(`powertoys/export-md?${params.toString()}`))
      if (res.ok) {
        const body = await res.json().catch(() => null)
        const content = typeof body?.content === 'string'
          ? body.content
          : (typeof body?.markdown === 'string' ? body.markdown : null)
        if (body !== null && content !== null) {
          return {
            filename: body.filename || buildClientExportFilename(sessionTitle, Date.now(), exportFormat),
            content,
            markdown: content,
            mimeType: body.mimeType || mimeByFormat[exportFormat],
            exportFormat,
            fallback: false,
            // Long sessions can stop at the loaded window; say so rather than
            // hand over a file that silently lost the rest of the conversation.
            truncated: body.truncated === true,
            truncatedReason: typeof body.truncatedReason === 'string' ? body.truncatedReason : '',
          }
        }
      }
      if (res.status === 404) {
        const fb = renderLoadedNodesFallback(nodes?.values?.(), {
          title: sessionTitle,
          prefs,
          stats,
        })
        return { ...fb, content: fb.markdown, mimeType: 'text/markdown;charset=utf-8', exportFormat: 'md' }
      }
      const err = await res.json().catch(() => null)
      throw new Error(err?.message || `导出请求失败（HTTP ${res.status}）`)
    } catch (error) {
      if (nodes !== undefined && typeof nodes.values === 'function') {
        const fb = renderLoadedNodesFallback(nodes.values(), {
          title: sessionTitle,
          prefs,
          stats,
        })
        return { ...fb, content: fb.markdown, mimeType: 'text/markdown;charset=utf-8', exportFormat: 'md' }
      }
      throw error
    }
  }, [sessionId, sessionTitle, prefs, nodes, stats])

  const runAction = useCallback(async mode => {
    if (busy !== '') return
    setBusy(mode)
    setStatus({ tone: '', text: '' })
    try {
      const payload = await resolveExportPayload()
      const text = payload.content ?? payload.markdown
      const charCount = text.length
      // A host-side gap beats a fallback explanation: the export really is
      // partial, and the reason names where it stopped.
      const gapNote = payload.truncated === true
        ? `；${payload.truncatedReason || '导出内容不完整'}`
        : (payload.fallback ? '；重启 DSH 后可导出完整历史' : '')
      const tone = (payload.truncated === true || payload.fallback) ? 'warn' : 'ok'
      if (mode === 'download') {
        const ok = triggerMarkdownDownload(payload.filename, text, payload.mimeType)
        if (!ok) throw new Error('当前环境不支持浏览器文件下载')
        setStatus({
          tone,
          text: payload.fallback
            ? `已下载已加载内容（${charCount} 字${gapNote}）`
            : `已下载 ${payload.filename}（${charCount} 字${gapNote}）`,
        })
      } else {
        const ok = await copyMarkdownText(text)
        if (!ok) throw new Error('剪贴板写入被拒绝')
        const fmtLabel = payload.exportFormat === 'html' ? 'HTML' : (payload.exportFormat === 'json' ? 'JSON' : 'Markdown')
        setStatus({
          tone,
          text: payload.fallback
            ? `已复制已加载内容（${charCount} 字${gapNote}）`
            : `已复制 ${fmtLabel}（${charCount} 字${gapNote}）`,
        })
      }
    } catch (error) {
      setStatus({ tone: 'warn', text: error?.message || '导出失败' })
    } finally {
      setBusy('')
    }
  }, [busy, resolveExportPayload])

  /**
   * One-click direct write into the user's Obsidian vault
   * (`POST /powertoys/export-obsidian`). Requires `exportPrefs.obsidianDir`.
   */
  const runObsidianAction = useCallback(async () => {
    if (busy !== '') return
    const targetDir = String(prefs.obsidianDir || '').trim()
    if (targetDir === '') {
      setStatus({ tone: 'warn', text: '请先在设置页填写 Obsidian 归档目录' })
      return
    }
    const id = String(sessionId ?? '').trim()
    if (!id) {
      setStatus({ tone: 'warn', text: '当前会话尚未就绪' })
      return
    }
    setBusy('obsidian')
    setStatus({ tone: '', text: '' })
    try {
      const res = await fetch(hostRouteUrl('powertoys/export-obsidian'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: id, targetDir, title: sessionTitle || undefined }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok || !body?.ok) {
        throw new Error(body?.message || body?.error || `直写 Obsidian 失败（HTTP ${res.status}）`)
      }
      setStatus({
        tone: 'ok',
        text: `已写入 Obsidian：${body.filename || body.filePath || '交接笔记.md'}（${body.filePath || targetDir}）`,
      })
    } catch (error) {
      setStatus({ tone: 'warn', text: error?.message || '直写 Obsidian 失败' })
    } finally {
      setBusy('')
    }
  }, [busy, sessionId, sessionTitle, prefs.obsidianDir])

  if (!enabled || hubMode) return null

  const togglePref = key => {
    exportPrefsStore.set({ [key]: !prefs[key] })
    setStatus({ tone: '', text: '' })
  }

  return React.createElement('div', {
    ref: wrapRef,
    className: 'dsh-powertoys-menu-wrap',
    'data-pt-flight-id': 'exportMd',
    style: concealed ? { visibility: 'hidden' } : undefined,
  },
    React.createElement('button', {
      type: 'button',
      className: 'dsh-powertoys-icon',
      'data-powertoys-export-trigger': 'true',
      'data-open': open ? 'true' : 'false',
      'aria-label': '导出会话记录',
      'aria-haspopup': 'dialog',
      'aria-expanded': open ? 'true' : 'false',
      title: '导出会话记录',
      onClick: () => {
        setOpen(prev => {
          const next = !prev
          if (next) setStatus({ tone: '', text: '' })
          return next
        })
      },
    }, React.createElement(DownloadIcon)),
    open
      ? React.createElement('div', {
          className: 'dsh-powertoys-glass-popover dsh-powertoys-glass-menu dsh-powertoys-export-menu',
          role: 'dialog',
          'aria-label': '导出会话记录',
          'data-powertoys-export-menu': 'true',
        },
          React.createElement('div', { className: 'dsh-powertoys-glass-head' },
            React.createElement('span', { className: 'dsh-powertoys-glass-title' }, '导出会话记录'),
            React.createElement('span', { className: 'dsh-powertoys-glass-pill' },
              totalTurns > 0 ? `.${prefs.format || 'md'} · 共 ${totalTurns} 轮` : `.${prefs.format || 'md'}`),
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-glass-close',
              'aria-label': '关闭导出菜单',
              onClick: closeMenu,
            }, '×'),
          ),
          React.createElement('div', { className: 'dsh-powertoys-export-seg', role: 'group', 'aria-label': '导出格式' },
            ...EXPORT_FORMAT_OPTIONS.map(opt => React.createElement('button', {
              key: opt.id,
              type: 'button',
              className: 'dsh-powertoys-export-seg-btn',
              'data-active': (prefs.format || 'md') === opt.id ? 'true' : 'false',
              onClick: () => {
                exportPrefsStore.set({ format: opt.id })
                setStatus({ tone: '', text: '' })
              },
            }, opt.id.toUpperCase())),
          ),
          React.createElement('div', { className: 'dsh-powertoys-export-range' },
            React.createElement('div', { className: 'dsh-powertoys-export-seg', role: 'group', 'aria-label': '轮次范围' },
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-export-seg-btn',
                'data-active': (prefs.rangeMode || 'all') === 'all' ? 'true' : 'false',
                onClick: () => exportPrefsStore.set({ rangeMode: 'all' }),
              }, '全部轮次'),
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-export-seg-btn',
                'data-active': prefs.rangeMode === 'last' ? 'true' : 'false',
                onClick: () => exportPrefsStore.set({ rangeMode: 'last' }),
              }, '最近 N 轮'),
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-export-seg-btn',
                'data-active': prefs.rangeMode === 'custom' ? 'true' : 'false',
                onClick: () => {
                  const patch = { rangeMode: 'custom' }
                  if (totalTurns > 0) {
                    patch.fromTurn = Math.min(prefs.fromTurn ?? 1, totalTurns)
                    patch.toTurn = totalTurns
                  }
                  exportPrefsStore.set(patch)
                },
              }, '指定起止'),
            ),
            prefs.rangeMode === 'last'
              ? React.createElement('div', { className: 'dsh-powertoys-export-range-inputs' },
                  React.createElement('span', null, '最近'),
                  React.createElement('input', {
                    type: 'number',
                    min: 1,
                    max: totalTurns > 0 ? totalTurns : 200,
                    'aria-label': '最近轮次数',
                    value: prefs.lastTurns ?? 5,
                    onChange: event => exportPrefsStore.set({ lastTurns: Number(event.target.value) || 1 }),
                  }),
                  React.createElement('span', null, totalTurns > 0 ? `轮（共 ${totalTurns} 轮）` : '轮'),
                )
              : null,
            prefs.rangeMode === 'custom'
              ? React.createElement('div', { className: 'dsh-powertoys-export-range-inputs' },
                  React.createElement('span', null, '第'),
                  React.createElement('input', {
                    type: 'number',
                    min: 1,
                    max: totalTurns > 0 ? totalTurns : 999,
                    'aria-label': '起始轮次',
                    value: prefs.fromTurn ?? 1,
                    onChange: event => exportPrefsStore.set({ fromTurn: Number(event.target.value) || 1 }),
                  }),
                  React.createElement('span', null, '～'),
                  React.createElement('input', {
                    type: 'number',
                    min: 1,
                    max: totalTurns > 0 ? totalTurns : 999,
                    'aria-label': '结束轮次',
                    value: prefs.toTurn ?? (totalTurns > 0 ? totalTurns : 10),
                    onChange: event => exportPrefsStore.set({ toTurn: Number(event.target.value) || 1 }),
                  }),
                  React.createElement('span', null, totalTurns > 0 ? `轮 / 共 ${totalTurns} 轮` : '轮'),
                )
              : null,
          ),
          React.createElement('label', { className: 'dsh-powertoys-glass-row dsh-powertoys-export-opt' },
            React.createElement('span', { className: 'dsh-powertoys-glass-label' }, '包含思考过程'),
            React.createElement('span', { className: 'dsh-powertoys-switch' },
              React.createElement('input', {
                type: 'checkbox',
                checked: prefs.includeThinking,
                'aria-label': '包含思考过程',
                onChange: () => togglePref('includeThinking'),
              }),
              React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
            ),
          ),
          React.createElement('label', { className: 'dsh-powertoys-glass-row dsh-powertoys-export-opt' },
            React.createElement('span', { className: 'dsh-powertoys-glass-label' }, '折叠附带工具调用'),
            React.createElement('span', { className: 'dsh-powertoys-switch' },
              React.createElement('input', {
                type: 'checkbox',
                checked: prefs.includeTools,
                'aria-label': '折叠附带工具调用',
                onChange: () => togglePref('includeTools'),
              }),
              React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
            ),
          ),
          React.createElement('label', { className: 'dsh-powertoys-glass-row dsh-powertoys-export-opt' },
            React.createElement('span', { className: 'dsh-powertoys-glass-label' }, '附带 AI 耗时摘要'),
            React.createElement('span', { className: 'dsh-powertoys-switch' },
              React.createElement('input', {
                type: 'checkbox',
                checked: prefs.includeStats,
                'aria-label': '附带 AI 耗时摘要',
                onChange: () => togglePref('includeStats'),
              }),
              React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
            ),
          ),
          React.createElement('div', { className: 'dsh-powertoys-export-actions' },
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-alarm-btn',
              'data-powertoys-export-action': 'download',
              disabled: busy !== '',
              onClick: () => runAction('download'),
            }, busy === 'download' ? '导出中…' : `下载 .${prefs.format || 'md'}`),
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-alarm-btn',
              'data-secondary': 'true',
              'data-powertoys-export-action': 'copy',
              disabled: busy !== '',
              onClick: () => runAction('copy'),
            }, busy === 'copy' ? '复制中…' : '复制内容'),
          ),
          React.createElement('div', { className: 'dsh-powertoys-export-actions', style: { marginTop: '6px' } },
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-alarm-btn',
              'data-secondary': 'true',
              'data-powertoys-export-action': 'obsidian',
              disabled: busy !== '',
              style: { width: '100%' },
              onClick: () => { void runObsidianAction() },
            }, busy === 'obsidian' ? '写入 Obsidian 中…' : '直写 Obsidian 交接笔记'),
          ),
          prefs.richCopyEnabled !== false
            ? React.createElement('div', { className: 'dsh-powertoys-export-actions', style: { marginTop: '6px' } },
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-alarm-btn',
                  'data-secondary': 'true',
                  'data-powertoys-export-action': 'copy-rich',
                  disabled: busy !== '',
                  style: { width: '100%' },
                  onClick: async () => {
                    setBusy('rich')
                    try {
                      const res = await copyActiveConversationRichText()
                      setStatus({ tone: res.ok ? 'ok' : 'warn', text: res.message })
                    } finally {
                      setBusy('')
                    }
                  },
                }, busy === 'rich' ? '复制富文本中…' : '复制为富文本'),
              )
            : null,
          status.text !== ''
            ? React.createElement('div', {
                className: 'dsh-powertoys-menu-status',
                'data-tone': status.tone,
              }, status.text)
            : null,
        )
      : null,
  )
}
