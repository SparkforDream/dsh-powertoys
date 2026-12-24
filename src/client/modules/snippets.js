// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Module ⑨: Local Prompt Snippets Library (`snippets`).
 *
 * Provides one-click prompt template insertion into DSH's chat composer
 * (supporting both React-controlled `<textarea>` and `contenteditable` inputs
 * plus `{{cursor}}` caret placement and dynamic context variables, falling
 * back gracefully to clipboard copy).
 *
 * In expanded layout, renders a sleek composer button beside TurnEnd controls;
 * in Hub Mode (`hubMode === true`), packs seamlessly into the Command Hub.
 */
import { React, useCallback, useEffect, useMemo, useRef, useState } from '../react.js'
import { SnippetIcon } from '../icons.js'
import {
  snippetGroupOrderStore,
  snippetsStore,
  sortSnippetGroups,
  useFeatureEnabled,
  useHubMode,
  useLayoutPrefs,
  useSnippetGroupOrder,
  useSnippets,
} from '../stores/config.js'
import { hubBridgeStore, useHubBridge, useSlotConcealed } from '../stores/hub-bridge.js'
import { locateComposerInput, useComposerAssist } from './composer-assist.js'

const CURSOR_TOKEN = '{{cursor}}'
const SNIPPET_BUILTIN_VAR_NAMES = ['clipboard', 'selected', 'cwd', 'sessionTitle', 'date', 'cursor']
const SNIPPET_BUILTIN_VAR_SET = new Set(SNIPPET_BUILTIN_VAR_NAMES)
const SNIPPET_CUSTOM_VAR_RE = /^[\u4e00-\u9fffa-zA-Z0-9_-]+$/
const SNIPPET_VAR_TOKEN_RE = /\{\{\s*([^{}]+?)\s*\}\}/g

/**
 * Extract `{{...}}` placeholders from a snippet template, separating built-in
 * context variables from de-duplicated custom variables (CJK / ASCII / digits /
 * underscore / hyphen).
 */
export function extractSnippetVariables(template) {
  const str = String(template ?? '')
  const builtins = []
  const customVars = []
  const seenBuiltin = new Set()
  const seenCustom = new Set()
  const re = new RegExp(SNIPPET_VAR_TOKEN_RE.source, 'g')
  let match
  while ((match = re.exec(str)) !== null) {
    const rawName = match[1].trim()
    if (!rawName) continue
    if (SNIPPET_BUILTIN_VAR_SET.has(rawName)) {
      if (!seenBuiltin.has(rawName)) {
        seenBuiltin.add(rawName)
        builtins.push(rawName)
      }
      continue
    }
    if (!SNIPPET_CUSTOM_VAR_RE.test(rawName)) continue
    if (seenCustom.has(rawName)) continue
    seenCustom.add(rawName)
    customVars.push(rawName)
  }
  return {
    builtins,
    customVars,
    hasCursor: seenBuiltin.has('cursor'),
  }
}

