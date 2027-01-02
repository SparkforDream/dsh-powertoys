// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Shared low-level helpers for reading DSH on-disk session logs
 * (`.jsonl.zstd` / `.jsonl` / `.jsonl.zst`), used by 7-day efficiency rollup
 * (`stats-summary.js`) and real-session replay audits.
 */
import { existsSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { zstdDecompress, zstdDecompressSync } from 'node:zlib'

const zstdDecompressAsync = typeof zstdDecompress === 'function' ? promisify(zstdDecompress) : null
const ZSTD_MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])

/**
 * Decompress a single-frame OR concatenated multi-frame `.zstd` file.
 * Electron's bundled Node stops `zstdDecompressSync` after the first frame
 * (typically just the 1-line JSONL session header), whereas DSH appends each
 * batch as a new Zstd frame starting with magic `28 B5 2F FD`.
 */
export function decompressAllZstdFrames(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return ''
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
 * libuv's threadpool via `zstdDecompress` so disk reads never stall concurrent
 * Host HTTP/SSE routes on the main event loop.
 */
export async function decompressAllZstdFramesAsync(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return ''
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

/**
 * Pick the newest session log inside one session directory by extension and
 * mtime rather than pinning a host format version (`session.v4.*`).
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
      mtime = 0
    }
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
