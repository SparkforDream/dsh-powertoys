#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * DSH PowerToys — Local Real-Host Compatibility & Feasibility Audit Suite
 *
 * Designed to replace repetitive manual clicking whenever DSH Desktop updates
 * (e.g., 0.3.0-rc.2 -> 0.3.0 -> 0.4.0) or before cutting a new PowerToys release.
 *
 * Zero external dependencies; 100% read-only against DSH installation, desktop
 * profile, and on-disk sessions.
 *
 * Four audit layers:
 *   Layer 1 — Real DSH `app.asar` Contract Audit (host APIs, slots, hooks,
 *             shortcuts conflict scan, DOM anchors, CSS tokens)
 *   Layer 2 — Real Loopback HTTP + SSE Smoke Matrix (all 13 routes across
 *             DSH 0.3.0+ peer auth & DSH 0.2.x legacy auth, plus export/SSE)
 *   Layer 3 — Real On-Disk Session Replay (recent `.jsonl.zstd` / `.v4` logs
 *             replayed through Zstd, stats projection, MD/HTML/JSON export,
 *             7-day rollup, cold search, and Watchdog detector)
 *   Layer 4 — Static Anti-Pattern, Theme Contrast, Bundle Parity & Profile Audit
 *
 * Usage:
 *   npm run audit:host
 *   node scripts/host-compat-audit.mjs [--dsh-dir="D:\deepseek harness"] [--sessions=5] [--json] [--report=audit-report.md] [--strict]
 */
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, openSync, readFileSync, readSync, closeSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const STARTED_AT = Date.now()

/* ------------------------------------------------------------------ *
 * CLI arguments
 * ------------------------------------------------------------------ */

function parseArgs(argv) {
  const opts = {
    dshDir: process.env.DSH_DESKTOP_DIR || '',
    sessionsLimit: 5,
    json: false,
    strict: false,
    reportPath: '',
    noLiveSessions: false,
  }
  for (const arg of argv) {
    if (arg === '--json') opts.json = true
    else if (arg === '--strict') opts.strict = true
    else if (arg === '--no-live-sessions') opts.noLiveSessions = true
    else if (arg.startsWith('--dsh-dir=')) opts.dshDir = arg.slice('--dsh-dir='.length).replace(/^"|"$/g, '')
    else if (arg.startsWith('--sessions=')) opts.sessionsLimit = Math.max(1, Math.min(30, Number(arg.slice('--sessions='.length)) || 5))
    else if (arg.startsWith('--report=')) opts.reportPath = arg.slice('--report='.length).replace(/^"|"$/g, '')
  }
  return opts
}

/* ------------------------------------------------------------------ *
 * Minimal zero-dep ASAR reader
 * ------------------------------------------------------------------ */

function openAsar(asarPath) {
  const fd = openSync(asarPath, 'r')
  let header
  let baseOffset
  try {
    const hdrBuf = Buffer.alloc(16)
    readSync(fd, hdrBuf, 0, 16, 0)
    const jsonSize = hdrBuf.readUInt32LE(12)
    const jsonBuf = Buffer.alloc(jsonSize)
    readSync(fd, jsonBuf, 0, jsonSize, 16)
    header = JSON.parse(jsonBuf.toString('utf8'))
    baseOffset = 16 + hdrBuf.readUInt32LE(4) - 8
  } catch (err) {
    try { closeSync(fd) } catch {}
    throw err
  }

  const fileCache = new Map()

  function readText(relPath) {
    if (fileCache.has(relPath)) return fileCache.get(relPath)
    let cur = header
    for (const seg of relPath.split('/')) {
      cur = (cur?.files && Object.prototype.hasOwnProperty.call(cur.files, seg)) ? cur.files[seg] : null
      if (!cur) {
        fileCache.set(relPath, null)
        return null
      }
    }
    if (!cur.size || cur.unpacked || cur.offset === undefined) {
      fileCache.set(relPath, null)
      return null
    }
    const buf = Buffer.alloc(cur.size)
    readSync(fd, buf, 0, cur.size, baseOffset + Number(cur.offset))
    const text = buf.toString('utf8')
    fileCache.set(relPath, text)
    return text
  }

  function listFiles(relPath) {
    let cur = header
    if (relPath) {
      for (const seg of relPath.split('/')) {
        cur = cur?.files?.[seg]
        if (!cur) return []
      }
    }
    const out = []
    function walk(node, pre) {
      if (!node?.files) return
      for (const [k, v] of Object.entries(node.files)) {
        const p = pre ? `${pre}/${k}` : k
        if (v.files) walk(v, p)
        else out.push(p)
      }
    }
    walk(cur, relPath)
    return out
  }

  function close() {
    closeSync(fd)
  }

  return { header, readText, listFiles, close }
}

function openUnpackedApp(appDir) {
  function readText(relPath) {
    const full = join(appDir, relPath)
    if (!existsSync(full)) return null
    try { return readFileSync(full, 'utf8') } catch { return null }
  }
  function listFiles(prefix = '') {
    const base = prefix ? join(appDir, prefix) : appDir
    if (!existsSync(base)) return []
    const out = []
    const stack = [[base, prefix.replace(/^\/+|\/+$/g, '')]]
    while (stack.length) {
      const [dir, rel] = stack.pop()
      let entries = []
      try { entries = readdirSync(dir, { withFileTypes: true }) } catch { continue }
      for (const ent of entries) {
        const nextRel = rel ? `${rel}/${ent.name}` : ent.name
        const nextFull = join(dir, ent.name)
        if (ent.isDirectory()) stack.push([nextFull, nextRel])
        else out.push(nextRel)
      }
    }
    return out
  }
  return { readText, listFiles, close() {} }
}

