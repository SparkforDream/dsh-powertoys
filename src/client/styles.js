// SPDX-License-Identifier: AGPL-3.0-only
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
/* Level 2 → level 3: one collapsible group per semantic category. */
.dsh-powertoys-cat-group {
  display: flex; flex-direction: column; gap: 8px;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.18));
  background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,.03));
  padding: 8px;
}
.dsh-powertoys-cat-head {
  display: flex; align-items: center; gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: 0; border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  text-align: left;
}
.dsh-powertoys-cat-head:hover {
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.08));
}
.dsh-powertoys-cat-head b { font-size: 12.5px; font-weight: 600; }
.dsh-powertoys-cat-head small {
  margin-left: auto;
  color: var(--dsw-alias-label-secondary, rgba(233,233,236,.52));
  font-size: 11px;
}
.dsh-powertoys-cat-caret {
  width: 12px; flex: 0 0 12px;
  color: var(--dsw-alias-label-secondary, rgba(233,233,236,.6));
  font-size: 10px; line-height: 1;
}
.dsh-powertoys-cat-body {
  display: flex; flex-direction: column; gap: 8px;
  padding-left: 4px;
}
/* Level 3 → level 4: per-module detail expander. */
.dsh-powertoys-module-expand {
  flex: 0 0 auto;
  width: 22px; height: 22px;
  display: inline-flex; align-items: center; justify-content: center;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.22));
  background: transparent;
  color: var(--dsw-alias-label-secondary, rgba(233,233,236,.7));
  font-size: 10px; line-height: 1;
  cursor: pointer;
  transition: background .12s, border-color .12s, color .12s;
}
.dsh-powertoys-module-expand:hover {
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.1));
  color: inherit;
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
.dsh-powertoys-module-title-row {
  display: flex; align-items: center; flex-wrap: wrap; gap: 6px;
}
.dsh-powertoys-module-meta b { display: block; font-size: 13px; font-weight: 600; }
.dsh-powertoys-match-tag {
  display: inline-flex; align-items: center;
  padding: 1px 7px; border-radius: 999px;
  font-size: 10.5px; font-weight: 600; line-height: 1.5;
  background: rgba(79, 140, 255, .14);
  border: 1px solid rgba(79, 140, 255, .32);
  color: var(--dsw-alias-brand-primary, #5b97ff);
}
.dsh-powertoys-search-empty {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 14px 16px; border-radius: 10px;
  border: 1px dashed var(--dsw-alias-border-secondary, rgba(128,128,128,.3));
  color: var(--dsw-alias-label-secondary, rgba(233,233,236,.68));
  font-size: 12.5px;
}
.dsh-powertoys-subdivider {
  margin: 12px 0 6px; padding-top: 10px;
  border-top: 1px dashed var(--dsw-alias-border-secondary, rgba(128,128,128,.22));
  font-size: 11px; font-weight: 600; letter-spacing: .02em;
  color: var(--dsw-alias-label-secondary, rgba(233,233,236,.68));
}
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
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #4f8cff));
}
.dsh-powertoys-switch input:checked + .dsh-powertoys-switch-track::after {
  transform: translateX(14px);
  background: var(--dsw-alias-label-primary-foreground, #fff);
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
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #4f8cff));
  color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-layer-1, #fff));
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
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #4f8cff));
  color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-layer-1, #fff));
}
.dsh-powertoys-alarm-btn:hover { filter: brightness(1.08); }
.dsh-powertoys-alarm-btn[data-danger="true"] { background: #d9433b; color: #fff; }
.dsh-powertoys-alarm-btn[data-secondary="true"] {
  background: var(--dsw-alias-bg-layer-3, rgba(128,128,128,.22));
  color: inherit;
}
.dsh-powertoys-alarm-btn[disabled] { opacity: .5; cursor: default; }

/* Liquid Glass popovers (composer quick settings & top-right reload menu) */
@keyframes dsh-powertoys-glass-in {
  from { opacity: 0; transform: translateY(6px) scale(.97); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
.dsh-powertoys-menu-wrap,
.dsh-powertoys-composer-group {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.dsh-powertoys-composer-bar {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  line-height: 1;
  vertical-align: middle;
}
/* Unify the alignment of all PowerToys controls mounted in conversation.input.right */
[class*="dsh-powertoys-composer-"] {
  vertical-align: middle;
}
[data-powertoys-composer-item] .dsh-powertoys-composer-btn {
  flex: 0 0 auto;
}
.dsh-powertoys-composer-divider {
  display: inline-block;
  flex: 0 0 auto;
  width: 1px;
  height: 14px;
  margin: 0 2px 0 1px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-border-secondary, rgba(128,128,128,.28)) 82%, transparent);
  opacity: .75;
  pointer-events: none;
}
.dsh-powertoys-composer-btn {
  position: relative;
  display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; padding: 0; border: 1px solid transparent;
  border-radius: 999px; background: transparent; cursor: pointer;
  color: var(--dsw-alias-label-secondary, rgba(160,160,170,.85));
  transition: background .16s, color .16s, border-color .16s, box-shadow .16s;
}
.dsh-powertoys-composer-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.14));
  color: var(--dsw-alias-label-primary, inherit);
}
.dsh-powertoys-composer-btn[data-armed="true"] {
  background: rgba(79, 140, 255, .16);
  border-color: rgba(79, 140, 255, .42);
  color: var(--dsw-alias-brand-primary, #5b97ff);
  box-shadow: 0 0 0 1px rgba(79, 140, 255, .12), inset 0 1px 0 rgba(255,255,255,.28);
}
.dsh-powertoys-composer-btn[data-armed="true"][data-danger="true"] {
  background: rgba(235, 92, 74, .16);
  border-color: rgba(235, 92, 74, .48);
  color: #f06553;
  box-shadow: 0 0 0 1px rgba(235, 92, 74, .12), inset 0 1px 0 rgba(255,255,255,.24);
}
.dsh-powertoys-composer-btn[data-armed="true"][data-tone="awake"] {
  background: rgba(245, 166, 35, .16);
  border-color: rgba(245, 166, 35, .48);
  color: #e5a03b;
  box-shadow: 0 0 0 1px rgba(245, 166, 35, .12), inset 0 1px 0 rgba(255,255,255,.24);
}
.dsh-powertoys-composer-dot {
  position: absolute; top: 3px; right: 3px;
  width: 6px; height: 6px; border-radius: 999px;
  background: currentColor;
  box-shadow: 0 0 6px currentColor;
}
.dsh-powertoys-icon[data-open="true"] {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.18));
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-powertoys-glass-popover {
  position: absolute;
  z-index: 620;
  width: 286px;
  padding: 12px 14px;
  border-radius: 16px;
  color: var(--dsw-alias-label-primary, inherit);
  background: var(--dsw-alias-bg-layer-2, rgba(28, 30, 38, .82));
  background: linear-gradient(
    155deg,
    color-mix(in srgb, var(--dsw-alias-bg-layer-2, #1f222c) 72%, rgba(255, 255, 255, .24)) 0%,
    color-mix(in srgb, var(--dsw-alias-bg-layer-2, #181a22) 82%, transparent) 100%
  );
  border: 1px solid rgba(255, 255, 255, .22);
  border-color: color-mix(in srgb, rgba(255, 255, 255, .36) 55%, var(--dsw-alias-border-secondary, rgba(128,128,128,.35)));
  backdrop-filter: blur(24px) saturate(185%);
  -webkit-backdrop-filter: blur(24px) saturate(185%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, .36),
    inset 0 -1px 0 rgba(255, 255, 255, .08),
    0 20px 48px rgba(0, 0, 0, .28),
    0 4px 14px rgba(0, 0, 0, .14);
  display: flex;
  flex-direction: column;
  gap: 9px;
  animation: dsh-powertoys-glass-in .18s cubic-bezier(.22, 1, .36, 1);
  font-family: inherit;
  text-align: left;
}
.dsh-powertoys-composer-popover {
  bottom: calc(100% + 10px);
  right: 0;
}
.dsh-powertoys-glass-menu {
  top: calc(100% + 8px);
  right: 0;
  width: 248px;
  padding: 10px;
  gap: 4px;
}
.dsh-powertoys-glass-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid color-mix(in srgb, var(--dsw-alias-border-secondary, rgba(128,128,128,.22)) 80%, transparent);
}
.dsh-powertoys-glass-title {
  font-size: 13px;
  font-weight: 700;
  flex: 1 1 auto;
}
.dsh-powertoys-glass-pill {
  font-size: 10.5px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(128, 128, 128, .18);
  color: var(--dsw-alias-label-secondary, inherit);
}
.dsh-powertoys-glass-pill[data-tone="accent"] {
  background: rgba(79, 140, 255, .2);
  color: var(--dsw-alias-brand-primary, #5b97ff);
}
.dsh-powertoys-glass-pill[data-tone="danger"] {
  background: rgba(235, 92, 74, .2);
  color: #f06553;
}
.dsh-powertoys-glass-pill[data-tone="awake"] {
  background: rgba(245, 166, 35, .2);
  color: #e5a03b;
}
.dsh-powertoys-glass-hint {
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--dsw-alias-label-secondary, rgba(233, 233, 236, .62));
}
.dsh-powertoys-glass-close {
  border: 0; background: transparent; color: inherit; cursor: pointer;
  width: 22px; height: 22px; border-radius: 999px; font-size: 15px; line-height: 1;
  display: inline-flex; align-items: center; justify-content: center; opacity: .68;
}
.dsh-powertoys-glass-close:hover {
  opacity: 1;
  background: rgba(128, 128, 128, .18);
}
.dsh-powertoys-glass-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12.5px;
}
.dsh-powertoys-glass-label {
  color: var(--dsw-alias-label-secondary, inherit);
  font-weight: 500;
  white-space: nowrap;
}
.dsh-powertoys-glass-ctrl {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.dsh-powertoys-glass-ctrl input[type="number"],
.dsh-powertoys-glass-ctrl select {
  font: inherit;
  font-size: 12px;
  color: inherit;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-3, rgba(128,128,128,.18)) 70%, transparent);
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.3));
  border-radius: 8px;
  padding: 4px 7px;
  outline: none;
}
.dsh-powertoys-glass-ctrl input[type="number"] {
  width: 72px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.dsh-powertoys-glass-ctrl select {
  max-width: 156px;
}
.dsh-powertoys-glass-ctrl input:disabled,
.dsh-powertoys-glass-ctrl select:disabled {
  opacity: .45;
  cursor: not-allowed;
}
.dsh-powertoys-glass-mini-btn {
  padding: 4px 8px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.3));
  background: rgba(128, 128, 128, .12);
  color: inherit;
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
}
.dsh-powertoys-glass-mini-btn:hover { background: rgba(128, 128, 128, .22); }
.dsh-powertoys-glass-presets {
  display: flex;
  gap: 6px;
  justify-content: flex-end;
}
.dsh-powertoys-glass-chip {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
  background: rgba(128, 128, 128, .1);
  color: inherit;
  font: inherit;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.dsh-powertoys-glass-chip[data-active="true"] {
  background: rgba(235, 92, 74, .2);
  border-color: rgba(235, 92, 74, .5);
  color: #f06553;
  font-weight: 600;
}
.dsh-powertoys-glass-hint {
  font-size: 11px;
  line-height: 1.4;
  padding: 5px 8px;
  border-radius: 8px;
  background: rgba(235, 165, 52, .12);
  color: var(--dsw-alias-label-secondary, inherit);
}
.dsh-powertoys-glass-foot {
  font-size: 11px;
  line-height: 1.45;
  color: var(--dsw-alias-label-secondary, rgba(160,160,170,.75));
  padding-top: 4px;
  border-top: 1px solid color-mix(in srgb, var(--dsw-alias-border-secondary, rgba(128,128,128,.18)) 75%, transparent);
}

/* Header Reload dropdown items */
.dsh-powertoys-menu-item {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 9px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background .14s, border-color .14s;
}
.dsh-powertoys-menu-item:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.16)) 85%, rgba(255,255,255,.08));
}
.dsh-powertoys-menu-item:disabled {
  opacity: .44;
  cursor: not-allowed;
}
.dsh-powertoys-menu-item[data-confirm="true"] {
  background: rgba(235, 155, 52, .16);
  border-color: rgba(235, 155, 52, .48);
}
.dsh-powertoys-menu-item[data-danger="true"][data-confirm="true"] {
  background: rgba(229, 83, 75, .18);
  border-color: rgba(229, 83, 75, .52);
  color: #ff6b63;
}
.dsh-powertoys-menu-ico {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 2px;
  opacity: .88;
}
.dsh-powertoys-menu-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dsh-powertoys-menu-copy b {
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.3;
}
.dsh-powertoys-menu-copy small {
  font-size: 11px;
  line-height: 1.35;
  color: var(--dsw-alias-label-secondary, rgba(160,160,170,.75));
}
.dsh-powertoys-menu-status {
  margin-top: 4px;
  padding: 6px 8px;
  border-radius: 8px;
  font-size: 11.5px;
  line-height: 1.4;
  background: rgba(128, 128, 128, .12);
}
.dsh-powertoys-menu-status[data-tone="warn"] {
  background: rgba(229, 83, 75, .16);
  color: #ff7b72;
}
.dsh-powertoys-menu-status[data-tone="ok"] {
  background: rgba(46, 160, 67, .16);
  color: #3fb950;
}

