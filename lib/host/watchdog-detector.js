// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Pure, zero-dependency detection engine for `dsh-powertoys` Watchdog (v0.7.0).
 *
 * Design principles:
 *   1. Model- & language-agnostic: estimates reasoning budget in unified
 *      `estTokens` (CJK * 0.75 + non-CJK * 0.25) and runs n-gram novelty /
 *      uniqueness on a mixed CJK + ASCII-word token stream so Chinese, English,
 *      and bilingual reasoning share one consistent baseline.
 *   2. Strict separation between confirmed degeneration (`critical`) and
 *      gentle divergence / budget notices (`warning`).
 *   3. Bounded O(W) work on a trailing 8k-char window — zero unbounded memory
 *      growth even on 200k-char runaway loops.
 *   4. Always produces a short human-readable evidence excerpt so the user can
 *      judge true vs false positive at a glance.
 */

export const TAIL_WINDOW_CHARS = 8000
export const MAX_BUFFER_CHARS = 12000
export const MAX_ACTIVE_GAP_MS = 15000

export const DEFAULT_WATCHDOG_CONFIG = Object.freeze({
  enabled: true,
  sensitivity: 'standard', // 'conservative' | 'standard' | 'sensitive'
  budgetTokens: 10000,     // 3000..60000 (0 disables budget hard-cap notice)
  ringOnCritical: true,
  ringOnWarning: false,
  desktopNotify: true,
  detectTextLoop: true,
  detectToolLoop: true,
  detectTurnChurn: true,
  contextRotEnabled: true,
})

/**
 * Calibrated against 189 real DSH sessions (20,376 reasoning steps, 33,868 tool calls)
 * plus cross-model Chinese/English/bilingual reasoning characteristics.
 */
export const WATCHDOG_PRESETS = Object.freeze({
  conservative: Object.freeze({
    periodicMinRepeats: 4,
    periodicShortMinRepeats: 6,
    periodicMinCoverage: 110,
    numFoldMinRepeats: 6,
    numFoldMinCoverage: 180,
    uniqueMinTokens: 2000,
    uniqueMaxRatio: 0.30,
    noveltyMinTokens: 2400,
    noveltyMaxRatio: 0.22,
    lineRepeatMinCount: 5,
    divMinTokens: 5000,
    divMinBacktrackPer1kTok: 6.5,
    divMaxHalfNovelty: 0.55,
    toolSameLimit: 4,
    toolErrorLimit: 5,
    toolPingPongCycles: 3,
    toolErrorStormLimit: 7,
    turnReasoningMinTokens: 45000,
    turnBudgetMultiplier: 3.5,
    turnToolChurnLimit: 50,
    turnToolChurnMinErrors: 4,
  }),
  standard: Object.freeze({
    periodicMinRepeats: 3,
    periodicShortMinRepeats: 5,
    periodicMinCoverage: 90,
    numFoldMinRepeats: 5,
    numFoldMinCoverage: 150,
    uniqueMinTokens: 1500,
    uniqueMaxRatio: 0.36,
    noveltyMinTokens: 1800,
    noveltyMaxRatio: 0.28,
    lineRepeatMinCount: 4,
    divMinTokens: 3500,
    divMinBacktrackPer1kTok: 5.5,
    divMaxHalfNovelty: 0.62,
    toolSameLimit: 3,
    toolErrorLimit: 4,
    toolPingPongCycles: 3,
    toolErrorStormLimit: 5,
    turnReasoningMinTokens: 30000,
    turnBudgetMultiplier: 3.0,
    turnToolChurnLimit: 36,
    turnToolChurnMinErrors: 3,
  }),
  sensitive: Object.freeze({
    periodicMinRepeats: 3,
    periodicShortMinRepeats: 4,
    periodicMinCoverage: 75,
    numFoldMinRepeats: 4,
    numFoldMinCoverage: 120,
    uniqueMinTokens: 1100,
    uniqueMaxRatio: 0.42,
    noveltyMinTokens: 1400,
    noveltyMaxRatio: 0.34,
    lineRepeatMinCount: 3,
    divMinTokens: 2500,
    divMinBacktrackPer1kTok: 4.5,
    divMaxHalfNovelty: 0.68,
    toolSameLimit: 3,
    toolErrorLimit: 3,
    toolPingPongCycles: 2,
    toolErrorStormLimit: 4,
    turnReasoningMinTokens: 20000,
    turnBudgetMultiplier: 2.5,
    turnToolChurnLimit: 24,
    turnToolChurnMinErrors: 2,
  }),
})

const BACKTRACK_RE = /(?:等等|等一下|不对|慢着|再想想|重新梳理|重新确认|再确认一下|换个角度|好像不对|回到最初|或者说|我再检查|让我再确认|等会|不对劲|wait,|wait\b|hold on|actually,|let me double[- ]?check|let me re[- ]?check|let me rethink|scratch that|on the other hand|hmm,|wait a second|wait a minute)/gi

