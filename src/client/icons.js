/**
 * Header utility SVG icon components.
 */
import { React } from './react.js'

/* ---------------- icons ---------------- */

export function FolderIcon() {
  return React.createElement('svg', {
    width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.3, 'aria-hidden': 'true',
  },
    React.createElement('path', { d: 'M1.8 4.2c0-.6.5-1 1-1h3l1.3 1.6h6.1c.6 0 1 .5 1 1v6.4c0 .6-.4 1-1 1H2.8c-.5 0-1-.4-1-1V4.2Z' }),
  )
}

export function SearchIcon() {
  return React.createElement('svg', {
    width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.4, 'aria-hidden': 'true',
  },
    React.createElement('circle', { cx: 6.9, cy: 6.9, r: 4.6 }),
    React.createElement('path', { d: 'M10.4 10.4 14.2 14.2' }),
  )
}

/** A circular arrow, the conventional "reload" glyph. */
export function ReloadIcon() {
  return React.createElement('svg', {
    width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.4,
    strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  },
    // Three-quarter arc closing at the top, then the corner arrowhead that
    // sits on the open end — the shape everyone reads as "reload".
    React.createElement('path', { d: 'M14 8a6 6 0 1 1-6-6c1.68 0 3.29.67 4.49 1.83L14 5.33' }),
    React.createElement('path', { d: 'M14 2v3.33h-3.33' }),
  )
}
