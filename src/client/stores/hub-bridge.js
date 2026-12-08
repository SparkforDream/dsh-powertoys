// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Lightweight in-memory bridges for v0.8.0:
 *   1. `hubBridgeStore` — publishes active Session header context (`sessionId`,
 *      `cwd`, `sessionTitle`, `stats`, `nodes`) for the unified Command Hub.
 *   2. `layoutFlightStore` — coordinates zero-flash full-screen FLIP paper-box
 *      Pack / Burst animations across the actual DSH window. Target slots are
 *      pre-concealed synchronously (`visibility: hidden`, preserving exact
 *      layout boxes) BEFORE `hubMode` flips, and revealed one-by-one at the
 *      exact frame each flying icon touches down.
 */
import { useEffect, useState } from '../react.js'
import { HUB_OPEN_EVENT } from '../constants.js'

const DEFAULT_BRIDGE = {
  sessionId: '',
  cwd: undefined,
  sessionTitle: '',
  stats: null,
  nodes: undefined,
}

let bridgeSnapshot = { value: { ...DEFAULT_BRIDGE } }
const bridgeListeners = new Set()

function notifyBridge() {
  for (const listener of bridgeListeners) listener()
}

export const hubBridgeStore = {
  getSnapshot: () => bridgeSnapshot,
  subscribe(listener) {
    bridgeListeners.add(listener)
    return () => bridgeListeners.delete(listener)
  },
  publish(patch) {
    const prev = bridgeSnapshot.value
    const next = { ...prev, ...patch }
    if (
      prev.sessionId === next.sessionId
      && prev.cwd === next.cwd
      && prev.sessionTitle === next.sessionTitle
      && prev.stats === next.stats
      && prev.nodes === next.nodes
    ) {
      return
    }
    bridgeSnapshot = { value: next }
    notifyBridge()
  },
  reset() {
    bridgeSnapshot = { value: { ...DEFAULT_BRIDGE } }
    notifyBridge()
  },
}

export function useHubBridge() {
  const [snapshot, setSnapshot] = useState(() => hubBridgeStore.getSnapshot())
  useEffect(() => hubBridgeStore.subscribe(() => setSnapshot(hubBridgeStore.getSnapshot())), [])
  return snapshot.value
}

/** Dispatch the global open/toggle event for the Command Hub modal. */
export function openCommandHub(detail = {}) {
  try {
    window.dispatchEvent(new CustomEvent(HUB_OPEN_EVENT, { detail }))
  } catch {
    // Fallback for minimal test environments lacking CustomEvent
  }
}

/* ---------------- full-screen FLIP paper-box flight store ---------------- */

export const ALL_FLIGHT_SLOTS = ['explorer', 'duration', 'find', 'exportMd', 'reload', 'turnEnd', 'snippets']
const PENDING_TTL_MS = 15_000
const ACTIVE_SAFETY_MS = 2800

const DEFAULT_FLIGHT = {
  seq: 0,
  /** Pending full-screen flight request: { seq, kind: 'pack' | 'burst', originRect, capturedRects, createdAt } */
  request: null,
  /** Map of slotId -> true while its flying clone has not yet touched down (`visibility: hidden`, real space reserved) */
  concealed: {},
}

let flightSnapshot = { value: { ...DEFAULT_FLIGHT } }
const flightListeners = new Set()
let safetyTimer = null

function notifyFlight() {
  for (const listener of flightListeners) listener()
}

function armSafetyClear(ms) {
  if (safetyTimer !== null) clearTimeout(safetyTimer)
  safetyTimer = setTimeout(() => {
    safetyTimer = null
    if (flightSnapshot.value.request !== null || Object.keys(flightSnapshot.value.concealed).length > 0) {
      flightSnapshot = { value: { ...DEFAULT_FLIGHT, seq: flightSnapshot.value.seq } }
      notifyFlight()
    }
  }, ms)
}

