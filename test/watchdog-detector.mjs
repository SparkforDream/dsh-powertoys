/**
 * Unit tests for Watchdog pure detection engine (`lib/host/watchdog-detector.js`).
 *
 * Covers Chinese, English, and mixed-language positive/negative corpora:
 *   - Unified `estTokens` calibration across CJK and English text.
 *   - Short (1..19), medium (20..300), and large (500..800 char) periodic loops.
 *   - Digit-folded enumeration loops (`Case 1 ... Case 8 ...`).
 *   - Mixed-token 4-gram uniqueness collapse & half-window novelty stall.
 *   - Prose line repeat WITH code-block / diff / markdown-table false-positive exemptions.
 *   - Divergence warning (high backtrack + novelty drop) vs healthy deep reasoning.
 *   - Single-step token budget hard-cap warning (and disabling via `budgetTokens: 0`).
 *   - Tool call identical-signature loop & consecutive same-tool error streak.
 *
 * Usage: node test/watchdog-detector.mjs
 */
import assert from 'node:assert/strict'
import {
  DEFAULT_WATCHDOG_CONFIG,
  buildToolSignature,
  computeMixedTokenMetrics,
  estimateReasoningTokens,
  evaluateReasoningWindow,
  evaluateToolLoop,
  sanitizeWatchdogConfig,
} from '../lib/host/watchdog-detector.js'

let passed = 0
function test(name, fn) {
  fn()
  passed += 1
  console.log(`PASS  ${name}`)
}

test('estimateReasoningTokens aligns Chinese and English budgets', () => {
  const zh = '这是一段中文推理测试内容用于验证字数换算'.repeat(50) // 1000 CJK chars -> 750 tok
  const en = 'This is an English reasoning sample for token ratio calibration. '.repeat(46) // ~2990 ASCII chars -> ~748 tok
  const zhTok = estimateReasoningTokens(zh)
  const enTok = estimateReasoningTokens(en)
  assert.ok(zhTok >= 700 && zhTok <= 800, `expected zh ~750 tok, got ${zhTok}`)
  assert.ok(enTok >= 700 && enTok <= 800, `expected en ~750 tok, got ${enTok}`)
})

test('detects short, medium, and large (600-char) periodic reasoning loops', () => {
  const shortLoop = 'Let me check. ' + 'Wait, '.repeat(25)
  const shortRes = evaluateReasoningWindow({ tailWindow: shortLoop, totalChars: shortLoop.length })
  assert.equal(shortRes?.severity, 'critical')
  assert.equal(shortRes?.kind, 'reasoning-periodic')

  const medUnit = '等等，我再重新确认一下这个边界条件会不会导致空指针异常。'
  const medLoop = '开始分析问题。\n' + medUnit.repeat(4)
  const medRes = evaluateReasoningWindow({ tailWindow: medLoop, totalChars: medLoop.length })
  assert.equal(medRes?.severity, 'critical')
  assert.equal(medRes?.kind, 'reasoning-periodic')
  assert.ok(medRes.excerpt.includes('边界条件'))

  // Real-world LongCat-style 600-char paragraph loop
  const bigParagraph = 'We should inspect the auth middleware first, check whether cookies are parsed before origin checks, verify that reverse proxy headers do not spoof localhost, confirm SSE keepalive flushes headers immediately, and ensure disposed sessions remove their tracked maps cleanly so memory remains bounded across long-running desktop sessions. '.repeat(2)
  assert.ok(bigParagraph.length > 500 && bigParagraph.length < 1500)
  const bigLoop = bigParagraph.repeat(4)
  const bigRes = evaluateReasoningWindow({ tailWindow: bigLoop, totalChars: bigLoop.length })
  assert.equal(bigRes?.severity, 'critical')
  assert.equal(bigRes?.kind, 'reasoning-periodic')
  assert.ok(bigRes.metrics.period >= 300)
})

test('detects digit-folded enumeration loops (Case 1 ... Case 8)', () => {
  let text = 'Let me enumerate all combinations:\n'
  for (let i = 1; i <= 10; i += 1) {
    text += `Case ${i}: check whether parameter alpha equals ${i} and beta stays valid in the same branch.\n`
  }
  const res = evaluateReasoningWindow({ tailWindow: text, totalChars: text.length })
  assert.equal(res?.severity, 'critical')
  assert.equal(res?.kind, 'reasoning-numbered-loop')
})

test('detects bilingual non-verbatim circling via mixed-token uniqueness / novelty collapse', () => {
  // Rotates across 4 phrasings in bilingual coding style so exact periodic check does not fire
  const phrases = [
    'Wait 让我再检查一下 config store 的持久化逻辑是不是有竞态。',
    'Actually let me double check whether config store persistence has a race condition.',
    '不对，回到前面再确认一次 localStorage 写入会不会丢字段。',
    'Hold on, I need to verify localStorage sync behavior in config store again.',
  ]
  const out = []
  const order = [0, 1, 2, 3, 1, 0, 3, 2, 0, 2, 1, 3, 2, 0, 3, 1, 0, 1, 3, 2, 1, 2, 0, 3, 3, 1, 2, 0, 0, 3, 1, 2, 2, 1, 0, 3, 1, 3, 2, 0]
  for (const idx of order) out.push(phrases[idx])
  const text = out.join('\n')
  const metrics = computeMixedTokenMetrics(text)
  assert.ok(metrics.uniqueRatio < 0.35, `expected low uniqueRatio, got ${metrics.uniqueRatio}`)
  const res = evaluateReasoningWindow({
    tailWindow: text,
    totalChars: text.length,
    estTokens: 2200,
  })
  assert.equal(res?.severity, 'critical')
  assert.ok(
    res.kind === 'reasoning-collapse' || res.kind === 'reasoning-stalled' || res.kind === 'reasoning-line-repeat',
    `unexpected kind: ${res.kind}`,
  )
})

