// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Cross-tab / multi-window coordination primitives (zero dependencies):
 *   1. Engine-level leader election via Web Locks API (`navigator.locks`) so
 *      multi-window Electron + Web setups elect a single notification/push
 *      owner with zero polling and instant crash/close failover.
 *   2. BroadcastChannel (`dsh-powertoys-sync`) + `storage` event bridge for
 *      10 s notification deduplication and live cross-window config hot-sync.
 */

const TAB_SYNC_CHANNEL = 'dsh-powertoys-sync'
const TAB_LEADER_LOCK = 'dsh-powertoys-leader'
const MAX_CLAIMED_KEYS = 256

function makeTabId() {
  return `pt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * Create a self-contained cross-tab coordinator (factory exported for unit tests).
 * @param {object} [env] - optional DI overrides for `locks`, `BroadcastChannel`, `win`, `now`.
 */
export function createTabSyncCoordinator(env = {}) {
  const instanceId = env.instanceId || makeTabId()
  const nowFn = typeof env.now === 'function' ? env.now : () => Date.now()
  const locksApi = 'locks' in env
    ? env.locks
    : (typeof navigator !== 'undefined' ? navigator.locks : null)
  const hasBrowserRuntime = typeof window !== 'undefined' && typeof document !== 'undefined'
  const BcCtor = 'BroadcastChannel' in env
    ? env.BroadcastChannel
    : (hasBrowserRuntime && typeof BroadcastChannel === 'function' ? BroadcastChannel : null)
  const winObj = 'win' in env
    ? env.win
    : (typeof window !== 'undefined' ? window : null)

  let locksSupported = false
  let leaderSettled = false
  let isLeader = true
  let releaseLock = null
  let disposed = false

  const claimedEvents = new Map() // eventKey -> expiresAt
  const configListeners = new Map() // storageKey -> Set<() => void>
  let channel = null

  function pruneClaimed(now) {
    if (claimedEvents.size === 0) return
    for (const [key, exp] of claimedEvents.entries()) {
      if (exp <= now) claimedEvents.delete(key)
    }
    if (claimedEvents.size > MAX_CLAIMED_KEYS) {
      const overflow = claimedEvents.size - MAX_CLAIMED_KEYS
      let n = 0
      for (const key of claimedEvents.keys()) {
        claimedEvents.delete(key)
        n += 1
        if (n >= overflow) break
      }
    }
  }

  function notifyConfigListeners(storageKey) {
    const set = configListeners.get(storageKey)
    if (!set || set.size === 0) return
    for (const fn of [...set]) {
      try { fn() } catch { /* isolate subscriber error */ }
    }
  }

  function handleMessage(raw) {
    if (disposed || !raw || typeof raw !== 'object') return
    if (raw.sender === instanceId) return
    if (raw.kind === 'notify-claimed' && typeof raw.eventKey === 'string') {
      const ttl = Number.isFinite(raw.ttlMs) ? Math.max(1000, Math.min(300000, raw.ttlMs)) : 10000
      const now = nowFn()
      pruneClaimed(now)
      claimedEvents.set(raw.eventKey, now + ttl)
      return
    }
    if (raw.kind === 'config-changed' && typeof raw.key === 'string') {
      notifyConfigListeners(raw.key)
    }
  }

  // 1. BroadcastChannel for low-latency cross-window messages
  if (typeof BcCtor === 'function') {
    try {
      channel = new BcCtor(TAB_SYNC_CHANNEL)
      channel.unref?.()
      channel.onmessage = ev => handleMessage(ev?.data)
    } catch {
      channel = null
    }
  }

  // 2. Native `storage` event fallback for cross-tab config hot-sync
  const onStorage = ev => {
    if (disposed || !ev || typeof ev.key !== 'string' || !ev.key) return
    notifyConfigListeners(ev.key)
  }
  if (winObj && typeof winObj.addEventListener === 'function') {
    try {
      winObj.addEventListener('storage', onStorage)
    } catch { /* ignore */ }
  }

  // 3. Engine-level leader election via Web Locks API (zero polling, crash-safe)
  if (locksApi && typeof locksApi.request === 'function') {
    locksSupported = true
    isLeader = false
    try {
      // First do an instant non-blocking probe so follower tabs know immediately
      // that another window already owns leadership; then queue for failover.
      void Promise.resolve(
        locksApi.request(TAB_LEADER_LOCK, { mode: 'exclusive', ifAvailable: true }, lock => {
          if (disposed) return undefined
          if (lock) {
            isLeader = true
            leaderSettled = true
            return new Promise(resolve => { releaseLock = resolve })
          }
          isLeader = false
          leaderSettled = true
          // Queue in background so we inherit leadership immediately if the leader exits/crashes.
          void Promise.resolve(
            locksApi.request(TAB_LEADER_LOCK, { mode: 'exclusive' }, queuedLock => {
              if (disposed || !queuedLock) return undefined
              isLeader = true
              leaderSettled = true
              return new Promise(resolve => { releaseLock = resolve })
            }),
          ).catch(() => { /* ignore */ })
          return undefined
        }),
      ).catch(() => {
        locksSupported = false
        leaderSettled = true
        isLeader = true
      })
    } catch {
      locksSupported = false
      leaderSettled = true
      isLeader = true
    }
  }

  function post(payload) {
    if (!channel || disposed) return
    try {
      channel.postMessage({ ...payload, sender: instanceId })
    } catch { /* channel closed or unsupported */ }
  }

  function claimNotification(eventKey, ttlMs = 10000) {
    const key = String(eventKey || '').trim()
    if (!key) return true
    if (locksSupported && leaderSettled && !isLeader) {
      return false
    }
    const now = nowFn()
    pruneClaimed(now)
    const exp = claimedEvents.get(key)
    if (exp !== undefined && exp > now) {
      return false
    }
    const safeTtl = Math.max(1000, Math.min(300000, Number(ttlMs) || 10000))
    claimedEvents.set(key, now + safeTtl)
    post({ kind: 'notify-claimed', eventKey: key, ttlMs: safeTtl, at: now })
    return true
  }

  function broadcastConfigChange(storageKey) {
    if (!storageKey) return
    post({ kind: 'config-changed', key: String(storageKey) })
  }

  function subscribeConfigSync(storageKey, listener) {
    if (!storageKey || typeof listener !== 'function') return () => {}
    let set = configListeners.get(storageKey)
    if (!set) {
      set = new Set()
      configListeners.set(storageKey, set)
    }
    set.add(listener)
    return () => {
      set.delete(listener)
      if (set.size === 0) configListeners.delete(storageKey)
    }
  }

  function dispose() {
    if (disposed) return
    disposed = true
    if (releaseLock) {
      try { releaseLock() } catch { /* ignore */ }
      releaseLock = null
    }
    if (channel) {
      try { channel.close?.() } catch { /* ignore */ }
      channel = null
    }
    if (winObj && typeof winObj.removeEventListener === 'function') {
      try { winObj.removeEventListener('storage', onStorage) } catch { /* ignore */ }
    }
    claimedEvents.clear()
    configListeners.clear()
  }

  return {
    instanceId,
    isLeaderTab: () => !locksSupported || !leaderSettled || isLeader,
    getState: () => ({ instanceId, locksSupported, leaderSettled, isLeader }),
    claimNotification,
    broadcastConfigChange,
    subscribeConfigSync,
    dispose,
  }
}

export const tabSync = createTabSyncCoordinator()

export function claimCrossTabNotification(eventKey, ttlMs = 10000) {
  return tabSync.claimNotification(eventKey, ttlMs)
}

export function broadcastConfigChange(storageKey) {
  tabSync.broadcastConfigChange(storageKey)
}

export function subscribeConfigSync(storageKey, listener) {
  return tabSync.subscribeConfigSync(storageKey, listener)
}