/* Header Markdown export Liquid Glass popover */
.dsh-powertoys-export-menu {
  width: 264px;
  padding: 12px 14px;
  gap: 9px;
}
.dsh-powertoys-export-opt {
  cursor: pointer;
}
.dsh-powertoys-export-actions {
  display: flex;
  gap: 8px;
  padding-top: 4px;
}
.dsh-powertoys-export-actions .dsh-powertoys-alarm-btn {
  flex: 1 1 0;
  padding: 6px 10px;
  text-align: center;
}

/* Find bar outline drawer & flash reveal */
.dsh-powertoys-find-wrap {
  pointer-events: none;
  position: fixed;
  top: 56px;
  right: 26px;
  z-index: 72;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}
.dsh-powertoys-find-wrap .dsh-powertoys-bar {
  position: static;
  top: auto;
  right: auto;
}
.dsh-powertoys-outline-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 7px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.3));
  background: transparent;
  color: var(--dsw-alias-label-secondary, #8a8a8f);
  font: 11px/1.2 var(--dsh-font-ui, system-ui, sans-serif);
  cursor: pointer;
  white-space: nowrap;
}
.dsh-powertoys-outline-btn:hover {
  color: var(--dsw-alias-label-primary, #e9e9ec);
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.12));
}
.dsh-powertoys-outline-btn[data-active="true"] {
  background: rgba(79, 140, 255, .18);
  border-color: rgba(79, 140, 255, .48);
  color: var(--dsw-alias-brand-primary, #5b97ff);
}
.dsh-powertoys-outline-drawer {
  pointer-events: auto;
  position: static;
  width: 348px;
  max-height: 54vh;
  padding: 10px 12px;
  gap: 8px;
}
.dsh-powertoys-outline-filters {
  display: flex;
  align-items: center;
  gap: 6px;
}
.dsh-powertoys-outline-filter {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
  background: rgba(128, 128, 128, .08);
  color: inherit;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.dsh-powertoys-outline-filter[data-active="true"] {
  background: rgba(79, 140, 255, .2);
  border-color: rgba(79, 140, 255, .5);
  color: var(--dsw-alias-brand-primary, #5b97ff);
  font-weight: 600;
}
.dsh-powertoys-outline-filter[data-kind="error"][data-active="true"] {
  background: rgba(235, 92, 74, .2);
  border-color: rgba(235, 92, 74, .52);
  color: #f06553;
}
.dsh-powertoys-outline-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 40vh;
  overflow-y: auto;
  padding-right: 2px;
}
.dsh-powertoys-outline-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  transition: background .12s, border-color .12s;
}
.dsh-powertoys-outline-item:hover {
  background: color-mix(in srgb, var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.16)) 85%, rgba(255,255,255,.08));
}
.dsh-powertoys-outline-tag {
  flex: 0 0 auto;
  font-size: 10.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(79, 140, 255, .18);
  color: var(--dsw-alias-brand-primary, #5b97ff);
}
.dsh-powertoys-outline-item[data-kind="error"] .dsh-powertoys-outline-tag {
  background: rgba(235, 92, 74, .2);
  color: #f06553;
}
.dsh-powertoys-outline-text {
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 1.35;
}
.dsh-powertoys-outline-empty {
  padding: 14px 8px;
  text-align: center;
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, rgba(160,160,170,.75));
}
@keyframes dsh-powertoys-outline-flash {
  0%   { box-shadow: 0 0 0 2px rgba(79, 140, 255, .75), 0 0 18px rgba(79, 140, 255, .32); border-radius: 10px; }
  100% { box-shadow: 0 0 0 0 rgba(79, 140, 255, 0); }
}
@keyframes dsh-powertoys-outline-flash-err {
  0%   { box-shadow: 0 0 0 2px rgba(235, 92, 74, .82), 0 0 18px rgba(235, 92, 74, .34); border-radius: 10px; }
  100% { box-shadow: 0 0 0 0 rgba(235, 92, 74, 0); }
}
.dsh-powertoys-outline-flash {
  animation: dsh-powertoys-outline-flash 1.2s ease-out;
}
.dsh-powertoys-outline-flash[data-flash-kind="error"] {
  animation: dsh-powertoys-outline-flash-err 1.2s ease-out;
}

