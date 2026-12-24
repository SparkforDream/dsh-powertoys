// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Module ⑩: Unified PowerToys Command Hub (`commandPalette`).
 *
 * Includes three coordinated pieces:
 *   1. `SessionHeaderBridge` — headless header subscriber publishing live
 *      `sessionId`, `cwd`, `sessionTitle`, `stats`, and `nodes` into
 *      `hubBridgeStore` so every header utility stays 100% functional even
 *      when packed inside Hub Mode.
 *   2. `HubComposerButton` — mounted in `conversation.input.right` (the exact
 *      composer spot beside the chat input) ONLY when `hubMode === true`,
 *      acting as the sole paper-box trigger button on the entire UI.
 *   3. `CommandHubModal` — centered Liquid Glass command palette (`shell.overlay`),
 *      always reachable via `Ctrl/Cmd+Alt+Shift+P` (or clicking `HubComposerButton`).
 */
import { React, useCallback, useEffect, useMemo, useRef, useState } from '../react.js'
import { HUB_OPEN_EVENT, hostRouteUrl } from '../constants.js'
import { span } from '../format.js'
import {
  BellIcon,
  DownloadIcon,
  FolderIcon,
  HubBoxIcon,
  OutlineIcon,
  PowerIcon,
  ReloadIcon,
  SearchIcon,
  SnippetIcon,
  WatchdogIcon,
} from '../icons.js'
import {
  WATCHDOG_SENSITIVITY_OPTIONS,
  isFeatureEnabled,
  layoutPrefsStore,
  recordHubCommandUsage,
  useExportPrefs,
  useHubFrecency,
  useLayoutPrefs,
  useFeatureEnabled,
  useFeatures,
  useHubMode,
  useSnippets,
  useWatchdogPrefs,
  watchdogPrefsStore,
} from '../stores/config.js'
import { POWER_ACTION_LABELS, turnEndStore, useTurnEnd } from '../stores/turn-end.js'
import { hubBridgeStore, layoutFlightStore, openCommandHub, useHubBridge, useSlotConcealed } from '../stores/hub-bridge.js'
import { resolveFileManagerApp } from './explorer.js'
import { fetchLifecycleInfo } from './reload.js'
import { clearReminderBadge } from './reminders.js'
import { openFindBar } from './find.js'
import { copyActiveConversationRichText } from './content-tools.js'
import {
  buildClientExportFilename,
  copyMarkdownText,
  renderLoadedNodesFallback,
  triggerMarkdownDownload,
} from './export-md.js'
import { foldNodes } from './duration.js'
import { cancelShutdownOnHost, rehydrateShutdownFromHost } from './turn-end.js'
import { insertSnippetTemplate } from './snippets.js'

/**
 * Headless header slot bridge: keeps active session metadata synchronized in
 * `hubBridgeStore` regardless of whether header icons are expanded or packed.
 */
export function SessionHeaderBridge({ sessionId, useSessions, useChat, useProjection }) {
  const cwd = typeof useSessions === 'function'
    ? useSessions(s => {
      const row = s?.byId?.[sessionId]
      const projected = row?.projectionValues?.workingDirectory
      return typeof projected === 'string' && projected ? projected : row?.cwd
    })
    : undefined
  const sessionTitle = typeof useSessions === 'function' ? (useSessions(s => s?.byId?.[sessionId]?.title) ?? '') : ''
  const stats = typeof useProjection === 'function' ? useProjection('powertoysStats') : null
  const nodes = typeof useChat === 'function' ? useChat(s => s?.legacy?.nodes) : undefined

  useEffect(() => {
    hubBridgeStore.publish({
      sessionId: String(sessionId ?? ''),
      cwd,
      sessionTitle: String(sessionTitle ?? ''),
      stats: stats ?? null,
      nodes,
    })
  }, [sessionId, cwd, sessionTitle, stats, nodes])

  return null
}

/**
 * Single unified PowerToys Hub button seated in `conversation.input.right`
 * (the exact original composer toolbar spot) when `hubMode === true`.
 */