const WORD_OR_CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]|[a-zA-Z0-9_]+/g

export function sanitizeWatchdogConfig(raw) {
  const out = { ...DEFAULT_WATCHDOG_CONFIG }
  if (raw === null || typeof raw !== 'object') return out
  if (typeof raw.enabled === 'boolean') out.enabled = raw.enabled
  if (typeof raw.sensitivity === 'string' && Object.prototype.hasOwnProperty.call(WATCHDOG_PRESETS, raw.sensitivity)) {
    out.sensitivity = raw.sensitivity
  }
  if (Number.isFinite(raw.budgetTokens)) {
    const n = Math.round(raw.budgetTokens)
    out.budgetTokens = n <= 0 ? 0 : Math.min(60000, Math.max(3000, n))
  }
  if (typeof raw.ringOnCritical === 'boolean') out.ringOnCritical = raw.ringOnCritical
  if (typeof raw.ringOnWarning === 'boolean') out.ringOnWarning = raw.ringOnWarning
  if (typeof raw.desktopNotify === 'boolean') out.desktopNotify = raw.desktopNotify
  if (typeof raw.detectTextLoop === 'boolean') out.detectTextLoop = raw.detectTextLoop
  if (typeof raw.detectToolLoop === 'boolean') out.detectToolLoop = raw.detectToolLoop
  if (typeof raw.detectTurnChurn === 'boolean') out.detectTurnChurn = raw.detectTurnChurn
  if (typeof raw.contextRotEnabled === 'boolean') out.contextRotEnabled = raw.contextRotEnabled
  return out
}

export function getWatchdogPreset(sensitivity) {
  return WATCHDOG_PRESETS[sensitivity] ?? WATCHDOG_PRESETS.standard
}

function isCjkCodePoint(code) {
  return (
    (code >= 0x3400 && code <= 0x9FFF)
    || (code >= 0xF900 && code <= 0xFAFF)
    || (code >= 0x3040 && code <= 0x30FF)
    || (code >= 0xAC00 && code <= 0xD7AF)
  )
}

/**
 * Estimate token count uniformly across Chinese, English, and mixed text.
 * Rule of thumb: CJK char ≈ 0.75 token, ASCII/other char ≈ 0.25 token.
 */
export function estimateReasoningTokens(text) {
  if (typeof text !== 'string' || text.length === 0) return 0
  let cjk = 0
  for (let i = 0; i < text.length; i += 1) {
    if (isCjkCodePoint(text.charCodeAt(i))) cjk += 1
  }
  const nonCjk = text.length - cjk
  return Math.round(cjk * 0.75 + nonCjk * 0.25)
}

/**
 * Incrementally estimate tokens for a delta chunk without rescanning history.
 */
export function countCharStats(delta) {
  if (typeof delta !== 'string' || delta.length === 0) return { chars: 0, cjk: 0 }
  let cjk = 0
  for (let i = 0; i < delta.length; i += 1) {
    if (isCjkCodePoint(delta.charCodeAt(i))) cjk += 1
  }
  return { chars: delta.length, cjk }
}

/**
 * Tokenize Chinese/English/mixed text into a normalized mixed token array.
 * Each CJK character is 1 token; each contiguous ASCII word/identifier is 1 token.
 */
export function tokenizeMixed(text) {
  if (typeof text !== 'string' || text.length === 0) return []
  const matches = text.toLowerCase().match(WORD_OR_CJK_RE)
  return matches ?? []
}