/* Settings footer author links (offline Shields-style flat-square badges) */
.dsh-powertoys-about {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.16));
}
.dsh-powertoys-about-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.dsh-powertoys-gh-badge {
  display: inline-flex;
  align-items: stretch;
  border-radius: 3px;
  overflow: hidden;
  text-decoration: none;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: .01em;
  box-shadow: 0 1px 2px rgba(0,0,0,.18);
  transition: filter .14s, transform .14s;
}
.dsh-powertoys-gh-badge:hover {
  filter: brightness(1.08);
  transform: translateY(-0.5px);
}
.dsh-powertoys-gh-badge-k {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 8px;
  background: #24292f;
  color: #ffffff;
}
.dsh-powertoys-gh-badge-v {
  display: inline-flex;
  align-items: center;
  padding: 5px 9px;
  color: #ffffff;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
}
.dsh-powertoys-gh-badge[data-brand="github"] .dsh-powertoys-gh-badge-v {
  background: #0078d4;
}
.dsh-powertoys-gh-badge[data-brand="bilibili"] .dsh-powertoys-gh-badge-v {
  background: #fb7299;
  font-family: inherit;
  font-size: 11.5px;
}
.dsh-powertoys-about-note {
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, rgba(233,233,236,.58));
}

/* Watchdog floating Liquid Glass alert stack */
.dsh-powertoys-wd-stack {
  position: fixed;
  top: 56px;
  right: 18px;
  z-index: 9998;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(368px, calc(100vw - 28px));
  pointer-events: none;
}
.dsh-powertoys-wd-card {
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: 14px;
  background: color-mix(in srgb, var(--dsw-alias-bg-overlay, rgba(24, 26, 34, .88)) 88%, transparent);
  backdrop-filter: blur(22px) saturate(165%);
  -webkit-backdrop-filter: blur(22px) saturate(165%);
  color: var(--dsw-alias-label-primary, #f2f4f8);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-primary, rgba(255,255,255,.16)) 85%, transparent);
  box-shadow: 0 12px 32px rgba(0,0,0,.32), inset 0 1px 0 rgba(255,255,255,.12);
}
.dsh-powertoys-wd-card[data-severity="critical"] {
  border-color: rgba(240, 101, 83, .62);
  box-shadow: 0 12px 34px rgba(235, 92, 74, .22), inset 0 1px 0 rgba(255, 160, 148, .22);
}
.dsh-powertoys-wd-card[data-severity="warning"] {
  border-color: rgba(242, 181, 68, .55);
  box-shadow: 0 12px 32px rgba(242, 181, 68, .15), inset 0 1px 0 rgba(255, 224, 150, .18);
}
.dsh-powertoys-wd-head {
  display: flex;
  align-items: flex-start;
  gap: 9px;
}
.dsh-powertoys-wd-ico {
  flex: 0 0 auto;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(240, 101, 83, .18);
  color: #f06553;
}
.dsh-powertoys-wd-card[data-severity="warning"] .dsh-powertoys-wd-ico {
  background: rgba(242, 181, 68, .2);
  color: #e6a229;
}
.dsh-powertoys-wd-title-wrap {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dsh-powertoys-wd-title {
  font-size: 13px;
  font-weight: 700;
  line-height: 1.3;
}
.dsh-powertoys-wd-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, rgba(210,214,224,.72));
}
.dsh-powertoys-wd-session {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-powertoys-wd-tag {
  flex: 0 0 auto;
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 999px;
  background: rgba(128, 128, 128, .22);
}
.dsh-powertoys-wd-badge {
  flex: 0 0 auto;
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
}
.dsh-powertoys-wd-badge[data-severity="critical"] {
  background: rgba(240, 101, 83, .22);
  color: #ff7c6b;
}
.dsh-powertoys-wd-badge[data-severity="warning"] {
  background: rgba(242, 181, 68, .22);
  color: #eab042;
}
.dsh-powertoys-wd-summary {
  font-size: 12px;
  line-height: 1.45;
  color: var(--dsw-alias-label-primary, inherit);
}
.dsh-powertoys-wd-metrics {
  font-size: 11px;
  line-height: 1.35;
  padding: 4px 8px;
  border-radius: 7px;
  background: rgba(128, 128, 128, .10);
  color: var(--dsw-alias-label-secondary, rgba(210,214,224,.78));
  font-variant-numeric: tabular-nums;
}
.dsh-powertoys-wd-status-bar {
  margin-top: 6px;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.22));
  background: rgba(128, 128, 128, .08);
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, inherit);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dsh-powertoys-wd-history summary {
  cursor: pointer;
  color: var(--dsw-alias-label-primary, inherit);
  font-weight: 600;
}
.dsh-powertoys-wd-history-list {
  margin: 6px 0 0 16px;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11px;
  line-height: 1.4;
}
.dsh-powertoys-wd-excerpt {
  margin: 0;
  padding: 6px 9px;
  border-radius: 8px;
  font-size: 11.5px;
  line-height: 1.45;
  background: rgba(128, 128, 128, .12);
  border-left: 2.5px solid rgba(240, 101, 83, .65);
  color: var(--dsw-alias-label-secondary, inherit);
  word-break: break-word;
}
.dsh-powertoys-wd-card[data-severity="warning"] .dsh-powertoys-wd-excerpt {
  border-left-color: rgba(242, 181, 68, .65);
}
.dsh-powertoys-wd-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 2px;
}
.dsh-powertoys-wd-btn {
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  padding: 5px 11px;
  border-radius: 8px;
  cursor: pointer;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
  background: rgba(128, 128, 128, .14);
  color: var(--dsw-alias-label-primary, inherit);
  transition: filter .14s, background .14s;
}
.dsh-powertoys-wd-btn:hover {
  filter: brightness(1.08);
}
.dsh-powertoys-wd-btn[data-primary="true"] {
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #4f8cff));
  color: var(--dsw-alias-label-primary-foreground, #ffffff);
  border-color: transparent;
}

/* ---------------- v0.8.0: Outline Bookmarks ---------------- */
.dsh-powertoys-outline-row {
  display: flex;
  align-items: center;
  gap: 4px;
}
.dsh-powertoys-outline-row .dsh-powertoys-outline-item {
  flex: 1 1 auto;
  min-width: 0;
}
.dsh-powertoys-outline-star {
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--dsw-alias-label-secondary, rgba(160,164,174,.65));
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: color .14s, background .14s, transform .14s;
}
.dsh-powertoys-outline-star:hover {
  background: rgba(128, 128, 128, .16);
  color: #f0b429;
}
.dsh-powertoys-outline-star[data-starred="true"] {
  color: #f0b429;
}

