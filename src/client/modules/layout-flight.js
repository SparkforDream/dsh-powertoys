// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Full-screen real-coordinate FLIP Paper-Box Flight Overlay (`shell.overlay`).
 *
 * When switching between Expanded Mode and Hub Mode (from Settings OR Command
 * Hub), this overlay renders directly over the real DSH window (`position:
 * fixed; inset: 0; pointer-events: none; z-index: 10060`):
 *
 *   - Burst (`hubMode: true -> false`): kraft paper box shakes & pops open on
 *     the real screen; every enabled button's actual SVG icon (magnifying
 *     glass, folder, duration badge, download, reload, bell, snippets) launches
 *     out along a glowing quadratic Bezier trajectory directly to the measured
 *     `getBoundingClientRect()` of its real header / composer slot and hands
 *     off seamlessly (`visibility: hidden -> visible`) on touchdown.
 *   - Pack (`hubMode: false -> true`): every enabled button lifts off from its
 *     real screen coordinate, arcs into the open kraft box, twin flaps snap
 *     shut with a bounce, and the box glides directly into the real bottom-
 *     right composer Hub button slot.
 *
 * Dual-path Settings compatibility:
 *   - If Settings is a modal/drawer and the chat buttons are already in DOM,
 *     flight ignites immediately.
 *   - If Settings replaces the full screen and unmounts the chat view, the
 *     request waits cleanly (up to 15s) and ignites automatically on the very
 *     first frame the user returns to the chat view.
 */
import { React, useCallback, useEffect, useRef, useState } from '../react.js'
import {
  BellIcon,
  DownloadIcon,
  FolderIcon,
  HubBoxIcon,
  ReloadIcon,
  SearchIcon,
  SnippetIcon,
} from '../icons.js'
import { useFeatures, useLayoutPrefs } from '../stores/config.js'
import { captureFlightRects, layoutFlightStore, useLayoutFlight } from '../stores/hub-bridge.js'

const FLIGHT_META = {
  explorer: { label: '目录', color: '#e07a47' },
  duration: { label: '耗时', color: '#3b82f6' },
  find: { label: '查找', color: '#14b8a6' },
  exportMd: { label: '导出', color: '#8b5cf6' },
  reload: { label: '控制', color: '#f59e0b' },
  turnEnd: { label: '提醒', color: '#ef4444' },
  snippets: { label: '词库', color: '#10b981' },
}

const ORDERED_FLIGHT_IDS = ['explorer', 'duration', 'find', 'exportMd', 'reload', 'turnEnd', 'snippets']

const FULL_BURST_SPARKS = [
  { vx: -145, vy: -125, color: '#e07a47', r: 5.0 },
  { vx: -95, vy: -165, color: '#f59e0b', r: 4.2 },
  { vx: -40, vy: -185, color: '#3b82f6', r: 4.5 },
  { vx: 22, vy: -188, color: '#10b981', r: 4.5 },
  { vx: 82, vy: -168, color: '#ef4444', r: 4.8 },
  { vx: 140, vy: -130, color: '#8b5cf6', r: 4.2 },
  { vx: -175, vy: -70, color: '#14b8a6', r: 3.8 },
  { vx: 178, vy: -72, color: '#f59e0b', r: 3.8 },
  { vx: -118, vy: -95, color: '#fde68a', r: 3.3 },
  { vx: 120, vy: -98, color: '#93c5fd', r: 3.3 },
  { vx: -58, vy: -118, color: '#fca5a5', r: 3.2 },
  { vx: 60, vy: -120, color: '#a7f3d0', r: 3.2 },
  { vx: -155, vy: -22, color: '#c4b5fd', r: 3.0 },
  { vx: 158, vy: -24, color: '#fdba74', r: 3.0 },
]

const FLIGHT_TTL_MS = 15_000
const BURST_TOTAL_MS = 1720
const PACK_TOTAL_MS = 1580

const flightClamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v)
const flightEaseOut = t => 1 - Math.pow(1 - flightClamp01(t), 3)
const flightEaseInOut = t => {
  const x = flightClamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}
const flightEaseOutBack = t => {
  const x = flightClamp01(t)
  const c1 = 1.70158
  return 1 + (c1 + 1) * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}

function quadPoint(x0, y0, cx, cy, x1, y1, u) {
  const t = flightClamp01(u)
  const inv = 1 - t
  return {
    x: inv * inv * x0 + 2 * inv * t * cx + t * t * x1,
    y: inv * inv * y0 + 2 * inv * t * cy + t * t * y1,
  }
}

/**
 * Compute an attractive arched control point between two screen coordinates.
 */
export function computeFlightArc(x0, y0, x1, y1, idx = 0) {
  const mx = (x0 + x1) * 0.5
  const my = (y0 + y1) * 0.5
  const dx = x1 - x0
  const dy = y1 - y0
  const dist = Math.hypot(dx, dy) || 1
  // Bend gracefully upward / outward so adjacent buttons fan out clearly
  const lift = Math.min(180, Math.max(68, dist * 0.28)) + (idx % 3) * 18
  const side = (idx % 2 === 0 ? -1 : 1) * Math.min(72, dist * 0.12)
  return {
    cx: mx + side,
    cy: Math.max(24, Math.min(y0, y1) - lift * 0.45 + (my - Math.min(y0, y1)) * 0.25),
  }
}

function renderRealIcon(id) {
  switch (id) {
    case 'explorer': return React.createElement(FolderIcon)
    case 'find': return React.createElement(SearchIcon)
    case 'exportMd': return React.createElement(DownloadIcon)
    case 'reload': return React.createElement(ReloadIcon)
    case 'turnEnd': return React.createElement(BellIcon)
    case 'snippets': return React.createElement(SnippetIcon)
    case 'duration': return React.createElement('span', { className: 'dsh-pt-fly-pill-txt' }, '⏱')
    default: return React.createElement(HubBoxIcon)
  }
}

/**
 * Build concrete flight legs from measured DOM rects (exported for tests).
 */
export function buildFlightPlan({ kind, rects, originRect, features, viewportW, viewportH }) {
  const w = Math.max(320, viewportW || 1280)
  const h = Math.max(240, viewportH || 800)
  const enabledIds = ORDERED_FLIGHT_IDS.filter(id => features?.[id] !== false)

  if (kind === 'burst') {
    const targets = enabledIds
      .filter(id => rects[id])
      .map((id, idx) => ({ id, rect: rects[id], idx, ...FLIGHT_META[id] }))
    if (targets.length === 0) return null

    // Place the paper box cleanly near lower-center above the composer so the burst is unmistakable
    const boxX = originRect ? Math.min(w - 140, Math.max(140, originRect.x - 90)) : w * 0.56
    const boxY = originRect ? Math.max(210, Math.min(h - 150, originRect.y - 120)) : h * 0.64
    const mouthY = boxY - 22

    const items = targets.map((t, i) => {
      const arc = computeFlightArc(boxX, mouthY, t.rect.x, t.rect.y, i)
      return {
        id: t.id,
        label: t.label,
        color: t.color,
        x0: boxX,
        y0: mouthY,
        cx: arc.cx,
        cy: arc.cy,
        x1: t.rect.x,
        y1: t.rect.y,
        startMs: 300 + i * 88,
        travelMs: 560,
      }
    })
    return { kind: 'burst', w, h, boxX, boxY, mouthY, dockX: boxX, dockY: boxY, items }
  }

  // kind === 'pack'
  const hubTarget = rects.hub
  if (!hubTarget) return null

  const boxX = Math.min(w - 140, Math.max(140, hubTarget.x - 110))
  const boxY = Math.max(210, Math.min(h - 160, hubTarget.y - 130))
  const mouthY = boxY - 22

  // Prefer real pre-hide captured rects; if returning from full-screen Settings where pre-hide rects
  // were unavailable, synthesize natural top-right header & bottom-right composer origins so the
  // pack-into-box animation still plays smoothly into the real Hub button!
  const items = enabledIds.map((id, i) => {
    const captured = rects[id]
    const isComposer = id === 'turnEnd' || id === 'snippets'
    const fallbackX = isComposer ? Math.max(120, hubTarget.x - (id === 'turnEnd' ? 76 : 34)) : Math.max(120, w - 260 + i * 40)
    const fallbackY = isComposer ? hubTarget.y : 30
    const sx = captured ? captured.x : fallbackX
    const sy = captured ? captured.y : fallbackY
    const arc = computeFlightArc(sx, sy, boxX, mouthY, i)
    return {
      id,
      label: FLIGHT_META[id].label,
      color: FLIGHT_META[id].color,
      x0: sx,
      y0: sy,
      cx: arc.cx,
      cy: arc.cy,
      x1: boxX,
      y1: mouthY,
      startMs: 140 + i * 58,
      travelMs: 500,
    }
  })

  return { kind: 'pack', w, h, boxX, boxY, mouthY, dockX: hubTarget.x, dockY: hubTarget.y, items }
}

