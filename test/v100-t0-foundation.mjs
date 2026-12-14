// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Unit tests for v1.0.0 T0 foundation upgrades:
 *   - #35 async multi-frame Zstd cold disk search concurrency
 *   - #27/#25 multi-window Web Locks leader election + BroadcastChannel dedupe & config hot-sync
 *   - #12 per-slot React ErrorBoundary isolation (both real class & function fallback modes)
 */
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { decompressAllZstdFramesAsync, searchDiskColdSessionsAsync } from '../lib/host/search.js'
import { createTabSyncCoordinator } from '../src/client/utils/tab-sync.js'

console.log('v1.0.0 T0 foundation checks:')

let passed = 0
function ok(name) {
  passed += 1
  console.log(`PASS  ${name}`)
}

// 1. Async multi-frame Zstd cold search + subagent exclusion
{
  const root = mkdtempSync(join(tmpdir(), 'pt-t0-search-'))
  try {
    const wsDir = join(root, 'ws-alpha')
    const s1Dir = join(wsDir, 'session-t0-main')
    const s2Dir = join(wsDir, 'session-t0-sub')
    mkdirSync(s1Dir, { recursive: true })
    mkdirSync(s2Dir, { recursive: true })

    const frame1 = zstdCompressSync(Buffer.from(
      `${JSON.stringify({ id: 'session-t0-main', cwd: 'D:\\demo\\proj', title: '架构讨论', updatedAt: 1700000002000 })}\n`,
      'utf8',
    ))
    const frame2 = zstdCompressSync(Buffer.from(
      `${JSON.stringify({ type: 'user/message', seq: 11, time: 1700000002100, surfaceOp: 'append', data: { turn: 1, content: '排查多窗口并发锁与异步解压链路' } })}\n`
      + `${JSON.stringify({ type: 'assistant/message', seq: 12, time: 1700000002200, surfaceOp: 'append', data: { turn: 1, content: '已完成异步并发扫描与缓存优化。' } })}\n`,
      'utf8',
    ))
    const multiFrameBuf = Buffer.concat([frame1, frame2])
    const decoded = await decompressAllZstdFramesAsync(multiFrameBuf)
    assert.ok(decoded.includes('异步并发扫描'), 'async multi-frame zstd must decode appended frames')
    writeFileSync(join(s1Dir, 'session.v4.jsonl.zstd'), multiFrameBuf)

    const subBuf = zstdCompressSync(Buffer.from(
      `${JSON.stringify({ id: 'session-t0-sub', cwd: 'D:\\demo\\proj', origin: 'subagent', title: '子代理' })}\n`
      + `${JSON.stringify({ type: 'assistant/message', seq: 2, surfaceOp: 'append', data: { content: '异步并发扫描-应被过滤' } })}\n`,
      'utf8',
    ))
    writeFileSync(join(s2Dir, 'session.v4.jsonl.zstd'), subBuf)

    const hits = await searchDiskColdSessionsAsync(root, '异步并发扫描', {
      limit: 10,
      seen: new Set(),
      archivedIds: new Set(),
      projCache: new Map(),
    })
    assert.equal(hits.length, 1, 'should find exactly 1 visible user session and skip subagent')
    assert.equal(hits[0].sessionId, 'session-t0-main')
    assert.equal(hits[0].matchSeq, 12)
    assert.ok(hits[0].matches.length >= 1)
    ok('async multi-frame .zstd cold search finds CJK hits off-main-thread and skips subagents')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

// 2. Multi-window leader election (Web Locks) + failover + BroadcastChannel dedupe & config hot-sync
{
  const channels = new Map()
  class FakeBroadcastChannel {
    constructor(name) {
      this.name = name
      this.onmessage = null
      if (!channels.has(name)) channels.set(name, new Set())
      channels.get(name).add(this)
    }
    postMessage(data) {
      const peers = channels.get(this.name)
      if (!peers) return
      for (const peer of peers) {
        if (peer !== this && typeof peer.onmessage === 'function') {
          peer.onmessage({ data })
        }
      }
    }
    close() {
      channels.get(this.name)?.delete(this)
    }
  }

  let lockHeld = false
  const waiters = []
  const fakeLocks = {
    request(name, opts, cb) {
      const grant = () => {
        lockHeld = true
        const p = Promise.resolve(cb({ name, mode: opts?.mode || 'exclusive' }))
        return p.finally(() => {
          lockHeld = false
          const next = waiters.shift()
          if (next) next()
        })
      }
      if (!lockHeld) return grant()
      if (opts?.ifAvailable) return Promise.resolve(cb(null))
      return new Promise(resolve => {
        waiters.push(() => resolve(grant()))
      })
    },
  }

  let clock = 10_000
  const tabA = createTabSyncCoordinator({
    instanceId: 'tab-A',
    locks: fakeLocks,
    BroadcastChannel: FakeBroadcastChannel,
    win: null,
    now: () => clock,
  })
  await new Promise(r => setImmediate(r))

  const tabB = createTabSyncCoordinator({
    instanceId: 'tab-B',
    locks: fakeLocks,
    BroadcastChannel: FakeBroadcastChannel,
    win: null,
    now: () => clock,
  })
  await new Promise(r => setImmediate(r))

  assert.equal(tabA.isLeaderTab(), true, 'first window must acquire leader lock')
  assert.equal(tabB.isLeaderTab(), false, 'second window must stay follower while leader holds lock')

  assert.equal(tabA.claimNotification('remote:s1:done', 10000), true, 'leader claims notification once')
  assert.equal(tabB.claimNotification('remote:s1:done', 10000), false, 'follower must not duplicate push')
  assert.equal(tabA.claimNotification('remote:s1:done', 10000), false, 'same key inside TTL must not re-fire')

  let syncedCount = 0
  let selfEchoCount = 0
  tabB.subscribeConfigSync('dsh-powertoys:features', () => { syncedCount += 1 })
  tabA.subscribeConfigSync('dsh-powertoys:features', () => { selfEchoCount += 1 })
  tabA.broadcastConfigChange('dsh-powertoys:features')
  assert.equal(syncedCount, 1, 'follower must receive cross-window config hot-sync')
  assert.equal(selfEchoCount, 0, 'sender must not echo its own config broadcast')

  // Simulate Tab A closing/crashing -> Tab B inherits leadership immediately
  tabA.dispose()
  await new Promise(r => setImmediate(r))
  await new Promise(r => setImmediate(r))
  assert.equal(tabB.isLeaderTab(), true, 'follower must take over immediately after leader exits')
  clock += 12_000
  assert.equal(tabB.claimNotification('remote:s1:done', 10000), true, 'new leader sends notifications after TTL')
  tabB.dispose()

  // Fallback mode without navigator.locks still deduplicates via BroadcastChannel
  const noLockA = createTabSyncCoordinator({
    instanceId: 'nl-A',
    locks: null,
    BroadcastChannel: FakeBroadcastChannel,
    win: null,
    now: () => clock,
  })
  const noLockB = createTabSyncCoordinator({
    instanceId: 'nl-B',
    locks: null,
    BroadcastChannel: FakeBroadcastChannel,
    win: null,
    now: () => clock,
  })
  assert.equal(noLockA.claimNotification('toast:s2:done', 10000), true)
  assert.equal(noLockB.claimNotification('toast:s2:done', 10000), false, 'BroadcastChannel dedupe blocks second tab even without Web Locks')
  noLockA.dispose()
  noLockB.dispose()

  ok('Web Locks leader election, crash failover, BroadcastChannel dedupe, and config hot-sync work')
}

// 3. Per-slot React ErrorBoundary isolation (function fallback + real React.Component class contract)
{
  const origReact = globalThis.__DSH_POWERTOYS_REACT__
  class FakeComponent {
    constructor(props) {
      this.props = props
      this.state = {}
    }
    setState(patch) {
      this.state = { ...this.state, ...(typeof patch === 'function' ? patch(this.state) : patch) }
    }
  }
  globalThis.__DSH_POWERTOYS_REACT__ = {
    Component: FakeComponent,
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
  }

  const modUrl = new URL('../src/client/components/error-boundary.js', import.meta.url)
  const { withSlotErrorBoundary, getSlotCrashSnapshot, resetSlotCrashLog } = await import(`${modUrl.href}?t=${Date.now()}`)
  resetSlotCrashLog()

  const Boom = () => { throw new Error('simulated slot crash') }
  const SilentBound = withSlotErrorBoundary('powertoys:find', Boom)
  const SettingsBound = withSlotErrorBoundary('powertoys', Boom, { showFallback: true })

  // Verify class ErrorBoundary static & lifecycle contract
  assert.equal(typeof SilentBound.getDerivedStateFromError, 'function')
  const derived = SilentBound.getDerivedStateFromError(new Error('boom-1'))
  assert.equal(derived.hasError, true)
  assert.match(derived.errorMessage, /boom-1/)

  const silentInst = new SilentBound({})
  silentInst.state = derived
  silentInst.componentDidCatch(new Error('boom-1'))
  assert.equal(silentInst.render(), null, 'ordinary slot boundary degrades silently to null')

  const settingsInst = new SettingsBound({})
  settingsInst.state = SettingsBound.getDerivedStateFromError(new Error('settings-boom'))
  settingsInst.componentDidCatch(new Error('settings-boom'))
  const fallbackTree = settingsInst.render()
  assert.ok(fallbackTree && fallbackTree.props['data-powertoys-slot-error'] === 'powertoys', 'settings boundary renders recovery card')

  const snap = getSlotCrashSnapshot()
  assert.equal(snap['powertoys:find'].count, 1)
  assert.equal(snap.powertoys.count, 1)
  assert.match(snap.powertoys.lastError, /settings-boom/)

  globalThis.__DSH_POWERTOYS_REACT__ = origReact
  ok('per-slot React ErrorBoundary isolates runtime crashes and logs diagnostic snapshot')
}

console.log(`\nALL V1.0.0 T0 FOUNDATION CHECKS PASSED (${passed})`)