/* ---------------- v0.8.0: Snippets Composer Popover & Admin ---------------- */
.dsh-powertoys-snippets-popover {
  width: min(340px, calc(100vw - 24px));
  right: 0;
  bottom: calc(100% + 10px);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dsh-powertoys-glass-mini-btn {
  margin-left: auto;
  font-size: 11px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
  background: rgba(128, 128, 128, .12);
  color: var(--dsw-alias-label-primary, inherit);
  cursor: pointer;
}
.dsh-powertoys-glass-action {
  font-size: 11.5px;
  font-weight: 600;
  padding: 5px 11px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
  background: rgba(128, 128, 128, .12);
  color: var(--dsw-alias-label-primary, inherit);
  cursor: pointer;
}
.dsh-powertoys-glass-action.is-primary {
  border-color: transparent;
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #4f8cff));
  color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-layer-1, #fff));
}
.dsh-powertoys-glass-action.is-primary:hover {
  filter: brightness(1.08);
}
.dsh-powertoys-glass-status {
  font-size: 11px;
  line-height: 1.4;
  color: var(--dsw-alias-label-secondary, inherit);
}
.dsh-powertoys-token-pill {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  font-size: 11px;
  line-height: 1.3;
  padding: 2px 7px;
  border-radius: 999px;
  white-space: nowrap;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .12);
  pointer-events: auto;
}
.dsh-powertoys-snippet-search,
.dsh-powertoys-snippet-form input,
.dsh-powertoys-snippet-form textarea,
.dsh-powertoys-snippet-admin-add input,
.dsh-powertoys-snippet-admin-body {
  width: 100%;
  box-sizing: border-box;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
  background: color-mix(in srgb, var(--dsw-alias-bg-secondary, rgba(128,128,128,.1)) 75%, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  padding: 6px 9px;
  font-size: 12px;
  font-family: inherit;
}
.dsh-powertoys-snippet-form {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.dsh-powertoys-snippet-form-row,
.dsh-powertoys-snippet-admin-add {
  display: flex;
  gap: 6px;
}
.dsh-powertoys-snippet-form-row .is-group,
.dsh-powertoys-snippet-admin-add .is-group {
  width: 82px;
  flex: 0 0 82px;
}
.dsh-powertoys-snippet-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  max-height: 220px;
  overflow-y: auto;
}
.dsh-powertoys-snippet-row {
  display: flex;
  align-items: stretch;
  gap: 5px;
  border-radius: 9px;
  transition: opacity .12s;
}
.dsh-powertoys-snippet-row[data-dragging="true"],
.dsh-powertoys-snippet-group-tab[data-dragging="true"] {
  opacity: .5;
}
.dsh-powertoys-snippet-sort {
  display: inline-flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  flex: 0 0 auto;
}
.dsh-powertoys-snippet-groups {
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}
.dsh-powertoys-snippet-group-tab {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  border-radius: 999px;
  padding: 2px;
  background: rgba(128, 128, 128, .06);
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.2));
  transition: background .12s, border-color .12s;
}
.dsh-powertoys-snippet-group-tab[data-dragging="true"] {
  border-color: rgba(79, 140, 255, .42);
  background: rgba(79, 140, 255, .12);
}
.dsh-powertoys-mini-move {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--dsw-alias-label-secondary, inherit);
  font-size: 11px;
  line-height: 1;
  cursor: pointer;
  transition: background .12s, color .12s;
}
.dsh-powertoys-mini-move:hover:not(:disabled) {
  background: rgba(128, 128, 128, .18);
  color: var(--dsw-alias-label-primary, inherit);
}
.dsh-powertoys-mini-move:disabled {
  opacity: .28;
  cursor: default;
}
.dsh-powertoys-snippet-fill {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.dsh-powertoys-snippet-fill-title {
  font-size: 12px;
  font-weight: 600;
}
.dsh-powertoys-snippet-fill-row {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, inherit);
}
.dsh-powertoys-snippet-fill-row input {
  width: 100%;
  box-sizing: border-box;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
  background: color-mix(in srgb, var(--dsw-alias-bg-secondary, rgba(128,128,128,.1)) 75%, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  padding: 5px 8px;
  font-size: 12px;
  font-family: inherit;
}
.dsh-powertoys-snippet-form-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
}
.dsh-powertoys-snippet-pick {
  width: 100%;
  box-sizing: border-box;
  flex: 1 0 auto;
  min-width: 0;
  overflow: hidden;
  text-align: left;
  padding: 7px 9px;
  border-radius: 9px;
  border: 1px solid transparent;
  background: rgba(128, 128, 128, .08);
  color: var(--dsw-alias-label-primary, inherit);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 3px;
  transition: background .12s, border-color .12s;
}
.dsh-powertoys-snippet-pick:hover {
  background: rgba(128, 128, 128, .17);
  border-color: var(--dsw-alias-border-secondary, rgba(128,128,128,.26));
}
.dsh-powertoys-snippet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  font-size: 12px;
}
.dsh-powertoys-snippet-head b {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-powertoys-snippet-group {
  flex: 0 0 auto;
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(128, 128, 128, .18);
  color: var(--dsw-alias-label-secondary, inherit);
}
.dsh-powertoys-snippet-pick small {
  display: block;
  min-width: 0;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, rgba(160,164,174,.78));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-powertoys-snippet-admin-hint {
  font-size: 11px;
  line-height: 1.45;
  color: var(--dsw-alias-label-secondary, rgba(160,164,174,.82));
}
.dsh-powertoys-snippet-admin-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 4px;
  max-height: 360px;
  overflow-y: auto;
  padding-right: 2px;
}
.dsh-powertoys-snippet-admin-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  border-radius: 9px;
  background: rgba(128, 128, 128, .07);
}
.dsh-powertoys-snippet-admin-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dsh-powertoys-snippet-admin-meta b {
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-powertoys-snippet-admin-meta small {
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, rgba(160,164,174,.75));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-powertoys-snippet-admin-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
}
.dsh-powertoys-snippet-admin-group-chip {
  border-color: transparent;
  background: transparent;
}