export function LayoutFlightOverlay() {
  const flight = useLayoutFlight()
  const features = useFeatures()
  const layoutPrefs = useLayoutPrefs()
  const [activePlan, setActivePlan] = useState(null)

  const rafRef = useRef(null)
  const revealedRef = useRef(new Set())
  const boxRef = useRef(null)
  const flapLRef = useRef(null)
  const flapRRef = useRef(null)
  const shockRef = useRef(null)
  const dockGlowRef = useRef(null)
  const dockArcRef = useRef(null)
  const chipRefs = useRef({})
  const glowRefs = useRef({})
  const lineRefs = useRef({})
  const ringRefs = useRef({})
  const sparkRefs = useRef({})

  const cancelPlayback = useCallback(() => {
    if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafRef.current)
    }
    rafRef.current = null
  }, [])

  // Watch pending flight requests; start immediately if real DOM anchors exist,
  // or wait until the user closes a full-screen Settings screen and returns to chat!
  useEffect(() => {
    const req = flight.request
    if (!req) return undefined
    if (Date.now() - req.createdAt > FLIGHT_TTL_MS) {
      layoutFlightStore.clear()
      return undefined
    }

    let cancelled = false
    let observer = null
    let pollTimer = null

    const tryLaunch = () => {
      if (cancelled) return false
      if (Date.now() - req.createdAt > FLIGHT_TTL_MS) {
        layoutFlightStore.clear()
        return true
      }

      const liveRects = captureFlightRects()
      // Merge pre-hide rects (for 'pack' origins) with current live rects (for targets)
      const mergedRects = req.kind === 'pack'
        ? { ...req.capturedRects, ...(liveRects.hub ? { hub: liveRects.hub } : {}) }
        : liveRects

      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
      const vh = typeof window !== 'undefined' ? window.innerHeight : 800
      const plan = buildFlightPlan({
        kind: req.kind,
        rects: mergedRects,
        originRect: req.originRect,
        features,
        viewportW: vw,
        viewportH: vh,
      })
      if (!plan) return false

      layoutFlightStore.consumeRequest(req.seq)
      revealedRef.current = new Set()

      // Conceal real destination buttons in-place (visibility: hidden, 0 layout shift) until clones touch down
      if (plan.kind === 'burst') {
        layoutFlightStore.setConcealed(plan.items.map(it => it.id))
      } else {
        layoutFlightStore.setConcealed(['hub'])
      }
      setActivePlan(plan)
      return true
    }

    // Wait one animation frame so newly mounted target buttons have laid out
    const launchFrame = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(() => {
          if (tryLaunch()) return
          // Targets not visible yet (e.g. full-screen Settings): observe DOM until chat mounts!
          if (typeof MutationObserver === 'function' && document.body) {
            observer = new MutationObserver(() => {
              if (tryLaunch()) {
                observer?.disconnect()
                if (pollTimer !== null) clearInterval(pollTimer)
              }
            })
            observer.observe(document.body, { childList: true, subtree: true })
          }
          pollTimer = setInterval(() => {
            if (tryLaunch()) {
              observer?.disconnect()
              clearInterval(pollTimer)
              pollTimer = null
            }
          }, 220)
        })
      : null

    return () => {
      cancelled = true
      if (launchFrame !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(launchFrame)
      }
      observer?.disconnect()
      if (pollTimer !== null) clearInterval(pollTimer)
    }
  }, [flight.request, features, layoutPrefs.hubMode])

  // 60fps rAF imperative SVG + HTML icon driver while `activePlan` is running
  useEffect(() => {
    if (!activePlan) return undefined
    if (typeof requestAnimationFrame !== 'function') {
      layoutFlightStore.clear()
      setActivePlan(null)
      return undefined
    }

    const totalMs = activePlan.kind === 'burst' ? BURST_TOTAL_MS : PACK_TOTAL_MS
    let startTs = null
    let cancelled = false

    const paint = elapsed => {
      const { kind, boxX, boxY, mouthY, dockX, dockY, items } = activePlan
      let bx = boxX
      let by = boxY
      let bsx = 1
      let bsy = 1
      let brot = 0
      let bop = 1
      let flap = kind === 'burst' ? 0 : 120
      let swR = 0
      let swOp = 0
      let dockArcDash = 100
      let dockArcOp = 0
      let dockRingR = 0
      let dockRingOp = 0

      if (kind === 'burst') {
        if (elapsed < 260) {
          const u = elapsed / 260
          brot = Math.sin(u * Math.PI * 5) * (4 + 5 * u)
          bsx = 1 + 0.14 * u
          bsy = 1 - 0.15 * u
          flap = 0
        } else {
          const bt = flightClamp01((elapsed - 260) / 210)
          flap = 138 * flightEaseOutBack(bt)
          const bounce = Math.sin(bt * Math.PI)
          bsx = 1 - 0.1 * bounce
          bsy = 1 + 0.14 * bounce
          const swt = flightClamp01((elapsed - 260) / 420)
          swR = 20 + 115 * flightEaseOut(swt)
          swOp = swt > 0 && swt < 1 ? (1 - swt) * 0.8 : 0
          if (elapsed > 1100) {
            const ft = flightClamp01((elapsed - 1100) / 420)
            bop = 1 - flightEaseOut(ft)
            bsx = 1 - 0.22 * ft
            bsy = 1 - 0.22 * ft
          }
        }
      } else {
        // pack
        const openIn = flightEaseOut(elapsed / 180)
        bop = openIn
        bsx = 0.72 + 0.28 * openIn
        bsy = 0.72 + 0.28 * openIn
        flap = 122

        if (elapsed >= 860 && elapsed < 1100) {
          const ct = flightClamp01((elapsed - 860) / 200)
          flap = 122 * (1 - flightEaseInOut(ct))
          const s = Math.sin(flightClamp01((elapsed - 980) / 220) * Math.PI)
          bsx = 1 + 0.16 * s
          bsy = 1 - 0.16 * s
        } else if (elapsed >= 1100) {
          flap = 0
          const gt = flightClamp01((elapsed - 1100) / 340)
          const egt = flightEaseInOut(gt)
          const pt = quadPoint(boxX, boxY, (boxX + dockX) * 0.5 + 36, (boxY + dockY) * 0.5 - 30, dockX, dockY, egt)
          bx = pt.x
          by = pt.y
          bsx = 1 - 0.68 * egt
          bsy = 1 - 0.68 * egt
          bop = gt > 0.82 ? 1 - (gt - 0.82) / 0.18 : 1
          dockArcDash = 100 * (1 - egt)
          dockArcOp = gt < 0.85 ? 0.9 : (1 - (gt - 0.85) / 0.15) * 0.9
          if (gt >= 0.86 && !revealedRef.current.has('hub')) {
            revealedRef.current.add('hub')
            layoutFlightStore.revealSlot('hub')
          }
          const rt = flightClamp01((elapsed - 1340) / 240)
          dockRingR = rt > 0 && rt < 1 ? 14 + 26 * flightEaseOut(rt) : 0
          dockRingOp = rt > 0 && rt < 1 ? (1 - rt) * 0.9 : 0
        }
      }

      if (boxRef.current) {
        boxRef.current.setAttribute(
          'transform',
          `translate(${bx.toFixed(1)} ${by.toFixed(1)}) rotate(${brot.toFixed(2)}) scale(${bsx.toFixed(3)} ${bsy.toFixed(3)})`,
        )
        boxRef.current.setAttribute('opacity', flightClamp01(bop).toFixed(3))
      }
      if (flapLRef.current) flapLRef.current.setAttribute('transform', `rotate(${(-flap).toFixed(2)} -42 -22)`)
      if (flapRRef.current) flapRRef.current.setAttribute('transform', `rotate(${flap.toFixed(2)} 42 -22)`)
      if (shockRef.current) {
        shockRef.current.setAttribute('r', swR.toFixed(1))
        shockRef.current.setAttribute('opacity', swOp.toFixed(3))
      }
      if (dockArcRef.current) {
        dockArcRef.current.setAttribute('stroke-dashoffset', dockArcDash.toFixed(2))
        dockArcRef.current.setAttribute('opacity', dockArcOp.toFixed(3))
      }
      if (dockGlowRef.current) {
        dockGlowRef.current.setAttribute('r', dockRingR.toFixed(1))
        dockGlowRef.current.setAttribute('opacity', dockRingOp.toFixed(3))
      }

      // Per-button flying icons + progressive Bezier trails + real slot FLIP reveal
      for (const it of items) {
        const raw = (elapsed - it.startMs) / it.travelMs
        const u = flightClamp01(raw)
        const eu = kind === 'burst' ? flightEaseOut(u) : flightEaseInOut(u)
        const pt = quadPoint(it.x0, it.y0, it.cx, it.cy, it.x1, it.y1, eu)

        let chipOp = 0
        let chipScale = 1
        let trajOp = 0
        let trajDash = 100
        let ringR = 0
        let ringOp = 0

        if (kind === 'burst') {
          if (raw > 0) {
            chipScale = u < 1 ? (0.4 + 0.72 * eu) : 1
            chipOp = u < 1 ? flightClamp01(u * 4.5) : 0
            trajDash = 100 * (1 - eu)
            const hold = flightClamp01((elapsed - (it.startMs + it.travelMs)) / 420)
            trajOp = u < 1 ? 0.94 : (1 - hold) * 0.94
            if (u >= 0.98 && !revealedRef.current.has(it.id)) {
              revealedRef.current.add(it.id)
              layoutFlightStore.revealSlot(it.id)
            }
            const rt = flightClamp01((elapsed - (it.startMs + it.travelMs)) / 340)
            ringR = rt > 0 && rt < 1 ? 14 + 24 * flightEaseOut(rt) : 0
            ringOp = rt > 0 && rt < 1 ? (1 - rt) * 0.88 : 0
          }
        } else {
          // pack: visible from start, swoops into box mouth, vanishes inside
          chipOp = raw <= 0 ? 1 : (u > 0.84 ? 1 - (u - 0.84) / 0.16 : 1)
          chipScale = raw <= 0 ? 1 : (1 - 0.7 * u)
          if (raw > 0) {
            trajDash = 100 * (1 - eu)
            const hold = flightClamp01((elapsed - (it.startMs + it.travelMs)) / 240)
            trajOp = u < 1 ? 0.9 : (1 - hold) * 0.9
          }
        }

        const chipEl = chipRefs.current[it.id]
        if (chipEl) {
          chipEl.style.transform = `translate3d(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${chipScale.toFixed(3)})`
          chipEl.style.opacity = flightClamp01(chipOp).toFixed(3)
        }
        const glowEl = glowRefs.current[it.id]
        if (glowEl) {
          glowEl.setAttribute('stroke-dashoffset', trajDash.toFixed(2))
          glowEl.setAttribute('opacity', (trajOp * 0.34).toFixed(3))
        }
        const lineEl = lineRefs.current[it.id]
        if (lineEl) {
          lineEl.setAttribute('stroke-dashoffset', trajDash.toFixed(2))
          lineEl.setAttribute('opacity', trajOp.toFixed(3))
        }
        const ringEl = ringRefs.current[it.id]
        if (ringEl) {
          ringEl.setAttribute('r', ringR.toFixed(1))
          ringEl.setAttribute('opacity', ringOp.toFixed(3))
        }
      }

      if (kind === 'burst') {
        for (let i = 0; i < FULL_BURST_SPARKS.length; i += 1) {
          const sp = FULL_BURST_SPARKS[i]
          const el = sparkRefs.current[i]
          if (!el) continue
          const u = flightClamp01((elapsed - 260) / 680)
          if (u <= 0 || u >= 1) {
            el.setAttribute('opacity', '0')
          } else {
            const x = boxX + sp.vx * flightEaseOut(u)
            const y = mouthY + sp.vy * flightEaseOut(u) + 230 * u * u
            el.setAttribute('cx', x.toFixed(1))
            el.setAttribute('cy', y.toFixed(1))
            el.setAttribute('opacity', (u < 0.18 ? u / 0.18 : 1 - (u - 0.18) / 0.82).toFixed(3))
          }
        }
      }
    }

    const tick = ts => {
      if (cancelled) return
      if (startTs === null) startTs = ts
      const elapsed = ts - startTs
      paint(Math.min(elapsed, totalMs))
      if (elapsed < totalMs) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        rafRef.current = null
        layoutFlightStore.clear()
        setActivePlan(null)
      }
    }

    paint(0)
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      cancelled = true
      cancelPlayback()
      layoutFlightStore.clear()
    }
  }, [activePlan, cancelPlayback])

  if (!activePlan) return null

  const { kind, w, h, boxX, boxY, mouthY, dockX, dockY, items } = activePlan

  return React.createElement('div', {
    className: 'dsh-powertoys-flight-layer',
    'data-powertoys-flight-overlay': kind,
    'aria-hidden': 'true',
  },
    React.createElement('svg', {
      className: 'dsh-powertoys-flight-svg',
      viewBox: `0 0 ${w} ${h}`,
      width: w,
      height: h,
    },
      // Dual-layer glowing Bezier trajectory curves spanning the real DSH viewport
      ...items.map(it => {
        const d = `M ${it.x0.toFixed(1)} ${it.y0.toFixed(1)} Q ${it.cx.toFixed(1)} ${it.cy.toFixed(1)} ${it.x1.toFixed(1)} ${it.y1.toFixed(1)}`
        return React.createElement(React.Fragment, { key: `tr-${it.id}` },
          React.createElement('path', {
            ref: el => { glowRefs.current[it.id] = el },
            d,
            pathLength: 100,
            fill: 'none',
            stroke: it.color,
            strokeWidth: 7.5,
            strokeLinecap: 'round',
            strokeDasharray: '100 100',
            strokeDashoffset: 100,
            opacity: 0,
          }),
          React.createElement('path', {
            ref: el => { lineRefs.current[it.id] = el },
            d,
            pathLength: 100,
            fill: 'none',
            stroke: it.color,
            strokeWidth: 2.8,
            strokeLinecap: 'round',
            strokeDasharray: '100 100',
            strokeDashoffset: 100,
            opacity: 0,
          }),
        )
      }),

      // Pack golden arc into real composer Hub dock
      kind === 'pack'
        ? React.createElement('path', {
            ref: dockArcRef,
            d: `M ${boxX.toFixed(1)} ${boxY.toFixed(1)} Q ${((boxX + dockX) * 0.5 + 36).toFixed(1)} ${((boxY + dockY) * 0.5 - 30).toFixed(1)} ${dockX.toFixed(1)} ${dockY.toFixed(1)}`,
            pathLength: 100,
            fill: 'none',
            stroke: '#e09a52',
            strokeWidth: 3.2,
            strokeLinecap: 'round',
            strokeDasharray: '100 100',
            strokeDashoffset: 100,
            opacity: 0,
          })
        : null,

      // Shockwave ring on burst
      React.createElement('circle', {
        ref: shockRef,
        cx: boxX,
        cy: mouthY,
        r: 0,
        fill: 'none',
        stroke: '#f5b971',
        strokeWidth: 3.2,
        opacity: 0,
      }),

      // Touchdown rings at each real button target
      ...items.map(it => React.createElement('circle', {
        key: `rg-${it.id}`,
        ref: el => { ringRefs.current[it.id] = el },
        cx: it.x1,
        cy: it.y1,
        r: 0,
        fill: 'none',
        stroke: it.color,
        strokeWidth: 2.6,
        opacity: 0,
      })),

      // Hub dock touchdown ring
      React.createElement('circle', {
        ref: dockGlowRef,
        cx: dockX,
        cy: dockY,
        r: 0,
        fill: 'none',
        stroke: '#e09a52',
        strokeWidth: 2.8,
        opacity: 0,
      }),

      // Real-screen Kraft Paper Box centered at local (0, 0), positioned via transform
      React.createElement('g', {
        ref: boxRef,
        transform: `translate(${boxX} ${boxY})`,
      },
        React.createElement('ellipse', { cx: 0, cy: 36, rx: 46, ry: 8, fill: 'rgba(0,0,0,.22)' }),
        React.createElement('rect', { x: -42, y: -26, width: 84, height: 18, rx: 4, fill: '#7f562e' }),
        React.createElement('path', {
          ref: flapLRef,
          d: 'M -42 -22 L 0 -22 L -4 -40 L -42 -38 Z',
          className: 'dsh-pt-flap',
        }),
        React.createElement('path', {
          ref: flapRRef,
          d: 'M 42 -22 L 0 -22 L 4 -40 L 42 -38 Z',
          className: 'dsh-pt-flap',
        }),
        React.createElement('rect', { x: -42, y: -22, width: 84, height: 52, rx: 9, className: 'dsh-pt-box-body' }),
        React.createElement('rect', { x: -7, y: -22, width: 14, height: 20, rx: 2.5, className: 'dsh-pt-box-tape' }),
        React.createElement('text', { x: 0, y: 15, textAnchor: 'middle', className: 'dsh-pt-box-label' }, 'HUB'),
      ),

      // Burst confetti sparks
      kind === 'burst'
        ? FULL_BURST_SPARKS.map((sp, idx) => React.createElement('circle', {
            key: `sp-${idx}`,
            ref: el => { sparkRefs.current[idx] = el },
            cx: boxX,
            cy: mouthY,
            r: sp.r,
            fill: sp.color,
            opacity: 0,
          }))
        : null,
    ),

    // Flying real-icon button clones positioned in screen pixels via translate3d
    ...items.map(it => React.createElement('div', {
      key: `fly-${it.id}`,
      ref: el => { chipRefs.current[it.id] = el },
      className: 'dsh-powertoys-fly-chip',
      style: {
        '--pt-color': it.color,
        opacity: 0,
      },
    }, renderRealIcon(it.id))),
  )
}