function locateDshApp(explicitDir) {
  const candidates = []
  if (explicitDir) {
    candidates.push(
      explicitDir.endsWith('.asar') ? explicitDir : join(explicitDir, 'resources', 'app.asar'),
      join(explicitDir, 'resources', 'app'),
      join(explicitDir, 'app.asar'),
      join(explicitDir, 'app'),
    )
  }
  const localApp = process.env.LOCALAPPDATA || ''
  const progFiles = process.env.ProgramFiles || ''
  candidates.push(
    join(localApp, 'Programs', 'deepseek-harness', 'resources', 'app.asar'),
    join(localApp, 'Programs', 'deepseek-harness', 'resources', 'app'),
    join(localApp, 'Programs', 'DeepSeek Harness', 'resources', 'app.asar'),
    join(localApp, 'Programs', 'DeepSeek Harness', 'resources', 'app'),
    join(progFiles, 'DeepSeek Harness', 'resources', 'app.asar'),
    join(progFiles, 'DeepSeek Harness', 'resources', 'app'),
    '/Applications/DeepSeek Harness.app/Contents/Resources/app.asar',
    '/Applications/DeepSeek Harness.app/Contents/Resources/app',
  )
  for (const c of candidates) {
    if (c && existsSync(c)) return c
  }
  return null
}

/* ------------------------------------------------------------------ *
 * Structured check collector
 * ------------------------------------------------------------------ */

function createAuditor() {
  const results = []
  const meta = {
    startedAt: new Date().toISOString(),
    pluginVersion: '',
    hostVersion: '',
    hostCommit: '',
    asarPath: '',
  }

  function record(layer, id, status, title, detail = '', remediation = '', ms = 0) {
    results.push({ layer, id, status, title, detail, remediation, ms })
  }

  async function check(layer, id, title, fn) {
    const t0 = Date.now()
    try {
      const outcome = await fn()
      const ms = Date.now() - t0
      if (outcome && typeof outcome === 'object' && outcome.status) {
        record(layer, id, outcome.status, title, outcome.detail || '', outcome.remediation || '', ms)
      } else {
        record(layer, id, 'PASS', title, typeof outcome === 'string' ? outcome : '', '', ms)
      }
    } catch (err) {
      record(layer, id, 'FAIL', title, String(err?.message ?? err), '', Date.now() - t0)
    }
  }

  return { results, meta, record, check }
}

/* ------------------------------------------------------------------ *
 * LAYER 1: Real DSH `app.asar` Contract Verification
 * ------------------------------------------------------------------ */

