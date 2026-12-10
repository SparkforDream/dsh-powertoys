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
  evaluateTextWindow,
  evaluateToolLoop,
  evaluateTurnChurn,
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
  assert.equal(sanitizeWatchdogConfig({ detectTextLoop: false, detectToolLoop: false, detectTurnChurn: false }).detectTextLoop, false)
})

test('detects assistant text output periodic & numbered loops without false-positive on long docs/code', () => {
  const repeatedBlock = '请注意检查配置文件中的端口映射关系并确保服务已经重启生效。'
  const textLoop = '下面给出详细说明：\n' + repeatedBlock.repeat(6)
  const periodicRes = evaluateTextWindow({ tailWindow: textLoop, totalChars: textLoop.length })
  assert.equal(periodicRes?.severity, 'critical')
  assert.equal(periodicRes?.kind, 'text-periodic-repeat')

  const numberedText = Array.from({ length: 8 }, (_, i) =>
    `${i + 1}. 再次确认第 ${i + 1} 项配置参数已经正确加载并同步到本地缓存。`,
  ).join('\n')
  const numRes = evaluateTextWindow({ tailWindow: numberedText, totalChars: numberedText.length })
  assert.equal(numRes?.severity, 'critical')
  assert.equal(numRes?.kind, 'text-numbered-loop')

  // Disabled switch returns null
  assert.equal(
    evaluateTextWindow({ tailWindow: textLoop, totalChars: textLoop.length }, { detectTextLoop: false }),
    null,
  )

  // Healthy long technical article with code fences and tables must NEVER trigger
  const healthyDoc = [
    '# Architecture Overview',
    '```js',
    'const value = computeHash(input)',
    'const value = computeHash(input)',
    'const value = computeHash(input)',
    'const value = computeHash(input)',
    'const value = computeHash(input)',
    '```',
    '| Step | Module | Status |',
    '| --- | --- | --- |',
    '| 1 | detector | ready |',
    '| 2 | route | ready |',
    'Here we explain the distinct phases of compilation, linking, packaging, and verification across Windows and macOS targets with concrete CLI flags and runtime constraints.',
  ].join('\n')
  assert.equal(evaluateTextWindow({ tailWindow: healthyDoc, totalChars: 30000 }), null)
})

test('detects alternating tool ping-pong cycles (period 2, period 3, and error-coupled edit/test oscillation)', () => {
  const sigA = buildToolSignature('read_file', { path: 'src/a.js' })
  const sigB = buildToolSignature('grep_search', { query: 'foo' })
  const sigC = buildToolSignature('run_command', { cmd: 'npm test' })

  // Exact period-2 ping-pong (3 cycles = 6 calls)
  const pp2 = []
  for (let i = 0; i < 3; i += 1) {
    pp2.push({ name: 'read_file', sig: sigA, argPreview: '{"path":"src/a.js"}', settled: true, isError: false })
    pp2.push({ name: 'grep_search', sig: sigB, argPreview: '{"query":"foo"}', settled: true, isError: false })
  }
  const pp2Res = evaluateToolLoop(pp2)
  assert.equal(pp2Res?.severity, 'critical')
  assert.equal(pp2Res?.kind, 'tool-pingpong')
  assert.ok(pp2Res.summary.includes('read_file → grep_search'))

  // Healthy 2-cycle read/edit alternation without errors must NOT false-positive
  assert.equal(evaluateToolLoop(pp2.slice(0, 4)), null)

  // Exact period-3 ping-pong (sensitive requires 2 cycles = 6 calls)
  const pp3 = []
  for (let i = 0; i < 2; i += 1) {
    pp3.push({ name: 'read_file', sig: sigA, settled: true, isError: false })
    pp3.push({ name: 'grep_search', sig: sigB, settled: true, isError: false })
    pp3.push({ name: 'run_command', sig: sigC, settled: true, isError: false })
  }
  const pp3Res = evaluateToolLoop(pp3, { sensitivity: 'sensitive' })
  assert.equal(pp3Res?.severity, 'critical')
  assert.equal(pp3Res?.kind, 'tool-pingpong')

  // Error-coupled edit/test oscillation even when edit arguments tweak slightly each cycle
  const osc = []
  for (let i = 1; i <= 3; i += 1) {
    osc.push({
      name: 'edit_file',
      sig: buildToolSignature('edit_file', { path: 'src/x.js', attempt: i }),
      settled: true,
      isError: false,
    })
    osc.push({
      name: 'run_command',
      sig: buildToolSignature('run_command', { cmd: 'npm test' }),
      settled: true,
      isError: true,
      errorPreview: `AssertionError: expected 2 to equal 3 (try ${i})`,
    })
  }
  const oscRes = evaluateToolLoop(osc)
  assert.equal(oscRes?.severity, 'critical')
  assert.equal(oscRes?.kind, 'tool-pingpong')
  assert.ok(oscRes.excerpt.includes('AssertionError'))
})

