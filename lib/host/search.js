// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Host module: authenticated read-only cross-session search route (`/powertoys/search`).
 *
 * Reuses DSH's native `sessionQuery` service (`searchSessions` + `listSessions`)
 * directly so searches stay fast, zero-bloat, and cover full message bodies
 * across all sessions (including sessions whose titles do not contain the query
 * and archived sessions). Falls back cleanly to live in-memory `ctx.sessions`
 * when `sessionQuery` is unavailable in minimal deployments.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { promisify } from 'node:util'
import { zstdDecompress, zstdDecompressSync } from 'node:zlib'
import { readSessionEvents } from './export-md.js'
import { rejectUnauthorizedHostRequest } from './auth.js'

const zstdDecompressAsync = typeof zstdDecompress === 'function' ? promisify(zstdDecompress) : null
const DISK_SCAN_CONCURRENCY = 4
const yieldToEventLoop = () => new Promise(resolve => setImmediate(resolve))

const SEARCH_ROUTE = '/powertoys/search'
const MAX_LIMIT = 30
const DEFAULT_LIMIT = 20
const NON_HUMAN_USER_SOURCES = new Set([
  'skill-invocation',
  'system',
  'compaction',
  'internal',
  'runtime-context',
])

// Per-file mtime cache for cold on-disk sessions (`session.v4.jsonl.zstd` / `.jsonl`).
// Keeps only lightweight human + assistant visible message text (no tool blobs,
// no subagent sessions, no `<system-reminder>` noise) so searches after cold
// restart take a few milliseconds with zero external dependencies.
const diskSessionCache = new Map() // filePath -> { mtimeMs, id, cwd, updatedAt, title, messages: [{ role, text }] }

function isVisibleUserSessionHeader(hdr) {
  if (!hdr || typeof hdr !== 'object') return false
  if (typeof hdr.id !== 'string' || !hdr.id) return false
  if (typeof hdr.cwd !== 'string' || !hdr.cwd) return false
  if (hdr.parentSession) return false
  if (hdr.origin === 'subagent') return false
  if (Number(hdr.delegationDepth) > 0) return false
  return true
}

function stripSystemReminderNoise(text) {
  return String(text ?? '')
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/gi, ' ')
    .trim()
}

const ZSTD_MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])

/**
 * Decompress a single-frame OR concatenated multi-frame `.zstd` file.
 * Electron's bundled Node 24 stops `zstdDecompressSync` after the first frame
 * (typically just the 1-line JSONL session header), whereas DSH appends each
 * batch as a new Zstd frame starting with magic `28 B5 2F FD`.
 */
export function decompressAllZstdFrames(buf) {
  if (typeof zstdDecompressSync !== 'function') return ''
  const first = zstdDecompressSync(buf)
  const firstStr = first.toString('utf8')
  let pos = buf.indexOf(ZSTD_MAGIC, 4)
  if (pos === -1) return firstStr
  const firstNl = firstStr.indexOf('\n')
  if (firstNl !== -1 && firstNl < firstStr.trimEnd().length - 1) {
    return firstStr
  }
  const parts = [firstStr]
  while (pos !== -1) {
    try {
      const piece = zstdDecompressSync(buf.subarray(pos))
      if (piece.length > 0) parts.push(piece.toString('utf8'))
    } catch {
      // Magic bytes may rarely appear inside compressed payload; skip safely.
    }
    pos = buf.indexOf(ZSTD_MAGIC, pos + 4)
  }
  return parts.join('')
}

/**
 * Async counterpart of `decompressAllZstdFrames`: offloads Zstd frames to
 * libuv's threadpool via `zstdDecompress` so cold disk scans never stall
 * concurrent Host HTTP/SSE routes on the main event loop.
 */
