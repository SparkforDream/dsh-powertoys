// SPDX-License-Identifier: AGPL-3.0-only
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

/** Bell glyph for the turn-end reminder composer toggle. */
export function BellIcon() {
  return React.createElement('svg', {
    width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.35,
    strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  },
    React.createElement('path', { d: 'M4.2 6.6a3.8 3.8 0 1 1 7.6 0c0 3 1.2 4 1.7 4.6H2.5c.5-.6 1.7-1.6 1.7-4.6Z' }),
    React.createElement('path', { d: 'M6.6 13.2a1.6 1.6 0 0 0 2.8 0' }),
  )
}

/** Power glyph for the turn-end shutdown/sleep/hibernate toggle & quit item. */
export function PowerIcon() {
  return React.createElement('svg', {
    width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.4,
    strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  },
    React.createElement('path', { d: 'M8 2.2v5' }),
    React.createElement('path', { d: 'M4.7 4.3a5.2 5.2 0 1 0 6.6 0' }),
  )
}

/** Coffee-cup glyph for the independent long-task keep-awake composer toggle. */
export function KeepAwakeIcon() {
  return React.createElement('svg', {
    width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.35,
    strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  },
    React.createElement('path', { d: 'M5.2 2.2c0 .9-.7 1.1-.7 1.9' }),
    React.createElement('path', { d: 'M8.4 2.2c0 .9-.7 1.1-.7 1.9' }),
    React.createElement('path', { d: 'M2.6 6h8.2v4a3.6 3.6 0 0 1-3.6 3.6H6.2A3.6 3.6 0 0 1 2.6 10V6Z' }),
    React.createElement('path', { d: 'M10.8 7h1.4a1.6 1.6 0 0 1 0 3.2h-1.4' }),
  )
}

/** Dual-arrow restart glyph for the "重启 DSH" menu item. */
export function RestartIcon() {
  return React.createElement('svg', {
    width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.35,
    strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  },
    React.createElement('path', { d: 'M13.2 7.2A5.3 5.3 0 0 0 3.7 4.5' }),
    React.createElement('path', { d: 'M3.2 2.4v2.6h2.6' }),
    React.createElement('path', { d: 'M2.8 8.8a5.3 5.3 0 0 0 9.5 2.7' }),
    React.createElement('path', { d: 'M12.8 13.6V11h-2.6' }),
  )
}

/** Tray-and-arrow download glyph for the header Markdown exporter button. */
export function DownloadIcon() {
  return React.createElement('svg', {
    width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.4,
    strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  },
    React.createElement('path', { d: 'M8 2.2v7.6' }),
    React.createElement('path', { d: 'M5 7.2 8 10.2l3-3' }),
    React.createElement('path', { d: 'M2.5 11.4v1.4c0 .5.4.9.9.9h9.2c.5 0 .9-.4.9-.9v-1.4' }),
  )
}

/** Compact list glyph for toggling the conversation outline inside FindBar. */
export function OutlineIcon() {
  return React.createElement('svg', {
    width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.4,
    strokeLinecap: 'round', 'aria-hidden': 'true',
  },
    React.createElement('path', { d: 'M2.5 4h11' }),
    React.createElement('path', { d: 'M4.5 8h9' }),
    React.createElement('path', { d: 'M4.5 12h7' }),
  )
}

/** GitHub mark glyph for the local flat-square badge in Settings. */
export function GitHubIcon() {
  return React.createElement('svg', {
    width: 13, height: 13, viewBox: '0 0 16 16', fill: 'currentColor', 'aria-hidden': 'true',
  },
    React.createElement('path', {
      d: 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z',
    }),
  )
}

/** Bilibili mini-TV glyph for the local flat-square badge in Settings. */
export function BilibiliIcon() {
  return React.createElement('svg', {
    width: 13, height: 13, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.35,
    strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  },
    React.createElement('path', { d: 'M4.8 2.2 6.8 4.4' }),
    React.createElement('path', { d: 'M11.2 2.2 9.2 4.4' }),
    React.createElement('rect', { x: 2, y: 4.4, width: 12, height: 9.2, rx: 2.2 }),
    React.createElement('path', { d: 'M5.6 8.2v1.6' }),
    React.createElement('path', { d: 'M10.4 8.2v1.6' }),
  )
}

/** Radar / pulse shield glyph for the Watchdog alert card. */
export function WatchdogIcon() {
  return React.createElement('svg', {
    width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.45,
    strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  },
    React.createElement('path', { d: 'M8 1.6 13.4 3.8v4.1c0 3.3-2.2 5.6-5.4 6.7-3.2-1.1-5.4-3.4-5.4-6.7V3.8L8 1.6Z' }),
    React.createElement('path', { d: 'M5.2 8.4h1.4l1-2.2 1.2 3.8.9-1.6h1.2' }),
  )
}

/** Craft toolbox / paper-box glyph for the unified PowerToys Hub button. */
export function HubBoxIcon() {
  return React.createElement('svg', {
    width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.38,
    strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  },
    React.createElement('path', { d: 'M2.2 5.4 8 2.4l5.8 3-5.8 3-5.8-3Z' }),
    React.createElement('path', { d: 'M2.2 5.4v5.4L8 13.8l5.8-3V5.4' }),
    React.createElement('path', { d: 'M8 8.4v5.4' }),
    React.createElement('path', { d: 'M5.1 3.9 10.9 6.9' }),
  )
}

/** Bookmark / lightning-note glyph for the prompt snippets popover button. */
export function SnippetIcon() {
  return React.createElement('svg', {
    width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.38,
    strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  },
    React.createElement('rect', { x: 2.4, y: 2.2, width: 11.2, height: 11.6, rx: 2.2 }),
    React.createElement('path', { d: 'M5.2 5.6h5.6' }),
    React.createElement('path', { d: 'M5.2 8.2h4.2' }),
    React.createElement('path', { d: 'M5.2 10.8h2.6' }),
    React.createElement('path', { d: 'm10.8 9.4 1.6 1.6-1.6 1.6' }),
  )
}

/** Star glyph for long-session outline bookmarks. */
export function StarIcon({ filled = false } = {}) {
  return React.createElement('svg', {
    width: 13, height: 13, viewBox: '0 0 16 16',
    fill: filled ? 'currentColor' : 'none',
    stroke: 'currentColor', strokeWidth: 1.4,
    strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  },
    React.createElement('path', {
      d: 'm8 1.9 1.85 3.76 4.15.6-3 2.93.71 4.13L8 11.37l-3.71 1.95.71-4.13-3-2.93 4.15-.6L8 1.9Z',
    }),
  )
}
