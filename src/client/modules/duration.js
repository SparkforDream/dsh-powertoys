// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Working duration badge and breakdown popover (`duration`).
 */
import { React, useEffect, useMemo, useRef, useState } from '../react.js'
import { PANEL_ID, hostRouteUrl } from '../constants.js'
import { precise, span } from '../format.js'
import { useFeatureEnabled, useHubMode } from '../stores/config.js'
import { useSlotConcealed } from '../stores/hub-bridge.js'

/* ---------------- ② duration badge (unchanged contract) ---------------- */

/**
 * Fallback fold over the loaded chat nodes, used only until the host
 * projection arrives.
 * @param nodes - loaded chat nodes of the current Session.
 * @returns figures shaped like the projection's view.
 */
export function foldNodes(nodes) {
  let llmMs = 0
  let toolMs = 0
  let askMs = 0
  let asks = 0
  let toolCalls = 0
  let steps = 0
  const tools = {}
  const turns = new Set()
  for (const node of nodes) {
    if (node === null || typeof node !== 'object') continue
    if (node.kind === 'tool-result') {
      if (node.callTime === null || node.callTime === undefined) continue
      const delta = Number(node.time) - Number(node.callTime)
      const ms = Number.isFinite(delta) ? Math.max(0, delta) : 0
      toolCalls += 1
      const name = node.name || node.call?.name || '(unnamed)'
      if (name === 'ask_user_question') {
        askMs += ms
        asks += 1
        continue
      }
      toolMs += ms
      const row = Object.prototype.hasOwnProperty.call(tools, name)
        ? tools[name]
        : { calls: 0, ms: 0, maxMs: 0, errors: 0 }
      tools[name] = {
        calls: row.calls + 1,
        ms: row.ms + ms,
        maxMs: Math.max(row.maxMs, ms),
        errors: row.errors + (node.isError === true ? 1 : 0),
      }
      continue
    }
    if (node.kind !== 'assistant') continue
    steps += 1
    if (typeof node.turn === 'number') turns.add(node.turn)
    const timing = node.timing
    if (timing === undefined || timing === null) continue
    if (timing.stepStartTime !== null && timing.stepStartTime !== undefined) {
      const llmDelta = Number(timing.completedTime) - Number(timing.stepStartTime)
      if (Number.isFinite(llmDelta)) {
        llmMs += Math.max(0, llmDelta)
      }
    }
  }
  // The window carries no step/end event, so a closed step is recovered as
  // its model span plus the tool spans (and question waits excluded from
  // aiWorkingMs, matching the host projection).
  const aiWorkingMs = llmMs + toolMs
  const busyMs = aiWorkingMs + askMs
  return {
    aiWorkingMs,
    busyMs,
    llmMs,
    toolMs,
    askMs,
    asks,
    toolCalls,
    steps,
    turns: turns.size,
    tools,
    approvals: 0,
    approvalMs: 0,
    approvalByTool: {},
    openStep: null,
  }
}

