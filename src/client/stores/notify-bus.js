// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Internal notification event bus (`notifyBus`).
 *
 * Centralizes lifecycle and alert signals (`turn-completed`, `approval-needed`,
 * `watchdog-alert`) into a single typed pub/sub stream so local system toasts,
 * taskbar/favicon badges, and future v1.0.0 remote push channels subscribe to
 * one consistent source of truth without duplicating session-status watchers.
 */

const MAX_RECENT_EVENTS = 25

function createNotifyBus() {
  const listeners = new Set()
  let recent = []

  return {
    /**
     * Publish a normalized notification event to all subscribers.
     * @param {object} event
     * @param {'turn-completed'|'approval-needed'|'watchdog-alert'|'test'} event.type
     * @param {string} [event.sessionId]
     * @param {string} [event.sessionTitle]
     * @param {string} [event.title]
     * @param {string} [event.summary]
     * @param {'info'|'ok'|'warn'|'critical'} [event.level]
     */
    emit(event) {
      if (event === null || typeof event !== 'object' || typeof event.type !== 'string') {
        return null
      }
      const entry = {
        id: `ntf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        type: event.type,
        sessionId: typeof event.sessionId === 'string' ? event.sessionId : '',
        sessionTitle: typeof event.sessionTitle === 'string' ? event.sessionTitle : '',
        title: typeof event.title === 'string' ? event.title : '',
        summary: typeof event.summary === 'string' ? event.summary : '',
        level: event.level === 'warn' || event.level === 'critical' || event.level === 'ok'
          ? event.level
          : 'info',
        timestamp: Number.isFinite(event.timestamp) ? event.timestamp : Date.now(),
      }
      recent = [entry, ...recent].slice(0, MAX_RECENT_EVENTS)
      for (const listener of listeners) {
        try {
          listener(entry)
        } catch {
          /* isolate subscriber failures */
        }
      }
      return entry
    },
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {}
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getRecent(limit = MAX_RECENT_EVENTS) {
      const n = Math.max(0, Math.min(MAX_RECENT_EVENTS, Number(limit) || MAX_RECENT_EVENTS))
      return recent.slice(0, n)
    },
    clear() {
      recent = []
    },
  }
}

export const notifyBus = createNotifyBus()