export async function decompressAllZstdFramesAsync(buf) {
  if (typeof zstdDecompressAsync !== 'function') {
    return decompressAllZstdFrames(buf)
  }
  const first = await zstdDecompressAsync(buf)
  const firstStr = first.toString('utf8')
  let pos = buf.indexOf(ZSTD_MAGIC, 4)
  if (pos === -1) return firstStr
  const firstNl = firstStr.indexOf('\n')
  if (firstNl !== -1 && firstNl < firstStr.trimEnd().length - 1) {
    return firstStr
  }
  const parts = [firstStr]
  while (pos !== -1) {
    try {
      const piece = await zstdDecompressAsync(buf.subarray(pos))
      if (piece.length > 0) parts.push(piece.toString('utf8'))
    } catch {
      // Magic bytes may rarely appear inside compressed payload; skip safely.
    }
    pos = buf.indexOf(ZSTD_MAGIC, pos + 4)
  }
  return parts.join('')
}

function parseSessionFileOnDisk(filePath, mtimeMs) {
  const cached = diskSessionCache.get(filePath)
  if (cached && cached.mtimeMs === mtimeMs) return cached

  let rawText = ''
  try {
    const buf = readFileSync(filePath)
    if (filePath.endsWith('.zstd') || filePath.endsWith('.zst')) {
      rawText = decompressAllZstdFrames(buf)
      if (!rawText) return null
    } else {
      rawText = buf.toString('utf8')
    }
  } catch {
    return null
  }
  return buildParsedDiskSession(filePath, mtimeMs, rawText)
}

async function parseSessionFileOnDiskAsync(filePath, mtimeMs) {
  const cached = diskSessionCache.get(filePath)
  if (cached && cached.mtimeMs === mtimeMs) return cached

  let rawText = ''
  try {
    const buf = await readFile(filePath)
    if (filePath.endsWith('.zstd') || filePath.endsWith('.zst')) {
      rawText = await decompressAllZstdFramesAsync(buf)
      if (!rawText) return null
    } else {
      rawText = buf.toString('utf8')
    }
  } catch {
    return null
  }
  return buildParsedDiskSession(filePath, mtimeMs, rawText)
}

function buildParsedDiskSession(filePath, mtimeMs, rawText) {
  const lines = rawText.split(/\r?\n/)
  if (lines.length === 0 || !lines[0]) return null

  let header = null
  try {
    header = JSON.parse(lines[0])
  } catch {
    return null
  }
  if (!isVisibleUserSessionHeader(header)) {
    const skipped = { mtimeMs, skip: true }
    diskSessionCache.set(filePath, skipped)
    return skipped
  }

  const messages = []
  let title = typeof header.title === 'string' ? header.title.trim() : ''
  let lastTime = Number(header.updatedAt ?? header.createdAt ?? mtimeMs) || mtimeMs
  let totalChars = 0
  let evTurn = 0
  let maxEvTurn = 0
  let humanTurn = 0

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
    if (Number.isFinite(ev.time) && ev.time > lastTime) lastTime = ev.time
    if (Number.isFinite(ev.data?.turn) && ev.data.turn >= 1) {
      evTurn = Number(ev.data.turn)
      if (evTurn > maxEvTurn) maxEvTurn = evTurn
    }
    if (ev.type === 'turn/start') continue
    if (ev.type === 'session/title' && typeof ev.data?.title === 'string' && ev.data.title.trim()) {
      title = ev.data.title.trim()
      continue
    }
    if (ev.type !== 'user/message' && ev.type !== 'assistant/message') continue
    if ('surfaceOp' in ev && ev.surfaceOp !== 'append') continue
    if (ev.type === 'user/message') {
      const srcKind = ev.data?.source?.kind ?? ev.data?.message?.source?.kind
      if (typeof srcKind === 'string' && NON_HUMAN_USER_SOURCES.has(srcKind)) continue
      humanTurn += 1
    }
    const text = stripSystemReminderNoise(extractEventMessageText(ev))
    if (!text) continue
    const charStart = totalChars
    totalChars += text.length + 120
    messages.push({
      role: ev.type === 'user/message' ? 'user' : 'assistant',
      text,
      charStart,
      seq: Number.isFinite(ev.seq) ? Number(ev.seq) : null,
      turn: evTurn > 0 ? evTurn : Math.max(1, humanTurn),
    })
  }

  const entry = {
    mtimeMs,
    skip: false,
    id: header.id,
    cwd: header.cwd,
    updatedAt: lastTime,
    title,
    totalChars,
    totalTurns: maxEvTurn > 0 ? maxEvTurn : Math.max(humanTurn, messages.length > 0 ? messages[messages.length - 1].turn : 0),
    messages,
  }
  diskSessionCache.set(filePath, entry)
  return entry
}