/**
 * Snapshot visible bounding rects of all real mounted `[data-pt-flight-id]` buttons.
 * Note: `visibility: hidden` elements still return exact non-zero `getBoundingClientRect()`.
 */
export function captureFlightRects(doc = typeof document !== 'undefined' ? document : null) {
  const out = {}
  if (!doc || typeof doc.querySelectorAll !== 'function') return out
  const nodes = doc.querySelectorAll('[data-pt-flight-id]')
  for (const el of nodes) {
    const id = el.getAttribute?.('data-pt-flight-id')
    if (!id || typeof el.getBoundingClientRect !== 'function') continue
    const r = el.getBoundingClientRect()
    if (r.width > 1 && r.height > 1 && r.right > 0 && r.bottom > 0) {
      out[id] = {
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        width: r.width,
        height: r.height,
        left: r.left,
        top: r.top,
      }
    }
  }
  return out
}

export const layoutFlightStore = {
  getSnapshot: () => flightSnapshot,
  subscribe(listener) {
    flightListeners.add(listener)
    return () => flightListeners.delete(listener)
  },
  /**
   * Queue a real full-screen flight (`kind: 'pack' | 'burst'`).
   * MUST be called BEFORE flipping `layoutPrefsStore`:
   *   1. Captures pre-transition real screen rects;
   *   2. Synchronously pre-conceals destination buttons (`visibility: hidden`)
   *      so they NEVER flash visible on Frame 0 before the flying icons arrive.
   */
  requestFlight(kind, doc) {
    const capturedRects = captureFlightRects(doc)
    const originRect = capturedRects.hub || null
    const nextSeq = flightSnapshot.value.seq + 1
    const preConcealed = {}
    if (kind === 'burst') {
      for (const id of ALL_FLIGHT_SLOTS) preConcealed[id] = true
    } else if (kind === 'pack') {
      preConcealed.hub = true
    }
    flightSnapshot = {
      value: {
        seq: nextSeq,
        request: {
          seq: nextSeq,
          kind,
          originRect,
          capturedRects,
          createdAt: Date.now(),
        },
        concealed: preConcealed,
      },
    }
    armSafetyClear(PENDING_TTL_MS)
    notifyFlight()
    return nextSeq
  },
  /** Tighten concealed set to the exact active flight legs once playback launches. */
  setConcealed(ids) {
    const map = {}
    for (const id of ids) map[id] = true
    flightSnapshot = { value: { ...flightSnapshot.value, concealed: map } }
    if (ids.length > 0) armSafetyClear(ACTIVE_SAFETY_MS)
    notifyFlight()
  },
  /** Reveal a single real button the exact frame its flying icon touches down. */
  revealSlot(id) {
    if (!flightSnapshot.value.concealed[id]) return
    const next = { ...flightSnapshot.value.concealed }
    delete next[id]
    flightSnapshot = { value: { ...flightSnapshot.value, concealed: next } }
    notifyFlight()
  },
  /** Clear pending request after overlay consumes it. */
  consumeRequest(seq) {
    if (flightSnapshot.value.request?.seq !== seq) return
    flightSnapshot = { value: { ...flightSnapshot.value, request: null } }
    notifyFlight()
  },
  /** Immediately reveal all concealed slots and clear any pending request. */
  clear() {
    if (safetyTimer !== null) {
      clearTimeout(safetyTimer)
      safetyTimer = null
    }
    flightSnapshot = { value: { ...DEFAULT_FLIGHT, seq: flightSnapshot.value.seq } }
    notifyFlight()
  },
}

export function useLayoutFlight() {
  const [snapshot, setSnapshot] = useState(() => layoutFlightStore.getSnapshot())
  useEffect(() => layoutFlightStore.subscribe(() => setSnapshot(layoutFlightStore.getSnapshot())), [])
  return snapshot.value
}

/** True while a real button's flying clone is mid-air (button keeps real layout space via `visibility: hidden`). */
export function useSlotConcealed(slotId) {
  const flight = useLayoutFlight()
  return flight.concealed[slotId] === true
}