test('does NOT false-positive on healthy deep reasoning with code blocks, diffs, and tables', () => {
  const parts = []
  for (let i = 0; i < 18; i += 1) {
    parts.push(`Step ${i + 1}: Inspect module_${i}.js and verify export_${i} handles edge case_${i} cleanly.`)
    parts.push('```js')
    parts.push('if (value === null) return fallback')
    parts.push('if (value === null) return fallback')
    parts.push('if (value === null) return fallback')
    parts.push('if (value === null) return fallback')
    parts.push('if (value === null) return fallback')
    parts.push('```')
    parts.push('| Column | Status |')
    parts.push('| ------ | ------ |')
    parts.push(`| check_${i} | passed_${i} |`)
    parts.push('+ return ok')
    parts.push('- return old')
  }
  const healthy = parts.join('\n')
  const res = evaluateReasoningWindow({
    tailWindow: healthy,
    totalChars: healthy.length,
    estTokens: estimateReasoningTokens(healthy),
  })
  assert.equal(res, null, `healthy code-heavy reasoning should not trigger, got ${JSON.stringify(res)}`)
})

test('detects divergence warning on heavy backtracking + low novelty without verbatim loop', () => {
  const lines = []
  for (let i = 0; i < 55; i += 1) {
    lines.push(`Wait, actually let me double check branch ${i % 6} in the parser; hmm, hold on, on the other hand maybe scratch that and rethink option ${i % 5} for module ${i % 4}.`)
  }
  const text = lines.join(' ')
  const res = evaluateReasoningWindow({
    tailWindow: text,
    totalChars: 18000,
    estTokens: 4500,
  })
  assert.ok(res !== null, 'expected warning or critical on heavy backtracking loop')
  assert.ok(res.severity === 'warning' || res.severity === 'critical')
})

test('emits gentle budget warning when estTokens crosses budgetTokens (and respects 0 to disable)', () => {
  const uniqueSentences = []
  for (let i = 0; i < 120; i += 1) {
    uniqueSentences.push(`Analyzing distinct subsystem alpha_${i} with invariant beta_${i * 7} and schema gamma_${i * 13}.`)
  }
  const cleanLong = uniqueSentences.join(' ')
  const warn = evaluateReasoningWindow(
    { tailWindow: cleanLong, totalChars: 42000, estTokens: 10500 },
    { ...DEFAULT_WATCHDOG_CONFIG, budgetTokens: 10000 },
  )
  assert.equal(warn?.severity, 'warning')
  assert.equal(warn?.kind, 'reasoning-budget')

  const disabledBudget = evaluateReasoningWindow(
    { tailWindow: cleanLong, totalChars: 42000, estTokens: 10500 },
    { ...DEFAULT_WATCHDOG_CONFIG, budgetTokens: 0 },
  )
  assert.equal(disabledBudget, null)
})

test('detects identical tool call loop and consecutive same-tool errors', () => {
  const sig = buildToolSignature('read_file', { path: 'src/app.js', start: 1 })
  const repeatHistory = [
    { name: 'read_file', sig, argPreview: '{"path":"src/app.js"}', settled: true, isError: false },
    { name: 'read_file', sig, argPreview: '{"path":"src/app.js"}', settled: true, isError: false },
    { name: 'read_file', sig, argPreview: '{"path":"src/app.js"}', settled: false, isError: false },
  ]
  const repRes = evaluateToolLoop(repeatHistory)
  assert.equal(repRes?.severity, 'critical')
  assert.equal(repRes?.kind, 'tool-repeat')

  // Conservative preset requires 4 identical calls
  assert.equal(evaluateToolLoop(repeatHistory, { sensitivity: 'conservative' }), null)

  // Consecutive same-tool errors with varying arguments
  const errHistory = [1, 2, 3, 4].map(i => ({
    name: 'run_command',
    sig: buildToolSignature('run_command', { cmd: `npm test -- ${i}` }),
    settled: true,
    isError: true,
    errorPreview: `Exit code 1 on test ${i}`,
  }))
  const errRes = evaluateToolLoop(errHistory)
  assert.equal(errRes?.severity, 'critical')
  assert.equal(errRes?.kind, 'tool-error-loop')
  assert.ok(errRes.excerpt.includes('Exit code 1'))
})

test('sanitizeWatchdogConfig clamps out-of-range values safely', () => {
  const cfg = sanitizeWatchdogConfig({
    enabled: false,
    sensitivity: 'bogus',
    budgetTokens: 999999,
    ringOnWarning: true,
  })
  assert.equal(cfg.enabled, false)
  assert.equal(cfg.sensitivity, 'standard')
  assert.equal(cfg.budgetTokens, 60000)
  assert.equal(cfg.ringOnWarning, true)
  assert.equal(sanitizeWatchdogConfig({ budgetTokens: 0 }).budgetTokens, 0)
  assert.equal(sanitizeWatchdogConfig({ budgetTokens: 500 }).budgetTokens, 3000)
})

console.log(`\n${passed} watchdog detector test(s) passed.`)