/**
 * Pick the newest session log inside one session directory.
 *
 * The version in the filename is a host implementation detail that moves
 * (`session.v3.jsonl.zstd`, `session.v4.jsonl.zstd`, and `_concat.jsonl` all
 * exist on one machine). Pinning a version meant a DSH bump silently turned
 * cold-session search off with no error — the failure mode this whole pass is
 * about. Match by extension and take the most recently written file instead,
 * so a future `session.v5.*` keeps working without a code change.
 *
 * @param files - directory entry names.
 * @param dirPath - absolute directory, used for mtime comparison.
 * @param statImpl - injectable `statSync`.
 * @returns the chosen filename, or null when the directory holds no log.
 */
export function pickSessionLogFile(files, dirPath, statImpl = statSync) {
  if (!Array.isArray(files) || files.length === 0) return null
  const candidates = files.filter(name =>
    typeof name === 'string'
    && (name.endsWith('.jsonl.zstd') || name.endsWith('.jsonl') || name.endsWith('.jsonl.zst')))
  if (candidates.length === 0) return null
  if (candidates.length === 1) return candidates[0]

  let best = null
  let bestMtime = -1
  for (const name of candidates) {
    let mtime = 0
    try {
      mtime = Number(statImpl(join(dirPath, name)).mtimeMs) || 0
    } catch {
      // Unreadable entry: keep it as a last resort rather than dropping the
      // session entirely.
      mtime = 0
    }
    // Prefer a real session log over an aggregate `_concat.jsonl` at equal mtime.
    const isConcat = name.startsWith('_')
    if (best === null || mtime > bestMtime || (mtime === bestMtime && best.startsWith('_') && !isConcat)) {
      best = name
      bestMtime = mtime
    }
  }
  return best
}

/**
 * Resolve the on-disk sessions root, honouring an injected override first.
 * @param options - `{ sessionsDir, env }` overrides for tests.
 * @returns absolute path, or '' when the directory does not exist.
 */
export function resolveDiskSessionsDir(options = {}) {
  if (typeof options.sessionsDir === 'string' && options.sessionsDir) {
    return options.sessionsDir
  }
  const envHome = options.env?.DSH_HOME ?? process.env.DSH_HOME
  if (envHome) {
    const p = join(envHome, 'sessions')
    if (existsSync(p)) return p
  }
  const fallback = join(homedir(), '.dsh', 'sessions')
  return existsSync(fallback) ? fallback : ''
}

function buildAnchorPhrase(text, query) {
  const clean = redactSecrets(String(text ?? '').replace(/\s+/g, ' ').trim())
  const idx = clean.toLowerCase().indexOf(query.toLowerCase())
  if (idx === -1) return ''
  const start = Math.max(0, idx - 8)
  const end = Math.min(clean.length, idx + query.length + 10)
  return clean.slice(start, end).trim()
}

function collectDiskMatches(parsed, q, qLower, maxMatches = 12) {
  const matches = []
  let matchCount = 0
  let firstMatchPosition = null
  const denom = Math.max(1, parsed.totalChars || 1)
  for (let i = parsed.messages.length - 1; i >= 0; i -= 1) {
    const msg = parsed.messages[i]
    const hitAt = msg.text.toLowerCase().indexOf(qLower)
    if (hitAt === -1) continue
    matchCount += 1
    if (firstMatchPosition === null) {
      firstMatchPosition = Math.max(0, Math.min(1, (msg.charStart + hitAt) / denom))
    }
    if (matches.length < maxMatches) {
      matches.push({
        seq: Number.isFinite(msg.seq) ? msg.seq : null,
        turn: Number.isFinite(msg.turn) ? msg.turn : null,
        role: msg.role,
        snippet: extractTextSnippet(msg.text, q, 38),
        anchorPhrase: buildAnchorPhrase(msg.text, q),
      })
    }
  }
  return { matches, matchCount, firstMatchPosition }
}

