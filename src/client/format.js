// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Pure duration formatting helpers.
 */

/* ---------------- formatting ---------------- */

/** Compact duration; always carries a unit. */
export function span(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '0s'
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  const rs = s % 60
  if (m < 60) return rs === 0 ? `${m}m` : `${m}m${String(rs).padStart(2, '0')}s`
  const h = Math.floor(m / 60)
  const rm = m % 60
  return rm === 0 ? `${h}h` : `${h}h${String(rm).padStart(2, '0')}m`
}

/** `h:mm:ss` / `m:ss`, for numbers that must read as clock time. */
export function precise(ms) {
  const safe = Number.isFinite(ms) && ms > 0 ? ms : 0
  const total = Math.round(safe / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}