function normalizeProseLine(line) {
  return line
    .toLowerCase()
    .replace(/[`'"“”‘’()（）[\]【】<>《》.,，。!！?？:：;；\-—_~*\s]+/g, ' ')
    .trim()
}

function isExemptLine(line) {
  const t = line.trim()
  if (!t) return true
  if (/^```/.test(t)) return true
  if (/^[+-]{1,3}\s/.test(t) || /^@@\s/.test(t)) return true // git diff
  if (/^\|.*\|$/.test(t)) return true // markdown table
  if (/^[\s{}\[\]();,<>:=+/*&|^%$#@!~-]+$/.test(t)) return true // pure punctuation/braces
  if (/^(import|export|const|let|var|function|class|return|if|else|for|while|def|from|async|await|try|catch)\b/.test(t)) {
    return true
  }
  return false
}

function trimExcerpt(raw, maxLen = 96) {
  const clean = String(raw ?? '').replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  return `${clean.slice(0, maxLen - 1)}…`
}

/**
 * Extract the most representative repeated snippet from a low-uniqueness window
 * so the user can immediately verify what the model is looping on.
 */
function pickRepeatedExcerpt(windowText) {
  const lines = windowText.split(/\r?\n/)
  const counts = new Map()
  const rawByNorm = new Map()
  let inFence = false
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence || isExemptLine(line)) continue
    const norm = normalizeProseLine(line)
    if (norm.length < 14) continue
    counts.set(norm, (counts.get(norm) || 0) + 1)
    if (!rawByNorm.has(norm)) rawByNorm.set(norm, line.trim())
  }
  let bestNorm = ''
  let bestCount = 0
  for (const [norm, count] of counts) {
    if (count > bestCount || (count === bestCount && norm.length > bestNorm.length)) {
      bestNorm = norm
      bestCount = count
    }
  }
  if (bestCount >= 2 && bestNorm) {
    return trimExcerpt(rawByNorm.get(bestNorm))
  }
  // Fallback: last non-empty sentence
  const sents = windowText.split(/[\n。！？!?]+/).map(s => s.trim()).filter(s => s.length >= 12)
  return trimExcerpt(sents[sents.length - 1] ?? windowText.slice(-96))
}

/**
 * Operator 1: Exact periodic repeat at the tail of the window (period 1..1500 chars).
 */
export function detectPeriodicRepeat(windowText, preset) {
  const tail = windowText.slice(-4500).trimEnd()
  const n = tail.length
  if (n < preset.periodicMinCoverage) return null

  // Short period: 1..19 chars (e.g., repeated tokens/symbols/short words)
  const maxShort = Math.min(19, Math.floor(n / preset.periodicShortMinRepeats))
  for (let p = 1; p <= maxShort; p += 1) {
    const unit = tail.slice(n - p)
    if (!/\S/.test(unit)) continue
    let count = 1
    let pos = n - p
    while (pos - p >= 0 && tail.slice(pos - p, pos) === unit) {
      count += 1
      pos -= p
    }
    if (count >= preset.periodicShortMinRepeats && count * p >= preset.periodicMinCoverage) {
      return { period: p, repeats: count, excerpt: trimExcerpt(unit) }
    }
  }

  // Medium-to-large period: 20..1500 chars (covers paragraph-level loops like 592/779 chars)
  const minRep = preset.periodicMinRepeats
  const maxP = Math.min(1500, Math.floor(n / minRep))
  for (let p = 20; p <= maxP; p += 1) {
    const unit = tail.slice(n - p)
    if (tail.slice(n - 2 * p, n - p) !== unit) continue
    let count = 2
    let pos = n - 2 * p
    while (pos - p >= 0 && tail.slice(pos - p, pos) === unit) {
      count += 1
      pos -= p
    }
    if (count >= minRep && count * p >= preset.periodicMinCoverage && /[\p{L}\p{N}]{4}/u.test(unit)) {
      return { period: p, repeats: count, excerpt: trimExcerpt(unit) }
    }
  }
  return null
}

/**
 * Operator 2: Digit-folded periodic repeat to catch runaway enumerations
 * (`Case 1: ... Case 2: ... Case 50: ...`) that evade exact string matching.
 */
export function detectNumberedLoop(windowText, preset) {
  const rawTail = windowText.slice(-3600).trimEnd()
  if (rawTail.length < preset.numFoldMinCoverage) return null
  // Fold standalone numbers into `#` and collapse inline spaces
  const folded = rawTail.replace(/\b\d+\b/g, '#').replace(/[ \t]+/g, ' ')
  const n = folded.length
  const minRep = preset.numFoldMinRepeats
  const maxP = Math.min(600, Math.floor(n / minRep))
  for (let p = 25; p <= maxP; p += 1) {
    const unit = folded.slice(n - p)
    if (!unit.includes('#')) continue // exact repeats are handled by Operator 1
    if (folded.slice(n - 2 * p, n - p) !== unit) continue
    let count = 2
    let pos = n - 2 * p
    while (pos - p >= 0 && folded.slice(pos - p, pos) === unit) {
      count += 1
      pos -= p
    }
    if (count >= minRep && count * p >= preset.numFoldMinCoverage && /[\p{L}]{6}/u.test(unit)) {
      return { period: p, repeats: count, excerpt: trimExcerpt(rawTail.slice(-Math.min(p * 2, 120))) }
    }
  }
  return null
}

/**
 * Operator 3: Mixed-token 4-gram uniqueness & half-window novelty.
 * Language-neutral across Chinese, English, and mixed coding reasoning.
 */
export function computeMixedTokenMetrics(windowText) {
  const tokens = tokenizeMixed(windowText)
  const n = tokens.length
  if (n < 40) {
    return { tokenCount: n, uniqueRatio: 1, halfNovelty: 1 }
  }

  // 4-token gram uniqueness over full window
  const gramSet = new Set()
  const totalGrams = n - 3
  for (let i = 0; i < totalGrams; i += 1) {
    gramSet.add(`${tokens[i]}\u0001${tokens[i + 1]}\u0001${tokens[i + 2]}\u0001${tokens[i + 3]}`)
  }
  const uniqueRatio = totalGrams > 0 ? gramSet.size / totalGrams : 1

  // Half-window 4-token novelty: how many 4-grams in second half never appeared in first half
  let halfNovelty = 1
  if (n >= 160) {
    const mid = Math.floor(n / 2)
    const firstHalf = new Set()
    for (let i = 0; i + 4 <= mid; i += 1) {
      firstHalf.add(`${tokens[i]}\u0001${tokens[i + 1]}\u0001${tokens[i + 2]}\u0001${tokens[i + 3]}`)
    }
    let secondTotal = 0
    let fresh = 0
    for (let i = mid; i + 4 <= n; i += 1) {
      secondTotal += 1
      const g = `${tokens[i]}\u0001${tokens[i + 1]}\u0001${tokens[i + 2]}\u0001${tokens[i + 3]}`
      if (!firstHalf.has(g)) fresh += 1
    }
    halfNovelty = secondTotal > 0 ? fresh / secondTotal : 1
  }

  return {
    tokenCount: n,
    uniqueRatio: Number(uniqueRatio.toFixed(3)),
    halfNovelty: Number(halfNovelty.toFixed(3)),
  }
}

/**
 * Operator 4: Prose line repetition (exempting code blocks, diffs, and tables).
 */
export function detectProseLineRepeat(windowText, preset) {
  const lines = windowText.split(/\r?\n/)
  const counts = new Map()
  const rawByNorm = new Map()
  let inFence = false
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence || isExemptLine(line)) continue
    const norm = normalizeProseLine(line)
    if (norm.length < 18) continue
    counts.set(norm, (counts.get(norm) || 0) + 1)
    if (!rawByNorm.has(norm)) rawByNorm.set(norm, line.trim())
  }
  let bestNorm = ''
  let bestCount = 0
  for (const [norm, count] of counts) {
    if (count > bestCount) {
      bestNorm = norm
      bestCount = count
    }
  }
  if (bestCount >= preset.lineRepeatMinCount) {
    return { count: bestCount, excerpt: trimExcerpt(rawByNorm.get(bestNorm)) }
  }
  return null
}