export function searchDiskColdSessions(sessionsDir, q, { limit, seen, archivedIds, projCache }) {
  if (!sessionsDir || !existsSync(sessionsDir)) return []
  const qLower = q.toLowerCase()
  const candidates = []

  let wsDirs = []
  try {
    wsDirs = readdirSync(sessionsDir, { withFileTypes: true }).filter(d => d.isDirectory())
  } catch {
    return []
  }

  const activePaths = new Set()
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
      const targetFile = pickSessionLogFile(files, sdPath)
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
      const parsed = parseSessionFileOnDisk(fullPath, st.mtimeMs)
      if (!parsed || parsed.skip || seen.has(parsed.id)) continue

      const { matches, matchCount, firstMatchPosition } = collectDiskMatches(parsed, q, qLower, 12)
      const primary = matches[0] ?? null
      let snippet = primary ? primary.snippet : ''
      let role = primary ? primary.role : 'assistant'
      const matchPosition = firstMatchPosition
      const matchTurn = primary ? primary.turn : null
      const matchSeq = primary ? primary.seq : null
      const resolvedTitle = resolveSessionTitle(
        { id: parsed.id, cwd: parsed.cwd, title: parsed.title },
        null,
        projCache,
        snippet,
      )
      if (!snippet && resolvedTitle.toLowerCase().includes(qLower)) {
        snippet = `标题匹配：${resolvedTitle}`
        role = 'title'
      }
      if (!snippet) continue
      candidates.push({
        sessionId: parsed.id,
        title: resolvedTitle,
        workspace: workspaceName(parsed.cwd),
        snippet,
        matchKind: role === 'title' ? 'title' : 'content',
        role,
        matchPosition,
        matchTurn,
        matchSeq,
        matchCount,
        matches,
        totalTurns: parsed.totalTurns || null,
        updatedAt: parsed.updatedAt,
        archived: archivedIds.has(parsed.id),
      })
    }
  }

  // Prune deleted session files from cache
  for (const key of diskSessionCache.keys()) {
    if (key.startsWith(sessionsDir) && !activePaths.has(key)) {
      diskSessionCache.delete(key)
    }
  }

  candidates.sort((a, b) => b.updatedAt - a.updatedAt)
  return candidates.slice(0, limit)
}

/**
 * Async bounded-concurrency cold disk session scanner (concurrency = 4).
 * Offloads file I/O & Zstd decompression from the main event loop and yields
 * between entries so concurrent Host routes remain responsive.
 */