/* ---------------- v0.8.0: Unified Hub Button & Liquid Glass Palette ---------------- */
.dsh-powertoys-hub-btn {
  position: relative;
}
.dsh-powertoys-hub-dot {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #22c55e;
  box-shadow: 0 0 6px rgba(34, 197, 94, .75);
}
.dsh-powertoys-hub-dot[data-kind="armed"] {
  background: #f59e0b;
  box-shadow: 0 0 7px rgba(245, 158, 11, .8);
}
.dsh-powertoys-hub-backdrop {
  position: fixed;
  inset: 0;
  z-index: 10020;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: min(12vh, 96px) 16px 24px;
  background: rgba(12, 14, 20, .38);
  backdrop-filter: blur(4px);
}
.dsh-powertoys-hub-dialog {
  width: min(560px, calc(100vw - 32px));
  max-height: min(74vh, 560px);
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  overflow: hidden;
  background: color-mix(in srgb, var(--dsw-alias-bg-overlay, rgba(24, 26, 34, .92)) 92%, transparent);
  backdrop-filter: blur(26px) saturate(175%);
  -webkit-backdrop-filter: blur(26px) saturate(175%);
  color: var(--dsw-alias-label-primary, #f2f4f8);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-primary, rgba(255,255,255,.18)) 90%, transparent);
  box-shadow: 0 24px 64px rgba(0, 0, 0, .38), inset 0 1px 0 rgba(255, 255, 255, .14);
}
.dsh-powertoys-hub-search-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.22));
}
.dsh-powertoys-hub-lead-ico {
  color: var(--dsw-alias-brand-primary, #c86d44);
  display: inline-flex;
}
.dsh-powertoys-hub-input {
  flex: 1 1 auto;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 14px;
  font-family: inherit;
}
.dsh-powertoys-hub-list {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.dsh-powertoys-hub-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--dsw-alias-label-primary, inherit);
  text-align: left;
  cursor: pointer;
  transition: background .1s, border-color .1s;
}
.dsh-powertoys-hub-item[data-active="true"],
.dsh-powertoys-hub-item:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #4f8cff) 16%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary, #4f8cff) 34%, transparent);
}
.dsh-powertoys-hub-item[data-danger="true"] {
  background: rgba(235, 82, 66, .18);
  border-color: rgba(235, 82, 66, .48);
}
.dsh-powertoys-hub-item:disabled {
  opacity: .42;
  cursor: not-allowed;
}
.dsh-powertoys-hub-item-ico {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  flex: 0 0 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(128, 128, 128, .14);
}
.dsh-powertoys-hub-item-copy {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dsh-powertoys-hub-item-copy b {
  font-size: 13px;
  font-weight: 650;
}
.dsh-powertoys-hub-item-copy small {
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, rgba(168,172,182,.76));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-powertoys-hub-item-group,
.dsh-powertoys-hub-item-badge {
  flex: 0 0 auto;
  font-size: 10.5px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(128, 128, 128, .15);
  color: var(--dsw-alias-label-secondary, inherit);
}
.dsh-powertoys-hub-item-badge {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #4f8cff) 20%, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font-weight: 600;
}
.dsh-powertoys-hub-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 14px;
  border-top: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.2));
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, rgba(168,172,182,.75));
}
.dsh-powertoys-hub-status[data-tone="ok"] { color: #22c55e; }
.dsh-powertoys-hub-status[data-tone="warn"] { color: #f59e0b; }
.dsh-powertoys-hub-kbd {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10.5px;
  padding: 2px 6px;
  border-radius: 6px;
  background: rgba(128, 128, 128, .16);
}

/* ---------------- v0.8.0: Settings Paper-Box Pack & Burst Stage ---------------- */
.dsh-powertoys-layout-card {
  margin-bottom: 14px;
  padding: 14px 16px;
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.24));
  background: color-mix(in srgb, var(--dsw-alias-bg-secondary, rgba(128,128,128,.08)) 65%, transparent);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dsh-powertoys-layout-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}
