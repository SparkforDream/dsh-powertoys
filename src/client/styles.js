/**
 * Injected stylesheet for all PowerToys UI surfaces.
 */
import { STYLE_ID } from './constants.js'

/* ---------------- styles ---------------- */

export const CSS = `
.dsh-powertoys-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
  border-radius: 999px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #8a8a8f);
  font: 11px/1 var(--dsh-font-ui, system-ui, sans-serif);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  white-space: nowrap;
  transition: color .12s, border-color .12s, background .12s;
}
.dsh-powertoys-badge:hover {
  color: var(--dsw-alias-label-primary, #e9e9ec);
  border-color: var(--dsw-alias-border-primary, rgba(128,128,128,.5));
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.08));
}
.dsh-powertoys-badge[data-live="true"] { color: var(--dsw-alias-brand-primary, #4f8cff); }
.dsh-powertoys-badge[data-live="true"] .dsh-powertoys-dot { animation: dsh-powertoys-pulse 1.4s ease-in-out infinite; }
@keyframes dsh-powertoys-pulse { 0%,100% { opacity: .35 } 50% { opacity: 1 } }
.dsh-powertoys-dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; opacity: .45; }
.dsh-powertoys-icon {
  display: inline-flex; align-items: center; justify-content: center;
  width: 26px; height: 24px; padding: 0;
  border: 1px solid transparent; border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #8a8a8f);
  cursor: pointer;
  transition: color .12s, border-color .12s, background .12s;
}
.dsh-powertoys-icon:hover {
  color: var(--dsw-alias-label-primary, #e9e9ec);
  border-color: var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.08));
}
.dsh-powertoys-icon[data-busy="true"] { opacity: .5; cursor: default; }
.dsh-powertoys-icon[data-state="error"] { color: #ff7d6b; }
.dsh-powertoys-panel {
  pointer-events: auto;
  position: fixed;
  z-index: 70;
  min-width: 320px;
  max-width: 440px;
  max-height: 70vh;
  overflow: auto;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
  background: var(--dsw-alias-bg-layer-1, #1c1c1f);
  color: var(--dsw-alias-label-primary, #e9e9ec);
  box-shadow: 0 12px 32px rgba(0,0,0,.34);
  font: 12px/1.5 var(--dsh-font-ui, system-ui, sans-serif);
  backdrop-filter: blur(10px);
}
.dsh-powertoys-title {
  display: flex; align-items: baseline; justify-content: space-between;
  gap: 10px; margin-bottom: 10px;
  font-size: 12px; font-weight: 600; letter-spacing: .02em;
}
.dsh-powertoys-title small { font-weight: 400; opacity: .55; font-variant-numeric: tabular-nums; }
.dsh-powertoys-hero {
  margin-bottom: 12px; padding: 10px 12px; border-radius: 9px;
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.09));
}
.dsh-powertoys-hero b {
  display: block; font-size: 24px; line-height: 1.15;
  font-variant-numeric: tabular-nums; letter-spacing: -.01em;
}
.dsh-powertoys-hero span { display: block; margin-top: 3px; font-size: 11px; opacity: .6; }
.dsh-powertoys-rows { display: grid; grid-template-columns: 1fr auto; gap: 3px 14px; }
.dsh-powertoys-rows dt { opacity: .68; }
.dsh-powertoys-rows dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
.dsh-powertoys-rows dd[data-zero="true"] { opacity: .4; }
.dsh-powertoys-sec {
  margin: 12px 0 5px; padding-top: 9px; font-size: 10px; font-weight: 600;
  letter-spacing: .06em; text-transform: uppercase; opacity: .5;
  border-top: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.22));
}
.dsh-powertoys-tools { display: grid; grid-template-columns: 1fr auto auto; gap: 2px 10px; }
.dsh-powertoys-tools .n { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-powertoys-tools .c { opacity: .5; text-align: right; font-variant-numeric: tabular-nums; }
.dsh-powertoys-tools .t { text-align: right; font-variant-numeric: tabular-nums; }
.dsh-powertoys-note { margin-top: 10px; font-size: 10.5px; line-height: 1.45; opacity: .45; }
.dsh-powertoys-wait {
  margin-top: 10px; padding: 7px 10px; border-radius: 8px; font-size: 11px;
  background: rgba(255, 171, 46, .12); color: #ffab2e;
}
.dsh-powertoys-bar {
  pointer-events: auto;
  position: fixed;
  top: 56px;
  right: 26px;
  z-index: 72;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.35));
  background: var(--dsw-alias-bg-layer-1, rgba(28,28,31,.96));
  color: var(--dsw-alias-label-primary, #e9e9ec);
  box-shadow: 0 10px 28px rgba(0,0,0,.32);
  font: 13px/1.35 var(--dsh-font-ui, system-ui, sans-serif);
  backdrop-filter: blur(8px);
}
.dsh-powertoys-bar input {
  width: 220px; padding: 4px 6px;
  border: none; outline: none; border-radius: 6px;
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.14));
  color: inherit; font: inherit;
}
.dsh-powertoys-bar input::placeholder { color: var(--dsw-alias-label-secondary, rgba(233,233,236,.45)); }
.dsh-powertoys-count {
  min-width: 56px; text-align: right;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-secondary, rgba(233,233,236,.7));
}
.dsh-powertoys-count[data-empty="true"] { color: #ff9f7a; }
.dsh-powertoys-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 24px; height: 24px; padding: 0;
  border: none; border-radius: 6px; background: transparent;
  color: inherit; cursor: pointer; font: inherit;
}
.dsh-powertoys-btn:hover { background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.2)); }
.dsh-powertoys-btn[disabled] { opacity: .35; cursor: default; }
.dsh-powertoys-scope {
  padding: 2px 6px; border-radius: 5px; border: none; cursor: pointer;
  background: transparent; color: inherit; opacity: .55; font: inherit; font-size: 11px;
}
.dsh-powertoys-scope:hover { opacity: .9; background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.14)); }
::highlight(dsh-powertoys-find) { background-color: rgba(250, 204, 21, .34); color: inherit; }
::highlight(dsh-powertoys-find-current) { background-color: #ffab2e; color: #101014; }

/* ---------------- settings page ---------------- */
.dsh-powertoys-settings {
  display: flex; flex-direction: column; gap: 10px;
  max-width: 680px;
  color: var(--dsw-alias-label-primary, #e9e9ec);
  font: 13px/1.45 var(--dsh-font-ui, system-ui, sans-serif);
}
.dsh-powertoys-settings-head {
  display: flex; align-items: baseline; justify-content: space-between;
  gap: 12px;
}
.dsh-powertoys-settings-title { font-size: 16px; font-weight: 600; margin-bottom: 2px; }
.dsh-powertoys-settings-badge {
  font-size: 11px; padding: 2px 8px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.25));
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.08));
  color: var(--dsw-alias-label-secondary, rgba(233,233,236,.72));
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.dsh-powertoys-settings-lead {
  color: var(--dsw-alias-label-secondary, rgba(233,233,236,.62));
  font-size: 12px; margin-bottom: 4px;
}
.dsh-powertoys-modules {
  display: flex; flex-direction: column; gap: 8px;
}
.dsh-powertoys-module {
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.22));
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.06));
  padding: 12px 14px;
  transition: border-color .15s, background .15s, opacity .15s;
}
.dsh-powertoys-module[data-enabled="false"] {
  background: transparent;
}
.dsh-powertoys-module-head {
  display: flex; align-items: flex-start; justify-content: space-between;
  gap: 14px;
}
.dsh-powertoys-module-meta { flex: 1 1 auto; min-width: 0; }
.dsh-powertoys-module-meta b { display: block; font-size: 13px; font-weight: 600; }
.dsh-powertoys-module-meta small {
  display: block; margin-top: 3px;
  color: var(--dsw-alias-label-secondary, rgba(233,233,236,.58));
  font-size: 11.5px; line-height: 1.45;
}
.dsh-powertoys-module-body {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.16));
}
.dsh-powertoys-module-body[data-disabled="true"] > .dsh-powertoys-field:not([data-safety="true"]) {
  opacity: .52;
}
.dsh-powertoys-switch {
  position: relative;
  flex: 0 0 auto;
  display: inline-flex; align-items: center; gap: 8px;
  cursor: pointer; user-select: none;
  padding-top: 1px;
}
.dsh-powertoys-switch input {
  position: absolute; opacity: 0; width: 1px; height: 1px; pointer-events: none;
}
.dsh-powertoys-switch-track {
  position: relative; display: inline-block;
  width: 34px; height: 20px; border-radius: 999px;
  background: var(--dsw-alias-border-secondary, rgba(128,128,128,.35));
  transition: background .15s;
}
.dsh-powertoys-switch-track::after {
  content: ''; position: absolute; top: 2px; left: 2px;
  width: 16px; height: 16px; border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0,0,0,.25);
  transition: transform .15s;
}
.dsh-powertoys-switch input:checked + .dsh-powertoys-switch-track {
  background: var(--dsw-alias-brand-primary, #4f8cff);
}
.dsh-powertoys-switch input:checked + .dsh-powertoys-switch-track::after {
  transform: translateX(14px);
}
.dsh-powertoys-switch input:focus-visible + .dsh-powertoys-switch-track {
  outline: 2px solid var(--dsw-alias-brand-primary, #4f8cff);
  outline-offset: 2px;
}
.dsh-powertoys-switch-state {
  min-width: 38px; font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, rgba(233,233,236,.68));
}
.dsh-powertoys-field {
  display: flex; align-items: flex-start; gap: 14px;
  padding: 9px 0;
  border-top: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.14));
}
.dsh-powertoys-field:first-of-type { border-top: none; }
.dsh-powertoys-field-label { flex: 0 0 154px; padding-top: 3px; }
.dsh-powertoys-field-label b { display: block; font-weight: 500; }
.dsh-powertoys-field-label small {
  display: block; margin-top: 3px;
  color: var(--dsw-alias-label-secondary, rgba(233,233,236,.5));
  font-size: 11px; line-height: 1.4;
}
.dsh-powertoys-field-body { flex: 1 1 auto; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.dsh-powertoys-settings select,
.dsh-powertoys-settings input[type="number"] {
  padding: 4px 7px; border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.3));
  background: var(--dsw-alias-bg-layer-1, rgba(28,28,31,.9));
  color: inherit; font: inherit;
}
.dsh-powertoys-settings input[type="number"] { width: 74px; font-variant-numeric: tabular-nums; }
.dsh-powertoys-settings input[type="range"] { width: 150px; accent-color: var(--dsw-alias-brand-primary, #4f8cff); }
.dsh-powertoys-settings button {
  padding: 4px 10px; border-radius: 6px; cursor: pointer; font: inherit;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.3));
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.12));
  color: inherit;
}
.dsh-powertoys-settings button:hover { background: var(--dsw-alias-bg-layer-3, rgba(128,128,128,.2)); }
.dsh-powertoys-settings button[disabled] { opacity: .45; cursor: default; }
.dsh-powertoys-settings button[data-primary="true"] {
  border-color: transparent;
  background: var(--dsw-alias-brand-primary, #4f8cff);
  color: #fff;
}
.dsh-powertoys-settings button[data-primary="true"]:hover { filter: brightness(1.08); }
.dsh-powertoys-num { min-width: 42px; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-secondary, rgba(233,233,236,.7)); }
.dsh-powertoys-file { font-size: 12px; color: var(--dsw-alias-label-secondary, rgba(233,233,236,.62)); word-break: break-all; }
.dsh-powertoys-warn { color: #ff9f7a; font-size: 12px; }
.dsh-powertoys-check { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
.dsh-powertoys-check input { accent-color: var(--dsw-alias-brand-primary, #4f8cff); }
.dsh-powertoys-settings-footer {
  display: flex; align-items: center; justify-content: space-between;
  gap: 12px; margin-top: 4px; padding-top: 10px;
  border-top: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.18));
}
.dsh-powertoys-settings-footer small {
  color: var(--dsw-alias-label-secondary, rgba(233,233,236,.52));
  font-size: 11.5px;
}
.dsh-powertoys-toast-stack {
  position: fixed; right: 20px; bottom: 20px; z-index: 600;
  display: flex; flex-direction: column; align-items: flex-end; gap: 10px;
  pointer-events: none;
  font-family: inherit;
}
.dsh-powertoys-armed-pill {
  pointer-events: auto;
  display: inline-flex; align-items: center; gap: 8px;
  padding: 6px 10px 6px 12px; border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2, rgba(28,28,32,.94));
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.35));
  color: var(--dsw-alias-label-primary, #ececef);
  box-shadow: 0 8px 24px rgba(0,0,0,.22);
  backdrop-filter: blur(10px);
  font-size: 12px; line-height: 1.3;
}
.dsh-powertoys-armed-pill[data-danger="true"] {
  border-color: rgba(239, 108, 68, .65);
}
.dsh-powertoys-armed-dot {
  width: 7px; height: 7px; border-radius: 50%; flex: 0 0 auto;
  background: var(--dsw-alias-brand-primary, #4f8cff);
}
.dsh-powertoys-armed-pill[data-danger="true"] .dsh-powertoys-armed-dot {
  background: #ef6c44;
}
.dsh-powertoys-pill-close {
  border: 0; background: transparent; color: inherit; cursor: pointer;
  padding: 2px 5px; border-radius: 999px; font-size: 13px; line-height: 1; opacity: .72;
}
.dsh-powertoys-pill-close:hover { opacity: 1; background: rgba(128,128,128,.2); }
.dsh-powertoys-alarm-card {
  pointer-events: auto;
  width: 340px; max-width: calc(100vw - 32px);
  padding: 14px 16px; border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2, rgba(26,26,30,.97));
  border: 1.5px solid var(--dsw-alias-brand-primary, #4f8cff);
  color: var(--dsw-alias-label-primary, #f0f0f3);
  box-shadow: 0 14px 40px rgba(0,0,0,.32);
  backdrop-filter: blur(12px);
  display: flex; flex-direction: column; gap: 10px;
}
.dsh-powertoys-alarm-card[data-kind="shutdown"] {
  border-color: #e5534b;
}
.dsh-powertoys-alarm-card[data-kind="dryrun"] {
  border-color: var(--dsw-alias-border-secondary, rgba(128,128,128,.45));
}
.dsh-powertoys-alarm-head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
}
.dsh-powertoys-alarm-title {
  font-size: 14px; font-weight: 700; line-height: 1.3;
}
.dsh-powertoys-alarm-badge {
  font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px;
  background: rgba(79, 140, 255, .16); color: var(--dsw-alias-brand-primary, #6ea3ff);
  font-variant-numeric: tabular-nums;
}
.dsh-powertoys-alarm-card[data-kind="shutdown"] .dsh-powertoys-alarm-badge {
  background: rgba(229, 83, 75, .18); color: #ff7b72;
}
.dsh-powertoys-alarm-desc {
  font-size: 12.5px; line-height: 1.5;
  color: var(--dsw-alias-label-secondary, rgba(233,233,236,.78));
  word-break: break-word;
}
.dsh-powertoys-alarm-actions {
  display: flex; align-items: center; justify-content: flex-end; gap: 8px;
}
.dsh-powertoys-alarm-btn {
  padding: 6px 14px; border-radius: 8px; border: 0; cursor: pointer;
  font: inherit; font-size: 12.5px; font-weight: 600;
  background: var(--dsw-alias-brand-primary, #4f8cff); color: #fff;
}
.dsh-powertoys-alarm-btn:hover { filter: brightness(1.08); }
.dsh-powertoys-alarm-btn[data-danger="true"] { background: #d9433b; }
.dsh-powertoys-alarm-btn[data-secondary="true"] {
  background: var(--dsw-alias-bg-layer-3, rgba(128,128,128,.22));
  color: inherit;
}
.dsh-powertoys-alarm-btn[disabled] { opacity: .5; cursor: default; }
`

export function ensureStyle() {
  if (typeof document === 'undefined' || document.head === null) return
  const existing = document.getElementById(STYLE_ID)
  // Client plugins hot-reload without a page reload, so a <style> from a
  // previous module instance must be kept in sync, not trusted blindly.
  if (existing !== null) {
    if (existing.textContent !== CSS) existing.textContent = CSS
    return
  }
  const el = document.createElement('style')
  el.id = STYLE_ID
  el.textContent = CSS
  document.head.appendChild(el)
}
