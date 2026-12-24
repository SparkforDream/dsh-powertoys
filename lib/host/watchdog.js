// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Host module: read-only side-channel Watchdog (`/powertoys/watchdog/*`).
 *
 * Listens passively to DSH's official broadcast events:
 *   - `agent/assistant-stream` (in-flight `reasoning-delta` / `text-delta` frames)
 *   - `session/event`          (durable `tool/call`, `tool/result`, `turn/start`, `turn/end`)
 *   - `session/disposed`       (cleanup)
 *
 * NEVER intercepts `llm/stream` and NEVER aborts or mutates any model stream,
 * keeping 100% compatibility with other DSH plugins.
 */
import {
  DEFAULT_WATCHDOG_CONFIG,
  MAX_ACTIVE_GAP_MS,
  MAX_BUFFER_CHARS,
  TAIL_WINDOW_CHARS,
  buildToolSignature,
  countCharStats,
  evaluateReasoningWindow,
  evaluateTextWindow,
  evaluateToolLoop,
  evaluateTurnChurn,
  sanitizeWatchdogConfig,
} from './watchdog-detector.js'
import { rejectUnauthorizedHostRequest } from './auth.js'

const WATCHDOG_STATE_ROUTE = '/powertoys/watchdog/state'
const WATCHDOG_STREAM_ROUTE = '/powertoys/watchdog/stream'
const WATCHDOG_CONFIG_ROUTE = '/powertoys/watchdog/config'
const WATCHDOG_DISMISS_ROUTE = '/powertoys/watchdog/dismiss'

const MAX_TRACKED_SESSIONS = 128
const MAX_TOOL_HISTORY = 32
const MAX_DISMISSED_KEYS = 32
const MAX_RECENT_HISTORY = 10
const EVAL_MIN_CHARS_DELTA = 280
const EVAL_MIN_INTERVAL_MS = 1200
const TEXT_RELEASE_CHARS = 16
const MAX_BODY_BYTES = 16 * 1024

function alertCategory(kind) {
  const k = String(kind || '')
  if (k.startsWith('text-')) return 'text'
  if (k.startsWith('tool-')) return 'tool'
  if (k.startsWith('turn-')) return 'turn'
  if (k.startsWith('context-')) return 'context_rot'
  return 'reasoning'
}

function sendJson(res, statusCode, body) {
  res.statusCode = statusCode
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', chunk => {
      total += chunk.length
      if (total > MAX_BODY_BYTES) {
        reject(new Error('body-too-large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({})
        return
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        resolve(parsed && typeof parsed === 'object' ? parsed : {})
      } catch {
        reject(new Error('invalid-json'))
      }
    })
    req.on('error', err => reject(err))
  })
}

function sessionMeta(session) {
  if (!session || typeof session !== 'object') return { id: '', title: '', isSubagent: false }
  const id = typeof session.id === 'string' ? session.id : ''
  const title = (typeof session.header?.title === 'string' && session.header.title.trim())
    || (typeof session.title === 'string' && session.title.trim())
    || ''
  const isSubagent = session.header?.parentSession !== undefined && session.header?.parentSession !== null
  return { id, title, isSubagent }
}

function extractUserTitleHint(eventData) {
  const raw = eventData?.content ?? eventData?.message?.content
  if (typeof raw === 'string') return raw.split(/\r?\n/)[0].trim().slice(0, 48)
  if (Array.isArray(raw)) {
    for (const b of raw) {
      if (b && typeof b === 'object' && b.type === 'text' && typeof b.text === 'string' && b.text.trim()) {
        return b.text.split(/\r?\n/)[0].trim().slice(0, 48)
      }
    }
  }
  return ''
}

function extractToolResultStatus(eventData) {
  const msg = eventData?.message
  const blocks = Array.isArray(msg?.content) ? msg.content : []
  const tr = blocks.find(b => b !== null && typeof b === 'object' && b.type === 'tool-result')
  const callId = String(
    tr?.toolCallId
    ?? msg?.toolCallId
    ?? msg?.source?.callId
    ?? eventData?.callId
    ?? ''
  )
  const isError = tr?.isError === true || msg?.isError === true || eventData?.isError === true
  let preview = ''
  const raw = tr?.content ?? msg?.content ?? eventData?.content ?? eventData?.output
  if (typeof raw === 'string') {
    preview = raw.trim().slice(0, 140)
  } else if (Array.isArray(raw)) {
    for (const b of raw) {
      if (b && typeof b === 'object' && b.type === 'text' && typeof b.text === 'string' && b.text.trim()) {
        preview = b.text.trim().slice(0, 140)
        break
      }
    }
  }
  return { callId, isError, preview }
}

