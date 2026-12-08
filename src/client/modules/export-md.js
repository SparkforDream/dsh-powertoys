// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Module ⑦: One-click Clean Markdown Exporter (`exportMd`).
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
import { exportPrefsStore, useExportPrefs, useFeatureEnabled, useHubMode } from '../stores/config.js'
import { useSlotConcealed } from '../stores/hub-bridge.js'

/* ---------------- ⑦ export markdown ---------------- */

function formatClientStamp(ms) {
  const d = new Date(ms)
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
}

export function buildClientExportFilename(title, now = Date.now()) {
  const cleaned = String(title || 'dsh-session')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48)
    .trim()
  return `${cleaned || 'dsh-session'}-${formatClientStamp(now)}.md`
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
      const badge = node.isError === true ? '❌ 失败' : '✅ 成功'
      const text = extractClientContentText(node.content ?? node.output ?? '')
      const body = text ? `\`\`\`text\n${text.slice(0, 4000)}\n\`\`\`` : '*（无输出）*'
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

export function triggerMarkdownDownload(filename, markdown) {
  if (typeof Blob !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return false
  }
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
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
    ? useChat(s => s?.legacy?.nodes)
    : undefined
  const stats = typeof useProjection === 'function'
    ? useProjection('powertoysStats')
    : undefined

  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState('')
  const [status, setStatus] = useState({ tone: '', text: '' })
  const wrapRef = useRef(null)

  const closeMenu = useCallback(() => {
    setOpen(false)
  }, [])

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
    const params = new URLSearchParams({
      sessionId: id,
      includeThinking: prefs.includeThinking ? '1' : '0',
      includeTools: prefs.includeTools ? '1' : '0',
      includeStats: prefs.includeStats ? '1' : '0',
      format: 'json',
    })
    if (sessionTitle) params.set('title', String(sessionTitle))

    try {
      const res = await fetch(hostRouteUrl(`powertoys/export-md?${params.toString()}`))
      if (res.ok) {
        const body = await res.json().catch(() => null)
        if (body !== null && typeof body.markdown === 'string') {
          return {
            filename: body.filename || buildClientExportFilename(sessionTitle),
            markdown: body.markdown,
            fallback: false,
          }
        }
      }
      if (res.status === 404) {
        return renderLoadedNodesFallback(nodes?.values?.(), {
          title: sessionTitle,
          prefs,
          stats,
        })
      }
      const err = await res.json().catch(() => null)
      throw new Error(err?.message || `导出请求失败（HTTP ${res.status}）`)
    } catch (error) {
      if (nodes !== undefined && typeof nodes.values === 'function') {
        return renderLoadedNodesFallback(nodes.values(), {
          title: sessionTitle,
          prefs,
          stats,
        })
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
      const charCount = payload.markdown.length
      if (mode === 'download') {
        const ok = triggerMarkdownDownload(payload.filename, payload.markdown)
        if (!ok) throw new Error('当前环境不支持浏览器文件下载')
        setStatus({
          tone: payload.fallback ? 'warn' : 'ok',
          text: payload.fallback
            ? `已下载已加载内容（${charCount} 字；重启 DSH 后可导出完整历史）`
            : `已下载 ${payload.filename}（${charCount} 字）`,
        })
      } else {
        const ok = await copyMarkdownText(payload.markdown)
        if (!ok) throw new Error('剪贴板写入被拒绝')
        setStatus({
          tone: payload.fallback ? 'warn' : 'ok',
          text: payload.fallback
            ? `已复制已加载内容（${charCount} 字；重启 DSH 后可导出完整历史）`
            : `已复制 Markdown（${charCount} 字）`,
        })
      }
    } catch (error) {
      setStatus({ tone: 'warn', text: error?.message || '导出失败' })
    } finally {
      setBusy('')
    }
  }, [busy, resolveExportPayload])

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
      'aria-label': '导出当前会话为 Markdown',
      'aria-haspopup': 'dialog',
      'aria-expanded': open ? 'true' : 'false',
      title: '导出纯净 Markdown（.md）',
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
          'aria-label': '导出纯净 Markdown',
          'data-powertoys-export-menu': 'true',
        },
          React.createElement('div', { className: 'dsh-powertoys-glass-head' },
            React.createElement('span', { className: 'dsh-powertoys-glass-title' }, '导出 Markdown'),
            React.createElement('span', { className: 'dsh-powertoys-glass-pill' }, '.md'),
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-glass-close',
              'aria-label': '关闭导出菜单',
              onClick: closeMenu,
            }, '×'),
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
            }, busy === 'download' ? '导出中…' : '下载 .md'),
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-alarm-btn',
              'data-secondary': 'true',
              'data-powertoys-export-action': 'copy',
              disabled: busy !== '',
              onClick: () => runAction('copy'),
            }, busy === 'copy' ? '复制中…' : '复制内容'),
          ),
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