/**
 * Evaluate a single in-flight reasoning step.
 *
 * @param {object} input
 * @param {string} input.tailWindow - trailing reasoning text (up to ~8k chars)
 * @param {number} input.totalChars - total reasoning characters accumulated in this attempt
 * @param {number} input.estTokens - total estimated reasoning tokens accumulated in this attempt
 * @param {number} [input.activeMs=0] - active streaming duration excluding >15s idle pauses
 * @param {object} [config] - sanitized Watchdog config
 * @returns {object|null} alert descriptor or null if healthy
 */
export function evaluateReasoningWindow(input, config = DEFAULT_WATCHDOG_CONFIG) {
  const cfg = sanitizeWatchdogConfig(config)
  if (!cfg.enabled) return null

  const tailWindow = String(input?.tailWindow ?? '').slice(-TAIL_WINDOW_CHARS)
  const totalChars = Math.max(tailWindow.length, Number(input?.totalChars) || 0)
  const estTokens = Number.isFinite(input?.estTokens) && input.estTokens > 0
    ? Math.round(input.estTokens)
    : estimateReasoningTokens(tailWindow)
  const activeMs = Math.max(0, Math.round(Number(input?.activeMs) || 0))
  const preset = getWatchdogPreset(cfg.sensitivity)

  if (tailWindow.length < 120) return null

  // 1) Critical: exact periodic repeat (1..1500 chars)
  const periodic = detectPeriodicRepeat(tailWindow, preset)
  if (periodic !== null) {
    return {
      severity: 'critical',
      kind: 'reasoning-periodic',
      title: '检测到思考复读循环',
      summary: `末尾 ${periodic.period} 字片段连续重复 ×${periodic.repeats}（本步约 ${formatKTokens(estTokens)}）`,
      excerpt: periodic.excerpt,
      metrics: { estTokens, totalChars, activeMs, period: periodic.period, repeats: periodic.repeats },
    }
  }

  // 2) Critical: digit-folded enumeration loop
  const numbered = detectNumberedLoop(tailWindow, preset)
  if (numbered !== null) {
    return {
      severity: 'critical',
      kind: 'reasoning-numbered-loop',
      title: '检测到思考穷举空转',
      summary: `相似编号句式连续重复 ×${numbered.repeats}（本步约 ${formatKTokens(estTokens)}）`,
      excerpt: numbered.excerpt,
      metrics: { estTokens, totalChars, activeMs, period: numbered.period, repeats: numbered.repeats },
    }
  }

  // 3) Mixed-token 4-gram uniqueness & half-window novelty
  const tokenMetrics = computeMixedTokenMetrics(tailWindow)
  if (estTokens >= preset.uniqueMinTokens && tokenMetrics.uniqueRatio <= preset.uniqueMaxRatio) {
    return {
      severity: 'critical',
      kind: 'reasoning-collapse',
      title: '检测到思考原地打转',
      summary: `思考词元唯一率跌至 ${Math.round(tokenMetrics.uniqueRatio * 100)}%（新意 ${Math.round(tokenMetrics.halfNovelty * 100)}%，本步约 ${formatKTokens(estTokens)}）`,
      excerpt: pickRepeatedExcerpt(tailWindow),
      metrics: { estTokens, totalChars, activeMs, ...tokenMetrics },
    }
  }
  if (estTokens >= preset.noveltyMinTokens && tokenMetrics.halfNovelty <= preset.noveltyMaxRatio) {
    return {
      severity: 'critical',
      kind: 'reasoning-stalled',
      title: '检测到思考新意枯竭',
      summary: `后半段思考新意度仅 ${Math.round(tokenMetrics.halfNovelty * 100)}%（唯一率 ${Math.round(tokenMetrics.uniqueRatio * 100)}%，本步约 ${formatKTokens(estTokens)}）`,
      excerpt: pickRepeatedExcerpt(tailWindow),
      metrics: { estTokens, totalChars, activeMs, ...tokenMetrics },
    }
  }

  // 4) Critical: prose line repetition (code/table/diff exempt)
  const lineRep = detectProseLineRepeat(tailWindow, preset)
  if (lineRep !== null) {
    return {
      severity: 'critical',
      kind: 'reasoning-line-repeat',
      title: '检测到思考句段复现',
      summary: `同一推理句在窗口内重复出现 ×${lineRep.count}（本步约 ${formatKTokens(estTokens)}）`,
      excerpt: lineRep.excerpt,
      metrics: { estTokens, totalChars, activeMs, count: lineRep.count, ...tokenMetrics },
    }
  }

  // 5) Warning: divergence / heavy self-backtracking without strict verbatim loop
  const winTokens = Math.max(1, estimateReasoningTokens(tailWindow))
  const btMatches = tailWindow.match(BACKTRACK_RE)
  const backtrackCount = btMatches ? btMatches.length : 0
  const backtrackPer1kTok = Number(((backtrackCount * 1000) / winTokens).toFixed(2))
  if (
    estTokens >= preset.divMinTokens
    && backtrackPer1kTok >= preset.divMinBacktrackPer1kTok
    && tokenMetrics.halfNovelty <= preset.divMaxHalfNovelty
  ) {
    return {
      severity: 'warning',
      kind: 'reasoning-divergence',
      title: '疑似思考反复拉扯',
      summary: `本步约 ${formatKTokens(estTokens)}，近期回溯 ${backtrackCount} 次（${backtrackPer1kTok}/千tok），新意度 ${Math.round(tokenMetrics.halfNovelty * 100)}%`,
      excerpt: pickRepeatedExcerpt(tailWindow),
      metrics: { estTokens, totalChars, activeMs, backtrackCount, backtrackPer1kTok, ...tokenMetrics },
    }
  }

  // 6) Warning: single-step token budget hard cap (zero tool call / zero text output yet)
  if (cfg.budgetTokens > 0 && estTokens >= cfg.budgetTokens) {
    return {
      severity: 'warning',
      kind: 'reasoning-budget',
      title: '单步思考体量偏大',
      summary: `本步纯思考已达约 ${formatKTokens(estTokens)}（尚未调用工具或输出正文），留意是否发散`,
      excerpt: '',
      metrics: { estTokens, totalChars, activeMs, budgetTokens: cfg.budgetTokens, ...tokenMetrics },
    }
  }

  return null
}