export function PowerToysBadge({ useProjection, useChat }) {
  const enabled = useFeatureEnabled('duration')
  const hubMode = useHubMode()
  const concealed = useSlotConcealed('duration')
  const stats = useProjection('powertoysStats')
  const nodes = typeof useChat === 'function' ? useChat(s => s?.legacy?.nodes ?? s?.nodes) : undefined
  const fallback = useMemo(
    () => enabled && (stats === undefined || stats === null) && typeof nodes?.values === 'function'
      ? foldNodes(nodes.values())
      : null,
    [enabled, stats, nodes],
  )
  const source = stats ?? fallback
  const openStep = source?.openStep ?? null

  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!enabled || openStep === null) return undefined
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [enabled, openStep === null ? null : openStep.start])

  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState('session')
  const [globalStats, setGlobalStats] = useState(null)
  const [globalBusy, setGlobalBusy] = useState(false)
  const anchorRef = useRef(null)
  const panelRef = useRef(null)
  const [pos, setPos] = useState(null)

  const liveStepMs = openStep === null ? 0 : Math.max(0, now - openStep.start)
  const workingMs = (source?.aiWorkingMs ?? 0) + liveStepMs

  useEffect(() => {
    if (!enabled && open) setOpen(false)
  }, [enabled, open])

  useEffect(() => {
    if (!enabled || !open || tab !== 'global') return undefined
    let cancelled = false
    setGlobalBusy(true)
    fetch(hostRouteUrl('powertoys/stats-summary?days=7'))
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!cancelled && data && data.ok) setGlobalStats(data)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setGlobalBusy(false)
      })
    return () => { cancelled = true }
  }, [enabled, open, tab])

  useEffect(() => {
    if (!enabled || !open) return undefined
    const place = () => {
      const anchor = anchorRef.current
      const panel = panelRef.current
      if (anchor === null || panel === null) return
      const box = anchor.getBoundingClientRect()
      const width = panel.offsetWidth
      const height = panel.offsetHeight
      const left = Math.min(Math.max(8, box.right - width), window.innerWidth - width - 8)
      const below = box.bottom + 8
      const top = below + height > window.innerHeight - 8
        ? Math.max(8, box.top - height - 8)
        : below
      setPos({ left, top })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [enabled, open])

  useEffect(() => {
    if (!enabled || !open) return undefined
    const onDown = event => {
      const inPanel = panelRef.current?.contains(event.target) === true
      const inAnchor = anchorRef.current?.contains(event.target) === true
      if (!inPanel && !inAnchor) setOpen(false)
    }
    const onKey = event => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [enabled, open])

  const tools = useMemo(() => {
    const approvalByTool = source?.approvalByTool ?? {}
    const rows = Object.entries(source?.tools ?? {}).map(([tool, value]) => {
      const waitMs = approvalByTool[tool]?.ms ?? 0
      return {
        tool,
        calls: value.calls ?? 0,
        rawMs: value.ms ?? 0,
        waitMs,
        execMs: Math.max(0, (value.ms ?? 0) - waitMs),
      }
    })
    rows.sort((a, b) => (b.execMs - a.execMs) || (b.calls - a.calls))
    return rows
  }, [source?.tools, source?.approvalByTool])

  const toolCallsShown = useMemo(
    () => tools.reduce((sum, item) => sum + item.calls, 0),
    [tools],
  )

  if (!enabled || hubMode) return null

  if (source === undefined || source === null) {
    // Neither the projection nor the window fold has data yet. Show a
    // placeholder instead of vanishing, so a missing number is visible.
    return React.createElement('button', {
      type: 'button',
      className: 'dsh-powertoys-badge',
      'data-pt-flight-id': 'duration',
      style: concealed ? { visibility: 'hidden' } : undefined,
      'data-live': 'false',
      title: '会话耗时：正在读取…',
      disabled: true,
    },
      React.createElement('span', { className: 'dsh-powertoys-dot' }),
      React.createElement('span', null, '—'),
    )
  }

  const badge = React.createElement('button', {
    ref: anchorRef,
    type: 'button',
    className: 'dsh-powertoys-badge',
    'data-pt-flight-id': 'duration',
    style: concealed ? { visibility: 'hidden' } : undefined,
    'data-live': openStep === null ? 'false' : 'true',
    title: '本会话 AI 实际工作时长（不含等待你审批和回答的时间）',
    'aria-expanded': open,
    'aria-controls': open ? PANEL_ID : undefined,
    onClick: () => setOpen(value => !value),
  },
    React.createElement('span', { className: 'dsh-powertoys-dot' }),
    React.createElement('span', null, span(workingMs)),
  )

  if (!open) return badge

  const approvalMs = source.approvalMs ?? 0
  const askMs = source.askMs ?? 0
  const toolMs = source.toolMs ?? 0
  const modelMs = source.llmMs ?? 0

  const row = (label, ms, hint) => [
    React.createElement('dt', { key: `l:${label}`, title: hint }, label),
    React.createElement('dd', { key: `v:${label}`, 'data-zero': ms === 0 ? 'true' : 'false' }, precise(ms)),
  ]

  const renderGlobalOverview = () => {
    if (globalBusy && globalStats === null) {
      return React.createElement('div', { className: 'dsh-powertoys-note' }, '正在汇总最近 7 天 AI 工作时长…')
    }
    if (globalStats === null) {
      return React.createElement('div', { className: 'dsh-powertoys-note' }, '暂未获取到汇总数据，请重启 DSH 后重试。')
    }
    const daily = Array.isArray(globalStats.daily) ? globalStats.daily : []
    const maxMs = Math.max(1, ...daily.map(d => d.workMs || 0))
    const barW = 28
    const gap = 10
    const chartW = Math.max(220, daily.length * (barW + gap))
    const chartH = 74

    return React.createElement('div', { 'data-powertoys-global-stats': 'true' },
      React.createElement('dl', { className: 'dsh-powertoys-rows', style: { marginTop: '6px' } },
        React.createElement('dt', null, '今日活跃'),
        React.createElement('dd', null, `${span(globalStats.today?.workMs ?? 0)} · ${globalStats.today?.turns ?? 0} 轮`),
        React.createElement('dt', null, '近 7 天'),
        React.createElement('dd', null, `${span(globalStats.week?.workMs ?? 0)} · ${globalStats.week?.turns ?? 0} 轮`),
        React.createElement('dt', null, '历史累计'),
        React.createElement('dd', null, `${span(globalStats.allTime?.workMs ?? 0)} · ${globalStats.allTime?.sessions ?? 0} 会话`),
      ),
      daily.length > 0
        ? React.createElement('div', { style: { marginTop: '10px' } },
            React.createElement('div', { className: 'dsh-powertoys-sec' }, '近 7 日 AI 实际工作时长'),
            React.createElement('svg', {
              viewBox: `0 0 ${chartW} ${chartH + 18}`,
              width: '100%',
              height: 92,
              role: 'img',
              'aria-label': '近 7 日 AI 工作时长柱状图',
            },
              ...daily.map((d, idx) => {
                const h = d.workMs > 0 ? Math.max(5, Math.round((d.workMs / maxMs) * chartH)) : 2
                const x = idx * (barW + gap) + 4
                const y = chartH - h
                return React.createElement('g', { key: d.date },
                  React.createElement('rect', {
                    x,
                    y,
                    width: barW,
                    height: h,
                    rx: 5,
                    fill: d.workMs > 0 ? '#d97706' : 'rgba(148,163,184,0.28)',
                  }),
                  React.createElement('text', {
                    x: x + barW / 2,
                    y: chartH + 13,
                    textAnchor: 'middle',
                    fontSize: '9.5',
                    fill: 'currentColor',
                    opacity: 0.68,
                  }, String(d.date || '').slice(5)),
                )
              }),
            ),
          )
        : null,
      Array.isArray(globalStats.topSessions) && globalStats.topSessions.length > 0
        ? React.createElement('div', null,
            React.createElement('div', { className: 'dsh-powertoys-sec' }, '最耗时活跃会话 Top 5'),
            React.createElement('div', { className: 'dsh-powertoys-tools' },
              React.createElement('span', { className: 'n', style: { opacity: .5 } }, '会话'),
              React.createElement('span', { className: 'c' }, '轮次'),
              React.createElement('span', { className: 't', style: { opacity: .5 } }, '工作时长'),
              ...globalStats.topSessions.flatMap(s => [
                React.createElement('span', {
                  key: `sn:${s.sessionId}`,
                  className: 'n',
                  title: `${s.title}${s.workspace ? ` (${s.workspace})` : ''}`,
                }, s.title),
                React.createElement('span', { key: `sc:${s.sessionId}`, className: 'c' }, String(s.turns ?? 0)),
                React.createElement('span', { key: `st:${s.sessionId}`, className: 't' }, span(s.workMs ?? 0)),
              ]),
            ),
          )
        : null,
    )
  }

  const panel = React.createElement('div', {
    ref: panelRef,
    id: PANEL_ID,
    className: 'dsh-powertoys-panel',
    role: 'dialog',
    'aria-label': '会话耗时分解',
    style: pos === null ? { right: 26, top: 56 } : { left: pos.left, top: pos.top },
  },
    React.createElement('div', { className: 'dsh-powertoys-title' },
      React.createElement('span', null, tab === 'global' ? 'AI 效率总览' : 'AI 工作时长'),
      React.createElement('div', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center' } },
        React.createElement('button', {
          type: 'button',
          className: 'dsh-powertoys-outline-filter',
          'data-active': tab === 'session' ? 'true' : 'false',
          onClick: () => setTab('session'),
        }, '本会话'),
        React.createElement('button', {
          type: 'button',
          className: 'dsh-powertoys-outline-filter',
          'data-active': tab === 'global' ? 'true' : 'false',
          onClick: () => setTab('global'),
        }, '7 日总览'),
      ),
    ),
    tab === 'global'
      ? renderGlobalOverview()
      : React.createElement(React.Fragment, null,
          React.createElement('div', { className: 'dsh-powertoys-hero' },
            React.createElement('b', null, precise(workingMs)),
            React.createElement('span', null,
              openStep === null
                ? `${source.turns ?? 0} 轮 · ${source.steps ?? 0} 步（不含等待你审批和回答的时间）`
                : '进行中：已计入当前步骤'),
          ),
          React.createElement('dl', { className: 'dsh-powertoys-rows' },
            [
              row('模型输出', modelMs, '模型思考与输出耗时'),
              row('工具执行', toolMs, '工具执行耗时（不含等待）'),
              row('等待你审批', approvalMs, '等待审批耗时'),
              askMs > 0 ? row('等待你回答', askMs, '等待回答耗时') : null,
              row('步骤总跨度', source.busyMs ?? 0, '步骤总耗时（含等待）'),
            ].filter(part => part !== null).flat(),
          ),
          (approvalMs > 0 || askMs > 0)
            ? React.createElement('div', { className: 'dsh-powertoys-wait' },
              `已扣除等待时间 ${precise(approvalMs + askMs)}（审批 ${precise(approvalMs)}，回答 ${precise(askMs)}）。`)
            : null,
          tools.length > 0
            ? React.createElement('div', null,
              React.createElement('div', { className: 'dsh-powertoys-sec' }, `工具明细 · ${toolCallsShown} 次`),
              React.createElement('div', { className: 'dsh-powertoys-tools' },
                React.createElement('span', { className: 'n', style: { opacity: .5 } }, '名称'),
                React.createElement('span', { className: 'c' }, '次数'),
                React.createElement('span', { className: 't', style: { opacity: .5 } }, '总耗时'),
                ...tools.slice(0, 14).flatMap(({ tool, calls, rawMs, waitMs, execMs }) => [
                  React.createElement('span', {
                    key: `n:${tool}`,
                    className: 'n',
                    title: waitMs > 0
                      ? `${tool}（原始 ${precise(rawMs)}，已扣审批 ${precise(waitMs)}）`
                      : tool,
                  }, tool),
                  React.createElement('span', { key: `c:${tool}`, className: 'c' }, String(calls)),
                  React.createElement('span', { key: `t:${tool}`, className: 't' }, precise(execMs)),
                ]),
              ),
            )
            : null,
          React.createElement('div', { className: 'dsh-powertoys-note' },
            '统计基于完整会话记录，不受翻页或刷新影响；工具耗时已扣除等待时间。'),
        ),
  )

  return React.createElement(React.Fragment, null, badge, panel)
}
