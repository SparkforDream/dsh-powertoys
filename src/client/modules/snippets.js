// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Module ⑨: Local Prompt Snippets Library (`snippets`).
 *
 * Provides one-click prompt template insertion into DSH's chat composer
 * (supporting both React-controlled `<textarea>` and `contenteditable` inputs
 * plus `{{cursor}}` caret placement, falling back gracefully to clipboard copy).
 *
 * In expanded layout, renders a sleek composer button beside TurnEnd controls;
 * in Hub Mode (`hubMode === true`), packs seamlessly into the Command Hub.
 */
import { React, useCallback, useEffect, useMemo, useRef, useState } from '../react.js'
import { SnippetIcon } from '../icons.js'
import { snippetsStore, useFeatureEnabled, useHubMode, useLayoutPrefs, useSnippets } from '../stores/config.js'
import { useHubBridge, useSlotConcealed } from '../stores/hub-bridge.js'
import { locateComposerInput, useComposerAssist } from './composer-assist.js'

const CURSOR_TOKEN = '{{cursor}}'

/**
 * Strip `{{cursor}}` from template text and return clean string + caret offset.
 */
export function resolveSnippetText(rawText) {
  const str = String(rawText ?? '')
  const markerIdx = str.indexOf(CURSOR_TOKEN)
  if (markerIdx === -1) {
    return { text: str, cursorOffset: str.length }
  }
  const clean = str.slice(0, markerIdx) + str.slice(markerIdx + CURSOR_TOKEN.length)
  return { text: clean, cursorOffset: markerIdx }
}

export function findComposerInput(doc) {
  return locateComposerInput(doc)
}

/**
 * Insert snippet text into the DSH composer (updating React's value tracker),
 * or fall back to clipboard copy if no active composer exists on the current screen.
 */
export async function insertTextIntoComposer(rawText, doc = typeof document !== 'undefined' ? document : null) {
  const { text, cursorOffset } = resolveSnippetText(rawText)
  if (!text) return { ok: false, mode: 'empty', message: '提示词内容为空' }

  const target = findComposerInput(doc)
  if (target !== null) {
    try {
      if (typeof target.focus === 'function') target.focus()
      if (String(target.tagName || '').toUpperCase() === 'TEXTAREA') {
        const current = String(target.value ?? '')
        const start = typeof target.selectionStart === 'number' ? target.selectionStart : current.length
        const end = typeof target.selectionEnd === 'number' ? target.selectionEnd : current.length
        const nextVal = current.slice(0, start) + text + current.slice(end)
        const nativeSetter = typeof HTMLTextAreaElement !== 'undefined'
          ? Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
          : null
        if (typeof nativeSetter === 'function') nativeSetter.call(target, nextVal)
        else target.value = nextVal

        const nextCaret = start + cursorOffset
        if (typeof target.setSelectionRange === 'function') {
          target.setSelectionRange(nextCaret, nextCaret)
        }
        if (typeof Event === 'function' && typeof target.dispatchEvent === 'function') {
          target.dispatchEvent(new Event('input', { bubbles: true }))
        }
        return { ok: true, mode: 'textarea', message: '已插入输入框' }
      }

      // contenteditable editor (including DSH 0.3.0+ Lexical `[data-composer-input]`)
      if (doc && typeof doc.execCommand === 'function') {
        try {
          const sel = typeof window !== 'undefined' && typeof window.getSelection === 'function'
            ? window.getSelection()
            : null
          const insideTarget = sel && sel.rangeCount > 0
            && typeof target.contains === 'function'
            && target.contains(sel.anchorNode)
          if (sel && !insideTarget && typeof doc.createRange === 'function') {
            const range = doc.createRange()
            range.selectNodeContents(target)
            range.collapse(false)
            sel.removeAllRanges()
            sel.addRange(range)
          }
        } catch {
          // Best-effort caret placement for Lexical before execCommand
        }
        const inserted = doc.execCommand('insertText', false, text)
        if (inserted) return { ok: true, mode: 'contenteditable', message: '已插入输入框' }
      }
      target.textContent = `${target.textContent || ''}${text}`
      if (typeof Event === 'function' && typeof target.dispatchEvent === 'function') {
        target.dispatchEvent(new Event('input', { bubbles: true }))
      }
      return { ok: true, mode: 'contenteditable', message: '已插入输入框' }
    } catch {
      // Fall through to clipboard fallback
    }
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text)
      return { ok: true, mode: 'clipboard', message: '已复制到剪贴板（当前页面无输入框）' }
    }
  } catch {
    // ignore
  }
  return { ok: false, mode: 'none', message: '未找到输入框，请先进入会话页' }
}