/** Local `YYYY-MM-DD` date string used by the built-in `{{date}}` variable. */
export function snippetFormatLocalDate(input = new Date()) {
  const date = input instanceof Date ? input : new Date(input)
  if (Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Resolve built-in and custom variables in one pass, returning final text and
 * the caret position of the (first) `{{cursor}}` placeholder (or null).
 */
export function resolveSnippetTemplate(template, builtins = {}, customValues = {}) {
  const str = String(template ?? '')
  let out = ''
  let lastIndex = 0
  let cursorIndex = null
  const re = new RegExp(SNIPPET_VAR_TOKEN_RE.source, 'g')
  let match
  while ((match = re.exec(str)) !== null) {
    out += str.slice(lastIndex, match.index)
    const name = match[1].trim()
    if (name === 'cursor') {
      if (cursorIndex === null) cursorIndex = out.length
    } else if (SNIPPET_BUILTIN_VAR_SET.has(name)) {
      const value = builtins?.[name]
      out += value === undefined || value === null ? '' : String(value)
    } else if (SNIPPET_CUSTOM_VAR_RE.test(name)) {
      const value = customValues?.[name]
      out += value === undefined || value === null ? '' : String(value)
    } else {
      out += match[0]
    }
    lastIndex = match.index + match[0].length
  }
  out += str.slice(lastIndex)
  return { text: out, cursorIndex }
}

/**
 * Collect built-in context values for a snippet template. Clipboard access is
 * best-effort and degrades to an empty string when unavailable/denied.
 */
export async function collectSnippetBuiltinValues(template) {
  const used = new Set(extractSnippetVariables(template).builtins)
  let selected = ''
  try {
    if (typeof window !== 'undefined' && typeof window.getSelection === 'function') {
      selected = String(window.getSelection()?.toString() ?? '')
    }
  } catch {
    selected = ''
  }
  let clipboard = ''
  if (used.has('clipboard')) {
    try {
      if (
        typeof navigator !== 'undefined'
        && navigator.clipboard
        && typeof navigator.clipboard.readText === 'function'
      ) {
        clipboard = String((await navigator.clipboard.readText()) ?? '')
      }
    } catch {
      clipboard = ''
    }
  }
  let bridge = {}
  try {
    bridge = hubBridgeStore.getSnapshot()?.value ?? {}
  } catch {
    bridge = {}
  }
  return {
    clipboard,
    selected,
    cwd: typeof bridge.cwd === 'string' ? bridge.cwd : '',
    sessionTitle: typeof bridge.sessionTitle === 'string' ? bridge.sessionTitle : '',
    date: snippetFormatLocalDate(new Date()),
    cursor: '',
  }
}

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
 *
 * Second argument accepts either a document (legacy signature) or an options
 * object `{ doc, cursorOffset, raw }`.
 */
export async function insertTextIntoComposer(rawText, optsOrDoc = undefined) {
  let doc = typeof document !== 'undefined' ? document : null
  let opts = {}
  if (optsOrDoc && typeof optsOrDoc === 'object') {
    if (typeof optsOrDoc.querySelectorAll === 'function') {
      doc = optsOrDoc
    } else {
      opts = optsOrDoc
      if (opts.doc && typeof opts.doc.querySelectorAll === 'function') doc = opts.doc
    }
  }

  let text
  let cursorOffset
  if (opts.raw === true) {
    text = String(rawText ?? '')
    cursorOffset = Number.isFinite(opts.cursorOffset)
      ? Math.max(0, Math.min(text.length, Math.trunc(opts.cursorOffset)))
      : text.length
  } else {
    const resolved = resolveSnippetText(rawText)
    text = resolved.text
    cursorOffset = Number.isFinite(opts.cursorOffset)
      ? Math.max(0, Math.min(text.length, Math.trunc(opts.cursorOffset)))
      : resolved.cursorOffset
  }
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
 * Resolve dynamic context variables and insert a snippet template.
 * When custom variables exist and `opts.customValues` is omitted, returns
 * `{ ok: false, mode: 'needs-input', customVars }` so UI can prompt in place.
 */
export async function insertSnippetTemplate(template, opts = {}) {
  const { customVars } = extractSnippetVariables(template)
  if (customVars.length > 0 && (opts.customValues === undefined || opts.customValues === null)) {
    return {
      ok: false,
      mode: 'needs-input',
      customVars,
      message: `该提示词包含 ${customVars.length} 个自定义变量，请填写后插入`,
    }
  }
  const builtins = await collectSnippetBuiltinValues(template)
  const customValues = opts.customValues && typeof opts.customValues === 'object' ? opts.customValues : {}
  const { text, cursorIndex } = resolveSnippetTemplate(template, builtins, customValues)
  const cursorOffset = cursorIndex !== null ? cursorIndex : text.length
  const res = await insertTextIntoComposer(text, {
    doc: opts.doc,
    raw: true,
    cursorOffset,
  })
  return { ...res, resolvedText: text, cursorIndex, customVars }
}

function readSnippetDragPayload(event) {
  try {
    const raw = event?.dataTransfer?.getData?.('text/plain')
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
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
  const groupOrder = useSnippetGroupOrder()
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
  const [fillState, setFillState] = useState(null)
  const [dragGroupName, setDragGroupName] = useState('')
  const [dragSnippetId, setDragSnippetId] = useState('')
  const wrapRef = useRef(null)

  useEffect(() => {
    if (!enabled || hubMode) setOpen(false)
  }, [enabled, hubMode])

  useEffect(() => {
    if (!open) return undefined
    const onPointerDown = event => {
      if (wrapRef.current !== null && !wrapRef.current.contains(event.target)) {
        setOpen(false)
        setFillState(null)
      }
    }
    const onKeyDown = event => {
      if (event.key !== 'Escape') return
      if (fillState !== null) {
        setFillState(null)
        setStatus('')
        return
      }
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, fillState])

  const groups = useMemo(() => sortSnippetGroups(snippets, groupOrder), [snippets, groupOrder])

  const groupScoped = useMemo(() => {
    if (group === '全部') return snippets
    return snippets.filter(item => (item.group || '常用') === group)
  }, [snippets, group])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return groupScoped.filter(item => {
      if (!q) return true
      return item.title.toLowerCase().includes(q)
        || item.group.toLowerCase().includes(q)
        || item.content.toLowerCase().includes(q)
    })
  }, [groupScoped, query])

  const moveGroupTab = useCallback((groupName, delta) => {
    snippetGroupOrderStore.move(groupName, delta, groups)
  }, [groups])

  const reorderGroupsByDrag = useCallback((source, target) => {
    if (!source || !target || source === target || source === '全部' || target === '全部') return
    const ordered = groups.filter(name => name !== '全部')
    const from = ordered.indexOf(source)
    const to = ordered.indexOf(target)
    if (from === -1 || to === -1) return
    const next = ordered.slice()
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    snippetGroupOrderStore.setOrder(next)
  }, [groups])

  const moveSnippetItem = useCallback((item, delta) => {
    snippetsStore.move(item.id, delta, group !== '全部' ? { group } : undefined)
  }, [group])

  const reorderSnippetsByDrag = useCallback((sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId) return
    const scoped = group === '全部' ? snippets : snippets.filter(item => (item.group || '常用') === group)
    const ids = scoped.map(item => item.id)
    const from = ids.indexOf(sourceId)
    const to = ids.indexOf(targetId)
    if (from === -1 || to === -1) return
    const [moved] = ids.splice(from, 1)
    ids.splice(to, 0, moved)
    if (group === '全部') {
      snippetsStore.reorder(ids)
      return
    }
    const result = snippets.map(item => item.id)
    const positions = []
    snippets.forEach((item, index) => {
      if ((item.group || '常用') === group) positions.push(index)
    })
    positions.forEach((position, index) => {
      if (ids[index] !== undefined) result[position] = ids[index]
    })
    snippetsStore.reorder(result)
  }, [snippets, group])

  const submitInsert = useCallback(async (item, customValues) => {
    const res = await insertSnippetTemplate(item.content, customValues === undefined ? {} : { customValues })
    setStatus(res.message)
    if (res.ok && res.mode !== 'clipboard') {
      setOpen(false)
      setFillState(null)
    }
  }, [])

  const onPickSnippet = useCallback(item => {
    const vars = extractSnippetVariables(item.content).customVars
    if (vars.length > 0) {
      const values = {}
      for (const name of vars) values[name] = ''
      setFillState({ item, vars, values })
      setStatus('')
      return
    }
    void submitInsert(item)
  }, [submitInsert])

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
  const showAssistPill = Boolean(assist.restoredNotice || (assist.pillText && assist.metrics.chars > 0))
  if (!showSnippetBtn && !showAssistPill) return null

  const pillStyle = {
    fontSize: '11px',
    lineHeight: 1.3,
    padding: '2px 7px',
    borderRadius: '999px',
    whiteSpace: 'nowrap',
    userSelect: 'none',
    flex: '0 0 auto',
    border: assist.metrics.warnLarge
      ? '1px solid rgba(245, 158, 11, 0.55)'
      : '1px solid var(--dsw-alias-border-primary, rgba(128,128,128,.22))',
    background: assist.metrics.warnLarge
      ? 'rgba(245, 158, 11, 0.14)'
      : 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.1))',
    color: assist.metrics.warnLarge
      ? '#f59e0b'
      : 'var(--dsw-alias-label-secondary, inherit)',
  }

  const assistPill = showAssistPill
    ? React.createElement(React.Fragment, null,
        showSnippetBtn
          ? React.createElement('span', {
              className: 'dsh-powertoys-composer-divider',
              'data-powertoys-ui': 'composer-divider',
              'aria-hidden': 'true',
            })
          : null,
        React.createElement('span', {
          className: 'dsh-powertoys-token-pill',
          'data-powertoys-ui': 'token-pill',
          'data-warn': assist.metrics.warnLarge ? 'true' : 'false',
          title: assist.metrics.warnLarge
            ? '输入体积较大（估算超过 20k Token），建议裁剪日志以防上下文退化'
            : (assist.metrics.highEntropy ? '含长高熵串，实际 Token 可能高于估算值' : '估算 Token 与字数（中英代码混合启发式，零依赖）'),
          style: pillStyle,
        }, assist.restoredNotice ? `${assist.restoredNotice}${assist.pillText ? ` · ${assist.pillText}` : ''}` : assist.pillText),
      )
    : null

  if (!showSnippetBtn) {
    return React.createElement('div', {
      className: 'dsh-powertoys-composer-bar',
      'data-powertoys-ui': 'composer-assist',
    }, assistPill)
  }

  const renderGroupTabs = () => React.createElement('div', {
    className: 'dsh-powertoys-outline-filters dsh-powertoys-snippet-groups',
    'data-snippet-groups': 'true',
  }, ...groups.map((name, groupIdx) => {
    const realIdx = groupIdx - 1
    const canLeft = realIdx > 0
    const canRight = realIdx >= 0 && realIdx < groups.length - 2
    return React.createElement('div', {
      key: name,
      className: 'dsh-powertoys-snippet-group-tab',
      'data-snippet-group-tab': name,
      draggable: name !== '全部',
      'data-dragging': dragGroupName === name ? 'true' : 'false',
      onDragStart: event => {
        if (name === '全部') return
        setDragGroupName(name)
        try {
          event?.dataTransfer?.setData?.('text/plain', JSON.stringify({ type: 'group', name }))
          if (event?.dataTransfer) event.dataTransfer.effectAllowed = 'move'
        } catch { /* ignore */ }
      },
      onDragEnd: () => setDragGroupName(''),
      onDragOver: event => {
        if (name === '全部') return
        event?.preventDefault?.()
      },
      onDrop: event => {
        if (name === '全部') return
        event?.preventDefault?.()
        const payload = readSnippetDragPayload(event)
        const source = payload?.type === 'group' && typeof payload.name === 'string'
          ? payload.name
          : dragGroupName
        reorderGroupsByDrag(source, name)
        setDragGroupName('')
      },
    },
      React.createElement('button', {
        type: 'button',
        className: 'dsh-powertoys-outline-filter',
        'data-active': group === name ? 'true' : 'false',
        onClick: () => setGroup(name),
      }, name),
      name !== '全部'
        ? React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-mini-move',
            'data-snippet-group-move': 'left',
            'data-group': name,
            'aria-label': `左移分组 ${name}`,
            title: '左移分组',
            disabled: !canLeft,
            onClick: event => {
              event?.stopPropagation?.()
              moveGroupTab(name, -1)
            },
          }, '‹')
        : null,
      name !== '全部'
        ? React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-mini-move',
            'data-snippet-group-move': 'right',
            'data-group': name,
            'aria-label': `右移分组 ${name}`,
            title: '右移分组',
            disabled: !canRight,
            onClick: event => {
              event?.stopPropagation?.()
              moveGroupTab(name, 1)
            },
          }, '›')
        : null,
    )
  }))

  const renderFillView = () => React.createElement('div', {
    className: 'dsh-powertoys-snippet-fill',
    'data-snippet-fill-view': 'true',
  },
    React.createElement('div', { className: 'dsh-powertoys-snippet-fill-title' }, `填写变量 · ${fillState.item.title}`),
    ...fillState.vars.map(varName => React.createElement('label', {
      key: varName,
      className: 'dsh-powertoys-snippet-fill-row',
    },
      React.createElement('span', null, `{{${varName}}}`),
      React.createElement('input', {
        type: 'text',
        autoFocus: fillState.vars[0] === varName,
        'data-snippet-var-input': varName,
        placeholder: `请输入 ${varName}`,
        value: fillState.values[varName] ?? '',
        onChange: event => {
          const nextVal = event.target.value
          setFillState(prev => {
            if (prev === null) return prev
            return { ...prev, values: { ...prev.values, [varName]: nextVal } }
          })
        },
        onKeyDown: event => {
          if (event.key === 'Enter' && !event.isComposing) {
            event.preventDefault?.()
            event.stopPropagation?.()
            void submitInsert(fillState.item, fillState.values)
          } else if (event.key === 'Escape') {
            event.preventDefault?.()
            event.stopPropagation?.()
            setFillState(null)
            setStatus('')
          }
        },
      }),
    )),
    React.createElement('div', { className: 'dsh-powertoys-snippet-form-actions' },
      React.createElement('button', {
        type: 'button',
        className: 'dsh-powertoys-glass-mini-btn',
        'data-snippet-fill-cancel': 'true',
        onClick: () => {
          setFillState(null)
          setStatus('')
        },
      }, '返回列表'),
      React.createElement('button', {
        type: 'button',
        className: 'dsh-powertoys-glass-action is-primary',
        'data-snippet-fill-submit': 'true',
        onClick: () => { void submitInsert(fillState.item, fillState.values) },
      }, '插入'),
    ),
    React.createElement('div', { className: 'dsh-powertoys-glass-hint' }, 'Enter 提交插入 · Esc 返回列表'),
  )

  const renderPopover = () => React.createElement('div', {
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
          setFillState(null)
          setStatus('')
        },
      }, adding ? '返回列表' : '+ 新增'),
    ),
    fillState !== null
      ? renderFillView()
      : adding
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
              placeholder: '输入提示词正文，可用 {{cursor}}、{{date}}、{{clipboard}} 或自定义 {{变量}}…',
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
            renderGroupTabs(),
            filtered.length === 0
              ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' }, '没有匹配的提示词片段')
              : React.createElement('div', { className: 'dsh-powertoys-snippet-list' },
                  ...filtered.map(item => {
                    const scopedIdx = groupScoped.findIndex(s => s.id === item.id)
                    const canUp = scopedIdx > 0
                    const canDown = scopedIdx >= 0 && scopedIdx < groupScoped.length - 1
                    return React.createElement('div', {
                      key: item.id,
                      className: 'dsh-powertoys-snippet-row',
                      'data-snippet-id': item.id,
                      draggable: true,
                      'data-dragging': dragSnippetId === item.id ? 'true' : 'false',
                      onDragStart: event => {
                        setDragSnippetId(item.id)
                        try {
                          event?.dataTransfer?.setData?.('text/plain', JSON.stringify({ type: 'snippet', id: item.id }))
                          if (event?.dataTransfer) event.dataTransfer.effectAllowed = 'move'
                        } catch { /* ignore */ }
                      },
                      onDragEnd: () => setDragSnippetId(''),
                      onDragOver: event => {
                        event?.preventDefault?.()
                      },
                      onDrop: event => {
                        event?.preventDefault?.()
                        const payload = readSnippetDragPayload(event)
                        const sourceId = payload?.type === 'snippet' && typeof payload.id === 'string'
                          ? payload.id
                          : dragSnippetId
                        reorderSnippetsByDrag(sourceId, item.id)
                        setDragSnippetId('')
                      },
                    },
                      React.createElement('button', {
                        type: 'button',
                        className: 'dsh-powertoys-snippet-pick',
                        onClick: () => { onPickSnippet(item) },
                      },
                        React.createElement('div', { className: 'dsh-powertoys-snippet-head' },
                          React.createElement('b', null, item.title),
                          React.createElement('span', { className: 'dsh-powertoys-snippet-group' }, item.group),
                        ),
                        React.createElement('small', null, item.content.replace(CURSOR_TOKEN, '').slice(0, 72)),
                      ),
                      React.createElement('div', { className: 'dsh-powertoys-snippet-sort', 'data-snippet-sort': item.id },
                        React.createElement('button', {
                          type: 'button',
                          className: 'dsh-powertoys-mini-move',
                          'data-snippet-move': 'up',
                          'data-id': item.id,
                          'aria-label': `上移 ${item.title}`,
                          title: '上移',
                          disabled: !canUp,
                          onClick: event => {
                            event?.stopPropagation?.()
                            moveSnippetItem(item, -1)
                          },
                        }, '↑'),
                        React.createElement('button', {
                          type: 'button',
                          className: 'dsh-powertoys-mini-move',
                          'data-snippet-move': 'down',
                          'data-id': item.id,
                          'aria-label': `下移 ${item.title}`,
                          title: '下移',
                          disabled: !canDown,
                          onClick: event => {
                            event?.stopPropagation?.()
                            moveSnippetItem(item, 1)
                          },
                        }, '↓'),
                      ),
                    )
                  }),
                ),
          ),
    status
      ? React.createElement('div', { className: 'dsh-powertoys-glass-status' }, status)
      : null,
  )

  return React.createElement('div', {
    ref: wrapRef,
    className: 'dsh-powertoys-composer-bar',
    'data-powertoys-composer-item': 'snippets',
    'data-powertoys-snippets': 'true',
    'data-pt-flight-id': 'snippets',
    style: concealed ? { visibility: 'hidden' } : undefined,
  },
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
        setOpen(prev => {
          const next = !prev
          if (!next) setFillState(null)
          return next
        })
        setStatus('')
      },
    }, React.createElement(SnippetIcon)),
    open ? renderPopover() : null,
    assistPill,
  )
}