/**
 * Normalize a tool call into a deterministic compact fingerprint.
 *
 * The fingerprint must distinguish calls that differ only after a few hundred
 * characters. Truncating the arguments produced exactly the false positive the
 * watchdog was reported for: every `pwsh` call whose script shared a 400-char
 * prefix — which is most multi-step shell exploration — collapsed into one
 * signature, so 27,617 genuinely different calls across 487,080 real tool calls
 * read as an idle loop. Hash the whole normalized argument string instead; the
 * digest is fixed-width, so the cost is the same as the old slice.
 *
 * `turn`/`step` are deliberately NOT part of the signature: a genuine loop
 * repeats the same call in *different* steps, so folding the step in would make
 * the repeat detector unable to fire at all. Parallel fan-out inside one step
 * is excluded where the streak is counted instead — see `evaluateToolLoop`.
 *
 * @param toolName - tool name.
 * @param rawArgs - arguments as received (string or object).
 * @returns `name::digest`.
 */
export function buildToolSignature(toolName, rawArgs) {
  const name = String(toolName ?? '').trim() || '(tool)'
  let normalized = ''
  if (typeof rawArgs === 'string') {
    normalized = rawArgs
  } else if (rawArgs !== null && rawArgs !== undefined) {
    try {
      normalized = JSON.stringify(rawArgs)
    } catch {
      normalized = String(rawArgs)
    }
  }
  return `${name}::${hashString(normalized)}`
}

/**
 * FNV-1a 64-bit over the UTF-16 code units, rendered as 16 hex chars.
 *
 * A full cryptographic digest is unnecessary here: the input is one tool call's
 * arguments and the comparison is exact equality within a bounded history, so a
 * well-distributed 64-bit hash is enough. Implemented inline because this module
 * is intentionally dependency-free and runs in the host's plain Node context.
 *
 * @param input - text to hash.
 * @returns 16-char hex digest.
 */