/**
 * Compact composer button mounted in `conversation.input.right` (Expanded Mode).
 * Automatically hides when Hub Mode packs all controls into the paper box.
 */
export function SnippetsComposerButton() {
  const enabled = useFeatureEnabled('snippets')
  const hubMode = useHubMode()
  const layoutPrefs = useLayoutPrefs()
  const bridge = useHubBridge()
  const concealed = useSlotConcealed('snippets')
  const snippets = useSnippets()
  const assist = useComposerAssist({
    sessionId: bridge.sessionId,
    draftVaultEnabled: layoutPrefs.draftVaultEnabled !== false,
    tokenEstimateEnabled: layoutPrefs.tokenEstimateEnabled !== false,
  })
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('全部')
  const [adding, setAdding] = useState(false)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftGroup, setDraftGroup] = useState('常用')
  const [draftContent, setDraftContent] = useState('')
  const [status, setStatus] = useState('')
  const wrapRef = useRef(null)

  useEffect(() => {
    if (!enabled || hubMode) setOpen(false)
  }, [enabled, hubMode])

  useEffect(() => {
    if (!open) return undefined
    const onPointerDown = event => {
      if (wrapRef.current !== null && !wrapRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    const onKeyDown = event => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const groups = useMemo(() => {
    const set = new Set(['全部'])
    for (const s of snippets) set.add(s.group || '常用')
    return Array.from(set)
  }, [snippets])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return snippets.filter(item => {
      if (group !== '全部' && item.group !== group) return false
      if (!q) return true
      return item.title.toLowerCase().includes(q)
        || item.group.toLowerCase().includes(q)
        || item.content.toLowerCase().includes(q)
    })
  }, [snippets, group, query])

  const onInsert = useCallback(async item => {
    const res = await insertTextIntoComposer(item.content)
    setStatus(res.message)
    if (res.ok && res.mode !== 'clipboard') {
      setOpen(false)
    }
  }, [])

  const onCreate = useCallback(() => {
    const created = snippetsStore.add({
      title: draftTitle,
      group: draftGroup || '常用',
      content: draftContent,
    })
    if (created === null) {
      setStatus('请填写标题和提示词正文')
      return
    }
    setDraftTitle('')
    setDraftContent('')
    setAdding(false)
    setStatus(`已新增「${created.title}」`)
  }, [draftTitle, draftGroup, draftContent])

  const showSnippetBtn = enabled && !hubMode
  const showAssistPill = Boolean(assist.pillText || assist.restoredNotice)
  if (!showSnippetBtn && !showAssistPill) return null

  const assistPill = showAssistPill
    ? React.createElement('span', {
        className: 'dsh-powertoys-token-pill',
        'data-powertoys-ui': 'token-pill',
        'data-warn': assist.metrics.warnLarge ? 'true' : 'false',
        title: assist.metrics.warnLarge
          ? '输入体积较大（估算超过 20k Token），建议裁剪日志以防上下文退化'
          : (assist.metrics.highEntropy ? '含长高熵串，实际 Token 可能高于估算值' : '估算 Token 与字数（中英代码混合启发式，零依赖）'),
        style: {
          fontSize: '11px',
          lineHeight: 1.3,
          padding: '2px 7px',
          borderRadius: '999px',
          whiteSpace: 'nowrap',
          userSelect: 'none',
          border: assist.metrics.warnLarge
            ? '1px solid rgba(245, 158, 11, 0.55)'
            : '1px solid var(--dsw-alias-border-primary, rgba(128,128,128,.22))',
          background: assist.metrics.warnLarge
            ? 'rgba(245, 158, 11, 0.14)'
            : 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.1))',
          color: assist.metrics.warnLarge
            ? '#f59e0b'
            : 'var(--dsw-alias-label-secondary, inherit)',
        },
      }, assist.restoredNotice ? `${assist.restoredNotice}${assist.pillText ? ` · ${assist.pillText}` : ''}` : assist.pillText)
    : null

  if (!showSnippetBtn) {
    return React.createElement('div', {
      className: 'dsh-powertoys-composer-bar',
      'data-powertoys-ui': 'composer-assist',
    }, assistPill)
  }

  return React.createElement('div', {
    ref: wrapRef,
    className: 'dsh-powertoys-composer-bar',
    'data-powertoys-snippets': 'true',
    'data-pt-flight-id': 'snippets',
    style: concealed ? { visibility: 'hidden' } : undefined,
  },
    assistPill,
    React.createElement('button', {
      type: 'button',
      className: 'dsh-powertoys-composer-btn',
      'data-powertoys-snippets-trigger': 'true',
      'data-armed': open ? 'true' : 'false',
      'aria-label': '快捷提示词库',
      'aria-haspopup': 'dialog',
      'aria-expanded': open ? 'true' : 'false',
      title: '快捷提示词库（一键插入常用指令）',
      onClick: () => {
        setOpen(prev => !prev)
        setStatus('')
      },
    }, React.createElement(SnippetIcon)),

    open
      ? React.createElement('div', {
          className: 'dsh-powertoys-glass-popover dsh-powertoys-snippets-popover',
          role: 'dialog',
          'aria-label': '快捷提示词库',
        },
          React.createElement('div', { className: 'dsh-powertoys-glass-head' },
            React.createElement('span', { className: 'dsh-powertoys-glass-title' }, '快捷提示词'),
            React.createElement('span', { className: 'dsh-powertoys-glass-pill' }, `${snippets.length} 条`),
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-glass-mini-btn',
              onClick: () => {
                setAdding(prev => !prev)
                setStatus('')
              },
            }, adding ? '返回列表' : '+ 新增'),
          ),
          adding
            ? React.createElement('div', { className: 'dsh-powertoys-snippet-form' },
                React.createElement('div', { className: 'dsh-powertoys-snippet-form-row' },
                  React.createElement('input', {
                    type: 'text',
                    placeholder: '标题（如：边界单测）',
                    value: draftTitle,
                    onChange: event => setDraftTitle(event.target.value),
                  }),
                  React.createElement('input', {
                    type: 'text',
                    placeholder: '分组',
                    className: 'is-group',
                    value: draftGroup,
                    onChange: event => setDraftGroup(event.target.value),
                  }),
                ),
                React.createElement('textarea', {
                  rows: 4,
                  placeholder: '输入提示词正文，可用 {{cursor}} 指定插入后光标落点…',
                  value: draftContent,
                  onChange: event => setDraftContent(event.target.value),
                }),
                React.createElement('div', { className: 'dsh-powertoys-snippet-form-actions' },
                  React.createElement('button', {
                    type: 'button',
                    className: 'dsh-powertoys-glass-action is-primary',
                    onClick: onCreate,
                  }, '保存片段'),
                ),
              )
            : React.createElement(React.Fragment, null,
                React.createElement('input', {
                  type: 'text',
                  className: 'dsh-powertoys-snippet-search',
                  placeholder: '搜索提示词标题或内容…',
                  value: query,
                  onChange: event => setQuery(event.target.value),
                }),
                React.createElement('div', { className: 'dsh-powertoys-outline-filters' },
                  ...groups.map(g => React.createElement('button', {
                    key: g,
                    type: 'button',
                    className: 'dsh-powertoys-outline-filter',
                    'data-active': group === g ? 'true' : 'false',
                    onClick: () => setGroup(g),
                  }, g)),
                ),
                filtered.length === 0
                  ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' }, '没有匹配的提示词片段')
                  : React.createElement('div', { className: 'dsh-powertoys-snippet-list' },
                      ...filtered.map(item => React.createElement('div', {
                        key: item.id,
                        className: 'dsh-powertoys-snippet-row',
                      },
                        React.createElement('button', {
                          type: 'button',
                          className: 'dsh-powertoys-snippet-pick',
                          onClick: () => { void onInsert(item) },
                        },
                          React.createElement('div', { className: 'dsh-powertoys-snippet-head' },
                            React.createElement('b', null, item.title),
                            React.createElement('span', { className: 'dsh-powertoys-snippet-group' }, item.group),
                          ),
                          React.createElement('small', null, item.content.replace(CURSOR_TOKEN, '').slice(0, 72)),
                        ),
                      )),
                    ),
              ),
          status
            ? React.createElement('div', { className: 'dsh-powertoys-glass-status' }, status)
            : null,
        )
      : null,
  )
}