export async function searchDiskColdSessionsAsync(sessionsDir, q, { limit, seen, archivedIds, projCache }) {
  if (!sessionsDir || !existsSync(sessionsDir)) return []
  const qLower = q.toLowerCase()
  const candidates = []

  let wsDirs = []
  try {
    wsDirs = (await readdir(sessionsDir, { withFileTypes: true })).filter(d => d.isDirectory())
  } catch {
    return []
  }

  const activePaths = new Set()
  const fileTasks = []

  for (const ws of wsDirs) {
    const wsPath = join(sessionsDir, ws.name)
    let sessDirs = []
    try {
      sessDirs = (await readdir(wsPath, { withFileTypes: true })).filter(d => d.isDirectory())
    } catch {
      continue
    }
    for (const sd of sessDirs) {
      const sdPath = join(wsPath, sd.name)
      let files = []
      try {
        files = await readdir(sdPath)
      } catch {
        continue
      }
      const targetFile = pickSessionLogFile(files, sdPath)
      if (!targetFile) continue
      const fullPath = join(sdPath, targetFile)
      activePaths.add(fullPath)
      let st
      try {
        st = await stat(fullPath)
      } catch {
        continue
      }
      if (!st.isFile()) continue
      fileTasks.push({ fullPath, mtimeMs: st.mtimeMs })
    }
  }

  let cursor = 0
  const workerCount = Math.min(DISK_SCAN_CONCURRENCY, fileTasks.length)
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < fileTasks.length) {
      const idx = cursor
      cursor += 1
      const { fullPath, mtimeMs } = fileTasks[idx]
      const parsed = await parseSessionFileOnDiskAsync(fullPath, mtimeMs)
      if (!parsed || parsed.skip || seen.has(parsed.id)) {
        await yieldToEventLoop()
        continue
      }
      const { matches, matchCount, firstMatchPosition } = collectDiskMatches(parsed, q, qLower, 12)
      const primary = matches[0] ?? null
      let snippet = primary ? primary.snippet : ''
      let role = primary ? primary.role : 'assistant'
      const matchPosition = firstMatchPosition
      const matchTurn = primary ? primary.turn : null
      const matchSeq = primary ? primary.seq : null
      const resolvedTitle = resolveSessionTitle(
        { id: parsed.id, cwd: parsed.cwd, title: parsed.title },
        null,
        projCache,
        snippet,
      )
      if (!snippet && resolvedTitle.toLowerCase().includes(qLower)) {
        snippet = `标题匹配：${resolvedTitle}`
        role = 'title'
      }
      if (snippet) {
        candidates.push({
          sessionId: parsed.id,
          title: resolvedTitle,
          workspace: workspaceName(parsed.cwd),
          snippet,
          matchKind: role === 'title' ? 'title' : 'content',
          role,
          matchPosition,
          matchTurn,
          matchSeq,
          matchCount,
          matches,
          totalTurns: parsed.totalTurns || null,
          updatedAt: parsed.updatedAt,
          archived: archivedIds.has(parsed.id),
        })
      }
      await yieldToEventLoop()
    }
  })

  await Promise.all(workers)

  for (const key of diskSessionCache.keys()) {
    if (key.startsWith(sessionsDir) && !activePaths.has(key)) {
      diskSessionCache.delete(key)
    }
  }

  candidates.sort((a, b) => b.updatedAt - a.updatedAt)
  return candidates.slice(0, limit)
}

/**
 * Safely retrieve an optional Cordis service without triggering direct
 * property-access traps on un-injected Context proxies.
 */
function safeGetService(scope, key) {
  if (!scope || typeof scope !== 'object') return undefined
  try {
    if (typeof scope.get === 'function') {
      const svc = scope.get(key)
      if (svc !== undefined) return svc
    }
  } catch { /* ignore */ }
  try {
    if (Object.prototype.hasOwnProperty.call(scope, key)) {
      return scope[key]
    }
  } catch { /* ignore */ }
  return undefined
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function workspaceName(cwd) {
  if (typeof cwd !== 'string' || !cwd.trim()) return ''
  const cleaned = cwd.replace(/[\\/]+$/, '')
  return basename(cleaned) || cleaned
}

function redactSecrets(text) {
  return String(text ?? '')
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{16,}|npm_[A-Za-z0-9]{16,}|sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16})\b/g, '[已脱敏]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{16,}\b/gi, 'Bearer [已脱敏]')
}

function extractTextSnippet(text, query, radius = 48) {
  const src = redactSecrets(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (!src) return ''
  const idx = src.toLowerCase().indexOf(query.toLowerCase())
  if (idx === -1) return src.slice(0, radius * 2)
  const start = Math.max(0, idx - radius)
  const end = Math.min(src.length, idx + query.length + radius)
  const prefix = start > 0 ? '…' : ''
  const suffix = end < src.length ? '…' : ''
  return `${prefix}${src.slice(start, end)}${suffix}`
}

function extractEventMessageText(ev) {
  if (!ev || typeof ev !== 'object') return ''
  const data = ev.data ?? {}
  const raw = data.content !== undefined ? data.content : data.message?.content
  if (typeof raw === 'string') return raw
  if (Array.isArray(raw)) {
    const parts = []
    for (const part of raw) {
      if (typeof part === 'string') parts.push(part)
      else if (part && typeof part === 'object' && part.type === 'text' && typeof part.text === 'string') {
        parts.push(part.text)
      }
    }
    return parts.join(' ')
  }
  return ''
}

function resolveSessionTitle(header, liveSession, projCache = null, fallbackSnippet = '') {
  let cachedTitle = ''
  if (projCache && header) {
    try {
      const snap = projCache.cachedSnapshot?.(header) ?? projCache.cachedPredecessorTitle?.(header)
      const meta = snap?.values?.sessionListMetadata
      if (typeof meta?.title === 'string' && meta.title.trim()) cachedTitle = meta.title.trim()
      else if (typeof snap?.title === 'string' && snap.title.trim()) cachedTitle = snap.title.trim()
    } catch { /* ignore */ }
  }
  const candidates = [
    liveSession?.title,
    liveSession?.meta?.title,
    cachedTitle,
    header?.title,
    header?.name,
  ]
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c.trim()
  }
  if (fallbackSnippet) return fallbackSnippet.replace(/^…/, '').slice(0, 36).trim()
  return '未命名会话'
}

