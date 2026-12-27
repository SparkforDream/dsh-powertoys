// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Authenticated host route for lightweight cross-session AI work efficiency
 * summaries (`GET /powertoys/stats-summary`).
 *
 * Distinct from token/cost billing plugins: measures actual AI working time
 * (turn start -> turn settle, excluding idle user wait), turn counts, 7-day
 * daily buckets, and Top-5 most active sessions using an mtime-cached disk
 * scanner built on `decompressAllZstdFrames`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { decompressAllZstdFrames, resolveDiskSessionsDir } from './zstd-sessions.js'
import { rejectUnauthorizedHostRequest } from './auth.js'

export const STATS_SUMMARY_ROUTE = '/powertoys/stats-summary'
const MAX_SINGLE_TURN_MS = 20 * 60 * 1000
const statsFileCache = new Map()

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function dayKeyLocal(ms) {
  const d = new Date(ms)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function workspaceLabel(cwd) {
  if (typeof cwd !== 'string' || !cwd.trim()) return ''
  return basename(cwd.replace(/[\\/]+$/, '')) || cwd
}

function isUserSessionHeader(hdr) {
  if (!hdr || typeof hdr !== 'object' || typeof hdr.id !== 'string' || !hdr.id) return false
  if (typeof hdr.cwd !== 'string' || !hdr.cwd.trim()) return false
  if (hdr.parentSession) return false
  if (hdr.origin === 'subagent') return false
  if (Number.isFinite(hdr.delegationDepth) && hdr.delegationDepth > 0) return false
  return true
}

function parseSessionStatsOnDisk(filePath, mtimeMs) {
  const cached = statsFileCache.get(filePath)
  if (cached && cached.mtimeMs === mtimeMs) return cached

  let text = ''
  try {
    const raw = readFileSync(filePath)
    text = filePath.endsWith('.zstd')
      ? decompressAllZstdFrames(raw).toString('utf8')
      : raw.toString('utf8')
  } catch {
    return null
  }

  const lines = text.split('\n')
  if (lines.length === 0) return null
  let header
  try {
    header = JSON.parse(lines[0])
  } catch {
    return null
  }
  if (!isUserSessionHeader(header)) {
    const skipEntry = { mtimeMs, skip: true }
    statsFileCache.set(filePath, skipEntry)
    return skipEntry
  }

  let title = typeof header.title === 'string' && header.title.trim() ? header.title.trim() : ''
  let lastTime = Number(header.updatedAt ?? header.createdAt ?? mtimeMs) || mtimeMs
  let totalWorkMs = 0
  let totalTurns = 0
  let turnStartAt = null
  let lastWorkAt = null
  const dailyWork = new Map()
  const dailyTurns = new Map()

  const flushTurn = () => {
    if (turnStartAt !== null && lastWorkAt !== null && lastWorkAt > turnStartAt) {
      const span = Math.min(MAX_SINGLE_TURN_MS, lastWorkAt - turnStartAt)
      totalWorkMs += span
      const key = dayKeyLocal(lastWorkAt)
      dailyWork.set(key, (dailyWork.get(key) ?? 0) + span)
    }
    turnStartAt = null
    lastWorkAt = null
  }

  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i]
    if (!line || line[0] !== '{') continue
    let ev
    try {
      ev = JSON.parse(line)
    } catch {
      continue
    }
    if (!ev || typeof ev.type !== 'string') continue
    const t = Number(ev.time)
    if (Number.isFinite(t) && t > lastTime) lastTime = t

    if (ev.type === 'session/title' && typeof ev.data?.title === 'string' && ev.data.title.trim()) {
      title = ev.data.title.trim()
      continue
    }
    if (ev.type === 'turn/start' || ev.type === 'user/message') {
      if (ev.type === 'user/message') {
        const srcKind = ev.data?.source?.kind ?? ev.data?.message?.source?.kind
        if (srcKind === 'subagent' || srcKind === 'internal' || srcKind === 'system') continue
      }
      flushTurn()
      totalTurns += 1
      if (Number.isFinite(t)) {
        turnStartAt = t
        lastWorkAt = t
        const key = dayKeyLocal(t)
        dailyTurns.set(key, (dailyTurns.get(key) ?? 0) + 1)
      }
      continue
    }
    if (ev.type === 'assistant/message' || ev.type === 'tool/call' || ev.type === 'tool/result') {
      if (Number.isFinite(t)) {
        if (turnStartAt === null) turnStartAt = t
        if (lastWorkAt === null || t > lastWorkAt) lastWorkAt = t
      }
    }
  }
  flushTurn()

  const entry = {
    mtimeMs,
    skip: false,
    sessionId: header.id,
    title: title || '未命名会话',
    workspace: workspaceLabel(header.cwd),
    updatedAt: lastTime,
    totalWorkMs,
    totalTurns,
    dailyWork: Object.fromEntries(dailyWork.entries()),
    dailyTurns: Object.fromEntries(dailyTurns.entries()),
  }
  statsFileCache.set(filePath, entry)
  return entry
}

/**
 * Compute the 7-day summary.
 *
 * Async on purpose: the scan decompresses and parses every session log on disk
 * (270 MB across 200 sessions here, ~5 s cold) and the old synchronous body
 * froze the whole Node event loop for that entire time. The visible symptom was
 * not just a slow route — every other request in flight waited behind it, which
 * is why the health check reported a trivial `/powertoys/diagnostics` probe
 * taking the same 10.1 s as this one. Yielding between files keeps each route's
 * latency its own.
 */