export function HubComposerButton() {
  const hubMode = useHubMode()
  const concealed = useSlotConcealed('hub')
  const bridge = useHubBridge()
  const { value: turnEnd, shutdown } = useTurnEnd()
  const [now, setNow] = useState(() => Date.now())

  const source = useMemo(() => {
    if (bridge.stats) return bridge.stats
    if (bridge.nodes) return foldNodes(bridge.nodes.values())
    return null
  }, [bridge.stats, bridge.nodes])

  const openStep = source?.openStep ?? null
  useEffect(() => {
    if (!hubMode || openStep === null) return undefined
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [hubMode, openStep === null ? null : openStep.start])

  if (!hubMode) return null

  const liveStepMs = openStep === null ? 0 : Math.max(0, now - openStep.start)
  const workingMs = (source?.aiWorkingMs ?? 0) + liveStepMs
  const armed = turnEnd.alertArmed || turnEnd.shutdownArmed || shutdown !== null
  const live = openStep !== null

  const titleParts = ['DSH PowerToys 总控台（Ctrl+Alt+Shift+P）']
  if (workingMs > 0) titleParts.push(`AI 耗时 ${span(workingMs)}`)
  if (turnEnd.alertArmed) titleParts.push('本轮响铃已开')
  if (turnEnd.shutdownArmed || shutdown !== null) {
    titleParts.push(`自动${POWER_ACTION_LABELS[turnEnd.powerAction] ?? '关机'}已预约`)
  }

  return React.createElement('div', {
    className: 'dsh-powertoys-composer-bar',
    'data-powertoys-composer-item': 'hub',
    'data-powertoys-hub-trigger-wrap': 'true',
    'data-pt-flight-id': 'hub',
    style: concealed ? { visibility: 'hidden' } : undefined,
  },
    React.createElement('button', {
      type: 'button',
      className: 'dsh-powertoys-composer-btn dsh-powertoys-hub-btn',
      'data-powertoys-hub-trigger': 'true',
      'data-armed': armed ? 'true' : 'false',
      'data-live': live ? 'true' : 'false',
      'aria-label': '打开 DSH PowerToys 总控台',
      title: titleParts.join(' · '),
      onClick: () => openCommandHub({ source: 'composer' }),
    },
      React.createElement(HubBoxIcon),
      (armed || live)
        ? React.createElement('span', {
            className: 'dsh-powertoys-hub-dot',
            'data-kind': armed ? 'armed' : 'live',
            'aria-hidden': 'true',
          })
        : null,
    ),
  )
}

/**
 * Pure command-list builder (exported for deterministic unit tests).
 */
export function buildHubCommands({
  features,
  hubMode,
  bridge,
  turnEnd,
  shutdown,
  watchdogPrefs,
  snippets,
  confirmAction,
  lifecycle,
  layoutPrefs = {},
}) {
  const items = []
  const on = id => features[id] !== false

  if (on('explorer')) {
    items.push({
      id: 'explorer-open',
      group: '会话工具',
      title: '在系统文件管理器打开工作区',
      subtitle: bridge.cwd || '等待工作区路径',
      keywords: 'explorer folder dir 目录 文件夹 工作区',
      disabled: !bridge.cwd,
      icon: 'folder',
    })
  }
  if (on('find')) {
    items.push({
      id: 'find-open',
      group: '会话工具',
      title: '在当前会话中查找',
      subtitle: '高亮匹配项并快速上下跳转（Ctrl+Shift+F）',
      keywords: 'find search 查找 搜索 高亮',
      icon: 'search',
    })
    items.push({
      id: 'find-outline',
      group: '会话工具',
      title: '打开长会话大纲与书签导航',
      subtitle: '按提问、报错或 ★ 书签一键定位',
      keywords: 'outline bookmark 大纲 书签 提问 报错 导航',
      icon: 'outline',
    })
  }
  if (on('exportMd')) {
    items.push({
      id: 'export-download',
      group: '会话工具',
      title: '下载纯净 Markdown（.md）',
      subtitle: bridge.sessionTitle ? `当前会话：${bridge.sessionTitle}` : '导出当前会话对话记录',
      keywords: 'export markdown download md 导出 下载',
      disabled: !bridge.sessionId,
      icon: 'download',
    })
    items.push({
      id: 'export-html',
      group: '会话工具',
      title: '导出排版网页（.html）',
      subtitle: '生成单文件离线可打印对话归档',
      keywords: 'export html print web 导出 网页 打印',
      disabled: !bridge.sessionId,
      icon: 'download',
    })
    items.push({
      id: 'export-json',
      group: '会话工具',
      title: '导出结构化数据（.json）',
      subtitle: '导出带轮次与统计元数据的标准 JSON',
      keywords: 'export json data 导出 数据',
      disabled: !bridge.sessionId,
      icon: 'download',
    })
    items.push({
      id: 'export-copy',
      group: '会话工具',
      title: '复制纯净 Markdown 到剪贴板',
      subtitle: '按已设导出选项生成干净对话正文',
      keywords: 'copy markdown clipboard 复制',
      disabled: !bridge.sessionId,
      icon: 'download',
    })
    items.push({
      id: 'export-rich-copy',
      group: '会话工具',
      title: '复制当前会话富文本（飞书 / Word / Notion）',
      subtitle: '双格式写入 HTML + 纯文本，粘贴保留标题与表格',
      keywords: 'copy rich html word feishu notion 富文本 复制 表格',
      icon: 'download',
    })
  }
  if (on('reminders')) {
    items.push({
      id: 'reminders-clear-badge',
      group: '提醒与守卫',
      title: '清除任务栏 / 标签页提醒圆点',
      subtitle: '立即消掉当前任务栏图标与网页标题上的未读圆点',
      keywords: 'badge dot clear taskbar favicon 圆点 清除 提醒',
      icon: 'bell',
    })
  }
  if (on('turnEnd')) {
    items.push({
      id: 'turnend-alert',
      group: '提醒与守卫',
      title: turnEnd.alertArmed ? '取消本轮结束响铃' : '开启本轮结束响铃提醒',
      subtitle: turnEnd.alertArmed ? '当前已预约：全部会话空闲后自动响铃' : '当前会话跑完后自动响铃（单次有效）',
      keywords: 'bell ring alarm turnend 响铃 提醒 完成',
      badge: turnEnd.alertArmed ? '已预约' : '',
      icon: 'bell',
    })
    const powerLabel = POWER_ACTION_LABELS[turnEnd.powerAction] ?? '关机'
    items.push({
      id: 'turnend-power',
      group: '提醒与守卫',
      title: (turnEnd.shutdownArmed || shutdown !== null)
        ? `取消自动${powerLabel}`
        : `开启本轮结束后自动${powerLabel}`,
      subtitle: shutdown !== null
        ? '已进入系统倒计时，点击立即中止'
        : `全部会话空闲后延迟 ${turnEnd.shutdownDelaySec} 秒执行`,
      keywords: 'power shutdown sleep hibernate 关机 睡眠 休眠 电源',
      badge: (turnEnd.shutdownArmed || shutdown !== null) ? '已武装' : '',
      icon: 'power',
    })
    const keepAwakeOn = layoutPrefs.keepAwakeWhileRunning === true
    items.push({
      id: 'turnend-keep-awake',
      group: '提醒与守卫',
      title: keepAwakeOn ? '关闭长任务运行中防休眠' : '开启长任务运行中防休眠',
      subtitle: keepAwakeOn ? '当前已开启：会话跑动时阻止系统自动睡眠，结束后立即释放' : '跑长代码任务或夜间挂机时防止电脑中途自动睡死',
      keywords: 'keep awake sleep caffeinate 防休眠 保活 挂机 睡眠',
      badge: keepAwakeOn ? '保活中' : '',
      icon: 'power',
    })
  }
  if (on('watchdog')) {
    const curOpt = WATCHDOG_SENSITIVITY_OPTIONS.find(o => o.id === watchdogPrefs.sensitivity)
    items.push({
      id: 'watchdog-cycle',
      group: '提醒与守卫',
      title: '切换思考看门狗灵敏度',
      subtitle: `当前档位：${curOpt ? curOpt.label : watchdogPrefs.sensitivity}`,
      keywords: 'watchdog sensitivity 看门狗 灵敏度 保守 标准 敏感',
      badge: watchdogPrefs.sensitivity,
      icon: 'watchdog',
    })
  }
  if (on('reload')) {
    items.push({
      id: 'reload-page',
      group: '进程与控制',
      title: '刷新当前页面',
      subtitle: '重新加载前端界面，不中断宿主进程',
      keywords: 'reload refresh 刷新 页面',
      icon: 'reload',
    })
    const restartOk = lifecycle?.capabilities?.restart?.supported === true
    items.push({
      id: 'lifecycle-restart',
      group: '进程与控制',
      title: confirmAction === 'restart' ? '再次点击确认重启 DSH' : '重启 DSH（桌面端）',
      subtitle: restartOk ? '平滑退出并重新拉起桌面客户端' : (lifecycle?.capabilities?.restart?.reason || '仅桌面端支持'),
      keywords: 'restart reboot 重启',
      disabled: !restartOk,
      danger: confirmAction === 'restart',
      icon: 'reload',
    })
    const quitOk = lifecycle?.capabilities?.quit?.supported !== false
    items.push({
      id: 'lifecycle-quit',
      group: '进程与控制',
      title: confirmAction === 'quit' ? '再次点击确认关闭 DSH' : '关闭 DSH',
      subtitle: quitOk ? '安全退出宿主服务' : (lifecycle?.capabilities?.quit?.reason || '暂不可用'),
      keywords: 'quit exit close 关闭 退出',
      disabled: !quitOk,
      danger: confirmAction === 'quit',
      icon: 'power',
    })
  }

  if (on('snippets') && Array.isArray(snippets)) {
    for (const snip of snippets) {
      items.push({
        id: `snippet:${snip.id}`,
        group: '快捷提示词',
        title: snip.title,
        subtitle: snip.content.replace('{{cursor}}', '').slice(0, 68),
        keywords: `snippet prompt 提示词 模板 ${snip.group} ${snip.title} ${snip.content}`,
        badge: snip.group,
        snippetContent: snip.content,
        icon: 'snippet',
      })
    }
  }

  items.push({
    id: 'layout-toggle',
    group: '排布与设置',
    title: hubMode ? '取消总控收纳（展开所有功能按钮）' : '切换为总控收纳（收进纸盒）',
    subtitle: hubMode ? '各开启功能将恢复到顶栏与对话框原位' : '将全部界面按钮收进对话框右侧的单枚纸盒总控按钮',
    keywords: 'layout hub box pack 纸盒 总控 收纳 展开 排布',
    badge: hubMode ? '当前：总控' : '当前：平铺',
    icon: 'hub',
  })

  return items
}

function renderHubIcon(kind) {
  switch (kind) {
    case 'folder': return React.createElement(FolderIcon)
    case 'search': return React.createElement(SearchIcon)
    case 'outline': return React.createElement(OutlineIcon)
    case 'download': return React.createElement(DownloadIcon)
    case 'bell': return React.createElement(BellIcon)
    case 'power': return React.createElement(PowerIcon)
    case 'watchdog': return React.createElement(WatchdogIcon)
    case 'reload': return React.createElement(ReloadIcon)
    case 'snippet': return React.createElement(SnippetIcon)
    default: return React.createElement(HubBoxIcon)
  }
}

/**
 * Compute time-decayed Frecency score (48-hour half-life) for one Command Hub entry.
 */
export function computeFrecencyScore(entry, now = Date.now()) {
  if (!entry || typeof entry !== 'object') return 0
  const count = Number(entry.count)
  const lastUsedAt = Number(entry.lastUsedAt)
  if (!Number.isFinite(count) || count <= 0 || !Number.isFinite(lastUsedAt) || lastUsedAt <= 0) {
    return 0
  }
  const ageHours = Math.max(0, (now - lastUsedAt) / 3_600_000)
  return count / (1 + ageHours / 48)
}

/**
 * Stable Frecency ranking: used commands bubble to the top by score; unused
 * commands strictly preserve their original curated group order.
 */
export function sortHubCommandsByFrecency(commands, usageMap, now = Date.now()) {
  if (!Array.isArray(commands) || commands.length <= 1) return commands
  if (!usageMap || typeof usageMap !== 'object') return commands
  return commands
    .map((item, idx) => ({
      item,
      idx,
      score: computeFrecencyScore(usageMap[item.id], now),
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      return a.idx - b.idx
    })
    .map(row => row.item)
}

/**
 * Centered Liquid Glass Command Hub overlay (`shell.overlay`).
 */
export function CommandHubModal() {
  const paletteEnabled = useFeatureEnabled('commandPalette')
  const hubMode = useHubMode()
  const layoutPrefs = useLayoutPrefs()
  const hubFrecency = useHubFrecency()
  const features = useFeatures()
  const bridge = useHubBridge()
  const exportPrefs = useExportPrefs()
  const watchdogPrefs = useWatchdogPrefs()
  const snippets = useSnippets()
  const { value: turnEnd, shutdown } = useTurnEnd()

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(0)
  const [status, setStatus] = useState({ tone: '', text: '' })
  const [confirmAction, setConfirmAction] = useState('')
  const [lifecycle, setLifecycle] = useState({
    mode: 'unknown',
    capabilities: { restart: { supported: false }, quit: { supported: true } },
  })
  const inputRef = useRef(null)

  const canOpen = paletteEnabled || hubMode

  useEffect(() => {
    if (!canOpen) setOpen(false)
  }, [canOpen])

  useEffect(() => {
    const onOpen = () => {
      if (!isFeatureEnabled('commandPalette') && layoutPrefsStore.getSnapshot().value.hubMode !== true) return
      setOpen(prev => {
        const next = !prev
        if (next) {
          setQuery('')
          setActiveIdx(0)
          setStatus({ tone: '', text: '' })
          setConfirmAction('')
        }
        return next
      })
    }
    window.addEventListener(HUB_OPEN_EVENT, onOpen)
    return () => window.removeEventListener(HUB_OPEN_EVENT, onOpen)
  }, [])

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    fetchLifecycleInfo().then(info => {
      if (!cancelled && info !== null) setLifecycle(info)
    })
    setTimeout(() => {
      try { inputRef.current?.focus() } catch { /* ignore */ }
    }, 0)
    return () => { cancelled = true }
  }, [open])

  const allCommands = useMemo(() => buildHubCommands({
    features,
    hubMode,
    bridge,
    turnEnd,
    shutdown,
    watchdogPrefs,
    snippets,
    confirmAction,
    lifecycle,
    layoutPrefs,
  }), [features, hubMode, bridge, turnEnd, shutdown, watchdogPrefs, snippets, confirmAction, lifecycle, layoutPrefs])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const base = !q
      ? allCommands
      : allCommands.filter(item => {
          const terms = q.split(/\s+/).filter(Boolean)
          const hay = `${item.title} ${item.subtitle || ''} ${item.group} ${item.keywords || ''}`.toLowerCase()
          return terms.every(t => hay.includes(t))
        })
    if (layoutPrefs.frecencyEnabled === false) return base
    return sortHubCommandsByFrecency(base, hubFrecency)
  }, [allCommands, query, layoutPrefs.frecencyEnabled, hubFrecency])

  const clampedIdx = filtered.length === 0 ? 0 : Math.min(activeIdx, filtered.length - 1)

  const runExport = useCallback(async (mode, exportFormat = 'md') => {
    const id = String(bridge.sessionId || '').trim()
    if (!id) {
      setStatus({ tone: 'warn', text: '当前会话尚未就绪' })
      return
    }
    const fmtLabel = exportFormat === 'html' ? 'HTML' : (exportFormat === 'json' ? 'JSON' : 'Markdown')
    setStatus({ tone: '', text: mode === 'download' ? `正在打包 ${fmtLabel}…` : `正在生成 ${fmtLabel}…` })
    const params = new URLSearchParams({
      sessionId: id,
      includeThinking: exportPrefs.includeThinking ? '1' : '0',
      includeTools: exportPrefs.includeTools ? '1' : '0',
      includeStats: exportPrefs.includeStats ? '1' : '0',
      format: 'json',
      exportFormat,
    })
    if (bridge.sessionTitle) params.set('title', bridge.sessionTitle)

    let payload = null
    try {
      const res = await fetch(hostRouteUrl(`powertoys/export-md?${params.toString()}`))
      if (res.ok) {
        const body = await res.json().catch(() => null)
        const content = typeof body?.content === 'string'
          ? body.content
          : (typeof body?.markdown === 'string' ? body.markdown : null)
        if (body !== null && content !== null) {
          payload = {
            filename: body.filename || buildClientExportFilename(bridge.sessionTitle, Date.now(), exportFormat),
            content,
            mimeType: body.mimeType || 'text/markdown;charset=utf-8',
          }
        }
      }
      if (payload === null) {
        const fb = renderLoadedNodesFallback(bridge.nodes?.values?.(), {
          title: bridge.sessionTitle,
          prefs: exportPrefs,
          stats: bridge.stats,
        })
        payload = { filename: fb.filename, content: fb.markdown, mimeType: 'text/markdown;charset=utf-8' }
      }
      if (mode === 'download') {
        const ok = triggerMarkdownDownload(payload.filename, payload.content, payload.mimeType)
        setStatus({ tone: ok ? 'ok' : 'warn', text: ok ? `已下载 ${payload.filename}` : '触发下载失败' })
      } else {
        const ok = await copyMarkdownText(payload.content)
        setStatus({ tone: ok ? 'ok' : 'warn', text: ok ? `已复制 ${fmtLabel}（${payload.content.length} 字）` : '剪贴板写入失败' })
      }
    } catch (error) {
      setStatus({ tone: 'warn', text: error?.message || '导出失败' })
    }
  }, [bridge, exportPrefs])

  const execute = useCallback(async item => {
    if (!item || item.disabled) return
    if (layoutPrefs.frecencyEnabled !== false) {
      recordHubCommandUsage(item.id)
    }
    if (item.id !== 'lifecycle-restart' && item.id !== 'lifecycle-quit') {
      setConfirmAction('')
    }

    if (item.id === 'explorer-open') {
      try {
        const app = await resolveFileManagerApp()
        const res = await fetch(hostRouteUrl('open-in-app/open'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ app, path: bridge.cwd }),
        })
        if (res.ok) setOpen(false)
        else setStatus({ tone: 'warn', text: '打开目录失败' })
      } catch {
        setStatus({ tone: 'warn', text: '打开目录失败' })
      }
      return
    }

    if (item.id === 'find-open') {
      setOpen(false)
      openFindBar({ openOutline: false })
      return
    }
    if (item.id === 'find-outline') {
      setOpen(false)
      openFindBar({ openOutline: true })
      return
    }
    if (item.id === 'export-download') {
      await runExport('download', 'md')
      return
    }
    if (item.id === 'export-html') {
      await runExport('download', 'html')
      return
    }
    if (item.id === 'export-json') {
      await runExport('download', 'json')
      return
    }
    if (item.id === 'export-copy') {
      await runExport('copy', 'md')
      return
    }
    if (item.id === 'export-rich-copy') {
      const res = await copyActiveConversationRichText()
      setStatus({ tone: res.ok ? 'ok' : 'warn', text: res.message })
      return
    }
    if (item.id === 'reminders-clear-badge') {
      await clearReminderBadge()
      setStatus({ tone: 'ok', text: '已清除任务栏与标签页提醒圆点' })
      return
    }
    if (item.id === 'turnend-alert') {
      const next = !turnEnd.alertArmed
      turnEndStore.set({ alertArmed: next })
      setStatus({ tone: 'ok', text: next ? '已开启本轮结束响铃' : '已取消本轮结束响铃' })
      return
    }
    if (item.id === 'turnend-power') {
      if (shutdown !== null) {
        await cancelShutdownOnHost()
        setStatus({ tone: 'ok', text: '已取消系统电源倒计时' })
      } else {
        const next = !turnEnd.shutdownArmed
        turnEndStore.set({ shutdownArmed: next })
        if (next) void rehydrateShutdownFromHost()
        const lbl = POWER_ACTION_LABELS[turnEnd.powerAction] ?? '关机'
        setStatus({ tone: 'ok', text: next ? `已预约本轮结束后自动${lbl}` : `已取消自动${lbl}` })
      }
      return
    }
    if (item.id === 'watchdog-cycle') {
      const order = ['conservative', 'standard', 'sensitive']
      const idx = order.indexOf(watchdogPrefs.sensitivity)
      const next = order[(idx + 1) % order.length]
      watchdogPrefsStore.set({ sensitivity: next })
      const opt = WATCHDOG_SENSITIVITY_OPTIONS.find(o => o.id === next)
      setStatus({ tone: 'ok', text: `看门狗已切换为：${opt ? opt.label : next}` })
      return
    }
    if (item.id === 'reload-page') {
      setOpen(false)
      window.location.reload()
      return
    }
    if (item.id === 'lifecycle-restart' || item.id === 'lifecycle-quit') {
      const act = item.id === 'lifecycle-restart' ? 'restart' : 'quit'
      if (confirmAction !== act) {
        setConfirmAction(act)
        setStatus({ tone: 'warn', text: `请再次点击确认${act === 'restart' ? '重启' : '关闭'} DSH` })
        return
      }
      setConfirmAction('')
      try {
        const res = await fetch(hostRouteUrl('powertoys/lifecycle'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: act }),
        })
        const body = await res.json().catch(() => ({}))
        setStatus({
          tone: res.ok ? 'ok' : 'warn',
          // Surface the host's own explanation (e.g. script host disabled,
          // helper exited non-zero) instead of a bare status code: the Command
          // Hub is the only route to these actions when Hub Mode hides the
          // header menu, so losing the reason here loses it entirely.
          text: res.ok
            ? (act === 'restart' ? '已发出重启指令…' : '已发出关闭指令…')
            : (body.message || `操作失败（HTTP ${res.status}）`),
        })
      } catch (err) {
        setStatus({ tone: 'warn', text: String(err?.message || '请求失败') })
      }
      return
    }
    if (item.id.startsWith('snippet:')) {
      const res = await insertSnippetTemplate(item.snippetContent)
      if (res.mode === 'needs-input') {
        setStatus({ tone: 'warn', text: `${res.message}：请打开输入框右侧「快捷提示词库」浮层填写` })
        return
      }
      setStatus({ tone: res.ok ? 'ok' : 'warn', text: res.message })
      if (res.ok && res.mode !== 'clipboard') setOpen(false)
      return
    }
    if (item.id === 'turnend-keep-awake') {
      const next = layoutPrefs.keepAwakeWhileRunning !== true
      layoutPrefsStore.set({ keepAwakeWhileRunning: next })
      setStatus({ tone: 'ok', text: next ? '已开启长任务运行中防休眠' : '已关闭长任务防休眠' })
      return
    }
    if (item.id === 'layout-toggle') {
      const next = !hubMode
      layoutFlightStore.requestFlight(next ? 'pack' : 'burst')
      layoutPrefsStore.set({ hubMode: next })
      setOpen(false)
    }
  }, [bridge.cwd, confirmAction, hubMode, layoutPrefs.keepAwakeWhileRunning, runExport, shutdown, turnEnd, watchdogPrefs.sensitivity])

  const onKeyDown = useCallback(event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIdx(i => (filtered.length === 0 ? 0 : (i + 1) % filtered.length))
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIdx(i => (filtered.length === 0 ? 0 : (i - 1 + filtered.length) % filtered.length))
      return
    }
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault()
      const target = filtered[clampedIdx]
      if (target) void execute(target)
    }
  }, [clampedIdx, execute, filtered])

  if (!canOpen || !open) return null

  const source = bridge.stats || (bridge.nodes ? foldNodes(bridge.nodes.values()) : null)
  const workingMs = source ? ((source.aiWorkingMs ?? 0) + (source.openStep ? Math.max(0, Date.now() - source.openStep.start) : 0)) : 0

  return React.createElement('div', {
    className: 'dsh-powertoys-hub-backdrop',
    'data-powertoys-hub-modal': 'true',
    onMouseDown: event => {
      if (event.target === event.currentTarget) setOpen(false)
    },
  },
    React.createElement('div', {
      className: 'dsh-powertoys-hub-dialog',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'DSH PowerToys 命令总控台',
      onKeyDown,
    },
      React.createElement('div', { className: 'dsh-powertoys-hub-search-row' },
        React.createElement('span', { className: 'dsh-powertoys-hub-lead-ico' }, React.createElement(HubBoxIcon)),
        React.createElement('input', {
          ref: inputRef,
          type: 'text',
          className: 'dsh-powertoys-hub-input',
          placeholder: '搜索 PowerToys 工具、快捷提示词或控制命令…',
          'aria-label': '搜索命令',
          value: query,
          onChange: event => {
            setQuery(event.target.value)
            setActiveIdx(0)
          },
        }),
        workingMs > 0
          ? React.createElement('span', { className: 'dsh-powertoys-glass-pill' }, `AI ${span(workingMs)}`)
          : null,
        React.createElement('button', {
          type: 'button',
          className: 'dsh-powertoys-glass-close',
          'aria-label': '关闭总控台',
          onClick: () => setOpen(false),
        }, '×'),
      ),
      React.createElement('div', { className: 'dsh-powertoys-hub-list', role: 'listbox' },
        filtered.length === 0
          ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' }, '没有匹配的命令或提示词')
          : filtered.map((item, idx) => React.createElement('button', {
              key: item.id,
              type: 'button',
              role: 'option',
              'aria-selected': idx === clampedIdx ? 'true' : 'false',
              className: 'dsh-powertoys-hub-item',
              'data-hub-item': item.id,
              'data-active': idx === clampedIdx ? 'true' : 'false',
              'data-danger': item.danger ? 'true' : 'false',
              disabled: item.disabled === true,
              onMouseEnter: () => setActiveIdx(idx),
              onClick: () => { void execute(item) },
            },
              React.createElement('span', { className: 'dsh-powertoys-hub-item-ico' }, renderHubIcon(item.icon)),
              React.createElement('div', { className: 'dsh-powertoys-hub-item-copy' },
                React.createElement('b', null, item.title),
                item.subtitle ? React.createElement('small', null, item.subtitle) : null,
              ),
              item.badge
                ? React.createElement('span', { className: 'dsh-powertoys-hub-item-badge' }, item.badge)
                : React.createElement('span', { className: 'dsh-powertoys-hub-item-group' }, item.group),
            )),
      ),
      React.createElement('div', { className: 'dsh-powertoys-hub-foot' },
        React.createElement('span', {
          className: 'dsh-powertoys-hub-status',
          'data-tone': status.tone || '',
        }, status.text || '↑↓ 选择 · Enter 执行 · Esc 关闭'),
        React.createElement('span', { className: 'dsh-powertoys-hub-kbd' }, 'Ctrl+Alt+Shift+P'),
      ),
    ),
  )
}

/**
 * Document-level fallback keybinding (`Ctrl/Cmd+Shift+K` or `Ctrl/Cmd+Alt+Shift+P`)
 * so the Command Hub opens reliably even when a host shortcut profile omits defaults.
 */
export function scope_onHubKeydown(ctx) {
  ctx.effect(() => {
    const onKeyDown = event => {
      if (!isFeatureEnabled('commandPalette') && layoutPrefsStore.getSnapshot().value.hubMode !== true) return
      if (event.defaultPrevented) return
      if (event.isComposing || event.repeat) return
      const primary = event.ctrlKey || event.metaKey
      if (!primary || !event.shiftKey) return
      const isChordP = event.altKey && event.code === 'KeyP'
      if (!isChordP) return
      event.preventDefault()
      event.stopPropagation()
      openCommandHub({ source: 'shortcut' })
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, 'powertoys: hub fallback binding')
}