function hashString(input) {
  const text = String(input ?? '')
  // Two 32-bit lanes keeps the arithmetic inside safe-integer range.
  let h1 = 0x811c9dc5
  let h2 = 0xc2b2ae35
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    h1 ^= code
    h1 = Math.imul(h1, 0x01000193) >>> 0
    h2 ^= code + i
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')
}

/**
 * Evaluate trailing assistant text output (`text-delta`) strictly for confirmed
 * verbatim / numbered / line degeneration loops. Intentionally NEVER triggers
 * budget or divergence warnings so long articles, docs, and code remain silent.
 */
export function evaluateTextWindow(input, config = DEFAULT_WATCHDOG_CONFIG) {
  const cfg = sanitizeWatchdogConfig(config)
  if (!cfg.enabled || !cfg.detectTextLoop) return null
  const tailWindow = typeof input?.tailWindow === 'string' ? input.tailWindow : ''
  if (tailWindow.length < 160) return null

  const preset = getWatchdogPreset(cfg.sensitivity)
  const totalChars = Math.max(tailWindow.length, Number(input?.totalChars) || 0)

  const periodic = detectPeriodicRepeat(tailWindow, preset)
  if (periodic !== null) {
    return {
      severity: 'critical',
      kind: 'text-periodic-repeat',
      title: '检测到正文复读死循环',
      summary: `回复正文末尾出现 ${periodic.period} 字周期片段连续重复 ×${periodic.repeats}（本段已输出 ${totalChars} 字）`,
      excerpt: periodic.excerpt,
      metrics: { totalChars, period: periodic.period, repeats: periodic.repeats },
    }
  }

  const numLoop = detectNumberedLoop(tailWindow, preset)
  if (numLoop !== null) {
    return {
      severity: 'critical',
      kind: 'text-numbered-loop',
      title: '检测到正文编号套娃循环',
      summary: `回复正文连续输出相似编号句式 ×${numLoop.repeats}（本段已输出 ${totalChars} 字）`,
      excerpt: numLoop.excerpt,
      metrics: { totalChars, period: numLoop.period, repeats: numLoop.repeats },
    }
  }

  const lineRep = detectProseLineRepeat(tailWindow, preset)
  if (lineRep !== null) {
    return {
      severity: 'critical',
      kind: 'text-line-repeat',
      title: '检测到正文句段重复刷屏',
      summary: `回复正文同一句段重复出现 ×${lineRep.count}（本段已输出 ${totalChars} 字）`,
      excerpt: lineRep.excerpt,
      metrics: { totalChars, count: lineRep.count },
    }
  }

  return null
}

/**
 * Collapse same-step siblings so a cycle is only ever detected across steps.
 *
 * Parallel fan-out means one step can hold `A B A B`; treating that as
 * ping-pong would fire on ordinary batch exploration. Keeping one entry per
 * step preserves the real pattern (the same cycle returning in later steps)
 * while removing the intra-step noise.
 *
 * @param history - trailing tool history.
 * @returns one entry per distinct step, in order.
 */
function crossStepSequence(history) {
  const out = []
  for (const entry of history) {
    if (!entry) continue
    const previous = out[out.length - 1]
    if (previous !== undefined && Number.isFinite(entry.step) && entry.step === previous.step) {
      // Same step: keep the latest call of that step, which is what the model
      // ended the step on, and never let it count as a separate cycle member.
      out[out.length - 1] = entry
      continue
    }
    out.push(entry)
  }
  return out
}

/**
 * Detect alternating tool ping-pong cycles (period 2 or 3) at the tail of history:
 *   - Exact signature cycle: A → B → A → B → A → B (or A → B → C → A → B → C ...)
 *   - Error-coupled edit/test oscillation: ToolA → ToolB → ToolA → ToolB ... where
 *     every cycle carries at least one failed tool result even if arguments tweak slightly.
 */