.dsh-powertoys-layout-controls {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.dsh-powertoys-segmented {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  background: rgba(128, 128, 128, .14);
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.2));
}
.dsh-powertoys-segmented button {
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary, inherit);
  font-size: 12px;
  font-weight: 600;
  padding: 5px 11px;
  border-radius: 7px;
  cursor: pointer;
  transition: background .16s, color .16s, box-shadow .16s;
}
.dsh-powertoys-segmented button[data-active="true"] {
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #4f8cff));
  color: var(--dsw-alias-label-primary-foreground, #ffffff);
  box-shadow: 0 2px 8px rgba(0, 0, 0, .18);
}

/* Kraft paper box styling (used by full-screen LayoutFlightOverlay) */
.dsh-pt-box-body {
  fill: #d8a66e;
  stroke: #8c5c2d;
  stroke-width: 1.6;
}
.dsh-pt-box-tape { fill: #f1d4a7; opacity: .9; }
.dsh-pt-box-label {
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: .08em;
  fill: #69411b;
}
.dsh-pt-flap {
  fill: #e4ba88;
  stroke: #8c5c2d;
  stroke-width: 1.5;
  stroke-linejoin: round;
}
.dsh-powertoys-layout-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, rgba(168,172,182,.75));
}

/* ---------------- v0.8.0: Full-Screen Real-Coordinate FLIP Flight Overlay ---------------- */
.dsh-powertoys-flight-layer {
  position: fixed;
  inset: 0;
  z-index: 10060;
  pointer-events: none;
  overflow: hidden;
}
.dsh-powertoys-flight-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.dsh-powertoys-fly-chip {
  position: fixed;
  left: 0;
  top: 0;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  background: var(--pt-color, #4f8cff);
  border: 1.5px solid rgba(255, 255, 255, .65);
  box-shadow: 0 8px 22px rgba(0, 0, 0, .28), 0 0 14px color-mix(in srgb, var(--pt-color, #4f8cff) 55%, transparent);
  will-change: transform, opacity;
}
.dsh-pt-fly-pill-txt {
  font-size: 14px;
  line-height: 1;
}

/* ---------------- v0.8.0: Settings Plugin Self-Updater Card ---------------- */
.dsh-powertoys-updater {
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.24));
  background: color-mix(in srgb, var(--dsw-alias-bg-secondary, rgba(128,128,128,.08)) 65%, transparent);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dsh-powertoys-updater-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}
.dsh-powertoys-updater-meta {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.dsh-powertoys-updater-title-row {
  display: flex;
  align-items: center;
  gap: 7px;
}
.dsh-powertoys-updater-title-row b {
  font-size: 13px;
  font-weight: 700;
}
.dsh-powertoys-updater-ver,
.dsh-powertoys-updater-tag {
  font-size: 10.5px;
  font-weight: 600;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(128, 128, 128, .18);
  color: var(--dsw-alias-label-secondary, inherit);
}
.dsh-powertoys-updater-meta small {
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, rgba(168,172,182,.78));
}
.dsh-powertoys-updater-actions {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
}
.dsh-powertoys-updater-btn {
  font-size: 12px;
  font-weight: 600;
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
  background: rgba(128, 128, 128, .12);
  color: var(--dsw-alias-label-primary, inherit);
  cursor: pointer;
  transition: filter .14s, background .14s;
}
.dsh-powertoys-updater-btn:hover:not(:disabled) {
  filter: brightness(1.08);
}
.dsh-powertoys-updater-btn:disabled {
  opacity: .48;
  cursor: not-allowed;
}
.dsh-powertoys-updater-btn.is-primary {
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #4f8cff));
  color: var(--dsw-alias-label-primary-foreground, #ffffff);
  border-color: transparent;
}
.dsh-powertoys-updater-status {
  font-size: 11.5px;
  padding: 6px 10px;
  border-radius: 8px;
  background: rgba(128, 128, 128, .10);
  color: var(--dsw-alias-label-secondary, inherit);
}
.dsh-powertoys-updater-status[data-tone="ok"] {
  background: rgba(34, 197, 94, .12);
  color: #22c55e;
}
.dsh-powertoys-updater-status[data-tone="warn"] {
  background: rgba(245, 158, 11, .13);
  color: #f59e0b;
}

/* ---------------- v0.9.0: Export format/range, Reminders & Config Presets ---------------- */
.dsh-powertoys-export-seg {
  display: flex;
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  background: rgba(128, 128, 128, .12);
}
.dsh-powertoys-export-seg-btn {
  flex: 1;
  border: none;
  border-radius: 7px;
  padding: 5px 8px;
  font-size: 11.5px;
  font-weight: 600;
  background: transparent;
  color: var(--dsw-alias-label-secondary, inherit);
  cursor: pointer;
  transition: background .14s, color .14s;
}
.dsh-powertoys-export-seg-btn[data-active="true"] {
  background: var(--dsw-alias-fill-primary, #4d6bfe);
  color: var(--dsw-alias-label-primary-foreground, #ffffff);
}
.dsh-powertoys-export-range {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dsh-powertoys-export-range-inputs {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, inherit);
}
.dsh-powertoys-export-range-inputs input {
  width: 56px;
  padding: 3px 6px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
  background: rgba(128, 128, 128, .08);
  color: inherit;
  font-size: 12px;
  text-align: center;
}
.dsh-powertoys-badge-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}
.dsh-powertoys-badge-preview {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  background: rgba(128, 128, 128, .16);
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.25));
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.dsh-powertoys-badge-preview-dot {
  border-radius: 50%;
  box-shadow: 0 0 0 1.5px rgba(255, 255, 255, .9);
  transition: width .14s, height .14s, background-color .14s;
}
.dsh-powertoys-swatch {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid transparent;
  padding: 0;
  cursor: pointer;
  transition: transform .12s, border-color .12s;
}
.dsh-powertoys-swatch:hover { transform: scale(1.12); }
.dsh-powertoys-swatch[data-active="true"] {
  border-color: var(--dsw-alias-label-primary, #ffffff);
  box-shadow: 0 0 0 1.5px rgba(128, 128, 128, .45);
}
.dsh-powertoys-color-input {
  width: 26px;
  height: 24px;
  padding: 0;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
  border-radius: 6px;
  background: transparent;
  cursor: pointer;
}
.dsh-powertoys-inline-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dsh-powertoys-config-card {
  margin-top: 14px;
  padding: 14px 16px;
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.2));
  background: var(--dsw-alias-bg-secondary, rgba(128,128,128,.05));
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dsh-powertoys-preset-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.dsh-powertoys-preset-btn {
  text-align: left;
  padding: 9px 11px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.22));
  background: rgba(128, 128, 128, .06);
  color: inherit;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 3px;
  transition: background .14s, border-color .14s;
}
.dsh-powertoys-preset-btn:hover {
  background: rgba(128, 128, 128, .14);
  border-color: var(--dsw-alias-fill-primary, #4d6bfe);
}
.dsh-powertoys-preset-btn b { font-size: 12.5px; }
.dsh-powertoys-preset-btn small {
  font-size: 11px;
  line-height: 1.45;
  color: var(--dsw-alias-label-secondary, rgba(160,164,174,.82));
}
.dsh-powertoys-cross-row {
  width: 100%;
  text-align: left;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid transparent;
  background: rgba(128, 128, 128, .07);
  color: inherit;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: background .12s, border-color .12s;
}
.dsh-powertoys-cross-row:hover {
  background: rgba(128, 128, 128, .16);
  border-color: var(--dsw-alias-border-secondary, rgba(128,128,128,.28));
}
.dsh-powertoys-cross-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.dsh-powertoys-cross-title {
  font-size: 12.5px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}
.dsh-powertoys-cross-badge {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(128, 128, 128, .18);
  color: var(--dsw-alias-label-secondary, inherit);
  flex: none;
}
.dsh-powertoys-cross-badge.is-archived {
  background: rgba(245, 158, 11, .16);
  color: #f59e0b;
}
.dsh-powertoys-cross-snippet {
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--dsw-alias-label-secondary, rgba(160,164,174,.84));
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.dsh-powertoys-cross-mark {
  background: rgba(250, 204, 21, .35);
  color: inherit;
  border-radius: 3px;
  padding: 0 2px;
  font-weight: 600;
}
.dsh-powertoys-cross-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dsh-powertoys-cross-row-wrap {
  display: flex;
  align-items: stretch;
  gap: 6px;
}
.dsh-powertoys-cross-row-wrap .dsh-powertoys-cross-row {
  flex: 1;
  min-width: 0;
}
.dsh-powertoys-cross-expand {
  flex: none;
  align-self: center;
  padding: 5px 8px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.24));
  background: rgba(128, 128, 128, .10);
  color: var(--dsw-alias-label-secondary, inherit);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background .12s, color .12s, border-color .12s;
}
.dsh-powertoys-cross-expand:hover,
.dsh-powertoys-cross-expand[data-expanded="true"] {
  background: rgba(99, 102, 241, .18);
  border-color: rgba(129, 140, 248, .48);
  color: var(--dsw-alias-label-primary, inherit);
}
.dsh-powertoys-cross-sublist {
  margin-left: 12px;
  padding-left: 10px;
  border-left: 2px solid rgba(129, 140, 248, .35);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dsh-powertoys-cross-subrow {
  width: 100%;
  text-align: left;
  padding: 6px 9px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: rgba(128, 128, 128, .05);
  color: inherit;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 2px;
  transition: background .12s, border-color .12s;
}
.dsh-powertoys-cross-subrow:hover {
  background: rgba(99, 102, 241, .14);
  border-color: rgba(129, 140, 248, .32);
}
.dsh-powertoys-cross-submeta {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary, rgba(160,164,174,.9));
}
.dsh-powertoys-cross-subsnip {
  font-size: 11.5px;
  line-height: 1.42;
  color: var(--dsw-alias-label-primary, inherit);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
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