function formatArgPreview(rawArgs) {
  if (typeof rawArgs === 'string') return rawArgs.replace(/\s+/g, ' ').trim().slice(0, 120)
  if (rawArgs === null || rawArgs === undefined) return ''
  try {
    return JSON.stringify(rawArgs).slice(0, 120)
  } catch {
    return ''
  }
}

/**
 * Best-effort file path extraction from a tool call's arguments, used for the
 * "same file edited over and over" context-rot signal.
 */
function extractToolFilePath(rawArgs) {
  let args = rawArgs
  if (typeof args === 'string') {
    try {
      args = JSON.parse(args)
    } catch {
      return ''
    }
  }
  if (args === null || typeof args !== 'object') return ''
  for (const key of ['path', 'file', 'file_path', 'filePath', 'target', 'filename']) {
    const value = args[key]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}

function severityRank(severity) {
  return severity === 'critical' ? 2 : (severity === 'warning' ? 1 : 0)
}

export const DEFAULT_CONTEXT_HEALTH_THRESHOLDS = Object.freeze({
  warnTurns: 25,
  highTurns: 45,
  consecutiveFailures: 3,
  fileChurn: 5,
})

/**
 * Pure context-rot ("上下文腐烂") health evaluator.
 *
 * Three independent dimensions:
 *   - long conversation    : `turnCount` ≥ warnTurns (medium) / highTurns (high)
 *   - repeated tool errors : `consecutiveToolFailures` ≥ consecutiveFailures (high)
 *   - same-file thrashing  : `maxFileChurnCount` ≥ fileChurn (medium)
 *
 * Never throws; missing/invalid inputs are treated as 0.
 *
 * @param {{ turnCount?: number, consecutiveToolFailures?: number, maxFileChurnCount?: number }} stats
 * @param {{ warnTurns?: number, highTurns?: number, consecutiveFailures?: number, fileChurn?: number }} [thresholds]
 * @returns {{ healthy: boolean, severity: 'none'|'medium'|'high', reasons: string[], suggestion: string }}
 */
export function evaluateContextHealth(stats = {}, thresholds = {}) {
  const warnTurns = Number.isFinite(thresholds.warnTurns)
    ? thresholds.warnTurns
    : DEFAULT_CONTEXT_HEALTH_THRESHOLDS.warnTurns
  const highTurns = Number.isFinite(thresholds.highTurns)
    ? thresholds.highTurns
    : DEFAULT_CONTEXT_HEALTH_THRESHOLDS.highTurns
  const consecutiveFailures = Number.isFinite(thresholds.consecutiveFailures)
    ? thresholds.consecutiveFailures
    : DEFAULT_CONTEXT_HEALTH_THRESHOLDS.consecutiveFailures
  const fileChurn = Number.isFinite(thresholds.fileChurn)
    ? thresholds.fileChurn
    : DEFAULT_CONTEXT_HEALTH_THRESHOLDS.fileChurn

  const turnCount = Number.isFinite(Number(stats?.turnCount)) ? Math.max(0, Number(stats.turnCount)) : 0
  const failures = Number.isFinite(Number(stats?.consecutiveToolFailures))
    ? Math.max(0, Number(stats.consecutiveToolFailures))
    : 0
  const churnCount = Number.isFinite(Number(stats?.maxFileChurnCount))
    ? Math.max(0, Number(stats.maxFileChurnCount))
    : 0

  const reasons = []
  let severity = 'none'

  if (turnCount >= highTurns) {
    severity = 'high'
    reasons.push(`当前会话已累计 ${turnCount} 轮，上下文窗口已被大量历史证据占满`)
  } else if (turnCount >= warnTurns) {
    severity = 'medium'
    reasons.push(`当前会话已累计 ${turnCount} 轮，长上下文容易让模型忽略早期约定`)
  }

  if (failures >= consecutiveFailures) {
    severity = 'high'
    reasons.push(`工具连续失败 ${failures} 次，模型可能滞留错误轨迹`)
  }

  if (churnCount >= fileChurn) {
    if (severity === 'none') severity = 'medium'
    reasons.push(`同一批文件被反复修改 ${churnCount} 次，说明目标未收敛`)
  }

  const healthy = severity === 'none'
  const suggestion = healthy
    ? ''
    : '建议先一键导出 Obsidian 交接笔记，再新开会话继续推进。'
  return { healthy, severity, reasons, suggestion }
}

/**
 * Create the pure in-memory Watchdog monitor bound to a Cordis context.
 */
export function createWatchdogMonitor(ctx, options = {}) {
  const nowFn = options.now ?? (() => Date.now())
  let config = sanitizeWatchdogConfig(options.config ?? DEFAULT_WATCHDOG_CONFIG)
  const sessions = new Map() // sessionId -> SessionTrack
  const listeners = new Set()
  const recentHistory = []
  let alertSeq = 0
  let totalAlertsRaised = 0

  function makeAttempt(attemptId, turn, step) {
    return {
      attemptId,
      turn,
      step,
      tailWindow: '',
      totalChars: 0,
      totalCjk: 0,
      activeMs: 0,
      firstReasoningAt: 0,
      lastChunkAt: 0,
      lastEvalChars: 0,
      lastEvalAt: 0,
      countedStep: false,
      lastTurnTokens: 0,
      textChars: 0,
      textTailWindow: '',
      textTotalChars: 0,
      lastTextEvalChars: 0,
      lastTextEvalAt: 0,
    }
  }

  function resetTurnCounters(track) {
    track.toolHistory = []
    track.turnReasoningTokens = 0
    track.turnReasoningSteps = 0
    track.turnToolCalls = 0
    track.turnErrorCalls = 0
  }

  function turnStatsOf(track) {
    return {
      reasoningTokens: track.turnReasoningTokens,
      reasoningSteps: track.turnReasoningSteps,
      toolCalls: track.turnToolCalls,
      errorCalls: track.turnErrorCalls,
    }
  }

  function maxFileChurnOf(track) {
    let max = 0
    for (const count of track.fileChurnCounts.values()) {
      if (count > max) max = count
    }
    return max
  }

  /**
   * Evaluate and surface a gentle, deduplicated `context_rot` alert.
   * The same session only raises one context-rot alert per severity level:
   * `track.dismissedKeys` keeps `context:medium` / `context:high` from
   * re-notifying on every subsequent tool call.
   */
  function evaluateAndRaiseContextRot(track) {
    if (!config.enabled || config.contextRotEnabled === false) return
    // Hosts emit both `user/message` and `turn/start`; take the max so we
    // never double-count, and still progress if only one of them is emitted.
    const turnCount = Math.max(track.turn, track.userMessageCount)
    const health = evaluateContextHealth({
      turnCount,
      consecutiveToolFailures: track.consecutiveToolFailures,
      maxFileChurnCount: maxFileChurnOf(track),
    })
    if (health.healthy) return
    const severity = health.severity === 'high' ? 'critical' : 'warning'
    const level = health.severity === 'high' ? 2 : 1
    // One gentle alert per severity tier per session: never re-notify the same
    // tier on every following tool call, only escalate medium -> high.
    if (level <= track.contextRotLevel) return
    if (track.activeAlert !== null && track.activeAlert.kind === 'context-rot'
      && track.activeAlert.severity === severity) {
      return
    }
    track.contextRotLevel = level
    const dismissKey = `context:${health.severity}`
    if (track.dismissedKeys.has(dismissKey)) return
    const summaryParts = [...health.reasons]
    if (health.suggestion) summaryParts.push(health.suggestion)
    raiseAlert(track, {
      kind: 'context-rot',
      severity,
      title: health.severity === 'high' ? '上下文健康预警（建议交接）' : '上下文健康温和提醒',
      summary: summaryParts.join('；'),
      excerpt: health.reasons[0] || '',
      metrics: {
        turnCount,
        consecutiveToolFailures: track.consecutiveToolFailures,
        maxFileChurnCount: maxFileChurnOf(track),
        suggestion: health.suggestion,
      },
    }, dismissKey, '')
  }

  function ensureTrack(meta) {
    let track = sessions.get(meta.id)
    if (!track) {
      if (sessions.size >= MAX_TRACKED_SESSIONS) {
        const oldestKey = sessions.keys().next().value
        if (oldestKey !== undefined) sessions.delete(oldestKey)
      }
      track = {
        id: meta.id,
        title: meta.title || '',
        isSubagent: meta.isSubagent,
        turn: 0,
        mutedTurn: -1,
        attempt: null,
        toolHistory: [],
        turnReasoningTokens: 0,
        turnReasoningSteps: 0,
        turnToolCalls: 0,
        turnErrorCalls: 0,
        activeAlert: null,
        dismissedKeys: new Set(),
        // v1.1.0 context-rot health trackers (per session)
        userMessageCount: 0,
        consecutiveToolFailures: 0,
        fileChurnCounts: new Map(),
        contextRotLevel: 0,
      }
      sessions.set(meta.id, track)
    } else {
      if (meta.title) track.title = meta.title
      if (meta.isSubagent) track.isSubagent = true
    }
    return track
  }

  function rememberDismissed(track, key) {
    if (!key) return
    track.dismissedKeys.add(key)
    while (track.dismissedKeys.size > MAX_DISMISSED_KEYS) {
      const oldest = track.dismissedKeys.values().next().value
      if (oldest === undefined) break
      track.dismissedKeys.delete(oldest)
    }
  }

  function snapshot() {
    const alerts = []
    let activeStreams = 0
    let mutedSessions = 0
    for (const track of sessions.values()) {
      if (track.activeAlert !== null) alerts.push(track.activeAlert)
      if (track.attempt !== null) activeStreams += 1
      if (track.mutedTurn === track.turn) mutedSessions += 1
    }
    alerts.sort((a, b) => severityRank(b.severity) - severityRank(a.severity) || b.detectedAt - a.detectedAt)
    return {
      ok: true,
      alerts,
      config: { ...config },
      stats: {
        trackedSessions: sessions.size,
        activeStreams,
        totalAlertsRaised,
        mutedSessions,
      },
      recentHistory: recentHistory.slice(),
    }
  }

  function emitSnapshot() {
    if (listeners.size === 0) return
    const snap = snapshot()
    for (const listener of listeners) {
      try {
        listener(snap)
      } catch {
        // ignore broken subscriber
      }
    }
  }

  function clearAlert(track, filterFn = null) {
    if (track.activeAlert === null) return false
    if (filterFn && !filterFn(track.activeAlert)) return false
    track.activeAlert = null
    emitSnapshot()
    return true
  }

  function raiseAlert(track, result, dismissKey, attemptId) {
    if (!result || !config.enabled) return
    if (track.mutedTurn === track.turn) return
    if (dismissKey && track.dismissedKeys.has(dismissKey)) return

    const prev = track.activeAlert
    const now = nowFn()
    const tStats = turnStatsOf(track)
    // Keep existing critical alert unless replaced by another critical with different kind;
    // upgrade warning -> critical immediately with a fresh id so sound triggers.
    if (prev !== null) {
      const prevRank = severityRank(prev.severity)
      const nextRank = severityRank(result.severity)
      if (prevRank > nextRank) return
      if (prev.dismissKey === dismissKey && prev.severity === result.severity && prev.kind === result.kind) {
        // Refresh summary/metrics in-place without generating a new alert id
        track.activeAlert = {
          ...prev,
          summary: result.summary,
          excerpt: result.excerpt || prev.excerpt,
          metrics: result.metrics,
          turnStats: tStats,
          updatedAt: now,
        }
        emitSnapshot()
        return
      }
    }

    alertSeq += 1
    totalAlertsRaised += 1
    const nextAlert = {
      id: `wd-${now}-${alertSeq}`,
      sessionId: track.id,
      sessionTitle: track.title || track.id.slice(0, 12),
      isSubagent: track.isSubagent,
      attemptId: attemptId || '',
      dismissKey,
      category: alertCategory(result.kind),
      severity: result.severity,
      kind: result.kind,
      title: result.title,
      summary: result.summary,
      excerpt: result.excerpt || '',
      metrics: result.metrics || {},
      turnStats: tStats,
      detectedAt: now,
      updatedAt: now,
    }
    track.activeAlert = nextAlert
    recentHistory.unshift({
      id: nextAlert.id,
      sessionTitle: nextAlert.sessionTitle,
      category: nextAlert.category,
      severity: nextAlert.severity,
      kind: nextAlert.kind,
      title: nextAlert.title,
      summary: nextAlert.summary,
      detectedAt: now,
    })
    if (recentHistory.length > MAX_RECENT_HISTORY) recentHistory.length = MAX_RECENT_HISTORY
    emitSnapshot()
  }

  function handleStreamFrame(payload) {
    if (!payload || typeof payload !== 'object') return
    const frame = payload.frame
    if (!frame || typeof frame !== 'object') return
    const meta = sessionMeta(payload.agent?.session)
    if (!meta.id) return

    const track = ensureTrack(meta)
    const type = frame.type
    const now = nowFn()

    if (type === 'end') {
      track.attempt = null
      clearAlert(track, a => a.kind.startsWith('reasoning-') || a.kind.startsWith('text-'))
      return
    }

    const attemptId = typeof frame.attemptId === 'string' ? frame.attemptId : ''
    if (!attemptId) return

    if (type === 'start') {
      if (Number.isSafeInteger(frame.turn)) track.turn = frame.turn
      track.attempt = makeAttempt(
        attemptId,
        Number.isSafeInteger(frame.turn) ? frame.turn : track.turn,
        Number.isSafeInteger(frame.step) ? frame.step : 0,
      )
      clearAlert(track, a => a.kind.startsWith('reasoning-') || a.kind.startsWith('text-'))
      return
    }

    if (type !== 'chunk') return
    const chunk = frame.chunk
    if (!chunk || typeof chunk !== 'object') return

    // Lazily create attempt if listener attached mid-stream
    if (!track.attempt || track.attempt.attemptId !== attemptId) {
      track.attempt = makeAttempt(attemptId, track.turn, 0)
    }

    const att = track.attempt

    if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
      const nonWs = chunk.text.replace(/\s+/g, '').length
      att.textChars += nonWs
      if (att.textChars >= TEXT_RELEASE_CHARS) {
        clearAlert(track, a => a.kind.startsWith('reasoning-'))
      }
      if (chunk.text.length > 0) {
        att.textTotalChars += chunk.text.length
        att.textTailWindow += chunk.text
        if (att.textTailWindow.length > MAX_BUFFER_CHARS) {
          att.textTailWindow = att.textTailWindow.slice(-TAIL_WINDOW_CHARS)
        }
        if (config.enabled && config.detectTextLoop) {
          const delta = att.textTotalChars - att.lastTextEvalChars
          const elapsed = now - att.lastTextEvalAt
          if (delta >= EVAL_MIN_CHARS_DELTA || elapsed >= EVAL_MIN_INTERVAL_MS) {
            att.lastTextEvalChars = att.textTotalChars
            att.lastTextEvalAt = now
            const textRes = evaluateTextWindow(
              { tailWindow: att.textTailWindow, totalChars: att.textTotalChars },
              config,
            )
            if (textRes !== null) {
              const dismissKey = `text:${att.attemptId}:${textRes.severity}`
              raiseAlert(track, textRes, dismissKey, att.attemptId)
            }
          }
        }
      }
      return
    }

    if (chunk.type !== 'reasoning-delta' || typeof chunk.text !== 'string' || chunk.text.length === 0) {
      return
    }

    if (!att.countedStep) {
      att.countedStep = true
      track.turnReasoningSteps += 1
    }

    if (att.firstReasoningAt === 0) {
      att.firstReasoningAt = now
    } else if (att.lastChunkAt > 0) {
      const gap = now - att.lastChunkAt
      if (gap > 0 && gap <= MAX_ACTIVE_GAP_MS) att.activeMs += gap
    }
    att.lastChunkAt = now

    const stats = countCharStats(chunk.text)
    att.totalChars += stats.chars
    att.totalCjk += stats.cjk
    att.tailWindow += chunk.text
    if (att.tailWindow.length > MAX_BUFFER_CHARS) {
      att.tailWindow = att.tailWindow.slice(-TAIL_WINDOW_CHARS)
    }

    const nonCjk = att.totalChars - att.totalCjk
    const estTokens = Math.round(att.totalCjk * 0.75 + nonCjk * 0.25)
    if (estTokens > att.lastTurnTokens) {
      track.turnReasoningTokens += estTokens - att.lastTurnTokens
      att.lastTurnTokens = estTokens
    }

    if (!config.enabled) return

    const charsSinceEval = att.totalChars - att.lastEvalChars
    const msSinceEval = now - att.lastEvalAt
    if (charsSinceEval < EVAL_MIN_CHARS_DELTA && msSinceEval < EVAL_MIN_INTERVAL_MS) return

    att.lastEvalChars = att.totalChars
    att.lastEvalAt = now

    const result = evaluateReasoningWindow(
      {
        tailWindow: att.tailWindow,
        totalChars: att.totalChars,
        estTokens,
        activeMs: att.activeMs,
      },
      config,
    )
    if (result !== null) {
      // Allow warning -> critical escalation even if user only dismissed the warning
      const dismissKey = `reasoning:${att.attemptId}:${result.severity}`
      raiseAlert(track, result, dismissKey, att.attemptId)
      return
    }

    const churnRes = evaluateTurnChurn(turnStatsOf(track), config)
    if (churnRes !== null) {
      const dismissKey = `turn:${track.turn}:${churnRes.kind}`
      raiseAlert(track, churnRes, dismissKey, att.attemptId)
    }
  }

  function handleSessionEvent(session, event) {
    if (!event || typeof event.type !== 'string') return
    const meta = sessionMeta(session)
    if (!meta.id) return
    const track = ensureTrack(meta)

    if (event.type === 'user/message') {
      if (!track.title) {
        const hint = extractUserTitleHint(event.data)
        if (hint) track.title = hint
      }
      resetTurnCounters(track)
      // A new user message resets the consecutive-failure and file-churn
      // signals; the session's accumulated turn count keeps growing.
      track.userMessageCount += 1
      track.consecutiveToolFailures = 0
      track.fileChurnCounts.clear()
      clearAlert(track, a => a.kind !== 'context-rot')
      evaluateAndRaiseContextRot(track)
      return
    }

    if (event.type === 'turn/start') {
      track.turn += 1
      resetTurnCounters(track)
      clearAlert(track, a => a.kind !== 'context-rot')
      evaluateAndRaiseContextRot(track)
      return
    }

    if (event.type === 'turn/end') {
      track.attempt = null
      resetTurnCounters(track)
      clearAlert(track)
      return
    }

    if (event.type === 'tool/call') {
      // Tool call means the model exited pure reasoning/text and took action
      clearAlert(track, a => a.kind.startsWith('reasoning-') || a.kind.startsWith('text-'))
      const name = String(event.data?.name ?? '(tool)')
      const callId = String(event.data?.callId ?? '')
      const sig = buildToolSignature(name, event.data?.arguments)
      track.turnToolCalls += 1
      track.toolHistory.push({
        callId,
        name,
        sig,
        argPreview: formatArgPreview(event.data?.arguments),
        // Same-step siblings are one decision fanned out in parallel, not a
        // repeat. The detector skips them when counting a streak.
        turn: Number(event.data?.turn),
        step: Number(event.data?.step),
        settled: false,
        isError: false,
        errorPreview: '',
      })
      if (track.toolHistory.length > MAX_TOOL_HISTORY) {
        track.toolHistory.splice(0, track.toolHistory.length - MAX_TOOL_HISTORY)
      }
      {
        // Same-file churn: count repeated writes/edits to one path.
        const filePath = extractToolFilePath(event.data?.arguments)
        if (filePath) {
          track.fileChurnCounts.set(filePath, (track.fileChurnCounts.get(filePath) || 0) + 1)
        }
        evaluateAndRaiseContextRot(track)
      }
      if (config.enabled) {
        const res = evaluateToolLoop(track.toolHistory, config)
        if (res !== null) {
          const keySuffix = res.metrics?.chain || name
          const dismissKey = `tool:${track.turn}:${res.kind}:${keySuffix}`
          raiseAlert(track, res, dismissKey, '')
        } else {
          const churnRes = evaluateTurnChurn(turnStatsOf(track), config)
          if (churnRes !== null) {
            const dismissKey = `turn:${track.turn}:${churnRes.kind}`
            raiseAlert(track, churnRes, dismissKey, '')
          }
        }
      }
      return
    }

    if (event.type === 'tool/result') {
      const info = extractToolResultStatus(event.data)
      let target = null
      if (info.callId) {
        for (let i = track.toolHistory.length - 1; i >= 0; i -= 1) {
          if (track.toolHistory[i].callId === info.callId) {
            target = track.toolHistory[i]
            break
          }
        }
      }
      if (!target && track.toolHistory.length > 0) {
        for (let i = track.toolHistory.length - 1; i >= 0; i -= 1) {
          if (!track.toolHistory[i].settled) {
            target = track.toolHistory[i]
            break
          }
        }
      }
      if (target) {
        target.settled = true
        target.isError = info.isError
        target.errorPreview = info.isError ? info.preview : ''
      }
      if (!info.isError) {
        track.consecutiveToolFailures = 0
        clearAlert(track, a => a.kind === 'tool-error-loop' || a.kind === 'tool-error-storm')
      } else {
        track.turnErrorCalls += 1
        track.consecutiveToolFailures += 1
        evaluateAndRaiseContextRot(track)
        if (config.enabled) {
          const res = evaluateToolLoop(track.toolHistory, config)
          if (res !== null) {
            const keySuffix = res.metrics?.chain || target?.name || 'storm'
            const dismissKey = `tool:${track.turn}:${res.kind}:${keySuffix}`
            raiseAlert(track, res, dismissKey, '')
          } else {
            const churnRes = evaluateTurnChurn(turnStatsOf(track), config)
            if (churnRes !== null) {
              const dismissKey = `turn:${track.turn}:${churnRes.kind}`
              raiseAlert(track, churnRes, dismissKey, '')
            }
          }
        }
      }
    }
  }

  function handleSessionDisposed(session) {
    const meta = sessionMeta(session)
    if (!meta.id) return
    const track = sessions.get(meta.id)
    if (!track) return
    const hadAlert = track.activeAlert !== null
    sessions.delete(meta.id)
    if (hadAlert) emitSnapshot()
  }

  const disposers = []
  if (ctx && typeof ctx.on === 'function') {
    disposers.push(ctx.on('agent/assistant-stream', handleStreamFrame))
    disposers.push(ctx.on('session/event', handleSessionEvent))
    disposers.push(ctx.on('session/disposed', handleSessionDisposed))
  }

  return {
    getSnapshot: snapshot,
    getConfig: () => ({ ...config }),
    setConfig(patch) {
      config = sanitizeWatchdogConfig({ ...config, ...(patch && typeof patch === 'object' ? patch : {}) })
      if (!config.enabled) {
        for (const track of sessions.values()) track.activeAlert = null
      }
      emitSnapshot()
      return { ...config }
    },
    dismiss(sessionId, alertId = '', scope = 'step') {
      const id = String(sessionId ?? '').trim()
      if (!id) return false
      const track = sessions.get(id)
      if (!track) return false
      if (scope === 'turn') {
        track.mutedTurn = track.turn
        if (track.activeAlert !== null) {
          rememberDismissed(track, track.activeAlert.dismissKey)
          track.activeAlert = null
        }
        emitSnapshot()
        return true
      }
      if (track.activeAlert === null) return false
      if (alertId && track.activeAlert.id !== alertId) return false
      rememberDismissed(track, track.activeAlert.dismissKey)
      // Dismissing a reasoning/text warning also silences lower/same severity for this attempt;
      // dismissing a critical silences both severities for this attempt.
      if (track.activeAlert.attemptId && track.activeAlert.severity === 'critical') {
        rememberDismissed(track, `reasoning:${track.activeAlert.attemptId}:warning`)
      }
      track.activeAlert = null
      emitSnapshot()
      return true
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    // Exposed for deterministic unit tests without mocking full Cordis event bus
    _handleStreamFrame: handleStreamFrame,
    _handleSessionEvent: handleSessionEvent,
    _handleSessionDisposed: handleSessionDisposed,
    dispose() {
      for (const off of disposers) {
        if (typeof off === 'function') off()
      }
      disposers.length = 0
      sessions.clear()
      listeners.clear()
    },
  }
}

/**
 * Register the passive Watchdog listener and its authenticated `/powertoys/watchdog/*` routes.
 */
export function registerWatchdogRoutes(ctx, options = {}) {
  const heartbeatMs = options.heartbeatMs ?? 25000
  const monitor = createWatchdogMonitor(ctx, options)

  if (typeof ctx.effect === 'function') {
    ctx.effect(() => () => monitor.dispose())
  }

  ctx.inject(['webServer', 'connection'], scope => {
    const rejected = (req, res, peer) => rejectUnauthorizedHostRequest(req, res, scope.connection, peer)

    const sseClients = new Set()
    const writeSse = (res, eventName, payload) => {
      try {
        res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`)
      } catch {
        sseClients.delete(res)
      }
    }

    const unsubMonitor = monitor.subscribe(snap => {
      for (const client of sseClients) writeSse(client, 'snapshot', snap)
    })

    let heartbeatTimer = null
    if (heartbeatMs > 0) {
      heartbeatTimer = setInterval(() => {
        for (const client of sseClients) {
          try {
            client.write(': ping\n\n')
          } catch {
            sseClients.delete(client)
          }
        }
      }, heartbeatMs)
      if (typeof heartbeatTimer.unref === 'function') heartbeatTimer.unref()
    }

    scope.effect(() => () => {
      unsubMonitor()
      if (heartbeatTimer !== null) clearInterval(heartbeatTimer)
      for (const client of sseClients) {
        try {
          client.end()
        } catch {
          // ignore
        }
      }
      sseClients.clear()
    })

    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: WATCHDOG_STATE_ROUTE,
      handler: (req, res, peer) => {
        if (rejected(req, res, peer)) return
        if (req.method !== 'GET') {
          res.statusCode = 405
          res.setHeader('allow', 'GET')
          res.end()
          return
        }
        sendJson(res, 200, monitor.getSnapshot())
      },
    }))

    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: WATCHDOG_STREAM_ROUTE,
      handler: (req, res, peer) => {
        if (rejected(req, res, peer)) return
        if (req.method !== 'GET') {
          res.statusCode = 405
          res.setHeader('allow', 'GET')
          res.end()
          return
        }
        res.statusCode = 200
        res.setHeader('content-type', 'text/event-stream; charset=utf-8')
        res.setHeader('cache-control', 'no-cache, no-store, no-transform')
        res.setHeader('connection', 'keep-alive')
        if (typeof res.flushHeaders === 'function') res.flushHeaders()
        sseClients.add(res)
        writeSse(res, 'snapshot', monitor.getSnapshot())

        const cleanup = () => {
          sseClients.delete(res)
        }
        req.on('close', cleanup)
        res.on('close', cleanup)
      },
    }))

    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: WATCHDOG_CONFIG_ROUTE,
      handler: async (req, res, peer) => {
        if (rejected(req, res, peer)) return
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.setHeader('allow', 'POST')
          res.end()
          return
        }
        let body
        try {
          body = await readJsonBody(req)
        } catch (err) {
          sendJson(res, err?.message === 'body-too-large' ? 413 : 400, { code: 'bad-request' })
          return
        }
        const config = monitor.setConfig(body)
        sendJson(res, 200, { ok: true, config })
      },
    }))

    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: WATCHDOG_DISMISS_ROUTE,
      handler: async (req, res, peer) => {
        if (rejected(req, res, peer)) return
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.setHeader('allow', 'POST')
          res.end()
          return
        }
        let body
        try {
          body = await readJsonBody(req)
        } catch (err) {
          sendJson(res, err?.message === 'body-too-large' ? 413 : 400, { code: 'bad-request' })
          return
        }
        const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim() : ''
        if (!sessionId) {
          sendJson(res, 400, { code: 'invalid-session-id', message: 'sessionId is required' })
          return
        }
        const scopeArg = body?.scope === 'turn' ? 'turn' : 'step'
        const dismissed = monitor.dismiss(
          sessionId,
          typeof body?.alertId === 'string' ? body.alertId : '',
          scopeArg,
        )
        sendJson(res, 200, { ok: true, dismissed, scope: scopeArg, ...monitor.getSnapshot() })
      },
    }))
  })

  return monitor
}