test('detects cross-tool consecutive error storm and respects detectToolLoop toggle', () => {
  const tools = ['run_command', 'edit_file', 'read_file', 'grep_search', 'run_command']
  const storm = tools.map((name, i) => ({
    name,
    sig: buildToolSignature(name, { step: i }),
    settled: true,
    isError: true,
    errorPreview: `Failure #${i + 1} in ${name}`,
  }))
  const stormRes = evaluateToolLoop(storm)
  assert.equal(stormRes?.severity, 'critical')
  assert.equal(stormRes?.kind, 'tool-error-storm')
  assert.ok(stormRes.summary.includes('连续 5 次'))

  assert.equal(evaluateToolLoop(storm, { detectToolLoop: false }), null)
})

test('detects cumulative multi-step turn reasoning & tool churn gently', () => {
  // Single step must NOT trigger multi-step turn reasoning churn
  assert.equal(
    evaluateTurnChurn({ reasoningTokens: 35000, reasoningSteps: 1, toolCalls: 0, errorCalls: 0 }),
    null,
  )

  const reasonChurn = evaluateTurnChurn({
    reasoningTokens: 32000,
    reasoningSteps: 5,
    toolCalls: 4,
    errorCalls: 0,
  })
  assert.equal(reasonChurn?.severity, 'warning')
  assert.equal(reasonChurn?.kind, 'turn-reasoning-churn')

  const toolChurn = evaluateTurnChurn({
    reasoningTokens: 4000,
    reasoningSteps: 2,
    toolCalls: 36,
    errorCalls: 3,
  })
  assert.equal(toolChurn?.severity, 'warning')
  assert.equal(toolChurn?.kind, 'turn-tool-churn')

  assert.equal(
    evaluateTurnChurn(
      { reasoningTokens: 40000, reasoningSteps: 6, toolCalls: 40, errorCalls: 5 },
      { detectTurnChurn: false },
    ),
    null,
  )
})

/**
 * Regression: the false positive reported against v0.9.0.
 *
 * Real DSH logs showed 27,617 pairs of `pwsh` calls whose first 400 argument
 * characters were identical while the scripts differed further down — every
 * multi-step shell exploration hit this. Measured over one 487,080-call session,
 * the truncating signature produced a `tool-repeat` alert on ordinary work.
 */
test('does NOT flag long shell scripts that share a 400-char prefix', () => {
  const prefix = 'cd $env:TEMP; @"\nconst fs=require("fs");const p="D:\\\\deepseek harness\\\\resources\\\\app.asar";\n'
  const body = 'const x = 1;\n'.repeat(40)
  const scriptA = `${prefix}${body}console.log("step-A");`
  const scriptB = `${prefix}${body}console.log("step-B");`

  assert.notEqual(
    buildToolSignature('pwsh', scriptA),
    buildToolSignature('pwsh', scriptB),
    'signatures must differ past the old 400-char truncation point',
  )

  // Same arguments but different steps: a genuine repeat, must still fire.
  const history = [1, 2, 3].map(step => ({
    name: 'pwsh',
    sig: buildToolSignature('pwsh', scriptA),
    step,
    settled: true,
    isError: false,
  }))
  assert.equal(evaluateToolLoop(history)?.kind, 'tool-repeat')
})

/**
 * Regression: parallel fan-out must never read as a loop.
 *
 * One assistant step can emit dozens of tool calls. They share a `step`, are one
 * decision, and previously accumulated into a repeat streak. Measured: 339 of
 * 339 steps in a real session carried more than one call.
 */
test('does NOT flag parallel same-step fan-out as a repeat or ping-pong', () => {
  const sig = buildToolSignature('pwsh', 'identical script')
  const parallel = Array.from({ length: 12 }, (_, i) => ({
    name: 'pwsh',
    sig,
    step: 7,
    callId: `call-${i}`,
    settled: true,
    isError: false,
  }))
  assert.equal(evaluateToolLoop(parallel), null, 'same-step siblings are one decision')

  // The same call returning in later steps IS a loop and must still fire.
  const acrossSteps = [1, 2, 3, 4].map(step => ({
    name: 'pwsh', sig, step, settled: true, isError: false,
  }))
  assert.equal(evaluateToolLoop(acrossSteps)?.kind, 'tool-repeat')

  // Alternating ping-pong inside a single step is also fan-out, not a cycle.
  // (Errors are left false here on purpose: a run of failures legitimately
  // trips the separate error-storm detector, which is not what this asserts.)
  const sigA = buildToolSignature('read', 'a')
  const sigB = buildToolSignature('edit', 'b')
  const intraStep = [
    { name: 'read', sig: sigA, step: 3, settled: true, isError: false },
    { name: 'edit', sig: sigB, step: 3, settled: true, isError: false },
    { name: 'read', sig: sigA, step: 3, settled: true, isError: false },
    { name: 'edit', sig: sigB, step: 3, settled: true, isError: false },
    { name: 'read', sig: sigA, step: 3, settled: true, isError: false },
    { name: 'edit', sig: sigB, step: 3, settled: true, isError: false },
  ]
  assert.equal(evaluateToolLoop(intraStep), null, 'intra-step alternation is fan-out')
})

console.log(`\n${passed} watchdog detector test(s) passed.`)