function detectToolPingPong(rawHistory, preset) {
  const history = crossStepSequence(rawHistory)
  const len = history.length
  if (len < 5) return null

  // 1) Exact signature alternating cycle (period 2 or 3)
  for (const period of [2, 3]) {
    const minCycles = period === 2 ? Math.max(3, preset.toolPingPongCycles) : preset.toolPingPongCycles
    const needed = period * minCycles
    if (len < needed) continue

    const baseStart = len - period
    const sigs = []
    for (let k = 0; k < period; k += 1) sigs.push(history[baseStart + k]?.sig)
    if (sigs.some(s => !s)) continue
    // Ignore uniform single-signature streak (handled by tool-repeat)
    if (new Set(sigs).size < 2) continue

    let matched = period
    while (matched < len) {
      const idx = len - 1 - matched
      const expected = sigs[(period - 1 - (matched % period) + period) % period]
      if (history[idx]?.sig === expected) matched += 1
      else break
    }
    const cycles = Math.floor(matched / period)
    if (cycles >= minCycles) {
      const chainNames = []
      for (let k = 0; k < period; k += 1) chainNames.push(history[baseStart + k].name)
      const chain = chainNames.join(' → ')
      const last = history[len - 1]
      return {
        severity: 'critical',
        kind: 'tool-pingpong',
        title: '检测到工具交替死循环',
        summary: `工具链 ${chain} 以相同参数交替空转 ×${cycles} 轮回`,
        excerpt: last?.argPreview ? trimExcerpt(last.argPreview, 96) : chain,
        metrics: { period, cycles, chain },
      }
    }
  }

  // 2) Name-level period-2 edit/test failure oscillation (allows slight arg edits)
  const oscCycles = Math.max(2, preset.toolPingPongCycles)
  const oscNeeded = oscCycles * 2
  if (len >= oscNeeded) {
    const nameB = history[len - 1]?.name
    const nameA = history[len - 2]?.name
    if (nameA && nameB && nameA !== nameB) {
      let matched = 2
      while (matched < len) {
        const idx = len - 1 - matched
        const expectedName = matched % 2 === 0 ? nameB : nameA
        if (history[idx]?.name === expectedName) matched += 1
        else break
      }
      const cycles = Math.floor(matched / 2)
      if (cycles >= oscCycles) {
        const windowItems = history.slice(len - cycles * 2)
        let failedCycles = 0
        let lastErr = ''
        for (let c = 0; c < cycles; c += 1) {
          const first = windowItems[c * 2]
          const second = windowItems[c * 2 + 1]
          const hasErr = (first?.settled && first?.isError) || (second?.settled && second?.isError)
          if (hasErr) {
            failedCycles += 1
            if (second?.errorPreview) lastErr = second.errorPreview
            else if (first?.errorPreview) lastErr = first.errorPreview
          }
        }
        if (failedCycles >= oscCycles) {
          const chain = `${nameA} → ${nameB}`
          return {
            severity: 'critical',
            kind: 'tool-pingpong',
            title: '检测到工具交替报错循环',
            summary: `工具链 ${chain} 连续 ${cycles} 轮回交替执行且每轮均触发报错`,
            excerpt: lastErr ? trimExcerpt(lastErr, 96) : chain,
            metrics: { period: 2, cycles, failedCycles, chain },
          }
        }
      }
    }
  }

  return null
}

/**
 * Whether two history entries are the same call repeated in a *later* step.
 *
 * Parallel fan-out is normal agent behaviour: one assistant message can emit
 * dozens of tool calls, all sharing a `step`. Those are one decision, not a
 * loop, and must never accumulate into a repeat streak. A genuine idle loop
 * comes back to the same call after the results — i.e. in a different step.
 *
 * @param entry - newer entry.
 * @param previous - older entry.
 * @returns true when this is a repeat across steps.
 */
function isCrossStepRepeat(entry, previous) {
  if (!entry || !previous) return false
  if (entry.sig !== previous.sig) return false
  const a = entry.step
  const b = previous.step
  // Without step metadata (older logs, other hosts) fall back to counting it.
  if (!Number.isFinite(a) || !Number.isFinite(b)) return true
  return a !== b
}

/**
 * Evaluate trailing tool call history within the current turn for identical-call loops,
 * alternating ping-pong cycles, same-tool consecutive errors, or cross-tool error storms.
 */
