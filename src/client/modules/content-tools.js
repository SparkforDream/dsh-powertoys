// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T1 Content Utilities (zero dependencies):
 *   - #16 Markdown table -> RFC 4180 CSV download with UTF-8 BOM (Excel-safe CJK)
 *   - #43 Dual-MIME rich text copy (`ClipboardItem` text/html + text/plain)
 *         for pasting cleanly into Feishu / Word / Notion / terminals.
 */
import { useEffect } from '../react.js'

const TABLE_CSV_BTN_ATTR = 'data-powertoys-table-csv'

/**
 * Escape one CSV field according to RFC 4180.
 * @param {string} raw
 * @returns {string}
 */
export function escapeCsvCell(raw) {
  const s = String(raw ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

/**
 * Serialize a DOM `<table>` element (or structural stub `{ rows: [[...]] }`)
 * into RFC 4180 CSV text, prepending a UTF-8 BOM by default so Microsoft Excel
 * on Windows opens Chinese cells without mojibake.
 * @param {object} tableEl - HTMLTableElement or mock with `querySelectorAll('tr')`.
 * @param {{ bom?: boolean }} [options]
 * @returns {{ csv: string, rows: number, cols: number }}
 */
export function serializeTableToCsv(tableEl, options = {}) {
  const includeBom = options.bom !== false
  if (!tableEl) return { csv: '', rows: 0, cols: 0 }

  let rawRows = []
  if (typeof tableEl.querySelectorAll === 'function') {
    const trNodes = Array.from(tableEl.querySelectorAll('tr'))
    rawRows = trNodes.map(tr => {
      const cells = typeof tr.querySelectorAll === 'function'
        ? Array.from(tr.querySelectorAll('th, td'))
        : []
      return cells.map(cell => String(cell.innerText ?? cell.textContent ?? '').replace(/\s+/g, ' ').trim())
    }).filter(r => r.length > 0)
  } else if (Array.isArray(tableEl.rows)) {
    rawRows = tableEl.rows.map(r => (Array.isArray(r) ? r.map(c => String(c ?? '')) : [])).filter(r => r.length > 0)
  }

  if (rawRows.length === 0) return { csv: '', rows: 0, cols: 0 }
  let maxCols = 0
  for (const row of rawRows) {
    if (row.length > maxCols) maxCols = row.length
  }
  const body = rawRows.map(row => row.map(escapeCsvCell).join(',')).join('\r\n')
  return {
    csv: `${includeBom ? '\uFEFF' : ''}${body}\r\n`,
    rows: rawRows.length,
    cols: maxCols,
  }
}

/**
 * Extract clean semantic HTML + plain text from a DOM subtree, stripping
 * PowerToys chrome buttons, scripts, and style tags.
 * @param {Element} rootEl
 * @returns {{ html: string, plainText: string }}
 */
export function extractRichFromElement(rootEl) {
  if (!rootEl || typeof rootEl.cloneNode !== 'function') {
    const plain = String(rootEl?.innerText ?? rootEl?.textContent ?? '').trim()
    return { html: plain, plainText: plain }
  }
  const clone = rootEl.cloneNode(true)
  if (typeof clone.querySelectorAll === 'function') {
    const junk = clone.querySelectorAll(
      '[data-powertoys-ui], [data-powertoys-notice], [data-powertoys-table-csv], script, style, button',
    )
    for (const node of Array.from(junk)) {
      try { node.remove() } catch { /* ignore */ }
    }
  }
  const html = String(clone.innerHTML || '').trim()
  const plainText = String(clone.innerText ?? clone.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim()
  return { html, plainText }
}

/**
 * Write both `text/html` and `text/plain` to the system clipboard via
 * `ClipboardItem`, falling back gracefully to `writeText` when unsupported.
 * @param {{ html: string, plainText: string }} payload
 * @param {object} [env] - optional DI overrides for unit testing.
 * @returns {Promise<{ ok: boolean, mode: 'rich'|'plain'|'none' }>}
 */
export async function copyRichContentToClipboard({ html, plainText }, env = {}) {
  const nav = 'navigator' in env ? env.navigator : (typeof navigator !== 'undefined' ? navigator : null)
  const ClipboardItemCtor = 'ClipboardItem' in env
    ? env.ClipboardItem
    : (typeof window !== 'undefined' ? window.ClipboardItem : undefined)
  const BlobCtor = 'Blob' in env ? env.Blob : (typeof Blob === 'function' ? Blob : undefined)

  const safePlain = String(plainText || '')
  const safeHtml = String(html || safePlain)
  if (!safePlain && !safeHtml) return { ok: false, mode: 'none' }

  if (
    nav?.clipboard
    && typeof nav.clipboard.write === 'function'
    && typeof ClipboardItemCtor === 'function'
    && typeof BlobCtor === 'function'
  ) {
    try {
      const wrappedHtml = `<!doctype html><html><head><meta charset="utf-8"></head><body>${safeHtml}</body></html>`
      const item = new ClipboardItemCtor({
        'text/html': new BlobCtor([wrappedHtml], { type: 'text/html' }),
        'text/plain': new BlobCtor([safePlain], { type: 'text/plain' }),
      })
      await nav.clipboard.write([item])
      return { ok: true, mode: 'rich' }
    } catch {
      // Fall through to plain text below.
    }
  }

  if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
    try {
      await nav.clipboard.writeText(safePlain)
      return { ok: true, mode: 'plain' }
    } catch { /* fall through */ }
  }
  return { ok: false, mode: 'none' }
}

/**
 * Copy either the user's current non-empty DOM selection or the active
 * `[data-chat-flow]` conversation column as dual-MIME rich text.
 */
export async function copyActiveConversationRichText() {
  if (typeof document === 'undefined') {
    return { ok: false, mode: 'none', chars: 0, message: '当前环境不支持复制' }
  }
  let target = null
  try {
    const sel = window.getSelection?.()
    if (sel && sel.rangeCount > 0 && String(sel.toString() || '').trim().length > 0) {
      const box = document.createElement('div')
      box.appendChild(sel.getRangeAt(0).cloneContents())
      target = box
    }
  } catch { /* ignore */ }

  if (!target) {
    target = document.querySelector('[data-chat-flow]')
  }
  if (!target) {
    return { ok: false, mode: 'none', chars: 0, message: '未找到可复制的对话正文区域' }
  }
  const { html, plainText } = extractRichFromElement(target)
  if (!plainText) {
    return { ok: false, mode: 'none', chars: 0, message: '当前对话正文为空' }
  }
  const res = await copyRichContentToClipboard({ html, plainText })
  if (!res.ok) {
    return { ok: false, mode: 'none', chars: 0, message: '浏览器拒绝了剪贴板写入' }
  }
  return {
    ok: true,
    mode: res.mode,
    chars: plainText.length,
    message: res.mode === 'rich'
      ? `已复制富文本（${plainText.length} 字，可直接粘贴到飞书/Word/Notion）`
      : `已复制纯文本（${plainText.length} 字，当前环境不支持富文本剪贴板）`,
  }
}

function triggerCsvDownload(csvText, filename) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  setTimeout(() => {
    link.remove()
    URL.revokeObjectURL(url)
  }, 1000)
}

function removeInjectedTableCsvButtons() {
  if (typeof document === 'undefined') return
  try {
    const nodes = document.querySelectorAll(`[${TABLE_CSV_BTN_ATTR}]`)
    for (const node of Array.from(nodes)) {
      try { node.remove() } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
}

function injectTableCsvButtons() {
  if (typeof document === 'undefined') return
  const flow = document.querySelector('[data-chat-flow]')
  if (!flow || typeof flow.querySelectorAll !== 'function') return
  const tables = Array.from(flow.querySelectorAll('table'))
  for (let i = 0; i < tables.length; i += 1) {
    const table = tables[i]
    const parent = table.parentElement
    if (!parent) continue
    // Skip if already preceded by our button bar or inside PowerToys chrome
    if (table.closest?.('[data-powertoys-ui], .dsh-powertoys-bar')) continue
    const prev = table.previousElementSibling
    if (prev && prev.hasAttribute?.(TABLE_CSV_BTN_ATTR)) continue
    const rowCount = typeof table.querySelectorAll === 'function'
      ? table.querySelectorAll('tr').length
      : 0
    if (rowCount < 2) continue

    const bar = document.createElement('div')
    bar.setAttribute(TABLE_CSV_BTN_ATTR, 'true')
    bar.setAttribute('data-powertoys-ui', 'table-csv')
    bar.style.cssText = 'display:flex;justify-content:flex-end;margin:6px 0 3px;'

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.textContent = '导出 CSV'
    btn.title = '导出当前表格为带 UTF-8 BOM 的 CSV（Excel 打开中文不乱码）'
    btn.style.cssText = 'appearance:none;border:1px solid var(--dsw-alias-border-primary, rgba(128,128,128,.28));background:var(--dsw-alias-bg-layer-2, rgba(128,128,128,.12));color:var(--dsw-alias-label-secondary, inherit);border-radius:6px;padding:2px 8px;font-size:11px;line-height:1.5;cursor:pointer;'
    btn.addEventListener('click', event => {
      event.preventDefault()
      event.stopPropagation()
      const { csv, rows } = serializeTableToCsv(table, { bom: true })
      if (!csv || rows === 0) return
      const now = new Date()
      const pad = n => String(n).padStart(2, '0')
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
      triggerCsvDownload(csv, `table-${stamp}.csv`)
      btn.textContent = `已导出 (${rows} 行)`
      setTimeout(() => { btn.textContent = '导出 CSV' }, 1600)
    })
    bar.appendChild(btn)
    try {
      parent.insertBefore(bar, table)
    } catch { /* ignore */ }
  }
}

/**
 * React hook that decorates conversation Markdown tables with one-click CSV
 * export buttons while enabled and removes every button cleanly on disable.
 */
export function useTableCsvEnhancer(enabled) {
  useEffect(() => {
    if (!enabled || typeof document === 'undefined' || typeof MutationObserver !== 'function') {
      removeInjectedTableCsvButtons()
      return undefined
    }
    let timer = null
    const schedule = () => {
      clearTimeout(timer)
      timer = setTimeout(injectTableCsvButtons, 280)
    }
    injectTableCsvButtons()
    const observer = new MutationObserver(schedule)
    try {
      observer.observe(document.body, { childList: true, subtree: true })
    } catch { /* minimal DOM stub */ }
    return () => {
      clearTimeout(timer)
      observer.disconnect()
      removeInjectedTableCsvButtons()
    }
  }, [enabled])
}