/**
 * Pure search orchestrator combining DSH's native `sessionQuery` (content +
 * headers, including archived sessions) with live in-memory sessions fallback.
 */
export async function searchAllSessions(scope, query, options = {}) {
  const q = String(query ?? '').trim()
  const limit = Math.max(1, Math.min(MAX_LIMIT, Number(options.limit) || DEFAULT_LIMIT))
  // `zstd` is the one runtime capability that silently changes the answer:
  // without it, every cold on-disk session is skipped and a search legitimately
  // returns fewer hits with no visible reason. Report it rather than let the
  // caller mistake "no results" for "no matches".
  const coldSearchSupported = typeof zstdDecompressSync === 'function'
  if (!q) {
    return {
      ok: true,
      query: '',
      items: [],
      hasMore: false,
      engine: 'empty',
      coldSearchSupported,
    }
  }

  const qLower = q.toLowerCase()
  const items = []
  const seen = new Set()
  const sessionsSvc = safeGetService(scope, 'sessions')
  const querySvc = safeGetService(scope, 'sessionQuery')
  const projCache = safeGetService(scope, 'sessionProjectionCache')
  const archivedIds = new Set()

  // Optional workspace registry check just to label archived sessions cleanly (never hides them!).
  try {
    const wsReg = safeGetService(scope, 'workspaceRegistry')
    const archived = wsReg?.getArchivedSessionIds?.() ?? wsReg?.archivedSessionIds
    if (archived && typeof archived[Symbol.iterator] === 'function') {
      for (const id of archived) archivedIds.add(String(id))
    }
  } catch { /* ignore */ }

  let engine = 'memory'
  let hasMore = false

  if (querySvc && typeof querySvc.searchSessions === 'function') {
    engine = 'sessionQuery'
    const headerById = new Map()
    const visibleIds = new Set()
    try {
      if (typeof querySvc.listSessions === 'function') {
        const records = await querySvc.listSessions(options.signal)
        if (Array.isArray(records)) {
          for (const rec of records) {
            const h = rec?.header
            // Exclude internal / subagent child sessions matching DSH's visibility contract.
            if (isVisibleUserSessionHeader(h)) {
              headerById.set(h.id, h)
              visibleIds.add(h.id)
            }
          }
        }
      }
    } catch { /* ignore header prefetch errors */ }

    // 1. Content matches via DSH's indexed sessionQuery (searches full body across all visible sessions).
    try {
      const page = await querySvc.searchSessions({
        query: q,
        eventFilters: [
          { kind: 'type', values: ['user/message', 'assistant/message'] },
          { kind: 'surface', values: ['current'] },
        ],
        limit: Math.min(20, limit),
      }, options.signal ? { signal: options.signal } : undefined)

      if (page && Array.isArray(page.items)) {
        for (const hit of page.items) {
          const id = hit?.header?.id ?? hit?.bestMatch?.sessionId
          if (!id || seen.has(id)) continue
          const hdr = hit.header ?? headerById.get(id) ?? {}
          if (visibleIds.size > 0 && !visibleIds.has(id)) continue
          if (visibleIds.size === 0 && !isVisibleUserSessionHeader(hdr)) continue
          seen.add(id)
          const live = sessionsSvc?.get?.(id)
          const snippet = String(hit?.bestMatch?.snippet ?? '').trim()
          const bestSeq = hit?.bestMatch?.seq ?? hit?.bestMatch?.eventSeq
          items.push({
            sessionId: id,
            title: resolveSessionTitle(hdr, live, projCache, snippet),
            workspace: workspaceName(hdr.cwd ?? live?.cwd),
            snippet: snippet || extractTextSnippet(hdr.title, q),
            matchKind: 'content',
            role: hit?.bestMatch?.type === 'user/message' ? 'user' : 'assistant',
            matchSeq: Number.isFinite(bestSeq) ? Number(bestSeq) : null,
            updatedAt: Number(hdr.updatedAt ?? live?.updatedAt ?? 0) || 0,
            archived: archivedIds.has(id) || hdr.archived === true,
          })
          if (items.length >= limit) break
        }
        if (page.nextCursor !== undefined) hasMore = true
      }
    } catch {
      engine = 'memory'
    }

    // 2. Also include title matches from session headers that weren't returned by body search.
    if (items.length < limit && headerById.size > 0) {
      const titleMatches = []
      for (const [id, hdr] of headerById.entries()) {
        if (seen.has(id)) continue
        const live = sessionsSvc?.get?.(id)
        const title = resolveSessionTitle(hdr, live, projCache)
        const ws = workspaceName(hdr.cwd ?? live?.cwd)
        if (title.toLowerCase().includes(qLower) || ws.toLowerCase().includes(qLower)) {
          titleMatches.push({
            sessionId: id,
            title,
            workspace: ws,
            snippet: `标题匹配：${title}`,
            matchKind: 'title',
            role: 'title',
            updatedAt: Number(hdr.updatedAt ?? live?.updatedAt ?? 0) || 0,
            archived: archivedIds.has(id) || hdr.archived === true,
          })
        }
      }
      titleMatches.sort((a, b) => b.updatedAt - a.updatedAt)
      for (const m of titleMatches) {
        if (items.length >= limit) {
          hasMore = true
          break
        }
        seen.add(m.sessionId)
        items.push(m)
      }
    }
  }

  // 3. Fallback / supplement: scan live in-memory sessions (catches exact CJK
  //    substrings that FTS tokenization may miss or very recent turns).
  if (items.length < limit && sessionsSvc && typeof sessionsSvc.list === 'function') {
    let liveList = []
    try {
      const raw = sessionsSvc.list()
      liveList = Array.isArray(raw) ? raw : (raw && typeof raw[Symbol.iterator] === 'function' ? [...raw] : [])
    } catch {
      liveList = []
    }
    for (const sess of liveList) {
      const id = sess?.id ?? sess?.sessionId
      if (!id || seen.has(id)) continue
      if (typeof sess?.cwd !== 'string' || sess.cwd === '') continue
      const title = resolveSessionTitle(null, sess, projCache)
      let events = []
      try {
        events = readSessionEvents(sess)
      } catch {
        events = []
      }
      let snippet = ''
      let role = 'assistant'
      let matchSeq = null
      for (let i = events.length - 1; i >= 0; i -= 1) {
        const ev = events[i]
        if (ev?.type !== 'user/message' && ev?.type !== 'assistant/message') continue
        const text = extractEventMessageText(ev)
        if (text.toLowerCase().includes(qLower)) {
          snippet = extractTextSnippet(text, q)
          role = ev.type === 'user/message' ? 'user' : 'assistant'
          if (Number.isFinite(ev?.seq)) matchSeq = Number(ev.seq)
          break
        }
      }
      if (!snippet && title.toLowerCase().includes(qLower)) {
        snippet = `标题匹配：${title}`
        role = 'title'
      }
      if (!snippet) continue
      seen.add(id)
      items.push({
        sessionId: id,
        title,
        workspace: workspaceName(sess.cwd),
        snippet,
        matchKind: role === 'title' ? 'title' : 'content',
        role,
        matchSeq,
        updatedAt: Number(sess.updatedAt ?? 0) || 0,
        archived: archivedIds.has(id),
      })
      if (items.length >= limit) {
        hasMore = true
        break
      }
    }
  }

  // 4. Cold on-disk `.jsonl.zstd` / `.jsonl` mtime-cached scanner:
  //    Guarantees exact CJK & full-body substring matches across ALL persisted
  //    (active + archived + restarted) user sessions even when FTS tokenization
  //    skips a phrase or sessions have not been opened in the current process.
  if (items.length < limit && options.skipDiskFallback !== true) {
    const sessionsDir = resolveDiskSessionsDir(options)
    if (sessionsDir) {
      const diskHits = await searchDiskColdSessionsAsync(sessionsDir, q, {
        limit: limit - items.length + 1,
        seen,
        archivedIds,
        projCache,
      })
      for (const hit of diskHits) {
        if (items.length >= limit) {
          hasMore = true
          break
        }
        seen.add(hit.sessionId)
        items.push(hit)
      }
      if (diskHits.length > 0 && engine === 'memory') engine = 'disk'
    }
  }

  // 5. Enrich any content hits from sessionQuery/memory that lack `matchSeq`
  //    or multi-match `matches[]` details using the mtime-cached disk index.
  if (options.skipDiskFallback !== true) {
    const needEnrich = items.filter(it => it.matchKind !== 'title' && (!Number.isFinite(it.matchSeq) || !Array.isArray(it.matches) || it.matches.length === 0))
    if (needEnrich.length > 0) {
      const sessionsDir = resolveDiskSessionsDir(options)
      if (sessionsDir && existsSync(sessionsDir)) {
        const byId = new Map()
        for (const it of needEnrich) byId.set(it.sessionId, it)
        let wsDirs = []
        try {
          wsDirs = readdirSync(sessionsDir, { withFileTypes: true }).filter(d => d.isDirectory())
        } catch { wsDirs = [] }
        for (const ws of wsDirs) {
          if (byId.size === 0) break
          const wsPath = join(wsPathSafe(sessionsDir), ws.name)
          for (const [sid, item] of [...byId.entries()]) {
            const sdPath = join(wsPath, sid)
            if (!existsSync(sdPath)) continue
            let files = []
            try { files = readdirSync(sdPath) } catch { continue }
            const targetFile = pickSessionLogFile(files, sdPath)
            if (!targetFile) continue
            const fullPath = join(sdPath, targetFile)
            let st
            try { st = await stat(fullPath) } catch { continue }
            const parsed = await parseSessionFileOnDiskAsync(fullPath, st.mtimeMs)
            if (!parsed || parsed.skip) continue
            const { matches, matchCount } = collectDiskMatches(parsed, q, qLower, 12)
            if (matches.length > 0) {
              if (!Number.isFinite(item.matchSeq) && Number.isFinite(matches[0].seq)) item.matchSeq = matches[0].seq
              if (!Number.isFinite(item.matchTurn) && Number.isFinite(matches[0].turn)) item.matchTurn = matches[0].turn
              item.matchCount = matchCount
              item.matches = matches
              if (parsed.totalTurns) item.totalTurns = parsed.totalTurns
            }
            byId.delete(sid)
          }
        }
      }
    }
  }

  return { ok: true, query: q, items, hasMore, engine, coldSearchSupported }
}