export function evaluateToolLoop(history, config = DEFAULT_WATCHDOG_CONFIG) {
  const cfg = sanitizeWatchdogConfig(config)
  if (!cfg.enabled || !cfg.detectToolLoop || !Array.isArray(history) || history.length === 0) return null
  const preset = getWatchdogPreset(cfg.sensitivity)

  const last = history[history.length - 1]
  if (!last) return null

  // 1) Identical (toolName + full args digest) streak across *distinct* steps.
  //    Same-step siblings are parallel fan-out and are skipped, not counted.
  let sameStreak = 1
  for (let i = history.length - 2; i >= 0; i -= 1) {
    if (isCrossStepRepeat(history[i], history[i + 1])) sameStreak += 1
    else break
  }
  if (sameStreak >= preset.toolSameLimit) {
    return {
      severity: 'critical',
      kind: 'tool-repeat',
      title: '检测到工具空转循环',
      summary: `工具 ${last.name} 以相同参数连续调用 ×${sameStreak}`,
      excerpt: last.argPreview ? trimExcerpt(last.argPreview, 96) : '',
      metrics: { toolName: last.name, streak: sameStreak },
    }
  }

  // 2) Alternating tool ping-pong cycle (A→B→A→B, A→B→C→A→B→C, or edit/test error oscillation)
  const pingpong = detectToolPingPong(history, preset)
  if (pingpong !== null) return pingpong

  // 3) Same-tool consecutive error streak (ignoring pending entries without result yet)
  const settled = history.filter(item => item && item.settled === true)
  if (settled.length >= preset.toolErrorLimit) {
    const tail = settled[settled.length - 1]
    if (tail.isError === true) {
      let errStreak = 1
      for (let i = settled.length - 2; i >= 0; i -= 1) {
        if (settled[i].isError === true && settled[i].name === tail.name) errStreak += 1
        else break
      }
      if (errStreak >= preset.toolErrorLimit) {
        return {
          severity: 'critical',
          kind: 'tool-error-loop',
          title: '检测到工具连续报错',
          summary: `工具 ${tail.name} 连续失败 ×${errStreak}，可能陷入修复死循环`,
          excerpt: tail.errorPreview ? trimExcerpt(tail.errorPreview, 96) : '',
          metrics: { toolName: tail.name, streak: errStreak },
        }
      }
    }
  }

  // 4) Cross-tool consecutive error storm (switching tools while failing every time)
  if (settled.length >= preset.toolErrorStormLimit) {
    const tail = settled[settled.length - 1]
    if (tail.isError === true) {
      let stormStreak = 1
      const names = [tail.name]
      for (let i = settled.length - 2; i >= 0; i -= 1) {
        if (settled[i].isError === true) {
          stormStreak += 1
          names.push(settled[i].name)
        } else {
          break
        }
      }
      const distinct = new Set(names)
      if (stormStreak >= preset.toolErrorStormLimit && distinct.size >= 2) {
        const uniqueOrder = [...new Set(names.reverse())].slice(0, 4).join(' / ')
        return {
          severity: 'critical',
          kind: 'tool-error-storm',
          title: '检测到跨工具连续报错',
          summary: `连续 ${stormStreak} 次工具调用全部失败（涉及 ${uniqueOrder}）`,
          excerpt: tail.errorPreview ? trimExcerpt(tail.errorPreview, 96) : '',
          metrics: { streak: stormStreak, tools: [...distinct] },
        }
      }
    }
  }

  return null
}

/**
 * Evaluate cumulative multi-step churn across the entire active turn so multi-step
 * "short think -> read tool -> short think -> read tool" spinning cannot slip past
 * single-step budgets. Always emits gentle `warning` severity.
 */
export function evaluateTurnChurn(turnState, config = DEFAULT_WATCHDOG_CONFIG) {
  const cfg = sanitizeWatchdogConfig(config)
  if (!cfg.enabled || !cfg.detectTurnChurn || !turnState || typeof turnState !== 'object') return null
  const preset = getWatchdogPreset(cfg.sensitivity)

  const reasoningTokens = Math.max(0, Math.round(Number(turnState.reasoningTokens) || 0))
  const reasoningSteps = Math.max(0, Math.round(Number(turnState.reasoningSteps) || 0))
  const toolCalls = Math.max(0, Math.round(Number(turnState.toolCalls) || 0))
  const errorCalls = Math.max(0, Math.round(Number(turnState.errorCalls) || 0))

  // 1) Multi-step cumulative reasoning budget notice (requires >= 3 reasoning steps)
  const turnReasonLimit = cfg.budgetTokens > 0
    ? Math.max(preset.turnReasoningMinTokens, Math.round(cfg.budgetTokens * preset.turnBudgetMultiplier))
    : preset.turnReasoningMinTokens
  if (reasoningSteps >= 3 && reasoningTokens >= turnReasonLimit) {
    return {
      severity: 'warning',
      kind: 'turn-reasoning-churn',
      title: '本轮累计思考体量偏高',
      summary: `本轮已跨 ${reasoningSteps} 步累计思考约 ${formatKTokens(reasoningTokens)}（工具调用 ${toolCalls} 次），留意是否多步原地打转`,
      excerpt: '',
      metrics: { reasoningTokens, reasoningSteps, toolCalls, errorCalls, turnReasonLimit },
    }
  }

  // 2) High-frequency tool churn (either with recurring errors or extreme volume)
  const hardToolLimit = Math.round(preset.turnToolChurnLimit * 1.4)
  if (
    (toolCalls >= preset.turnToolChurnLimit && errorCalls >= preset.turnToolChurnMinErrors)
    || toolCalls >= hardToolLimit
  ) {
    const errNote = errorCalls > 0 ? `，其中失败 ${errorCalls} 次` : ''
    return {
      severity: 'warning',
      kind: 'turn-tool-churn',
      title: '本轮工具调用频次偏高',
      summary: `本轮已累计调用工具 ${toolCalls} 次${errNote}，留意是否陷入长链空转`,
      excerpt: '',
      metrics: { reasoningTokens, reasoningSteps, toolCalls, errorCalls, toolLimit: preset.turnToolChurnLimit },
    }
  }

  return null
}

function formatKTokens(tokens) {
  const n = Math.max(0, Math.round(Number(tokens) || 0))
  if (n < 1000) return `${n} tok`
  return `${(n / 1000).toFixed(1)}k tok`
}
