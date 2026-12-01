/**
 * Non-persistent store for one-shot turn-end alarm and auto-shutdown intents.
 */
import { useEffect, useState } from '../react.js'

/* ------------------------------------------------------------------ *
 * Turn-end one-shot intents
 *
 * Two switches act exactly once, when the AI finishes its whole reply:
 * ring a reminder (optionally repeating), and/or shut the machine down.
 *
 * Both are ARMED BY HAND, EVERY TURN. Nothing here reaches localStorage:
 * an arming that survived a restart would mean the next session shuts the
 * machine down because of a click made days ago. The store lives in module
 * scope, so it survives a hot reload of the components that read it and
 * dies with the page — the lifetime a one-shot intent should have.
 *
 * Firing disarms. That is the contract the user asked for: after one
 * trigger you must switch it back on yourself.
 * ------------------------------------------------------------------ */

export const DEFAULT_TURN_END = {
  alertArmed: false,
  alertRepeat: true,
  alertIntervalSec: 15,
  alertMaxSeconds: 600,
  shutdownArmed: false,
  shutdownDelaySec: 60,
}

export function sanitizeTurnEnd(raw) {
  const out = { ...DEFAULT_TURN_END }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  if (typeof raw.alertArmed === 'boolean') out.alertArmed = raw.alertArmed
  if (typeof raw.alertRepeat === 'boolean') out.alertRepeat = raw.alertRepeat
  if (Number.isFinite(raw.alertIntervalSec)) {
    out.alertIntervalSec = Math.min(600, Math.max(3, Math.round(raw.alertIntervalSec)))
  }
  if (Number.isFinite(raw.alertMaxSeconds)) {
    out.alertMaxSeconds = Math.min(7200, Math.max(0, Math.round(raw.alertMaxSeconds)))
  }
  if (typeof raw.shutdownArmed === 'boolean') out.shutdownArmed = raw.shutdownArmed
  if (Number.isFinite(raw.shutdownDelaySec)) {
    out.shutdownDelaySec = Math.min(3600, Math.max(10, Math.round(raw.shutdownDelaySec)))
  }
  return out
}

function createTurnEndStore() {
  let value = { ...DEFAULT_TURN_END }
  let busy = ''
  let notice = { tone: '', text: '' }
  let alarm = null
  let shutdown = null
  const listeners = new Set()
  const emit = () => {
    for (const listener of [...listeners]) listener()
  }
  return {
    getSnapshot: () => ({ value, busy, notice, alarm, shutdown }),
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set(patch) {
      value = sanitizeTurnEnd({ ...value, ...patch })
      emit()
    },
    /** Set the transient "正在请求…" label and the last result line. */
    setStatus(nextBusy, nextNotice) {
      busy = nextBusy
      if (nextNotice !== undefined) notice = nextNotice
      emit()
    },
    /** Disarm after a fire or manual cancel; keep the parameters the user chose. */
    disarm(which) {
      if (which === 'all') {
        if (!value.alertArmed && !value.shutdownArmed) return
        value = { ...value, alertArmed: false, shutdownArmed: false }
        emit()
        return
      }
      if (which === 'alert' && !value.alertArmed) return
      if (which === 'shutdown' && !value.shutdownArmed) return
      value = which === 'alert'
        ? { ...value, alertArmed: false }
        : { ...value, shutdownArmed: false }
      emit()
    },
    startAlarm({ repeating, intervalSec }) {
      alarm = {
        startedAt: Date.now(),
        count: 1,
        repeating: Boolean(repeating),
        intervalSec: Math.max(3, Math.round(intervalSec)),
        timedOut: false,
      }
      emit()
    },
    bumpAlarmCount() {
      if (alarm === null) return
      alarm = { ...alarm, count: alarm.count + 1 }
      emit()
    },
    markAlarmTimedOut() {
      if (alarm === null) return
      alarm = { ...alarm, repeating: false, timedOut: true }
      emit()
    },
    stopAlarm() {
      if (alarm === null) return
      alarm = null
      emit()
    },
    setShutdown(next) {
      shutdown = next
      emit()
    },
    reset() {
      value = { ...DEFAULT_TURN_END }
      alarm = null
      // Preserve an already-scheduled real OS shutdown so "恢复默认" can never
      // hide the user's Cancel button while Windows is still counting down.
      const liveShutdown = shutdown !== null && shutdown.dryRun !== true
      if (!liveShutdown) {
        shutdown = null
        busy = ''
        notice = { tone: '', text: '' }
      }
      emit()
    },
  }
}

export const turnEndStore = createTurnEndStore()

export function useTurnEnd() {
  const [snapshot, setSnapshot] = useState(() => turnEndStore.getSnapshot())
  useEffect(() => turnEndStore.subscribe(() => setSnapshot(turnEndStore.getSnapshot())), [])
  return snapshot
}