/**
 * Mount `GET /powertoys/search` on DSH's authenticated Cordis webServer.
 */
function wsPathSafe(dir) {
  return dir
}

export function registerSearchRoute(ctx, options = {}) {
  ctx.inject(['webServer', 'connection'], scope => {
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: SEARCH_ROUTE,
      handler: async (req, res, peer) => {
        try {
          if (rejectUnauthorizedHostRequest(req, res, scope.connection, peer, { json: true })) return
          if (req.method !== 'GET') {
            sendJson(res, 405, { ok: false, error: 'Method Not Allowed' })
            return
          }
          let url
          try {
            url = new URL(req.url || SEARCH_ROUTE, 'http://localhost')
          } catch {
            sendJson(res, 400, { ok: false, error: 'Invalid URL' })
            return
          }
          const q = (url.searchParams.get('q') ?? '').trim()
          const limit = Number(url.searchParams.get('limit')) || DEFAULT_LIMIT
          const result = await searchAllSessions(options.scope ?? scope, q, {
            limit,
            skipDiskFallback: options.skipDiskFallback,
            sessionsDir: options.sessionsDir,
          })
          sendJson(res, 200, result)
        } catch (err) {
          sendJson(res, 500, { ok: false, error: String(err?.message ?? err) })
        }
      },
    }), 'powertoys: cross-session search route')
  })
}
