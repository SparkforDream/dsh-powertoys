// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Unit tests for v1.0.0 cross-session AI efficiency stats summary
 * (`lib/host/stats-summary.js`).
 */
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { computeStatsSummary, registerStatsSummaryRoute } from '../lib/host/stats-summary.js'

console.log('v1.0.0 stats-summary checks:')

const tmpSessions = mkdtempSync(join(tmpdir(), 'dsh-pt-stats-'))
try {
  const nowMs = Date.UTC(2026, 11, 8, 12, 0, 0)
  const wsDir = join(tmpSessions, '--D-workspace--')
  const s1Dir = join(wsDir, 'sess-work-1')
  const subDir = join(wsDir, 'sess-sub-1')
  mkdirSync(s1Dir, { recursive: true })
  mkdirSync(subDir, { recursive: true })

  const s1Lines = [
    JSON.stringify({ type: 'session', version: 4, id: 'sess-work-1', cwd: 'D:\\workspace\\demo', createdAt: nowMs - 100_000, delegationDepth: 0 }),
    JSON.stringify({ type: 'session/title', seq: 1, time: nowMs - 99_000, data: { title: '核心重构会话' } }),
    JSON.stringify({ type: 'turn/start', seq: 2, time: nowMs - 90_000, data: { turn: 1 } }),
    JSON.stringify({ type: 'assistant/message', seq: 3, time: nowMs - 45_000, data: { turn: 1, content: '完成' } }),
    JSON.stringify({ type: 'turn/start', seq: 4, time: nowMs - 30_000, data: { turn: 2 } }),
    JSON.stringify({ type: 'tool/result', seq: 5, time: nowMs - 10_000, data: { turn: 2 } }),
  ].join('\n')

  const subLines = [
    JSON.stringify({ type: 'session', version: 4, id: 'sess-sub-1', cwd: 'D:\\workspace\\demo', parentSession: 'sess-work-1', origin: 'subagent', createdAt: nowMs - 80_000 }),
    JSON.stringify({ type: 'turn/start', seq: 1, time: nowMs - 70_000, data: { turn: 1 } }),
    JSON.stringify({ type: 'assistant/message', seq: 2, time: nowMs - 20_000, data: { turn: 1, content: '子代理' } }),
  ].join('\n')

  writeFileSync(join(s1Dir, 'session.v4.jsonl.zstd'), zstdCompressSync(Buffer.from(s1Lines, 'utf8')))
  writeFileSync(join(subDir, 'session.v4.jsonl.zstd'), zstdCompressSync(Buffer.from(subLines, 'utf8')))

  const summary = await computeStatsSummary({ sessionsDir: tmpSessions, nowMs, days: 7 })
  assert.equal(summary.ok, true)
  assert.equal(summary.allTime.sessions, 1)
  assert.equal(summary.allTime.turns, 2)
  assert.equal(summary.allTime.workMs, 65_000)
  assert.equal(summary.today.workMs, 65_000)
  assert.equal(summary.daily.length, 7)
  assert.equal(summary.topSessions[0].title, '核心重构会话')
  assert.equal(summary.topSessions[0].workspace, 'demo')

  // HTTP route contract check
  let route = null
  registerStatsSummaryRoute({
    inject(_deps, fn) {
      fn({
        connection: { requestRejection: () => undefined },
        webServer: { register(entry) { route = entry; return () => {} } },
        effect(cb) { cb() },
      })
    },
  }, { sessionsDir: tmpSessions, nowMs })

  let statusCode = 0
  let raw = ''
  await route.handler(
    { method: 'GET', url: '/powertoys/stats-summary?days=7' },
    {
      set statusCode(v) { statusCode = v },
      get statusCode() { return statusCode },
      setHeader() {},
      end: chunk => { raw = String(chunk ?? '') },
    },
  )
  assert.equal(statusCode, 200)
  const body = JSON.parse(raw)
  assert.equal(body.ok, true)
  assert.equal(body.allTime.workMs, 65_000)
  console.log('PASS  /powertoys/stats-summary computes active work time, excludes subagents, and serves 7-day buckets')
} finally {
  rmSync(tmpSessions, { recursive: true, force: true })
}

console.log('\nALL V1.0.0 STATS-SUMMARY CHECKS PASSED (1)')