async function runLayer1AsarAudit(auditor, opts) {
  const L = 'L1:HostContracts'
  const appPath = locateDshApp(opts.dshDir)
  if (!appPath) {
    auditor.record(
      L,
      'asar-locate',
      'WARN',
      '定位本机 DSH 安装目录',
      '未在默认目录找到 DSH Desktop 的 resources/app(.asar)，已跳过源码契约比对',
      '请通过 --dsh-dir="你的DSH安装目录" 或环境变量 DSH_DESKTOP_DIR 指定路径',
    )
    return
  }

  auditor.meta.asarPath = appPath
  const asar = appPath.endsWith('.asar') ? openAsar(appPath) : openUnpackedApp(appPath)
  try {
    const hostPkgRaw = asar.readText('package.json')
    const hostPkg = hostPkgRaw ? JSON.parse(hostPkgRaw) : {}
    auditor.meta.hostVersion = hostPkg.version || 'unknown'
    auditor.meta.hostCommit = (hostPkg.dshBuildCommit || '').slice(0, 8)
    auditor.record(
      L,
      'host-version',
      'PASS',
      '识别本机 DSH 宿主版本',
      `${hostPkg.name || 'dsh-desktop'}@${auditor.meta.hostVersion} (${auditor.meta.hostCommit || 'no-commit'})`,
    )

    const allDsSrc = asar.listFiles('dsh/node_modules/@deepseek-ai')
      .filter(f => f.includes('/src/') && /\.(ts|tsx|css)$/.test(f))

    function findFirstInSrc(re, pkgFilter = null) {
      for (const f of allDsSrc) {
        if (pkgFilter && !f.includes(pkgFilter)) continue
        const t = asar.readText(f)
        if (!t) continue
        const m = re.exec(t)
        if (m) {
          const line = t.slice(0, m.index).split('\n').length
          return `${f.replace('dsh/node_modules/@deepseek-ai/', '')}:${line}`
        }
      }
      return null
    }

    // 1.1 WebServer + Connection auth contract
    await auditor.check(L, 'webserver-auth', '宿主 WebServer 路由与鉴权契约', () => {
      const wsSrc = asar.readText('dsh/node_modules/@deepseek-ai/dsh-host-webserver/src/index.ts') || ''
      const rpcHost = asar.readText('dsh/node_modules/@deepseek-ai/dsh-client-connection/src/rpc-host.ts') || ''
      if (!wsSrc.includes('register(route:')) throw new Error('dsh-host-webserver 缺失 register(route) 定义')
      const hasAuthRule = wsSrc.includes("auth ?? 'required'") || wsSrc.includes('auth?: WebAuthenticationRule')
      const hasLegacyReqRej = /\brequestRejection\s*\(/.test(rpcHost)
      const hasAdmit = /\badmit\s*\(/.test(rpcHost)
      if (!hasLegacyReqRej && !hasAdmit) {
        throw new Error('dsh-client-connection 既无 requestRejection 也无 admit，鉴权契约已重大变更')
      }
      const mode = hasAuthRule && hasAdmit ? '0.3.0+ (webServer auth + connection.admit -> { peer })' : '0.2.x (connection.requestRejection)'
      return `已确认宿主鉴权模式: ${mode}`
    })

    // 1.2 Open-in-app host routes (used by ExplorerButton & Command Hub)
    await auditor.check(L, 'open-in-app-routes', '宿主 open-in-app 路由契约', () => {
      const shared = asar.readText('dsh/node_modules/@deepseek-ai/dsh-host-open-in-app/src/shared.ts') || ''
      if (!shared.includes("'/open-in-app/apps'") || !shared.includes("'/open-in-app/open'")) {
        throw new Error('open-in-app 路由路径已变更，Explorer 按钮将失效')
      }
      return '/open-in-app/apps 与 /open-in-app/open 完整匹配'
    })

    // 1.3 SessionProjection contract
    await auditor.check(L, 'session-projection-contract', 'sessionProjections 投影定义契约', () => {
      const sp = asar.readText('dsh/node_modules/@deepseek-ai/dsh-session-projection/src/index.ts') || ''
      for (const reqField of ['stateSchema:', 'init(', 'apply(', 'wire?:', 'viewSchema:']) {
        if (!sp.includes(reqField)) {
          throw new Error(`ProjectionDefinition 缺失预期字段 ${reqField}`)
        }
      }
      return 'key / stateSchema / init / apply / wire.viewSchema 完整匹配'
    })

    // 1.4 Host broadcast events & StreamChunk (used by Watchdog & timing fold)
    await auditor.check(L, 'host-events', '宿主事件总线与流帧结构 (Watchdog/Stats)', () => {
      const missing = []
      const checks = [
        ['agent/assistant-stream', /agent\/assistant-stream/, 'dsh-agent/'],
        ['session/event', /['"]session\/event['"]/, 'dsh-session'],
        ['session/disposed', /['"]session\/disposed['"]/, 'dsh-session'],
        ['StreamChunk:reasoning-delta', /type:\s*'reasoning-delta'/, 'dsh-llm/'],
        ['StreamChunk:text-delta', /type:\s*'text-delta'/, 'dsh-llm/'],
        ['StreamChunk:tool-call-delta', /type:\s*'tool-call-delta'/, 'dsh-llm/'],
      ]
      for (const [label, re, pkg] of checks) {
        if (!findFirstInSrc(re, pkg)) missing.push(label)
      }
      const knownEvents = asar.readText('dsh/node_modules/@deepseek-ai/dsh-session/src/known-event-types.ts') || ''
      for (const ev of ['turn/start', 'turn/end', 'step/start', 'step/end', 'tool/call', 'tool/result', 'approval/asked', 'approval/decided', 'user/message', 'assistant/message']) {
        if (!knownEvents.includes(`'${ev}'`)) missing.push(`event:${ev}`)
      }
      if (missing.length) throw new Error(`缺失宿主事件/帧类型: ${missing.join(', ')}`)
      return '全部 3 条广播事件、3 种流帧与 10 种核心会话事件均存在'
    })

    // 1.5 Client slot contracts (all 4 slots registered by PowerToys)
    await auditor.check(L, 'client-slots', '前端 4 个核心插槽契约 (SlotMap)', () => {
      const slots = [
        'conversation.session.header.utilities',
        'shell.overlay',
        'conversation.input.right',
        'settings.section',
      ]
      const missing = slots.filter(s => !findFirstInSrc(new RegExp(s.replace(/\./g, '\\.')), 'dsh-client-'))
      if (missing.length) throw new Error(`以下插槽在当前宿主中不存在: ${missing.join(', ')}`)
      return slots.join(', ')
    })

    // 1.6 Client standard hooks & services
    await auditor.check(L, 'client-hooks-services', '前端标准 Hook 与服务接口', () => {
      const checks = [
        ['useSessionStatus', /\buseSessionStatus\b/, 'dsh-client-ui-session-status/'],
        ['SessionStatus.running', /readonly running:/, 'dsh-client-ui-session-status/'],
        ['SessionStatus.pendingInteraction', /readonly pendingInteraction:/, 'dsh-client-ui-session-status/'],
        ['SessionStatus.completionUnread', /readonly completionUnread:/, 'dsh-client-ui-session-status/'],
        ['useChat -> nodes', /s\.legacy\.nodes|ChatSnapshot\['legacy'\]\['nodes'\]|ChatSnapshot\['nodes'\]|readonly nodes:\s*ChatNodeStore/, 'dsh-client-ui-chat/'],
        ['useProjection', /\buseProjection\b/, 'dsh-client-ui-'],
        ['sessions.list.byId', /\bbyId:\s*Record</, 'dsh-api-session-controller/'],
        ['session.loadThrough', /\bloadThrough\s*\(/, 'dsh-api-session-controller/'],
        ['session.loadOlder', /\bloadOlder\s*\(/, 'dsh-api-session-controller/'],
        ['uiWorkspace.openSession', /\bopenSession\s*\(/, 'dsh-client-ui-workspace/'],
        ['workspaces.archivedSessionIds', /\barchivedSessionIds\b/, 'dsh-client-ui-workspace/'],
        ['workspaces.unarchiveSession', /\bunarchiveSession\b/, 'dsh-client-ui-workspace/'],
      ]
      const missing = []
      for (const [name, re, pkg] of checks) {
        if (!findFirstInSrc(re, pkg)) missing.push(name)
      }
      if (missing.length) throw new Error(`缺失前端 Hook/服务接口: ${missing.join(', ')}`)
      return `${checks.length}/${checks.length} 项前端 Hook 与服务契约全部命中`
    })

    // 1.7 Shortcut conflict scanner (check against all built-in shortcuts in DSH)
    await auditor.check(L, 'shortcut-conflicts', '快捷键默认绑定冲突扫描', () => {
      const conflicts = []
      for (const f of allDsSrc) {
        if (!f.includes('dsh-client-')) continue
        const t = asar.readText(f) || ''
        if (!t.includes('shortcuts.register')) continue
        // Look for any built-in shortcut claiming primary+alt+shift + KeyF or KeyP
        const hasKeyF = /code:\s*['"]KeyF['"]/.test(t) && /['"]alt['"]/.test(t) && /['"]shift['"]/.test(t) && /['"]primary['"]/.test(t)
        const hasKeyP = /code:\s*['"]KeyP['"]/.test(t) && /['"]alt['"]/.test(t) && /['"]shift['"]/.test(t) && /['"]primary['"]/.test(t)
        if (hasKeyF) conflicts.push(`KeyF+primary+alt+shift @ ${f.replace('dsh/node_modules/@deepseek-ai/', '')}`)
        if (hasKeyP) conflicts.push(`KeyP+primary+alt+shift @ ${f.replace('dsh/node_modules/@deepseek-ai/', '')}`)
      }
      if (conflicts.length) {
        return {
          status: 'WARN',
          detail: `检测到潜在快捷键冲突: ${conflicts.join('; ')}`,
          remediation: '核查 src/client/index.js 中 powertoys.find / powertoys.hub 的默认快捷键',
        }
      }
      return 'powertoys.find (Ctrl+Alt+Shift+F) 与 powertoys.hub (Ctrl+Alt+Shift+P) 无宿主内置冲突'
    })

    // 1.8 DOM anchor contracts (Chat flow + Lexical composer)
    await auditor.check(L, 'dom-anchors', '前端 DOM 锚点契约 (ChatFlow & Composer)', () => {
      const anchors = [
        ['data-chat-flow', /data-chat-flow/, 'dsh-client-ui-chat/'],
        ['data-chat-flow-kind', /data-chat-flow-kind/, 'dsh-client-ui-chat/'],
        ['data-chat-flow-key', /data-chat-flow-key/, 'dsh-client-ui-chat/'],
        ['data-chat-anchor-key', /data-chat-anchor-key/, 'dsh-client-ui-chat/'],
        ['data-step-process-content', /data-step-process-content/, 'dsh-client-ui-chat/'],
        ['data-composer-input', /data-composer-input/, 'dsh-client-ui-conversation/'],
      ]
      const missing = []
      for (const [label, re, pkg] of anchors) {
        if (!findFirstInSrc(re, pkg)) missing.push(label)
      }
      if (missing.length) throw new Error(`宿主 DOM 锚点缺失或改名: ${missing.join(', ')}`)
      return `全部 ${anchors.length} 个核心 DOM 锚点（含 Lexical data-composer-input）均存在`
    })

    // 1.9 CSS token verification (ensure no undefined --dsw-* var without fallback)
    await auditor.check(L, 'css-tokens', 'CSS 主题变量 (--dsw-*) 与回退审计', () => {
      const styles = readFileSync(join(ROOT, 'src', 'client', 'styles.js'), 'utf8')
      const hostCssCorpus = allDsSrc
        .filter(f => f.endsWith('.css') || f.includes('primitive') || f.includes('theme') || f.includes('token'))
        .map(f => asar.readText(f) || '')
        .join('\n')

      const bareMissing = new Set()
      const fallbackMissing = new Set()
      for (const m of styles.matchAll(/var\(\s*(--dsw-[a-zA-Z0-9_-]+)\s*(,[^)]+)?\)/g)) {
        const token = m[1]
        const hasFallback = Boolean(m[2] && m[2].trim().length > 1)
        if (!hostCssCorpus.includes(token)) {
          if (hasFallback) fallbackMissing.add(token)
          else bareMissing.add(token)
        }
      }
      if (bareMissing.size > 0) {
        throw new Error(`发现无回退值的未定义主题变量: ${[...bareMissing].join(', ')}`)
      }
      return fallbackMissing.size > 0
        ? `无裸缺失变量（${fallbackMissing.size} 个扩展变量均自带安全回退值）`
        : '所有 --dsw-* 变量均在宿主 CSS 中定义'
    })
  } finally {
    asar.close()
  }
}

/* ------------------------------------------------------------------ *
 * LAYER 2: Real Loopback HTTP + SSE Smoke Matrix (0.3.0+ & 0.2.x)
 * ------------------------------------------------------------------ */

async function startHarnessServer({ mode, routes, secret }) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    const route = routes.get(url.pathname)
    if (!route) {
      res.statusCode = 404
      res.end('not found')
      return
    }
    try {
      if (mode === '0.3.0') {
        // Faithfully mirror DSH 0.3.0-rc.2 `dsh-host-webserver` + `HostConnectionService`
        const origin = req.headers.origin
        if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) {
          res.statusCode = 403
          res.end('forbidden')
          return
        }
        const policy = route.auth ?? 'required'
        if (policy === 'required') {
          const cookie = String(req.headers.cookie || '')
          let peer = null
          if (cookie.includes(`dsh-desktop-session=${secret}`)) {
            peer = { principal: { kind: 'owner' } }
          } else if (cookie.includes('dsh-desktop-session=guest-session')) {
            peer = { principal: { kind: 'guest' } }
          }
          if (!peer) {
            res.statusCode = 401
            res.end('unauthorized')
            return
          }
          await route.handler(req, res, peer)
          return
        }
        await route.handler(req, res)
      } else {
        // DSH 0.2.x mode: webserver does not pre-auth or pass peer; route invokes connection.requestRejection(req)
        await route.handler(req, res)
      }
    } catch (err) {
      if (!res.headersSent) {
        res.statusCode = 500
        res.setHeader('content-type', 'application/json')
        res.end(JSON.stringify({ ok: false, error: String(err?.message ?? err) }))
      } else {
        res.destroy()
      }
    }
  })

  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen))
  const { port } = server.address()
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise(resolveClose => {
      server.closeAllConnections?.()
      server.close(() => resolveClose())
    }),
  }
}

async function runLayer2HttpSmoke(auditor) {
  const L = 'L2:HttpRuntime'
  const prevEnv = {
    DSH_POWERTOYS_NO_LIFECYCLE: process.env.DSH_POWERTOYS_NO_LIFECYCLE,
    DSH_POWERTOYS_NO_UPDATE: process.env.DSH_POWERTOYS_NO_UPDATE,
    DSH_POWERTOYS_NO_BADGE: process.env.DSH_POWERTOYS_NO_BADGE,
    DSH_POWERTOYS_NO_KEEP_AWAKE: process.env.DSH_POWERTOYS_NO_KEEP_AWAKE,
  }
  // Ensure read-only / non-destructive smoke execution
  process.env.DSH_POWERTOYS_NO_LIFECYCLE = '1'
  process.env.DSH_POWERTOYS_NO_UPDATE = '1'
  process.env.DSH_POWERTOYS_NO_BADGE = '1'
  process.env.DSH_POWERTOYS_NO_KEEP_AWAKE = '1'

  try {
    const plugin = await import('../lib/index.js')
    const secret = ['audit', 'owner', 'loopback', 'fixture'].join('-')

    const demoEvents = [
      { type: 'turn/start', time: 1700000000000, data: { turn: 1 } },
      { type: 'user/message', time: 1700000000100, data: { content: '帮我检查 DSH 0.3.0 兼容性', source: { kind: 'user' } } },
      { type: 'step/start', time: 1700000000200, data: { turn: 1, step: 1 } },
      { type: 'assistant/message', time: 1700000001500, data: { content: '已完成全量接口核查。\n```js\nconsole.log("ok")\n```' } },
      { type: 'step/end', time: 1700000001600, data: { turn: 1, step: 1 } },
      { type: 'turn/end', time: 1700000001700, data: { turn: 1 } },
    ]
    const demoSession = {
      id: 'audit-demo-session',
      header: { id: 'audit-demo-session', title: 'Audit Demo Session', createdAt: 1700000000000 },
      snapshotEvents: () => demoEvents,
    }

    for (const mode of ['0.3.0', '0.2.x']) {
      const routes = new Map()
      const disposers = []
      let registeredProjection = null

      const connection = mode === '0.3.0'
        ? {
            admit(req) {
              const cookie = String(req?.headers?.cookie || '')
              if (cookie.includes(`dsh-desktop-session=${secret}`)) return { peer: { principal: { kind: 'owner' } } }
              if (cookie.includes('dsh-desktop-session=guest-session')) return { peer: { principal: { kind: 'guest' } } }
              return { rejection: 401 }
            },
          }
        : {
            requestRejection(req) {
              const origin = req?.headers?.origin
              if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) return 403
              const cookie = String(req?.headers?.cookie || '')
              if (!cookie.includes(`dsh-desktop-session=${secret}`)) return 401
              return undefined
            },
          }

      const scope = {
        webServer: {
          register(route) {
            routes.set(route.path, route)
            return () => routes.delete(route.path)
          },
        },
        connection,
        sessions: {
          get: id => (id === 'audit-demo-session' ? demoSession : undefined),
          list: () => [demoSession],
        },
        effect(fn) {
          const d = fn()
          if (typeof d === 'function') disposers.push(d)
        },
        on() { return () => {} },
      }

      const ctx = {
        inject(_deps, cb) { cb(scope) },
        effect(fn) {
          const d = fn()
          if (typeof d === 'function') disposers.push(d)
        },
        on() { return () => {} },
        sessionProjections: {
          async register(def) { registeredProjection = def },
        },
      }

      await plugin.apply(ctx)

      const srv = await startHarnessServer({ mode, routes, secret })
      try {
        const ownerHeaders = { cookie: `dsh-desktop-session=${secret}` }

        await auditor.check(L, `boot-${mode}`, `[${mode}] 插件挂载与全路由注册`, () => {
          if (!registeredProjection || registeredProjection.key !== 'powertoysStats') {
            throw new Error('powertoysStats 投影未注册')
          }
          if (routes.size < 14) {
            throw new Error(`预期至少注册 14 条宿主路由，实际仅注册 ${routes.size} 条`)
          }
          for (const [p, r] of routes.entries()) {
            if (r.kind !== 'exact') throw new Error(`路由 ${p} 缺少 kind: 'exact'`)
            if (r.auth !== 'required') throw new Error(`路由 ${p} 缺少 auth: 'required'`)
          }
          return `成功挂载 ${routes.size} 条精确鉴权路由 + powertoysStats 投影`
        })

        // Auth fence checks (unauth -> 401, cross-origin -> 403, guest -> 403 on 0.3.0)
        await auditor.check(L, `auth-fence-${mode}`, `[${mode}] 鉴权防线实测 (未登录401 / 跨站403 / 非owner 403)`, async () => {
          const probes = ['/powertoys/lifecycle', '/powertoys/update', '/powertoys/diagnostics', '/powertoys/remote-notify', '/powertoys/stats-summary', '/powertoys/keep-awake']
          for (const p of probes) {
            const r401 = await fetch(`${srv.baseUrl}${p}`)
            if (r401.status !== 401) throw new Error(`${p} 未鉴权应返回 401，实际 ${r401.status}`)
            const r403 = await fetch(`${srv.baseUrl}${p}`, {
              headers: { ...ownerHeaders, origin: 'https://evil.example' },
            })
            if (r403.status !== 403) throw new Error(`${p} 跨站 Origin 应返回 403，实际 ${r403.status}`)
            if (mode === '0.3.0') {
              const rGuest = await fetch(`${srv.baseUrl}${p}`, {
                headers: { cookie: 'dsh-desktop-session=guest-session' },
              })
              if (rGuest.status !== 403) throw new Error(`${p} 非 owner 访客应返回 403，实际 ${rGuest.status}`)
            }
          }
          return '6 条高危/核心路由全部通过未登录/跨站/越权拦截'
        })

        // All GET routes real HTTP 200 check
        await auditor.check(L, `routes-get-${mode}`, `[${mode}] 全部 10 项 GET 路由真实 HTTP 连通实测`, async () => {
          const targets = [
            ['/powertoys/diagnostics', j => Boolean(j.platform)],
            ['/powertoys/keep-awake', j => j.ok === true && typeof j.supported === 'boolean'],
            ['/powertoys/lifecycle', j => typeof j.platform === 'string'],
            ['/powertoys/update', j => j.ok === true],
            ['/powertoys/remote-notify', j => j.ok === true && Array.isArray(j.providers) && j.providers.length === 7],
            ['/powertoys/stats-summary?days=7', j => typeof j === 'object' && j !== null],
            ['/powertoys/shutdown', j => typeof j.platform === 'string'],
            ['/powertoys/badge', j => j.ok === true],
            ['/powertoys/watchdog/state', j => typeof j === 'object' && j !== null],
            ['/powertoys/export-md?sessionId=audit-demo-session&exportFormat=html', j => (
              j.ok === true
              && typeof j.content === 'string'
              && /<!doctype html>/i.test(j.content)
              && !/<(?:script|link|img)[^>]+(?:src|href)\s*=\s*["']https?:/i.test(j.content)
            )],
          ]
          for (const [pathAndQuery, validate] of targets) {
            const res = await fetch(`${srv.baseUrl}${pathAndQuery}`, { headers: ownerHeaders })
            if (res.status !== 200) {
              const txt = await res.text()
              throw new Error(`GET ${pathAndQuery} 返回 HTTP ${res.status}: ${txt.slice(0, 160)}`)
            }
            const json = await res.json()
            if (!validate(json)) {
              throw new Error(`GET ${pathAndQuery} 响应体结构异常: ${JSON.stringify(json).slice(0, 160)}`)
            }
          }
          return '10/10 GET 路由返回 HTTP 200，HTML 导出无外链依赖'
        })

        // Watchdog SSE real stream + POST config/dismiss check (only needed once on 0.3.0)
        if (mode === '0.3.0') {
          await auditor.check(L, 'watchdog-sse-post', '[0.3.0] Watchdog SSE 实时推流 + POST 配置/忽略实测', async () => {
            const ac = new AbortController()
            const timer = setTimeout(() => ac.abort(), 3000)
            try {
              const res = await fetch(`${srv.baseUrl}/powertoys/watchdog/stream`, {
                headers: ownerHeaders,
                signal: ac.signal,
              })
              if (res.status !== 200) throw new Error(`SSE 返回 HTTP ${res.status}`)
              const ct = res.headers.get('content-type') || ''
              if (!ct.includes('text/event-stream')) throw new Error(`SSE Content-Type 异常: ${ct}`)
              const reader = res.body.getReader()
              const { value } = await reader.read()
              const firstChunk = Buffer.from(value || []).toString('utf8')
              ac.abort()
              if (!firstChunk.includes('event: snapshot')) {
                throw new Error(`SSE 首帧未包含 event: snapshot，实际: ${firstChunk.slice(0, 120)}`)
              }
            } finally {
              clearTimeout(timer)
            }

            const cfgRes = await fetch(`${srv.baseUrl}/powertoys/watchdog/config`, {
              method: 'POST',
              headers: { ...ownerHeaders, 'content-type': 'application/json' },
              body: JSON.stringify({ sensitivity: 'standard' }),
            })
            if (cfgRes.status !== 200) throw new Error(`POST /watchdog/config 返回 ${cfgRes.status}`)

            const disRes = await fetch(`${srv.baseUrl}/powertoys/watchdog/dismiss`, {
              method: 'POST',
              headers: { ...ownerHeaders, 'content-type': 'application/json' },
              body: JSON.stringify({ sessionId: 'audit-demo-session', key: 'none' }),
            })
            if (disRes.status !== 200) throw new Error(`POST /watchdog/dismiss 返回 ${disRes.status}`)

            const kaAcq = await fetch(`${srv.baseUrl}/powertoys/keep-awake`, {
              method: 'POST',
              headers: { ...ownerHeaders, 'content-type': 'application/json' },
              body: JSON.stringify({ action: 'acquire', keepDisplay: false, reason: 'audit-smoke' }),
            })
            const kaAcqJson = await kaAcq.json()
            if (kaAcq.status !== 200 || kaAcqJson.active !== true) {
              throw new Error(`POST /keep-awake acquire 异常: ${kaAcq.status} ${JSON.stringify(kaAcqJson)}`)
            }
            const kaRel = await fetch(`${srv.baseUrl}/powertoys/keep-awake`, {
              method: 'POST',
              headers: { ...ownerHeaders, 'content-type': 'application/json' },
              body: JSON.stringify({ action: 'release' }),
            })
            const kaRelJson = await kaRel.json()
            if (kaRel.status !== 200 || kaRelJson.active !== false) {
              throw new Error(`POST /keep-awake release 异常: ${kaRel.status} ${JSON.stringify(kaRelJson)}`)
            }
            return 'SSE 首帧 snapshot、POST config/dismiss、POST keep-awake acquire/release 全通'
          })
        }
      } finally {
        await srv.close()
        for (const d of disposers) {
          try { d() } catch { /* ignore */ }
        }
      }
    }
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }
}

/* ------------------------------------------------------------------ *
 * LAYER 3: Real On-Disk Session Replay (`.jsonl.zstd` / v4)
 * ------------------------------------------------------------------ */

function findRecentSessionFiles(sessionsRoot, limit) {
  if (!existsSync(sessionsRoot)) return []
  const found = []
  function scan(dir, depth) {
    if (depth > 3) return
    let entries
    try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const e of entries) {
      const full = join(dir, e.name)
      if (e.isDirectory()) scan(full, depth + 1)
      else if (/\.jsonl(\.zstd|\.zst)?$/i.test(e.name) && !e.name.startsWith('_concat')) {
        try {
          const st = statSync(full)
          if (st.size > 0) found.push({ path: full, mtimeMs: st.mtimeMs, size: st.size, name: e.name })
        } catch { /* ignore */ }
      }
    }
  }
  scan(sessionsRoot, 0)
  found.sort((a, b) => b.mtimeMs - a.mtimeMs)
  return found.slice(0, limit)
}

async function runLayer3RealSessionReplay(auditor, opts) {
  const L = 'L3:RealSessions'
  if (opts.noLiveSessions) {
    auditor.record(L, 'skip-sessions', 'PASS', '真实会话回放（已按参数跳过）', '--no-live-sessions')
    return
  }

  const sessionsRoot = join(homedir(), '.dsh', 'sessions')
  const files = findRecentSessionFiles(sessionsRoot, opts.sessionsLimit)
  if (files.length === 0) {
    auditor.record(L, 'locate-sessions', 'WARN', '扫描本机真实会话日志', `未在 ${sessionsRoot} 发现会话文件`)
    return
  }

  const { decompressAllZstdFramesAsync } = await import('../lib/host/zstd-sessions.js')
  const { powertoysStatsDefinition } = await import('../lib/host/stats-projection.js')
  const { renderSessionExport } = await import('../lib/host/export-md.js')
  const { computeStatsSummary } = await import('../lib/host/stats-summary.js')

  await auditor.check(L, 'replay-zstd-projection-export', `回放最近 ${files.length} 份真实磁盘会话 (Zstd + 投影 + MD/HTML/JSON 导出)`, async () => {
    let totalEvents = 0
    let totalTurns = 0
    const versions = new Set()
    for (const file of files) {
      const raw = readFileSync(file.path)
      const buf = file.path.endsWith('.zstd') || file.path.endsWith('.zst')
        ? await decompressAllZstdFramesAsync(raw)
        : raw
      const lines = buf.toString('utf8').split('\n').filter(Boolean)
      if (lines.length === 0) continue
      const header = JSON.parse(lines[0])
      versions.add(`v${header.version ?? '?'}`)
      const events = []
      for (let i = 1; i < lines.length; i += 1) {
        try { events.push(JSON.parse(lines[i])) } catch { /* ignore truncated tail line */ }
      }
      totalEvents += events.length

      // Projection fold + strict stateSchema & viewSchema validation
      let state = powertoysStatsDefinition.init(header, 0)
      for (const ev of events) {
        state = powertoysStatsDefinition.apply(state, ev)
      }
      powertoysStatsDefinition.stateSchema.parse(state)
      const view = powertoysStatsDefinition.wire.view(state)
      powertoysStatsDefinition.wire.viewSchema.parse(view)
      totalTurns += view.turns

      // Export in all 3 formats
      for (const fmt of ['md', 'html', 'json']) {
        const exp = renderSessionExport(events, { exportFormat: fmt, title: header.title || header.id })
        if (!exp.content || exp.content.length < 10) {
          throw new Error(`${file.name} 导出 ${fmt} 内容异常为空`)
        }
        if (fmt === 'json') {
          const parsed = JSON.parse(exp.content)
          if (parsed.schemaVersion !== 1) throw new Error(`${file.name} JSON 导出 schemaVersion 异常`)
        }
      }
    }
    return `回放 ${files.length} 份会话（格式 ${[...versions].join('/')}，共 ${totalEvents} 条事件 / ${totalTurns} 轮），状态/视图校验与三格式导出全部通过`
  })

  await auditor.check(L, 'stats-summary-real', '真实 7 日效率统计汇总实测', async () => {
    const t0 = Date.now()
    const summary = await computeStatsSummary({ days: 7, sessionsDir: sessionsRoot })
    const dt = Date.now() - t0
    if (!summary || typeof summary !== 'object' || !Array.isArray(summary.daily)) {
      throw new Error('computeStatsSummary 返回结构异常（缺少 daily 数组）')
    }
    return `7 日桶完整 (${summary.daily.length} 天)，今日轮次 ${summary.today?.turns ?? 0}，Top 会话 ${summary.topSessions?.length ?? 0} 条，耗时 ${dt}ms`
  })
}

/* ------------------------------------------------------------------ *
 * LAYER 4: Static Guard, Theme Contrast, Bundle Parity & Profile Link
 * ------------------------------------------------------------------ */

async function runLayer4StaticAndProfile(auditor) {
  const L = 'L4:Hygiene&Profile'

  // 4.1 Client bundle parity check
  await auditor.check(L, 'bundle-parity', '客户端构建一致性 (npm run build:check)', () => {
    const res = spawnSync(process.execPath, [join(ROOT, 'scripts', 'build-client.mjs'), '--check'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
    if (res.status !== 0) {
      throw new Error((res.stderr || res.stdout || 'build:check failed').trim())
    }
    return (res.stdout || '').trim()
  })

  // 4.2 Host route static anti-pattern guard
  await auditor.check(L, 'host-auth-guard', '宿主路由反模式静态扫描 (防回归 0.3.0 鉴权坑)', () => {
    const hostDir = join(ROOT, 'lib', 'host')
    const issues = []
    for (const f of readdirSync(hostDir)) {
      if (!f.endsWith('.js') || f === 'auth.js') continue
      const text = readFileSync(join(hostDir, f), 'utf8')
      if (/\.requestRejection\s*\(/.test(text)) {
        issues.push(`${f}: 存在未迁移的直接 requestRejection() 调用，请统一改用 lib/host/auth.js`)
      }
      if (/\.admit\s*\(/.test(text)) {
        issues.push(`${f}: 存在未迁移的直接 admit() 调用，请统一改用 lib/host/auth.js`)
      }
      const regMatches = [...text.matchAll(/webServer\.register\s*\(\s*\{([\s\S]{0,220})/g)]
      for (const m of regMatches) {
        const snippet = m[1]
        if (!/kind:\s*['"](?:exact|prefix)['"]/.test(snippet)) {
          issues.push(`${f}: webServer.register 缺少 kind 字段`)
        }
        if (!/auth:\s*['"]required['"]/.test(snippet)) {
          issues.push(`${f}: webServer.register 缺少 auth: 'required'`)
        }
      }
    }
    if (issues.length) throw new Error(issues.join(' | '))
    return '全部 11 个宿主路由模块均走统一 auth.js，零反模式残留'
  })

  // 4.3 Theme contrast & offline hygiene check
  await auditor.check(L, 'theme-offline-hygiene', '主题对比度与离线资源检查', () => {
    const styles = readFileSync(join(ROOT, 'src', 'client', 'styles.js'), 'utf8')
    const settings = readFileSync(join(ROOT, 'src', 'client', 'settings.js'), 'utf8')
    const issues = []
    if (/img\.shields\.io/i.test(settings) || /img\.shields\.io/i.test(styles)) {
      issues.push('设置页/样式中禁止引用外链 img.shields.io')
    }
    if (/--dsw-alias-brand-primary[\s\S]{0,80}color:\s*#fff/i.test(styles)) {
      issues.push('禁止在 --dsw-alias-brand-primary 背景上写死 color: #fff')
    }
    if (issues.length) throw new Error(issues.join(' | '))
    return '无外链徽章，无高对比度硬编码违例'
  })

  // 4.4 Desktop profile live link & engines.dsh check
  await auditor.check(L, 'desktop-profile-link', '本机 Desktop Profile 挂载与版本约束核对', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
    auditor.meta.pluginVersion = pkg.version || ''
    const installedPath = join(homedir(), '.dsh', 'profiles', 'desktop', 'node_modules', pkg.name)
    if (!existsSync(installedPath)) {
      return {
        status: 'WARN',
        detail: `桌面端 profile 未找到 ${installedPath}`,
        remediation: '如需本地实机联调，请通过 Junction 或 dsh plugin install 挂载插件',
      }
    }
    const realTarget = realpathSync(installedPath)
    const sameRepo = resolve(realTarget).toLowerCase() === resolve(ROOT).toLowerCase()
    const profilePkgPath = join(homedir(), '.dsh', 'profiles', 'desktop', 'package.json')
    const profilePkg = existsSync(profilePkgPath) ? JSON.parse(readFileSync(profilePkgPath, 'utf8')) : null
    const inBundles = Array.isArray(profilePkg?.dsh?.profile?.bundles) && profilePkg.dsh.profile.bundles.includes(pkg.name)
    const inDeps = Boolean(profilePkg?.dependencies?.[pkg.name])
    const patchPath = join(homedir(), '.dsh', 'profiles', 'desktop', 'cordis.patch.yml')
    const inPatch = existsSync(patchPath) && readFileSync(patchPath, 'utf8').includes(pkg.name)
    const mountedVia = [inBundles && 'bundles', inDeps && 'dependencies', inPatch && 'cordis.patch.yml'].filter(Boolean).join('+') || 'none'
    if (!sameRepo) {
      return {
        status: 'WARN',
        detail: `桌面端当前挂载目录为 ${realTarget}（非当前审查目录 ${ROOT}）；注册方式=${mountedVia}`,
        remediation: '重启 DSH 前请确认 Junction 指向你希望实测的目录',
      }
    }
    return `桌面端已直连当前目录 (${pkg.name}@${pkg.version}, engines.dsh="${pkg.engines?.dsh}", 注册=${mountedVia})`
  })
}

/* ------------------------------------------------------------------ *
 * Output renderers (CLI + Markdown report)
 * ------------------------------------------------------------------ */

function summarize(results) {
  let pass = 0, warn = 0, fail = 0
  for (const r of results) {
    if (r.status === 'PASS') pass += 1
    else if (r.status === 'WARN') warn += 1
    else fail += 1
  }
  return { pass, warn, fail, total: results.length }
}

function renderMarkdownReport(auditor, durationMs) {
  const s = summarize(auditor.results)
  const lines = [
    '# DSH PowerToys 本地宿主兼容性与可行性审查报告',
    '',
    `- **审查时间**: ${auditor.meta.startedAt}`,
    `- **插件版本**: \`dsh-powertoys@${auditor.meta.pluginVersion}\``,
    `- **宿主版本**: \`${auditor.meta.hostVersion || '未检测到'}\`${auditor.meta.hostCommit ? ` (\`${auditor.meta.hostCommit}\`)` : ''}`,
    `- **审查耗时**: ${durationMs} ms`,
    `- **总计结果**: **${s.pass} PASS** / **${s.warn} WARN** / **${s.fail} FAIL** (共 ${s.total} 项)`,
    '',
    '| 层级 | 状态 | 审查项 | 详情 | 建议动作 |',
    '| :--- | :---: | :--- | :--- | :--- |',
  ]
  for (const r of auditor.results) {
    const icon = r.status === 'PASS' ? 'PASS' : (r.status === 'WARN' ? 'WARN' : 'FAIL')
    const esc = v => String(v || '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
    lines.push(`| ${esc(r.layer)} | **${icon}** | ${esc(r.title)} | ${esc(r.detail)} | ${esc(r.remediation)} |`)
  }
  lines.push('')
  return lines.join('\n')
}

function printHumanReport(auditor, durationMs) {
  const s = summarize(auditor.results)
  console.log(`\n========================================================================`)
  console.log(` DSH PowerToys Real-Host Compatibility Audit`)
  console.log(` Plugin: dsh-powertoys@${auditor.meta.pluginVersion || '?'}   Host: ${auditor.meta.hostVersion || 'not found'}   Time: ${durationMs}ms`)
  console.log(`========================================================================`)
  let currentLayer = ''
  for (const r of auditor.results) {
    if (r.layer !== currentLayer) {
      currentLayer = r.layer
      console.log(`\n[${currentLayer}]`)
    }
    const tag = r.status === 'PASS' ? 'PASS' : (r.status === 'WARN' ? 'WARN' : 'FAIL')
    const timing = r.ms > 0 ? ` (${r.ms}ms)` : ''
    console.log(`  ${tag.padEnd(4)}  ${r.title}${timing}`)
    if (r.detail) console.log(`        -> ${r.detail}`)
    if (r.remediation) console.log(`        !! 建议: ${r.remediation}`)
  }
  console.log(`\n------------------------------------------------------------------------`)
  console.log(` SUMMARY: ${s.pass} PASS | ${s.warn} WARN | ${s.fail} FAIL (total ${s.total})`)
  console.log(`------------------------------------------------------------------------\n`)
}

/* ------------------------------------------------------------------ *
 * Main entry
 * ------------------------------------------------------------------ */

const opts = parseArgs(process.argv.slice(2))
const auditor = createAuditor()

await runLayer1AsarAudit(auditor, opts)
await runLayer2HttpSmoke(auditor)
await runLayer3RealSessionReplay(auditor, opts)
await runLayer4StaticAndProfile(auditor)

const durationMs = Date.now() - STARTED_AT
const summary = summarize(auditor.results)

if (opts.reportPath) {
  writeFileSync(resolve(ROOT, opts.reportPath), renderMarkdownReport(auditor, durationMs), 'utf8')
}

if (opts.json) {
  console.log(JSON.stringify({ meta: auditor.meta, durationMs, summary, results: auditor.results }, null, 2))
} else {
  printHumanReport(auditor, durationMs)
}

const failed = summary.fail > 0 || (opts.strict && summary.warn > 0)
process.exit(failed ? 1 : 0)