export async function computeStatsSummary(options = {}) {
  const days = Math.max(1, Math.min(30, Number(options.days) || 7))
  const nowMs = Number.isFinite(options.nowMs) ? options.nowMs : Date.now()
  const sessionsDir = resolveDiskSessionsDir(options)

  const dailyBuckets = []
  const dailyMap = new Map()
  for (let i = days - 1; i >= 0; i -= 1) {
    const key = dayKeyLocal(nowMs - i * 86400_000)
    const bucket = { date: key, workMs: 0, turns: 0, sessions: 0 }
    dailyBuckets.push(bucket)
    dailyMap.set(key, bucket)
  }
  const todayKey = dayKeyLocal(nowMs)

  const summary = {
    ok: true,
    generatedAt: nowMs,
    days,
    today: { workMs: 0, turns: 0, sessions: 0 },
    week: { workMs: 0, turns: 0, sessions: 0 },
    allTime: { workMs: 0, turns: 0, sessions: 0 },
    daily: dailyBuckets,
    topSessions: [],
  }

  if (!sessionsDir || !existsSync(sessionsDir)) return summary

  let wsDirs = []
  try {
    wsDirs = readdirSync(sessionsDir, { withFileTypes: true }).filter(d => d.isDirectory())
  } catch {
    return summary
  }

  const allSessions = []
  const activePaths = new Set()
  let scannedSinceYield = 0
  for (const ws of wsDirs) {
    const wsPath = join(sessionsDir, ws.name)
    let sessDirs = []
    try {
      sessDirs = readdirSync(wsPath, { withFileTypes: true }).filter(d => d.isDirectory())
    } catch {
      continue
    }
    for (const sd of sessDirs) {
      const sdPath = join(wsPath, sd.name)
      let files = []
      try {
        files = readdirSync(sdPath)
      } catch {
        continue
      }
      const targetFile = files.find(f => f === 'session.v4.jsonl.zstd')
        || files.find(f => f.endsWith('.jsonl.zstd'))
        || files.find(f => f.endsWith('.jsonl'))
      if (!targetFile) continue
      const fullPath = join(sdPath, targetFile)
      activePaths.add(fullPath)
      let st
      try {
        st = statSync(fullPath)
      } catch {
        continue
      }
      if (!st.isFile()) continue
      const parsed = parseSessionStatsOnDisk(fullPath, st.mtimeMs)
      if (!parsed || parsed.skip) continue

      // Yield to the event loop periodically so one 270 MB scan cannot starve
      // every other in-flight request. `setImmediate` runs after I/O callbacks,
      // which is exactly the queue the pending HTTP responses sit in.
      scannedSinceYield += 1
      if (scannedSinceYield >= 1) {
        scannedSinceYield = 0
        await new Promise(resolve => setImmediate(resolve))
      }

      summary.allTime.sessions += 1
      summary.allTime.turns += parsed.totalTurns
      summary.allTime.workMs += parsed.totalWorkMs

      let touchedInWeek = false
      let touchedToday = false
      const sessionDays = new Set([...Object.keys(parsed.dailyWork), ...Object.keys(parsed.dailyTurns)])
      for (const dk of sessionDays) {
        const w = parsed.dailyWork[dk] ?? 0
        const tr = parsed.dailyTurns[dk] ?? 0
        const bucket = dailyMap.get(dk)
        if (bucket) {
          bucket.workMs += w
          bucket.turns += tr
          bucket.sessions += 1
          summary.week.workMs += w
          summary.week.turns += tr
          touchedInWeek = true
        }
        if (dk === todayKey) {
          summary.today.workMs += w
          summary.today.turns += tr
          touchedToday = true
        }
      }
      if (touchedInWeek) summary.week.sessions += 1
      if (touchedToday) summary.today.sessions += 1

      if (parsed.totalWorkMs > 0 || parsed.totalTurns > 0) {
        allSessions.push({
          sessionId: parsed.sessionId,
          title: parsed.title,
          workspace: parsed.workspace,
          workMs: parsed.totalWorkMs,
          turns: parsed.totalTurns,
          updatedAt: parsed.updatedAt,
        })
      }
    }
  }

  for (const key of statsFileCache.keys()) {
    if (key.startsWith(sessionsDir) && !activePaths.has(key)) statsFileCache.delete(key)
  }

  allSessions.sort((a, b) => b.workMs - a.workMs || b.turns - a.turns)
  summary.topSessions = allSessions.slice(0, 5)
  return summary
}

export function registerStatsSummaryRoute(ctx, options = {}) {
  ctx.inject(['connection', 'webServer'], scope => {
    const dispose = scope.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: STATS_SUMMARY_ROUTE,
      async handler(req, res, peer) {
        try {
          if (rejectUnauthorizedHostRequest(req, res, scope.connection, peer, { json: true })) return
          if (req.method !== 'GET') {
            sendJson(res, 405, { ok: false, error: 'Method Not Allowed' })
            return
          }
          const url = new URL(req.url || STATS_SUMMARY_ROUTE, 'http://localhost')
          const days = Number(url.searchParams.get('days')) || 7
          const data = await computeStatsSummary({ ...options, days })
          sendJson(res, 200, data)
        } catch (err) {
          sendJson(res, 500, { ok: false, error: err?.message || '统计汇总计算失败' })
        }
      },
    })
    scope.effect(() => dispose)
  })
}
