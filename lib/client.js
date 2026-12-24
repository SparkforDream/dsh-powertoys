// SPDX-License-Identifier: AGPL-3.0-only
/**
 * dsh-powertoys — browser half (AUTO-GENERATED, DO NOT EDIT DIRECTLY).
 *
 * Edit the modular sources under `src/client/` and run `npm run build`
 * (`node scripts/build-client.mjs`) to regenerate this bundle.
 *
 * Eight PowerToys-style modular utilities, one package, each toggleable live
 * from Settings → DSH PowerToys without a page reload:
 *   1. 会话耗时徽章 (`duration`, header utilities)
 *   2. 工作区目录按钮 (`explorer`, header utilities)
 *   3. 会话内查找与大纲导航 (`find`, header utilities + shell.overlay + shortcut + Ctrl/Cmd+Shift+F)
 *   4. 一键导出纯净 Markdown (`exportMd`, header utilities)
 *   5. 刷新与进程控制菜单 (`reload`, header utilities)
 *   6. 需要确认时重复提醒 (`alert`, shell.overlay)
 *   7. 本轮结束提醒与电源动作 (`turnEnd`, composer + shell.overlay)
 *   8. 思考看门狗 (`watchdog`, read-only side-channel overlay)
 *
 * Nothing here imports anything: the shipped client bundle runs each plugin
 * inside `window.__ModuleLoader__.load`, where only `require` for a fixed set
 * of host modules is available.
 */
window.__ModuleLoader__.load({
  id: 'dsh-powertoys',
  factory: (require) => {
    const React = require('react')
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    // ==== src/client/constants.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Shared constants, slot IDs, storage keys, and declarative module registry.
     */

    const BADGE_ID = 'powertoys:duration'
    const EXPLORER_ID = 'powertoys:explorer'
    const FIND_ID = 'powertoys:find'
    const FIND_BAR_ID = 'powertoys:find-bar'
    const EXPORT_MD_ID = 'powertoys:export-md'
    const RELOAD_ID = 'powertoys:reload'
    const ALERT_ID = 'powertoys:alert'
    const TURNEND_ID = 'powertoys:turnend'
    const COMPOSER_TURNEND_ID = 'powertoys:composer-turnend'
    const COMPOSER_SNIPPETS_ID = 'powertoys:composer-snippets'
    const COMPOSER_HUB_ID = 'powertoys:composer-hub'
    const HEADER_BRIDGE_ID = 'powertoys:header-bridge'
    const WATCHDOG_ID = 'powertoys:watchdog'
    const HUB_OVERLAY_ID = 'powertoys:hub'
    const FLIGHT_OVERLAY_ID = 'powertoys:flight'
    const REMINDERS_ID = 'powertoys:reminders'
    const REMOTE_NOTIFY_ID = 'powertoys:remote-notify'
    const STYLE_ID = 'dsh-powertoys-style'
    const PANEL_ID = 'dsh-powertoys-panel'
    const FIND_OPEN_EVENT = 'dsh-powertoys:find-open'
    const FIND_DISMISS_EVENT = 'dsh-powertoys:find-dismiss'
    const HUB_OPEN_EVENT = 'dsh-powertoys:hub-open'
    const HIGHLIGHT_ALL = 'dsh-powertoys-find'
    const HIGHLIGHT_CURRENT = 'dsh-powertoys-find-current'

    const FEATURES_KEY = 'dsh-powertoys:features'
    const NOTIFY_KEY = 'dsh-powertoys:notify'
    const EXPORT_PREFS_KEY = 'dsh-powertoys:export'
    const FIND_PREFS_KEY = 'dsh-powertoys:find'
    const WATCHDOG_PREFS_KEY = 'dsh-powertoys:watchdog'
    const LAYOUT_PREFS_KEY = 'dsh-powertoys:layout'
    const SNIPPETS_KEY = 'dsh-powertoys:snippets'
    const SNIPPET_GROUP_ORDER_KEY = 'dsh-powertoys:snippet-group-order'
    const BOOKMARKS_KEY = 'dsh-powertoys:bookmarks'
    const REMINDERS_PREFS_KEY = 'dsh-powertoys:reminders'
    const REMOTE_NOTIFY_PREFS_KEY = 'dsh-powertoys:remote-notify'
    const HUB_FRECENCY_KEY = 'dsh-powertoys:hub-frecency'
    const DRAFT_VAULT_PREFIX = 'dsh-powertoys:draft:'
    const CONFIG_SCHEMA_VERSION = 2
    const AUDIO_DB = 'dsh-powertoys-audio'
    const AUDIO_STORE = 'clips'
    const CUSTOM_CLIP = 'custom'

    // Legacy storage keys from the pre-rename `dsh-workbench` package, used
    // solely for one-time zero-loss migration on first load.
    const LEGACY_FEATURES_KEY = 'dsh-workbench:features'
    const LEGACY_NOTIFY_KEY = 'dsh-workbench:notify'
    const LEGACY_AUDIO_DB = 'dsh-workbench-audio'

    /**
     * Declarative registry of PowerToys modules.
     * Each entry drives the Settings sidebar list, default enablement, and
     * persistence sanitisation.
     */
    const MODULES = [
      {
        id: 'duration',
        slotId: BADGE_ID,
        title: '会话耗时徽章',
        description: '在会话顶部显示 AI 实际工作时长（扣除等待你审批和回答的时间），点击可展开工具明细。',
        keywords: ['耗时', '时长', '统计', '7日效率', '汇总', '工具明细'],
        defaultEnabled: true,
      },
      {
        id: 'explorer',
        slotId: EXPLORER_ID,
        title: '工作区目录按钮',
        description: '在会话顶部添加文件夹按钮，一键在系统文件管理器中打开当前工作区目录。',
        keywords: ['工作区', '目录', '文件夹', '资源管理器', '打开目录'],
        defaultEnabled: true,
      },
      {
        id: 'find',
        slotId: FIND_ID,
        title: '会话内查找',
        description: '在当前会话中搜索、高亮并跳转匹配项，支持大纲导航（跳提问 / 跳报错 / 书签）、原生工作区搜索跳转联动高亮与 Ctrl/Cmd+Shift+F。',
        keywords: ['查找', '搜索', '高亮', '大纲', '书签', '跳提问', '跳报错', 'ctrl+shift+f'],
        defaultEnabled: true,
      },
      {
        id: 'exportMd',
        slotId: EXPORT_MD_ID,
        title: '一键导出会话（MD / HTML / JSON）',
        description: '在会话顶部添加下载图标，支持导出纯净 Markdown、独立可打印网页 HTML 或结构化 JSON，并可按对话轮次范围切片导出。',
        keywords: ['导出', 'markdown', 'md', 'html', 'json', 'csv', '表格导出', '富文本复制', '切片'],
        defaultEnabled: true,
      },
      {
        id: 'reload',
        slotId: RELOAD_ID,
        title: '刷新与控制菜单',
        description: '在会话顶部添加快捷控制菜单，支持刷新页面、重启 DSH（桌面端）与关闭 DSH。',
        keywords: ['刷新', '重启', '关闭', '退出', '控制菜单'],
        defaultEnabled: true,
      },
      {
        id: 'alert',
        slotId: ALERT_ID,
        title: '需要确认时重复提醒',
        description: '审批弹窗或提问弹窗出现后，按设定间隔循环播放提示音直到处理完成，避免错过确认。',
        keywords: ['审批提醒', '确认提醒', '提问提醒', '提示音', '音效', '自定义音频', '重复响铃'],
        defaultEnabled: true,
      },
      {
        id: 'turnEnd',
        slotId: TURNEND_ID,
        title: '本轮结束提醒、电源与防休眠',
        description: '输入框独立快捷开关：分别控制本轮结束响铃、完成后延迟关机/睡眠/休眠，以及长任务运行中自动防休眠保活（彼此独立，互不干扰）。',
        keywords: ['本轮结束', '关机', '睡眠', '休眠', '电源', '防休眠', '防睡眠', '保活', '保持亮屏', '响铃'],
        defaultEnabled: true,
      },
      {
        id: 'watchdog',
        slotId: WATCHDOG_ID,
        title: '思考看门狗（雷霆大思考报警）',
        description: '只读旁路监听思考流、回复正文与工具调用：实时揪出复读死循环、正文刷屏、工具交替乒乓、跨工具连续报错与整轮累计空转，弹卡展示命中原句并支持本轮静音与响铃（绝不擅自强停）。',
        keywords: ['看门狗', '雷霆大思考', '死循环', '复读', '刷屏', '空转', '报警'],
        defaultEnabled: true,
      },
      {
        id: 'snippets',
        slotId: COMPOSER_SNIPPETS_ID,
        title: '快捷提示词库',
        description: '在对话框右侧一键插入常用指令模板，支持分组检索、自定义增删、会话草稿箱与输入 Token 估算，纯本地存储。',
        keywords: ['提示词', '模板', '片段', '草稿箱', '草稿', 'token', '字数估算'],
        defaultEnabled: true,
      },
      {
        id: 'commandPalette',
        slotId: HUB_OVERLAY_ID,
        title: '命令总控面板',
        description: '快捷键（Ctrl/Cmd+Alt+Shift+P）随时模糊检索并执行全部 PowerToys 功能；开启顶部「总控收纳」时作为全界面唯一纸盒入口。',
        keywords: ['命令总控', '总控', '总控收纳', '命令面板', '纸盒', '快捷键', 'frecency'],
        defaultEnabled: true,
      },
      {
        id: 'reminders',
        slotId: REMINDERS_ID,
        title: '后台提醒与任务栏圆点',
        description: '后台会话完成或等待确认时，支持在 Windows 任务栏图标 / 网页标签页叠加可自定义颜色与大小的提醒圆点，并可选弹原生系统通知。',
        keywords: ['后台提醒', '任务栏', '红点', '圆点', '徽标', '系统通知', '气泡通知'],
        defaultEnabled: true,
      },
      {
        id: 'remoteNotify',
        slotId: REMOTE_NOTIFY_ID,
        title: '手机远程推送（多通道）',
        description: '离开电脑也不漏看：通过本地 Host 路由支持 Bark、飞书、钉钉、企业微信、Telegram、ntfy 与通用 Webhook，带防打扰冷却、最短耗时门槛与备份默认凭据脱敏。',
        keywords: ['手机推送', '远程推送', '推送', 'bark', '飞书', '钉钉', '企业微信', 'telegram', 'ntfy', 'webhook'],
        defaultEnabled: false,
      },
    ]

    /**
     * Structured module search matcher for Settings 2.0.
     *
     * Deliberately matches ONLY against the module's title, curated feature/sub-option
     * `keywords`, and (for >=2-char ASCII tokens) exact/prefix module `id` — NEVER
     * free-text prose in `description`, so incidental words in explanations (e.g.
     * "导出默认凭据脱敏" inside remoteNotify) do not produce surprising false hits.
     *
     * Returns `{ matched, via, matchedKeyword }` where `via` is `'all' | 'title' |
     * 'keyword' | 'id' | null` so the UI can explain non-title matches transparently.
     */
    function matchSettingsModule(mod, rawQuery) {
      const tokens = String(rawQuery ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean)
      if (tokens.length === 0) return { matched: true, via: 'all', matchedKeyword: '' }
      const titleLower = String(mod?.title ?? '').toLowerCase()
      const idLower = String(mod?.id ?? '').toLowerCase()
      const keywords = Array.isArray(mod?.keywords) ? mod.keywords : []

      let allInTitle = true
      let firstKeywordHit = ''
      let usedIdHit = false

      for (const token of tokens) {
        if (titleLower.includes(token)) continue
        allInTitle = false
        const kwHit = keywords.find(kw => {
          const k = String(kw).toLowerCase()
          return k.includes(token) || (token.length >= 2 && k.length >= 2 && token.includes(k))
        })
        if (kwHit) {
          if (!firstKeywordHit) firstKeywordHit = kwHit
          continue
        }
        const isAsciiToken = /^[a-z0-9_-]{2,}$/i.test(token)
        if (isAsciiToken && idLower.includes(token)) {
          usedIdHit = true
          continue
        }
        return { matched: false, via: null, matchedKeyword: '' }
      }

      if (allInTitle) return { matched: true, via: 'title', matchedKeyword: '' }
      if (firstKeywordHit) return { matched: true, via: 'keyword', matchedKeyword: firstKeywordHit }
      if (usedIdHit) return { matched: true, via: 'id', matchedKeyword: mod.id }
      return { matched: true, via: 'title', matchedKeyword: '' }
    }

    const DEFAULT_FEATURES = Object.fromEntries(
      MODULES.map(mod => [mod.id, mod.defaultEnabled !== false]),
    )

    function sanitizeFeatures(raw) {
      const out = { ...DEFAULT_FEATURES }
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
      for (const mod of MODULES) {
        if (typeof raw[mod.id] === 'boolean') out[mod.id] = raw[mod.id]
      }
      return out
    }

    function readStorageJson(key) {
      try {
        const raw = window.localStorage.getItem(key)
        return raw === null ? null : JSON.parse(raw)
      } catch (error) {
        return null
      }
    }

    function writeStorageJson(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value))
      } catch (error) {
        // Quota or a locked-down profile: the value still lives in memory.
      }
    }

    /**
     * Resolve a plugin host route (`powertoys/lifecycle`, `open-in-app/open`, etc.)
     * safely against the DSH app root so SPA sub-routes (`/sessions/xxx`,
     * `/settings/powertoys`) never turn relative fetches into 404s, while still
     * preserving reverse-proxy `<base href>` prefixes and minimal test stubs.
     */
    function hostRouteUrl(routePath) {
      const clean = String(routePath ?? '').replace(/^\/+/, '')
      if (typeof document === 'undefined' || typeof document.baseURI !== 'string' || document.baseURI === '') {
        return clean
      }
      try {
        const baseTag = typeof document.querySelector === 'function' ? document.querySelector('base[href]') : null
        if (baseTag && typeof baseTag.href === 'string' && baseTag.href !== '') {
          const dir = new URL(baseTag.href)
          dir.search = ''
          dir.hash = ''
          if (!dir.pathname.endsWith('/')) dir.pathname += '/'
          return new URL(clean, dir).href
        }
        const pageUrl = new URL(document.baseURI)
        if (pageUrl.protocol === 'dsh-app:') {
          return `${pageUrl.protocol}//${pageUrl.host}/${clean}`
        }
        if (pageUrl.protocol === 'http:' || pageUrl.protocol === 'https:') {
          return `/${clean}`
        }
      } catch {
        // Fall back to relative path in non-standard test environments
      }
      return clean
    }

    // ==== src/client/format.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Pure duration formatting helpers.
     */

    /* ---------------- formatting ---------------- */

    /** Compact duration; always carries a unit. */
    function span(ms) {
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
    function precise(ms) {
      const total = Math.round((ms ?? 0) / 1000)
      const h = Math.floor(total / 3600)
      const m = Math.floor((total % 3600) / 60)
      const s = total % 60
      if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      return `${m}:${String(s).padStart(2, '0')}`
    }

    // ==== src/client/styles.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Injected stylesheet for all PowerToys UI surfaces.
     */
    /* ---------------- styles ---------------- */

    const CSS = `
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
  gap: 4px;
}
.dsh-powertoys-snippet-group-tab {
  display: inline-flex;
  align-items: center;
  gap: 1px;
  border-radius: 999px;
  padding: 0 2px 0 0;
  border: 1px solid transparent;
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
  font-size: 12px;
}
.dsh-powertoys-snippet-group {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(128, 128, 128, .18);
  color: var(--dsw-alias-label-secondary, inherit);
}
.dsh-powertoys-snippet-pick small {
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, rgba(160,164,174,.78));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-powertoys-snippet-admin-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 4px;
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
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dsh-powertoys-snippet-admin-meta b { font-size: 12px; }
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
  pointer-events: none;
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

    function ensureStyle() {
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

    // ==== src/client/icons.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Header utility SVG icon components.
     */
    /* ---------------- icons ---------------- */

    function FolderIcon() {
      return React.createElement('svg', {
        width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.3, 'aria-hidden': 'true',
      },
        React.createElement('path', { d: 'M1.8 4.2c0-.6.5-1 1-1h3l1.3 1.6h6.1c.6 0 1 .5 1 1v6.4c0 .6-.4 1-1 1H2.8c-.5 0-1-.4-1-1V4.2Z' }),
      )
    }

    function SearchIcon() {
      return React.createElement('svg', {
        width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.4, 'aria-hidden': 'true',
      },
        React.createElement('circle', { cx: 6.9, cy: 6.9, r: 4.6 }),
        React.createElement('path', { d: 'M10.4 10.4 14.2 14.2' }),
      )
    }

    /** A circular arrow, the conventional "reload" glyph. */
    function ReloadIcon() {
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
    function BellIcon() {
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
    function PowerIcon() {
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
    function KeepAwakeIcon() {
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
    function RestartIcon() {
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
    function DownloadIcon() {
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
    function OutlineIcon() {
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
    function GitHubIcon() {
      return React.createElement('svg', {
        width: 13, height: 13, viewBox: '0 0 16 16', fill: 'currentColor', 'aria-hidden': 'true',
      },
        React.createElement('path', {
          d: 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z',
        }),
      )
    }

    /** Bilibili mini-TV glyph for the local flat-square badge in Settings. */
    function BilibiliIcon() {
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
    function WatchdogIcon() {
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
    function HubBoxIcon() {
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
    function SnippetIcon() {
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
    function StarIcon({ filled = false } = {}) {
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

    // ==== src/client/utils/tab-sync.js ====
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
    function createTabSyncCoordinator(env = {}) {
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

    const tabSync = createTabSyncCoordinator()

    function claimCrossTabNotification(eventKey, ttlMs = 10000) {
      return tabSync.claimNotification(eventKey, ttlMs)
    }

    function broadcastConfigChange(storageKey) {
      tabSync.broadcastConfigChange(storageKey)
    }

    function subscribeConfigSync(storageKey, listener) {
      return tabSync.subscribeConfigSync(storageKey, listener)
    }

    // ==== src/client/stores/turn-end.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Non-persistent store for one-shot turn-end alarm and auto-shutdown intents.
     */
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

    const POWER_ACTION_LABELS = {
      shutdown: '关机',
      sleep: '睡眠',
      hibernate: '休眠',
    }

    const DEFAULT_POWER_CAPABILITIES = {
      shutdown: { supported: true, reason: '' },
      sleep: { supported: true, reason: '' },
      hibernate: { supported: true, reason: '' },
    }

    const DEFAULT_TURN_END = {
      alertArmed: false,
      alertRepeat: true,
      alertIntervalSec: 15,
      alertMaxSeconds: 600,
      shutdownArmed: false,
      shutdownDelaySec: 60,
      powerAction: 'shutdown',
    }

    function sanitizeTurnEnd(raw) {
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
      if (raw.powerAction === 'shutdown' || raw.powerAction === 'sleep' || raw.powerAction === 'hibernate') {
        out.powerAction = raw.powerAction
      }
      return out
    }

    function createTurnEndStore() {
      let value = { ...DEFAULT_TURN_END }
      let busy = ''
      let notice = { tone: '', text: '' }
      let alarm = null
      let shutdown = null
      let capabilities = {
        shutdown: { ...DEFAULT_POWER_CAPABILITIES.shutdown },
        sleep: { ...DEFAULT_POWER_CAPABILITIES.sleep },
        hibernate: { ...DEFAULT_POWER_CAPABILITIES.hibernate },
      }
      const listeners = new Set()
      const emit = () => {
        for (const listener of [...listeners]) listener()
      }
      return {
        getSnapshot: () => ({ value, busy, notice, alarm, shutdown, capabilities }),
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        set(patch) {
          const next = sanitizeTurnEnd({ ...value, ...patch })
          if (next.powerAction === 'hibernate' && capabilities.hibernate.supported === false) {
            next.powerAction = 'shutdown'
          }
          value = next
          emit()
        },
        setCapabilities(nextCaps) {
          if (typeof nextCaps !== 'object' || nextCaps === null) return
          const merged = {
            shutdown: nextCaps.shutdown ? { supported: Boolean(nextCaps.shutdown.supported), reason: String(nextCaps.shutdown.reason ?? '') } : capabilities.shutdown,
            sleep: nextCaps.sleep ? { supported: Boolean(nextCaps.sleep.supported), reason: String(nextCaps.sleep.reason ?? '') } : capabilities.sleep,
            hibernate: nextCaps.hibernate ? { supported: Boolean(nextCaps.hibernate.supported), reason: String(nextCaps.hibernate.reason ?? '') } : capabilities.hibernate,
          }
          capabilities = merged
          if (value.powerAction === 'hibernate' && merged.hibernate.supported === false) {
            value = { ...value, powerAction: 'shutdown' }
          }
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

    const turnEndStore = createTurnEndStore()

    function useTurnEnd() {
      const [snapshot, setSnapshot] = useState(() => turnEndStore.getSnapshot())
      useEffect(() => turnEndStore.subscribe(() => setSnapshot(turnEndStore.getSnapshot())), [])
      return snapshot
    }

    // ==== src/client/stores/config.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Persisted feature toggle & alert configuration stores (with legacy migration).
     */
    /* ---------------- pending-interaction alert ---------------- */

    /**
     * The alert system exists because a one-shot sound is the wrong instrument
     * for this problem: the user is away from the keyboard precisely when a
     * prompt appears, so a single chime is heard by nobody. This repeats until
     * the prompt is answered.
     *
     * The signal is `useSessionStatus(...).pendingInteraction`, which is a
     * PERSISTENT state projected by `uiSession` from the domains that publish
     * pending interactions (`ui-approval` for approval prompts,
     * `ui-user-questions` for question cards). It stays truthy for as long as
     * the prompt is on screen, which is exactly the lifetime we need — no
     * guessing from transient events.
     */
    const BUILTIN_SOUNDS = [
      { id: 'chime', label: '清脆双音（默认）' },
      { id: 'pulse', label: '短促脉冲' },
      { id: 'bell', label: '柔和铃音' },
      { id: 'file', label: '自定义音效…' },
    ]

    const DEFAULT_NOTIFY = {
      enabled: true,
      intervalSec: 15,
      volume: 0.6,
      sound: 'chime',
      fileName: '',
      maxSeconds: 600,
      semanticEarcons: true,
    }

    function sanitizeNotify(raw) {
      const out = { ...DEFAULT_NOTIFY }
      if (typeof raw !== 'object' || raw === null) return out
      if (typeof raw.enabled === 'boolean') out.enabled = raw.enabled
      if (Number.isFinite(raw.intervalSec)) {
        out.intervalSec = Math.min(600, Math.max(3, Math.round(raw.intervalSec)))
      }
      if (Number.isFinite(raw.volume)) out.volume = Math.min(1, Math.max(0, raw.volume))
      if (typeof raw.sound === 'string' && BUILTIN_SOUNDS.some(entry => entry.id === raw.sound)) {
        out.sound = raw.sound
      }
      if (typeof raw.fileName === 'string') out.fileName = raw.fileName
      if (Number.isFinite(raw.maxSeconds)) {
        out.maxSeconds = Math.min(7200, Math.max(0, Math.round(raw.maxSeconds)))
      }
      if (typeof raw.semanticEarcons === 'boolean') out.semanticEarcons = raw.semanticEarcons
      return out
    }

    /**
     * Whether the user has *explicitly* persisted a `semanticEarcons` choice
     * (`true` when they switched the semantic matrix on, `false` when off, `null`
     * for a fresh install). The repeating approval alarm keeps its classic
     * user-picked chime until the user opts in.
     */
    function readExplicitSemanticEarcons() {
      for (const key of [NOTIFY_KEY, LEGACY_NOTIFY_KEY]) {
        const raw = readStorageJson(key)
        if (raw !== null && typeof raw === 'object' && !Array.isArray(raw) && typeof raw.semanticEarcons === 'boolean') {
          return raw.semanticEarcons
        }
      }
      return null
    }

    /**
     * Shared PowerToys-style feature toggles + alert config stores.
     *
     * Zero-loss migration: on first load, if `dsh-powertoys:features` or
     * `dsh-powertoys:notify` is absent, values are migrated from the legacy
     * `dsh-workbench:features` / `dsh-workbench:notify` keys and persisted
     * under the new keys. If `features.alert` is absent while `notify.enabled`
     * is present, `features.alert` inherits `notify.enabled`. At runtime,
     * toggling `alert` and `notify.enabled` stay strictly in sync.
     */
    function createConfigStores() {
      const newFeaturesRaw = readStorageJson(FEATURES_KEY)
      const legacyFeaturesRaw = newFeaturesRaw === null ? readStorageJson(LEGACY_FEATURES_KEY) : null
      const newNotifyRaw = readStorageJson(NOTIFY_KEY)
      const legacyNotifyRaw = newNotifyRaw === null ? readStorageJson(LEGACY_NOTIFY_KEY) : null

      const rawFeatures = newFeaturesRaw ?? legacyFeaturesRaw
      const rawNotify = newNotifyRaw ?? legacyNotifyRaw

      const hasExplicitFeatureAlert = rawFeatures !== null
        && typeof rawFeatures === 'object'
        && !Array.isArray(rawFeatures)
        && typeof rawFeatures.alert === 'boolean'
      const hasExplicitNotifyEnabled = rawNotify !== null
        && typeof rawNotify === 'object'
        && !Array.isArray(rawNotify)
        && typeof rawNotify.enabled === 'boolean'

      const initialFeatures = sanitizeFeatures(rawFeatures)
      const initialNotify = sanitizeNotify(rawNotify)
      if (!hasExplicitFeatureAlert && hasExplicitNotifyEnabled) {
        initialFeatures.alert = initialNotify.enabled
      } else if (hasExplicitFeatureAlert) {
        initialNotify.enabled = initialFeatures.alert
      }

      const migratedFeatures = newFeaturesRaw === null && legacyFeaturesRaw !== null
      const migratedNotify = newNotifyRaw === null && legacyNotifyRaw !== null
      if (migratedFeatures || (newFeaturesRaw === null && migratedNotify)) {
        writeStorageJson(FEATURES_KEY, initialFeatures)
      }
      if (migratedNotify || (newNotifyRaw === null && migratedFeatures)) {
        writeStorageJson(NOTIFY_KEY, initialNotify)
      }

      let featureSnapshot = { status: 'ready', value: initialFeatures }
      let notifySnapshot = { status: 'ready', value: initialNotify }
      const featureListeners = new Set()
      const notifyListeners = new Set()

      const emitFeatures = () => {
        for (const listener of [...featureListeners]) listener()
      }
      const emitNotify = () => {
        for (const listener of [...notifyListeners]) listener()
      }

      const commitFeatures = (next, syncNotify) => {
        featureSnapshot = { status: 'ready', value: next }
        writeStorageJson(FEATURES_KEY, next)
        broadcastConfigChange(FEATURES_KEY)
        if (next.turnEnd === false) {
          // Disarm any un-fired one-shot intents when the module is switched off,
          // while leaving an already-scheduled OS shutdown intact for cancellation.
          turnEndStore.disarm('all')
        }
        emitFeatures()
        if (syncNotify && notifySnapshot.value.enabled !== next.alert) {
          commitNotify(sanitizeNotify({ ...notifySnapshot.value, enabled: next.alert }), false)
        }
      }

      const commitNotify = (next, syncFeatures) => {
        notifySnapshot = { status: 'ready', value: next }
        writeStorageJson(NOTIFY_KEY, next)
        broadcastConfigChange(NOTIFY_KEY)
        emitNotify()
        if (syncFeatures && featureSnapshot.value.alert !== next.enabled) {
          commitFeatures(sanitizeFeatures({ ...featureSnapshot.value, alert: next.enabled }), false)
        }
      }

      subscribeConfigSync(FEATURES_KEY, () => {
        const raw = readStorageJson(FEATURES_KEY)
        if (raw === null) return
        const next = sanitizeFeatures(raw)
        featureSnapshot = { status: 'ready', value: next }
        if (next.turnEnd === false) turnEndStore.disarm('all')
        emitFeatures()
      })

      subscribeConfigSync(NOTIFY_KEY, () => {
        const raw = readStorageJson(NOTIFY_KEY)
        if (raw === null) return
        notifySnapshot = { status: 'ready', value: sanitizeNotify(raw) }
        emitNotify()
      })

      const featureStore = {
        getSnapshot: () => featureSnapshot,
        subscribe(listener) {
          featureListeners.add(listener)
          return () => featureListeners.delete(listener)
        },
        set(patch, options) {
          const next = sanitizeFeatures({ ...featureSnapshot.value, ...patch })
          commitFeatures(next, options?.syncNotify !== false)
        },
        setEnabled(id, enabled) {
          featureStore.set({ [id]: Boolean(enabled) })
        },
        reset(options) {
          commitFeatures({ ...DEFAULT_FEATURES }, options?.syncNotify !== false)
        },
      }

      const notifyStore = {
        getSnapshot: () => notifySnapshot,
        subscribe(listener) {
          notifyListeners.add(listener)
          return () => notifyListeners.delete(listener)
        },
        set(patch, options) {
          const next = sanitizeNotify({ ...notifySnapshot.value, ...patch })
          commitNotify(next, options?.syncFeatures !== false)
        },
        reset(options) {
          // Factory reset persists defaults but records the semantic-earcon matrix
          // as *unchosen* (field omitted), so the repeating approval alarm keeps
          // the classic two-note chime until the user explicitly opts in.
          const snapshotValue = { ...DEFAULT_NOTIFY }
          const persisted = { ...DEFAULT_NOTIFY }
          delete persisted.semanticEarcons
          notifySnapshot = { status: 'ready', value: snapshotValue }
          writeStorageJson(NOTIFY_KEY, persisted)
          broadcastConfigChange(NOTIFY_KEY)
          emitNotify()
          if (options?.syncFeatures !== false && featureSnapshot.value.alert !== snapshotValue.enabled) {
            commitFeatures(sanitizeFeatures({ ...featureSnapshot.value, alert: snapshotValue.enabled }), false)
          }
        },
      }

      return { featureStore, notifyStore }
    }

    const EXPORT_FORMAT_OPTIONS = [
      { id: 'md', label: 'Markdown (.md)' },
      { id: 'html', label: '排版网页 (.html)' },
      { id: 'json', label: '结构化 (.json)' },
    ]

    const DEFAULT_EXPORT_PREFS = {
      includeThinking: false,
      includeTools: false,
      includeStats: true,
      format: 'md',
      rangeMode: 'all',
      lastTurns: 5,
      fromTurn: 1,
      toTurn: 10,
      richCopyEnabled: true,
      tableCsvEnabled: true,
      obsidianDir: '',
    }

    function sanitizeExportPrefs(raw) {
      const out = { ...DEFAULT_EXPORT_PREFS }
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
      if (typeof raw.includeThinking === 'boolean') out.includeThinking = raw.includeThinking
      if (typeof raw.includeTools === 'boolean') out.includeTools = raw.includeTools
      if (typeof raw.includeStats === 'boolean') out.includeStats = raw.includeStats
      if (raw.format === 'md' || raw.format === 'html' || raw.format === 'json') out.format = raw.format
      if (raw.rangeMode === 'all' || raw.rangeMode === 'last' || raw.rangeMode === 'custom') out.rangeMode = raw.rangeMode
      if (Number.isFinite(raw.lastTurns)) out.lastTurns = Math.min(200, Math.max(1, Math.round(raw.lastTurns)))
      if (Number.isFinite(raw.fromTurn)) out.fromTurn = Math.min(999, Math.max(1, Math.round(raw.fromTurn)))
      if (Number.isFinite(raw.toTurn)) out.toTurn = Math.min(999, Math.max(1, Math.round(raw.toTurn)))
      if (typeof raw.richCopyEnabled === 'boolean') out.richCopyEnabled = raw.richCopyEnabled
      if (typeof raw.tableCsvEnabled === 'boolean') out.tableCsvEnabled = raw.tableCsvEnabled
      if (typeof raw.obsidianDir === 'string') {
        // Local absolute path: only a light string clean (never redacted, it is a
        // local-only path that is useless if stripped on config restore).
        out.obsidianDir = raw.obsidianDir.replace(/[\0\r\n]+/g, '').trim().slice(0, 512)
      }
      return out
    }

    const DEFAULT_FIND_PREFS = {
      outlineEnabled: true,
      workspaceSync: true,
    }

    function sanitizeFindPrefs(raw) {
      const out = { ...DEFAULT_FIND_PREFS }
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
      if (typeof raw.outlineEnabled === 'boolean') out.outlineEnabled = raw.outlineEnabled
      if (typeof raw.workspaceSync === 'boolean') out.workspaceSync = raw.workspaceSync
      return out
    }

    const BADGE_COLOR_PRESETS = [
      { id: '#22c55e', label: '翡翠绿' },
      { id: '#ef4444', label: '珊瑚红' },
      { id: '#f59e0b', label: '琥珀橙' },
      { id: '#3b82f6', label: '天青蓝' },
      { id: '#ec4899', label: '澄闪粉' },
    ]

    const BADGE_SIZE_OPTIONS = [
      { id: 'sm', label: '小' },
      { id: 'md', label: '中（默认）' },
      { id: 'lg', label: '大' },
    ]

    const DEFAULT_REMINDERS_PREFS = {
      systemNotifyEnabled: false,
      systemNotifyOnlyHidden: true,
      badgeEnabled: true,
      badgeColor: '#22c55e',
      badgeSize: 'md',
      badgeAutoClearOnFocus: true,
      taskbarProgressEnabled: true,
      taskbarFlashOnApproval: true,
    }

    const BADGE_HEX_RE = /^#[0-9a-fA-F]{6}$/

    function sanitizeRemindersPrefs(raw) {
      const out = { ...DEFAULT_REMINDERS_PREFS }
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
      if (typeof raw.systemNotifyEnabled === 'boolean') out.systemNotifyEnabled = raw.systemNotifyEnabled
      if (typeof raw.systemNotifyOnlyHidden === 'boolean') out.systemNotifyOnlyHidden = raw.systemNotifyOnlyHidden
      if (typeof raw.badgeEnabled === 'boolean') out.badgeEnabled = raw.badgeEnabled
      if (typeof raw.badgeColor === 'string' && BADGE_HEX_RE.test(raw.badgeColor.trim())) {
        out.badgeColor = raw.badgeColor.trim().toLowerCase()
      }
      if (raw.badgeSize === 'sm' || raw.badgeSize === 'md' || raw.badgeSize === 'lg') {
        out.badgeSize = raw.badgeSize
      }
      if (typeof raw.badgeAutoClearOnFocus === 'boolean') out.badgeAutoClearOnFocus = raw.badgeAutoClearOnFocus
      if (typeof raw.taskbarProgressEnabled === 'boolean') out.taskbarProgressEnabled = raw.taskbarProgressEnabled
      if (typeof raw.taskbarFlashOnApproval === 'boolean') out.taskbarFlashOnApproval = raw.taskbarFlashOnApproval
      return out
    }

    const WATCHDOG_SENSITIVITY_OPTIONS = [
      { id: 'conservative', label: '保守（极少打扰，适合重度长推理）' },
      { id: 'standard', label: '标准（推荐，中英双语均衡）' },
      { id: 'sensitive', label: '敏感（更早介入，适合快模型/省额度）' },
    ]

    const DEFAULT_WATCHDOG_PREFS = {
      sensitivity: 'standard',
      budgetTokens: 10000,
      ringOnCritical: true,
      ringOnWarning: false,
      desktopNotify: true,
      detectTextLoop: true,
      detectToolLoop: true,
      detectTurnChurn: true,
      contextRotEnabled: true,
    }

    function sanitizeWatchdogPrefs(raw) {
      const out = { ...DEFAULT_WATCHDOG_PREFS }
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
      if (raw.sensitivity === 'conservative' || raw.sensitivity === 'standard' || raw.sensitivity === 'sensitive') {
        out.sensitivity = raw.sensitivity
      }
      if (Number.isFinite(raw.budgetTokens)) {
        const n = Math.round(raw.budgetTokens)
        out.budgetTokens = n <= 0 ? 0 : Math.min(60000, Math.max(3000, n))
      }
      if (typeof raw.ringOnCritical === 'boolean') out.ringOnCritical = raw.ringOnCritical
      if (typeof raw.ringOnWarning === 'boolean') out.ringOnWarning = raw.ringOnWarning
      if (typeof raw.desktopNotify === 'boolean') out.desktopNotify = raw.desktopNotify
      if (typeof raw.detectTextLoop === 'boolean') out.detectTextLoop = raw.detectTextLoop
      if (typeof raw.detectToolLoop === 'boolean') out.detectToolLoop = raw.detectToolLoop
      if (typeof raw.detectTurnChurn === 'boolean') out.detectTurnChurn = raw.detectTurnChurn
      if (typeof raw.contextRotEnabled === 'boolean') out.contextRotEnabled = raw.contextRotEnabled
      return out
    }

    const DEFAULT_LAYOUT_PREFS = {
      hubMode: false,
      frecencyEnabled: true,
      draftVaultEnabled: true,
      tokenEstimateEnabled: true,
      keepAwakeWhileRunning: false,
      keepAwakeDisplay: false,
    }

    function sanitizeLayoutPrefs(raw) {
      const out = { ...DEFAULT_LAYOUT_PREFS }
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
      if (typeof raw.hubMode === 'boolean') out.hubMode = raw.hubMode
      if (typeof raw.frecencyEnabled === 'boolean') out.frecencyEnabled = raw.frecencyEnabled
      if (typeof raw.draftVaultEnabled === 'boolean') out.draftVaultEnabled = raw.draftVaultEnabled
      if (typeof raw.tokenEstimateEnabled === 'boolean') out.tokenEstimateEnabled = raw.tokenEstimateEnabled
      if (typeof raw.keepAwakeWhileRunning === 'boolean') out.keepAwakeWhileRunning = raw.keepAwakeWhileRunning
      if (typeof raw.keepAwakeDisplay === 'boolean') out.keepAwakeDisplay = raw.keepAwakeDisplay
      return out
    }

    function sanitizeHubFrecency(raw) {
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
      const entries = []
      for (const [id, item] of Object.entries(raw)) {
        if (!id || typeof item !== 'object' || item === null) continue
        const count = Number(item.count)
        const lastUsedAt = Number(item.lastUsedAt)
        if (!Number.isFinite(count) || count <= 0 || !Number.isFinite(lastUsedAt) || lastUsedAt <= 0) continue
        entries.push([id.slice(0, 80), { count: Math.min(9999, Math.round(count)), lastUsedAt: Math.round(lastUsedAt) }])
      }
      entries.sort((a, b) => b[1].lastUsedAt - a[1].lastUsedAt)
      return Object.fromEntries(entries.slice(0, 64))
    }

    const hubFrecencyStore = createSimplePersistedStore(
      HUB_FRECENCY_KEY,
      {},
      sanitizeHubFrecency,
    )

    function recordHubCommandUsage(commandId, now = Date.now()) {
      const id = String(commandId || '').trim()
      if (!id) return
      const cur = hubFrecencyStore.getSnapshot().value
      const prev = cur[id]
      hubFrecencyStore.set({
        [id]: {
          count: (prev?.count ?? 0) + 1,
          lastUsedAt: Math.round(now),
        },
      })
    }

    function clearHubFrecency() {
      hubFrecencyStore.reset()
    }

    function useHubFrecency() {
      const [value, setValue] = useState(() => hubFrecencyStore.getSnapshot().value)
      useEffect(() => {
        setValue(hubFrecencyStore.getSnapshot().value)
        return hubFrecencyStore.subscribe(() => setValue(hubFrecencyStore.getSnapshot().value))
      }, [])
      return value
    }

    const DEFAULT_SNIPPETS = [
      {
        id: 'builtin-conclusion',
        title: '结论先行 + 给证据',
        group: '通用',
        content: '先给明确结论与关键改动清单，再附验证证据（命令输出/文件路径/行号），不做过程寒暄。{{cursor}}',
      },
      {
        id: 'builtin-review',
        title: '严苛代码审查',
        group: '研发',
        content: '请以资深工程师视角审查当前改动，重点排查边界条件、竞态、性能退化与安全隐患，按严重度列出可落地修复建议：\n{{cursor}}',
      },
      {
        id: 'builtin-rootcause',
        title: '先定位根因再动手',
        group: '排错',
        content: '先不要猜着改代码：请先读取相关日志与调用链，给出可复现的根因证据，确认后再提出最小修复方案。\n{{cursor}}',
      },
      {
        id: 'builtin-tests',
        title: '补齐边界单测',
        group: '研发',
        content: '请为本次改动补齐正常路径、空值/越界与异常恢复的自动化单元测试，并运行全量测试确认全部通过。{{cursor}}',
      },
    ]

    function sanitizeSnippetItem(raw, fallbackIndex = 0) {
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
      const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 48) : ''
      const content = typeof raw.content === 'string' ? raw.content.slice(0, 4000) : ''
      if (!title || !content.trim()) return null
      const group = typeof raw.group === 'string' && raw.group.trim()
        ? raw.group.trim().slice(0, 20)
        : '常用'
      const id = typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim().slice(0, 64)
        : `snip-${Date.now()}-${fallbackIndex}`
      return { id, title, group, content }
    }

    function sanitizeSnippets(raw) {
      if (!Array.isArray(raw)) return DEFAULT_SNIPPETS.map(item => ({ ...item }))
      const out = []
      const seen = new Set()
      for (let i = 0; i < raw.length && out.length < 40; i += 1) {
        const clean = sanitizeSnippetItem(raw[i], i)
        if (clean === null || seen.has(clean.id)) continue
        seen.add(clean.id)
        out.push(clean)
      }
      return out
    }

    function sanitizeBookmarks(raw) {
      if (!Array.isArray(raw)) return []
      const out = []
      const seen = new Set()
      for (let i = 0; i < raw.length && out.length < 120; i += 1) {
        const key = typeof raw[i] === 'string' ? raw[i].trim().slice(0, 160) : ''
        if (!key || seen.has(key)) continue
        seen.add(key)
        out.push(key)
      }
      return out
    }

    function createSimplePersistedStore(key, defaults, sanitize) {
      let snapshot = { value: sanitize(readStorageJson(key)) }
      const listeners = new Set()
      const commit = next => {
        snapshot = { value: next }
        writeStorageJson(key, next)
        broadcastConfigChange(key)
        for (const listener of listeners) listener()
      }
      subscribeConfigSync(key, () => {
        snapshot = { value: sanitize(readStorageJson(key)) }
        for (const listener of [...listeners]) listener()
      })
      return {
        getSnapshot: () => snapshot,
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        set(patch) {
          commit(sanitize({ ...snapshot.value, ...patch }))
        },
        reset() {
          commit({ ...defaults })
        },
      }
    }

    const { featureStore, notifyStore } = createConfigStores()
    const exportPrefsStore = createSimplePersistedStore(
      EXPORT_PREFS_KEY,
      DEFAULT_EXPORT_PREFS,
      sanitizeExportPrefs,
    )
    const findPrefsStore = createSimplePersistedStore(
      FIND_PREFS_KEY,
      DEFAULT_FIND_PREFS,
      sanitizeFindPrefs,
    )
    const watchdogPrefsStore = createSimplePersistedStore(
      WATCHDOG_PREFS_KEY,
      DEFAULT_WATCHDOG_PREFS,
      sanitizeWatchdogPrefs,
    )
    const layoutPrefsStore = createSimplePersistedStore(
      LAYOUT_PREFS_KEY,
      DEFAULT_LAYOUT_PREFS,
      sanitizeLayoutPrefs,
    )
    const REMOTE_NOTIFY_PROVIDERS = [
      { id: 'bark', label: 'Bark (iOS)' },
      { id: 'feishu', label: '飞书机器人' },
      { id: 'dingtalk', label: '钉钉机器人' },
      { id: 'wecom', label: '企业微信' },
      { id: 'telegram', label: 'Telegram Bot' },
      { id: 'ntfy', label: 'ntfy' },
      { id: 'webhook', label: '通用 Webhook' },
    ]

    const DEFAULT_REMOTE_NOTIFY_PREFS = {
      provider: 'bark',
      url: '',
      key: '',
      secret: '',
      botToken: '',
      chatId: '',
      topic: '',
      token: '',
      group: 'DSH PowerToys',
      sound: '',
      onlyWhenHidden: true,
      notifyOnComplete: true,
      notifyOnApproval: true,
      notifyOnWatchdog: true,
      minDurationSec: 20,
      cooldownSec: 15,
      privacyMode: 'title-only',
    }

    function sanitizeRemoteNotifyPrefs(raw) {
      const out = { ...DEFAULT_REMOTE_NOTIFY_PREFS }
      if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return out
      const validProviders = new Set(REMOTE_NOTIFY_PROVIDERS.map(p => p.id))
      if (typeof raw.provider === 'string' && validProviders.has(raw.provider)) out.provider = raw.provider
      for (const field of ['url', 'key', 'secret', 'botToken', 'chatId', 'topic', 'token', 'group', 'sound']) {
        if (typeof raw[field] === 'string') out[field] = raw[field].trim().slice(0, 512)
      }
      for (const flag of ['onlyWhenHidden', 'notifyOnComplete', 'notifyOnApproval', 'notifyOnWatchdog']) {
        if (typeof raw[flag] === 'boolean') out[flag] = raw[flag]
      }
      if (Number.isFinite(raw.minDurationSec)) {
        out.minDurationSec = Math.max(0, Math.min(600, Math.round(raw.minDurationSec)))
      }
      if (Number.isFinite(raw.cooldownSec)) {
        out.cooldownSec = Math.max(0, Math.min(300, Math.round(raw.cooldownSec)))
      }
      if (raw.privacyMode === 'title-only' || raw.privacyMode === 'with-summary') {
        out.privacyMode = raw.privacyMode
      }
      return out
    }

    function redactRemoteNotifySecrets(prefs) {
      const clean = sanitizeRemoteNotifyPrefs(prefs)
      return {
        ...clean,
        url: '',
        key: '',
        secret: '',
        botToken: '',
        chatId: '',
        token: '',
      }
    }

    const remindersPrefsStore = createSimplePersistedStore(
      REMINDERS_PREFS_KEY,
      DEFAULT_REMINDERS_PREFS,
      sanitizeRemindersPrefs,
    )
    const remoteNotifyStore = createSimplePersistedStore(
      REMOTE_NOTIFY_PREFS_KEY,
      DEFAULT_REMOTE_NOTIFY_PREFS,
      sanitizeRemoteNotifyPrefs,
    )

    function createArrayPersistedStore(key, defaultFactory, sanitize) {
      const initialRaw = readStorageJson(key)
      let snapshot = { value: initialRaw === null ? defaultFactory() : sanitize(initialRaw) }
      const listeners = new Set()
      const commit = next => {
        const clean = sanitize(next)
        snapshot = { value: clean }
        writeStorageJson(key, clean)
        broadcastConfigChange(key)
        for (const listener of listeners) listener()
      }
      subscribeConfigSync(key, () => {
        const raw = readStorageJson(key)
        snapshot = { value: raw === null ? defaultFactory() : sanitize(raw) }
        for (const listener of [...listeners]) listener()
      })
      return {
        getSnapshot: () => snapshot,
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        replace(next) {
          commit(next)
        },
        reset() {
          commit(defaultFactory())
        },
      }
    }

    function sanitizeSnippetGroupOrder(raw) {
      if (!Array.isArray(raw)) return []
      const out = []
      const seen = new Set()
      for (let i = 0; i < raw.length && out.length < 80; i += 1) {
        const name = typeof raw[i] === 'string' ? raw[i].trim().slice(0, 20) : ''
        if (!name || name === '全部' || seen.has(name)) continue
        seen.add(name)
        out.push(name)
      }
      return out
    }

    /**
     * Order snippet groups deterministically:
     *   1. '全部' always first;
     *   2. groups listed in `groupOrder` follow in that saved order (ignoring stale names);
     *   3. unseen groups follow in first-appearance order from the snippets list.
     */
    function sortSnippetGroups(snippets, groupOrder) {
      const list = Array.isArray(snippets) ? snippets : []
      const order = sanitizeSnippetGroupOrder(groupOrder)
      const seen = new Set()
      const appearance = []
      for (const item of list) {
        const group = typeof item?.group === 'string' && item.group.trim() ? item.group.trim() : '常用'
        if (seen.has(group)) continue
        seen.add(group)
        appearance.push(group)
      }
      const orderSet = new Set(order)
      const sorted = []
      for (const name of order) {
        if (seen.has(name)) sorted.push(name)
      }
      for (const name of appearance) {
        if (!orderSet.has(name)) sorted.push(name)
      }
      return ['全部', ...sorted]
    }

    const rawSnippetsStore = createArrayPersistedStore(
      SNIPPETS_KEY,
      () => DEFAULT_SNIPPETS.map(item => ({ ...item })),
      sanitizeSnippets,
    )

    const snippetsStore = {
      getSnapshot: () => rawSnippetsStore.getSnapshot(),
      subscribe: listener => rawSnippetsStore.subscribe(listener),
      add(draft) {
        const current = rawSnippetsStore.getSnapshot().value
        const clean = sanitizeSnippetItem({
          id: `snip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          ...draft,
        }, current.length)
        if (clean === null) return null
        rawSnippetsStore.replace([...current, clean])
        return clean
      },
      update(id, patch) {
        const current = rawSnippetsStore.getSnapshot().value
        const next = current.map(item => {
          if (item.id !== id) return item
          return sanitizeSnippetItem({ ...item, ...patch, id }, 0) ?? item
        })
        rawSnippetsStore.replace(next)
      },
      remove(id) {
        const current = rawSnippetsStore.getSnapshot().value
        rawSnippetsStore.replace(current.filter(item => item.id !== id))
      },
      /**
       * Move one snippet up (delta < 0) or down (delta > 0).
       * With `opts.group` (anything other than '全部'), swaps with the adjacent
       * sibling in the same group while keeping every other item in place;
       * otherwise moves within the full list.
       */
      move(id, delta, opts = {}) {
        const current = rawSnippetsStore.getSnapshot().value
        const step = Math.trunc(Number(delta))
        if (!id || !Number.isFinite(step) || step === 0) return false
        const index = current.findIndex(item => item.id === id)
        if (index === -1) return false
        const groupFilter = opts && typeof opts.group === 'string' && opts.group !== '全部' ? opts.group : null
        if (groupFilter !== null) {
          const sameGroupIdx = []
          current.forEach((item, idx) => {
            if ((item.group || '常用') === groupFilter) sameGroupIdx.push(idx)
          })
          const posInGroup = sameGroupIdx.indexOf(index)
          if (posInGroup === -1) return false
          const targetPos = posInGroup + step
          if (targetPos < 0 || targetPos >= sameGroupIdx.length) return false
          const swapIdx = sameGroupIdx[targetPos]
          const next = current.slice()
          const tmp = next[index]
          next[index] = next[swapIdx]
          next[swapIdx] = tmp
          rawSnippetsStore.replace(next)
          return true
        }
        const target = index + step
        if (target < 0 || target >= current.length) return false
        const next = current.slice()
        const tmp = next[index]
        next[index] = next[target]
        next[target] = tmp
        rawSnippetsStore.replace(next)
        return true
      },
      /** Reorder by explicit id list; unknown/duplicate ids are ignored and unlisted items keep relative order. */
      reorder(orderedIds) {
        if (!Array.isArray(orderedIds)) return false
        const current = rawSnippetsStore.getSnapshot().value
        const byId = new Map(current.map(item => [item.id, item]))
        const out = []
        const used = new Set()
        for (const rawId of orderedIds) {
          const id = typeof rawId === 'string' ? rawId : ''
          if (!id || used.has(id) || !byId.has(id)) continue
          used.add(id)
          out.push(byId.get(id))
        }
        for (const item of current) {
          if (used.has(item.id)) continue
          used.add(item.id)
          out.push(item)
        }
        rawSnippetsStore.replace(out)
        return true
      },
      reset() {
        rawSnippetsStore.reset()
      },
    }

    function createSnippetGroupOrderStore() {
      const sanitize = sanitizeSnippetGroupOrder
      let snapshot = { value: sanitize(readStorageJson(SNIPPET_GROUP_ORDER_KEY)) }
      const listeners = new Set()
      const notify = () => {
        for (const listener of [...listeners]) listener()
      }
      const commit = next => {
        const clean = sanitize(next)
        snapshot = { value: clean }
        writeStorageJson(SNIPPET_GROUP_ORDER_KEY, clean)
        broadcastConfigChange(SNIPPET_GROUP_ORDER_KEY)
        notify()
      }
      subscribeConfigSync(SNIPPET_GROUP_ORDER_KEY, () => {
        snapshot = { value: sanitize(readStorageJson(SNIPPET_GROUP_ORDER_KEY)) }
        notify()
      })
      return {
        getSnapshot: () => snapshot,
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        setOrder(list) {
          commit(sanitize(list))
        },
        /**
         * Move `groupName` by `delta` steps inside the ordered list of real
         * categories derived from `allGroups` (which may include '全部', ignored
         * as a pinned filter) and the current saved order.
         */
        move(groupName, delta, allGroups = []) {
          const name = typeof groupName === 'string' ? groupName.trim() : ''
          const step = Math.trunc(Number(delta))
          if (!name || name === '全部' || !Number.isFinite(step) || step === 0) return false
          const base = sortSnippetGroups(
            (Array.isArray(allGroups) ? allGroups : [])
              .filter(g => typeof g === 'string' && g !== '全部')
              .map(g => ({ group: g })),
            snapshot.value,
          ).slice(1)
          const idx = base.indexOf(name)
          if (idx === -1) return false
          const target = idx + step
          if (target < 0 || target >= base.length) return false
          const next = base.slice()
          const tmp = next[idx]
          next[idx] = next[target]
          next[target] = tmp
          commit(next)
          return true
        },
        reset() {
          commit([])
        },
      }
    }

    const snippetGroupOrderStore = createSnippetGroupOrderStore()

    const rawBookmarksStore = createArrayPersistedStore(
      BOOKMARKS_KEY,
      () => [],
      sanitizeBookmarks,
    )

    const bookmarksStore = {
      getSnapshot: () => rawBookmarksStore.getSnapshot(),
      subscribe: listener => rawBookmarksStore.subscribe(listener),
      has(key) {
        return rawBookmarksStore.getSnapshot().value.includes(key)
      },
      toggle(key) {
        const clean = typeof key === 'string' ? key.trim().slice(0, 160) : ''
        if (!clean) return false
        const current = rawBookmarksStore.getSnapshot().value
        if (current.includes(clean)) {
          rawBookmarksStore.replace(current.filter(item => item !== clean))
          return false
        }
        rawBookmarksStore.replace([clean, ...current])
        return true
      },
      clear() {
        rawBookmarksStore.replace([])
      },
      reset() {
        rawBookmarksStore.reset()
      },
    }

    function isFeatureEnabled(id) {
      return featureStore.getSnapshot().value[id] !== false
    }

    function useFeatures() {
      const [snapshot, setSnapshot] = useState(() => featureStore.getSnapshot())
      useEffect(() => featureStore.subscribe(() => setSnapshot(featureStore.getSnapshot())), [])
      return snapshot.value
    }

    function useFeatureEnabled(id) {
      const features = useFeatures()
      return features[id] !== false
    }

    /** Subscribe a component to the shared alert store. */
    function useNotifyConfig() {
      const [snapshot, setSnapshot] = useState(() => notifyStore.getSnapshot())
      useEffect(() => notifyStore.subscribe(() => setSnapshot(notifyStore.getSnapshot())), [])
      return snapshot.value
    }

    /** Subscribe a component to the Markdown export checkbox preferences. */
    function useExportPrefs() {
      const [snapshot, setSnapshot] = useState(() => exportPrefsStore.getSnapshot())
      useEffect(() => exportPrefsStore.subscribe(() => setSnapshot(exportPrefsStore.getSnapshot())), [])
      return snapshot.value
    }

    /** Subscribe a component to Find sub-options (e.g. outline navigation toggle). */
    function useFindPrefs() {
      const [snapshot, setSnapshot] = useState(() => findPrefsStore.getSnapshot())
      useEffect(() => findPrefsStore.subscribe(() => setSnapshot(findPrefsStore.getSnapshot())), [])
      return snapshot.value
    }

    /** Subscribe a component to Watchdog detector preferences. */
    function useWatchdogPrefs() {
      const [snapshot, setSnapshot] = useState(() => watchdogPrefsStore.getSnapshot())
      useEffect(() => watchdogPrefsStore.subscribe(() => setSnapshot(watchdogPrefsStore.getSnapshot())), [])
      return snapshot.value
    }

    /** Subscribe a component to layout preferences (`hubMode`). */
    function useLayoutPrefs() {
      const [snapshot, setSnapshot] = useState(() => layoutPrefsStore.getSnapshot())
      useEffect(() => layoutPrefsStore.subscribe(() => setSnapshot(layoutPrefsStore.getSnapshot())), [])
      return snapshot.value
    }

    /** True when unified paper-box Hub Mode is active (packs all header & composer controls). */
    function useHubMode() {
      return useLayoutPrefs().hubMode === true
    }

    /** Subscribe a component to the local prompt snippets list. */
    function useSnippets() {
      const [snapshot, setSnapshot] = useState(() => snippetsStore.getSnapshot())
      useEffect(() => snippetsStore.subscribe(() => setSnapshot(snippetsStore.getSnapshot())), [])
      return snapshot.value
    }

    /** Subscribe a component to the persisted snippet group ordering. */
    function useSnippetGroupOrder() {
      const [snapshot, setSnapshot] = useState(() => snippetGroupOrderStore.getSnapshot())
      useEffect(() => snippetGroupOrderStore.subscribe(() => setSnapshot(snippetGroupOrderStore.getSnapshot())), [])
      return snapshot.value
    }

    /** Subscribe a component to saved outline bookmark keys. */
    function useBookmarks() {
      const [snapshot, setSnapshot] = useState(() => bookmarksStore.getSnapshot())
      useEffect(() => bookmarksStore.subscribe(() => setSnapshot(bookmarksStore.getSnapshot())), [])
      return snapshot.value
    }

    /** Subscribe a component to background notification & taskbar badge preferences. */
    function useRemindersPrefs() {
      const [snapshot, setSnapshot] = useState(() => remindersPrefsStore.getSnapshot())
      useEffect(() => remindersPrefsStore.subscribe(() => setSnapshot(remindersPrefsStore.getSnapshot())), [])
      return snapshot.value
    }

    /** Subscribe a component to multi-channel mobile remote push preferences. */
    function useRemoteNotifyPrefs() {
      const [snapshot, setSnapshot] = useState(() => remoteNotifyStore.getSnapshot())
      useEffect(() => remoteNotifyStore.subscribe(() => setSnapshot(remoteNotifyStore.getSnapshot())), [])
      return snapshot.value
    }

    /**
     * Built-in one-click configuration presets.
     */
    const CONFIG_PRESETS = [
      {
        id: 'standard',
        title: '标准全开',
        description: '平铺工具栏 + 全部核心模块开启 + 任务栏翡翠绿圆点。',
        apply() {
          featureStore.reset({ syncNotify: false })
          layoutPrefsStore.set({ hubMode: false })
          watchdogPrefsStore.set({ sensitivity: 'standard' })
          remindersPrefsStore.set({
            badgeEnabled: true,
            badgeColor: '#22c55e',
            badgeSize: 'md',
            systemNotifyEnabled: false,
          })
        },
      },
      {
        id: 'focus-hub',
        title: '极简纸盒专注',
        description: '开启「总控收纳」清空顶栏按钮，仅留输入框右侧一枚纸盒总控台。',
        apply() {
          featureStore.reset({ syncNotify: false })
          layoutPrefsStore.set({ hubMode: true })
          remindersPrefsStore.set({ badgeEnabled: true })
        },
      },
      {
        id: 'unattended',
        title: '无人值守守护',
        description: '看门狗切敏感模式 + 开启后台原生系统通知与大号珊瑚红任务栏圆点。',
        apply() {
          featureStore.reset({ syncNotify: false })
          watchdogPrefsStore.set({
            sensitivity: 'sensitive',
            ringOnCritical: true,
            ringOnWarning: true,
            desktopNotify: true,
          })
          remindersPrefsStore.set({
            systemNotifyEnabled: true,
            systemNotifyOnlyHidden: true,
            badgeEnabled: true,
            badgeColor: '#ef4444',
            badgeSize: 'lg',
          })
        },
      },
    ]

    function applyConfigPreset(presetId) {
      const preset = CONFIG_PRESETS.find(item => item.id === presetId)
      if (!preset) return false
      preset.apply()
      return true
    }

    /**
     * Export all persisted PowerToys preferences as a versioned JSON document.
     * By default (`includeSecrets: false`), remote push webhook URLs and secrets
     * are stripped so exported presets can be shared safely.
     */
    function exportAllConfig(now = Date.now(), options = {}) {
      const includeSecrets = options?.includeSecrets === true
      const remoteRaw = remoteNotifyStore.getSnapshot().value
      return {
        plugin: 'dsh-powertoys',
        schemaVersion: CONFIG_SCHEMA_VERSION,
        exportedAt: new Date(now).toISOString(),
        secretsRedacted: !includeSecrets,
        data: {
          features: { ...featureStore.getSnapshot().value },
          notify: { ...notifyStore.getSnapshot().value },
          exportPrefs: { ...exportPrefsStore.getSnapshot().value },
          findPrefs: { ...findPrefsStore.getSnapshot().value },
          watchdogPrefs: { ...watchdogPrefsStore.getSnapshot().value },
          layoutPrefs: { ...layoutPrefsStore.getSnapshot().value },
          remindersPrefs: { ...remindersPrefsStore.getSnapshot().value },
          remoteNotifyPrefs: includeSecrets ? { ...remoteRaw } : redactRemoteNotifySecrets(remoteRaw),
          snippets: snippetsStore.getSnapshot().value.map(item => ({ ...item })),
          snippetGroupOrder: [...snippetGroupOrderStore.getSnapshot().value],
          bookmarks: [...bookmarksStore.getSnapshot().value],
        },
      }
    }

    /**
     * Validate and import a versioned PowerToys configuration JSON payload.
     * Accepts either a parsed object or a JSON string.
     */
    function importAllConfig(rawInput) {
      let parsed = rawInput
      if (typeof rawInput === 'string') {
        try {
          parsed = JSON.parse(rawInput)
        } catch {
          return { ok: false, importedKeys: [], error: 'JSON 格式无效，无法解析配置文件' }
        }
      }
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, importedKeys: [], error: '配置文件根节点必须是 JSON 对象' }
      }
      if (parsed.plugin !== undefined && parsed.plugin !== 'dsh-powertoys') {
        return { ok: false, importedKeys: [], error: `不支持的插件配置来源：${String(parsed.plugin)}` }
      }
      const version = parsed.schemaVersion === undefined ? 1 : Number(parsed.schemaVersion)
      if (!Number.isInteger(version) || version < 1 || version > CONFIG_SCHEMA_VERSION) {
        return { ok: false, importedKeys: [], error: `不支持的配置版本：v${String(parsed.schemaVersion)}` }
      }
      const data = parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)
        ? parsed.data
        : parsed

      const importedKeys = []
      if (data.features && typeof data.features === 'object' && !Array.isArray(data.features)) {
        featureStore.set(data.features, { syncNotify: false })
        importedKeys.push('features')
      }
      if (data.notify && typeof data.notify === 'object' && !Array.isArray(data.notify)) {
        notifyStore.set(data.notify, { syncFeatures: false })
        importedKeys.push('notify')
      }
      if (data.exportPrefs && typeof data.exportPrefs === 'object' && !Array.isArray(data.exportPrefs)) {
        exportPrefsStore.set(data.exportPrefs)
        importedKeys.push('exportPrefs')
      }
      if (data.findPrefs && typeof data.findPrefs === 'object' && !Array.isArray(data.findPrefs)) {
        findPrefsStore.set(data.findPrefs)
        importedKeys.push('findPrefs')
      }
      if (data.watchdogPrefs && typeof data.watchdogPrefs === 'object' && !Array.isArray(data.watchdogPrefs)) {
        watchdogPrefsStore.set(data.watchdogPrefs)
        importedKeys.push('watchdogPrefs')
      }
      if (data.layoutPrefs && typeof data.layoutPrefs === 'object' && !Array.isArray(data.layoutPrefs)) {
        layoutPrefsStore.set(data.layoutPrefs)
        importedKeys.push('layoutPrefs')
      }
      if (data.remindersPrefs && typeof data.remindersPrefs === 'object' && !Array.isArray(data.remindersPrefs)) {
        remindersPrefsStore.set(data.remindersPrefs)
        importedKeys.push('remindersPrefs')
      }
      if (data.remoteNotifyPrefs && typeof data.remoteNotifyPrefs === 'object' && !Array.isArray(data.remoteNotifyPrefs)) {
        // Preserve existing local secrets when importing a redacted backup
        const prev = remoteNotifyStore.getSnapshot().value
        const incoming = { ...data.remoteNotifyPrefs }
        if (parsed.secretsRedacted === true) {
          for (const secretField of ['url', 'key', 'secret', 'botToken', 'chatId', 'token']) {
            if (!incoming[secretField] && prev[secretField]) {
              incoming[secretField] = prev[secretField]
            }
          }
        }
        remoteNotifyStore.set(incoming)
        importedKeys.push('remoteNotifyPrefs')
      }
      if (Array.isArray(data.snippets)) {
        rawSnippetsStore.replace(data.snippets)
        importedKeys.push('snippets')
      }
      if (Array.isArray(data.snippetGroupOrder)) {
        snippetGroupOrderStore.setOrder(data.snippetGroupOrder)
        importedKeys.push('snippetGroupOrder')
      } else if (data.snippetGroupOrder === undefined && data.snippets !== undefined) {
        // Older Schema v2 backups predate snippetGroupOrder: smooth default [].
        snippetGroupOrderStore.setOrder([])
      }
      if (Array.isArray(data.bookmarks)) {
        rawBookmarksStore.replace(data.bookmarks)
        importedKeys.push('bookmarks')
      }

      if (importedKeys.length === 0) {
        return { ok: false, importedKeys: [], error: '未在文件中找到任何可导入的配置项' }
      }
      return { ok: true, importedKeys, error: '' }
    }

    function resetAllConfig() {
      featureStore.reset({ syncNotify: false })
      notifyStore.reset({ syncFeatures: false })
      exportPrefsStore.reset()
      findPrefsStore.reset()
      watchdogPrefsStore.reset()
      layoutPrefsStore.reset()
      remindersPrefsStore.reset()
      remoteNotifyStore.reset()
      snippetsStore.reset()
      snippetGroupOrderStore.reset()
      bookmarksStore.reset()
      // One-shot intents are not persisted, but "恢复默认" must also drop an
      // armed switch: leaving the machine set to power off after a reset would
      // be the worst possible surprise.
      turnEndStore.reset()
    }

    // ==== src/client/stores/notify-bus.js ====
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

    const notifyBus = createNotifyBus()

    // ==== src/client/stores/hub-bridge.js ====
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

    const hubBridgeStore = {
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

    function useHubBridge() {
      const [snapshot, setSnapshot] = useState(() => hubBridgeStore.getSnapshot())
      useEffect(() => hubBridgeStore.subscribe(() => setSnapshot(hubBridgeStore.getSnapshot())), [])
      return snapshot.value
    }

    /** Dispatch the global open/toggle event for the Command Hub modal. */
    function openCommandHub(detail = {}) {
      try {
        window.dispatchEvent(new CustomEvent(HUB_OPEN_EVENT, { detail }))
      } catch {
        // Fallback for minimal test environments lacking CustomEvent
      }
    }

    /* ---------------- full-screen FLIP paper-box flight store ---------------- */

    const ALL_FLIGHT_SLOTS = ['explorer', 'duration', 'find', 'exportMd', 'reload', 'turnEnd', 'snippets']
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
    function captureFlightRects(doc = typeof document !== 'undefined' ? document : null) {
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

    const layoutFlightStore = {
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

    function useLayoutFlight() {
      const [snapshot, setSnapshot] = useState(() => layoutFlightStore.getSnapshot())
      useEffect(() => layoutFlightStore.subscribe(() => setSnapshot(layoutFlightStore.getSnapshot())), [])
      return snapshot.value
    }

    /** True while a real button's flying clone is mid-air (button keeps real layout space via `visibility: hidden`). */
    function useSlotConcealed(slotId) {
      const flight = useLayoutFlight()
      return flight.concealed[slotId] === true
    }

    // ==== src/client/audio.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * IndexedDB custom audio clip storage (with legacy migration) and Web Audio playback.
     */
    /* --- IndexedDB: the chosen clip is a data URL, too big for localStorage --- */

    let audioDbPromise = null
    let legacyClipPromise = null

    function openAudioDb(dbName = AUDIO_DB) {
      if (typeof window.indexedDB === 'undefined') return Promise.resolve(null)
      return new Promise(resolve => {
        let request
        try {
          request = window.indexedDB.open(dbName, 1)
        } catch (error) {
          resolve(null)
          return
        }
        request.onupgradeneeded = () => {
          const db = request.result
          if (!db.objectStoreNames.contains(AUDIO_STORE)) db.createObjectStore(AUDIO_STORE)
        }
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => resolve(null)
      })
    }

    function audioDb() {
      if (audioDbPromise === null) audioDbPromise = openAudioDb(AUDIO_DB)
      return audioDbPromise
    }

    function readClipFromDb(db) {
      if (db === null) return Promise.resolve(null)
      return new Promise(resolve => {
        try {
          if (!db.objectStoreNames.contains(AUDIO_STORE)) {
            resolve(null)
            return
          }
          const tx = db.transaction(AUDIO_STORE, 'readonly')
          const request = tx.objectStore(AUDIO_STORE).get(CUSTOM_CLIP)
          request.onsuccess = () => resolve(typeof request.result === 'string' ? request.result : null)
          request.onerror = () => resolve(null)
        } catch (error) {
          resolve(null)
        }
      })
    }

    async function legacyAudioDbExists() {
      if (typeof window.indexedDB === 'undefined') return false
      if (typeof window.indexedDB.databases !== 'function') return true
      try {
        const list = await window.indexedDB.databases()
        return Array.isArray(list) && list.some(entry => entry?.name === LEGACY_AUDIO_DB)
      } catch (error) {
        return true
      }
    }

    async function writeClipToDb(dataUrl) {
      const db = await audioDb()
      if (db === null) return false
      return new Promise(resolve => {
        try {
          const tx = db.transaction(AUDIO_STORE, 'readwrite')
          tx.objectStore(AUDIO_STORE).put(dataUrl, CUSTOM_CLIP)
          tx.oncomplete = () => resolve(true)
          tx.onerror = () => resolve(false)
        } catch (error) {
          resolve(false)
        }
      })
    }

    async function clipPut(dataUrl) {
      legacyClipPromise = Promise.resolve(null)
      return writeClipToDb(dataUrl)
    }

    async function migrateLegacyClip() {
      if (!(await legacyAudioDbExists())) return null
      const legacyDb = await openAudioDb(LEGACY_AUDIO_DB)
      if (legacyDb === null) return null
      try {
        const legacyDataUrl = await readClipFromDb(legacyDb)
        if (legacyDataUrl !== null) {
          await writeClipToDb(legacyDataUrl)
          return legacyDataUrl
        }
        return null
      } finally {
        try { legacyDb.close?.() } catch {}
      }
    }

    async function clipGet() {
      const db = await audioDb()
      const current = await readClipFromDb(db)
      if (current !== null) return current

      // One-time fallback to legacy `dsh-workbench-audio`, ONLY when a custom
      // clip is configured/migrated, so fresh installs never create an empty
      // legacy database. Memoizing the in-flight promise ensures concurrent
      // callers (e.g. React StrictMode double-mount or AlertRuntime + Settings)
      // await the same migration and all receive the migrated clip.
      const notify = notifyStore.getSnapshot().value
      if (notify.fileName === '' && notify.sound !== 'file') return null
      if (legacyClipPromise === null) {
        legacyClipPromise = migrateLegacyClip()
      }
      const migrated = await legacyClipPromise
      if (migrated !== null) {
        const afterNotify = notifyStore.getSnapshot().value
        if (afterNotify.fileName === '' && afterNotify.sound !== 'file') return null
      }
      return migrated
    }

    async function clipDel() {
      legacyClipPromise = Promise.resolve(null)
      const db = await audioDb()
      if (db === null) return
      try {
        const tx = db.transaction(AUDIO_STORE, 'readwrite')
        tx.objectStore(AUDIO_STORE).delete(CUSTOM_CLIP)
      } catch (error) {
        // Nothing to remove.
      }
    }

    /* --- playback --- */

    let audioContext = null

    /**
     * An AudioContext starts suspended until a user gesture unlocks it, and a
     * prompt can appear before the user has ever clicked. So the first gesture
     * anywhere unlocks it once, and every later chime reuses the same context.
     */
    function ensureAudio() {
      if (audioContext === null) {
        const Ctor = window.AudioContext ?? window.webkitAudioContext
        if (Ctor === undefined) return null
        try {
          audioContext = new Ctor()
        } catch (error) {
          return null
        }
        const detach = () => {
          window.removeEventListener('pointerdown', unlock, true)
          window.removeEventListener('keydown', unlock, true)
        }
        const unlock = () => {
          if (audioContext === null || audioContext.state === 'running') {
            detach()
            return
          }
          if (audioContext.state === 'suspended') {
            audioContext.resume().then(detach, () => {})
          }
        }
        window.addEventListener('pointerdown', unlock, true)
        window.addEventListener('keydown', unlock, true)
      }
      if (audioContext.state === 'suspended') audioContext.resume().catch(() => {})
      return audioContext
    }

    /** One shaped tone: envelope in, silence out. */
    function tone(ctx, { freq, at, dur, type, peak, filter }) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, at)
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + dur)
      let tail = gain
      if (filter && typeof ctx.createBiquadFilter === 'function') {
        try {
          const biquad = ctx.createBiquadFilter()
          biquad.type = filter.type
          biquad.frequency?.setValueAtTime?.(filter.frequency, at)
          gain.connect(biquad)
          tail = biquad
        } catch {
          tail = gain
        }
      }
      osc.connect(gain)
      tail.connect(ctx.destination)
      osc.start(at)
      osc.stop(at + dur + 0.02)
    }

    function synth(kind, volume) {
      const ctx = ensureAudio()
      if (ctx === null) return
      const v = Math.min(1, Math.max(0, volume))
      const now = ctx.currentTime + 0.01
      if (kind === 'pulse') {
        tone(ctx, { freq: 1180, at: now, dur: 0.09, type: 'square', peak: 0.16 * v })
        tone(ctx, { freq: 1180, at: now + 0.16, dur: 0.09, type: 'square', peak: 0.16 * v })
        return
      }
      if (kind === 'bell') {
        tone(ctx, { freq: 660, at: now, dur: 0.9, type: 'triangle', peak: 0.3 * v })
        tone(ctx, { freq: 1320, at: now, dur: 0.6, type: 'sine', peak: 0.12 * v })
        return
      }
      // chime: a rising two-note figure, bright but not shrill
      tone(ctx, { freq: 880, at: now, dur: 0.3, type: 'sine', peak: 0.28 * v })
      tone(ctx, { freq: 1320, at: now + 0.17, dur: 0.42, type: 'sine', peak: 0.22 * v })
    }

    const SEMANTIC_EVENT_KINDS = new Set(['turn-completed', 'approval-needed', 'watchdog-alert'])
    const SEMANTIC_DRIFT_RATIO = 0.015
    const REDUCED_MOTION_VOLUME_SCALE = 0.85

    /** Deterministic `[-1, 1]` mapping for a numeric drift seed. */
    function seedToDrift(seed) {
      const s = Number(seed)
      if (!Number.isFinite(s) || s === 0) return 0
      // Deterministic pseudo-random mix → [0, 1) → centred [-1, 1).
      const mixed = Math.sin(Math.abs(s) * 12.9898) * 43758.5453
      const frac = mixed - Math.floor(mixed)
      const centered = frac * 2 - 1
      return s < 0 ? -centered : centered
    }

    /**
     * Pure, deterministic **semantic earcon matrix** with anti-robot micro drift.
     *
     * Three distinct event vocabularies — each recognisable without looking at the
     * screen:
     *   - `turn-completed`  : bright rising two-note sine chord (`523.25` → `659.25` Hz)
     *   - `approval-needed` : gentle two-beat triangle pulse (`440` Hz × 2, +0.10 s)
     *   - `watchdog-alert`  : low descending pulse (`150` → `80` Hz) through a
     *                         `300 Hz` low-pass filter
     *
     * Anti-habituation ("anti-robot") micro drift: every note's frequency and
     * peak gain is shifted by ±1.5 % deterministically from `driftSeed` (or a fresh
     * random value when the seed is not numeric) so repeated alerts never sound
     * like an identical machine loop. When `reducedMotion` is true the drift is
     * zeroed and volume is scaled by 0.85 for ear protection.
     *
     * @param {'turn-completed'|'approval-needed'|'watchdog-alert'} eventKind
     * @param {{ volume?: number, driftSeed?: number|null, reducedMotion?: boolean }} [options]
     */
    function buildSemanticEarconPlan(eventKind, options = {}) {
      const volumeRaw = Number(options.volume)
      const volume = Number.isFinite(volumeRaw) ? Math.min(1, Math.max(0, volumeRaw)) : 0.6
      const reducedMotion = options.reducedMotion === true
      const seed = options.driftSeed
      let driftFactor = 0
      if (!reducedMotion) {
        driftFactor = seed !== null && seed !== undefined && Number.isFinite(Number(seed))
          ? seedToDrift(seed)
          : Math.random() * 2 - 1
      }
      const drift = 1 + driftFactor * SEMANTIC_DRIFT_RATIO
      const peakScale = reducedMotion ? volume * REDUCED_MOTION_VOLUME_SCALE : volume
      const freqOf = base => base * drift
      const peakOf = base => base * peakScale * drift

      let notes
      if (eventKind === 'approval-needed') {
        notes = [
          { freq: freqOf(440), atOffset: 0, dur: 0.12, type: 'triangle', peak: peakOf(0.34) },
          { freq: freqOf(440), atOffset: 0.10, dur: 0.12, type: 'triangle', peak: peakOf(0.34) },
        ]
      } else if (eventKind === 'watchdog-alert') {
        // Low, descending short pulse — soft and non-startling, low-pass filtered.
        notes = [
          { freq: freqOf(150), atOffset: 0, dur: 0.14, type: 'sawtooth', peak: peakOf(0.26), filter: { type: 'lowpass', frequency: 300 } },
          { freq: freqOf(80), atOffset: 0.15, dur: 0.2, type: 'sawtooth', peak: peakOf(0.24), filter: { type: 'lowpass', frequency: 300 } },
        ]
      } else {
        // turn-completed (and any unknown kind falls back to the positive chime)
        notes = [
          { freq: freqOf(523.25), atOffset: 0, dur: 0.23, type: 'sine', peak: peakOf(0.26) },
          { freq: freqOf(659.25), atOffset: 0.13, dur: 0.36, type: 'sine', peak: peakOf(0.22) },
        ]
      }

      return {
        eventKind: SEMANTIC_EVENT_KINDS.has(eventKind) ? eventKind : 'turn-completed',
        driftFactor,
        notes,
      }
    }

    function prefersReducedMotion() {
      try {
        return typeof window !== 'undefined'
          && typeof window.matchMedia === 'function'
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches === true
      } catch {
        return false
      }
    }

    function playPlan(plan) {
      const ctx = ensureAudio()
      if (ctx === null) return false
      const now = ctx.currentTime + 0.01
      for (const note of plan.notes) {
        tone(ctx, {
          freq: note.freq,
          at: now + note.atOffset,
          dur: note.dur,
          type: note.type,
          peak: note.peak,
          filter: note.filter,
        })
      }
      return true
    }

    /**
     * Play the semantic earcon for a specific event, respecting user configuration:
     *   - `sound === 'file'`   : custom uploaded clip (legacy users keep their audio)
     *   - `semanticEarcons !== false` : synthesized semantic matrix (Web Audio)
     *   - otherwise            : legacy `playAlert(config)` sound
     */
    async function playSemanticEarcon(eventKind, config = {}) {
      const cfg = config ?? {}
      if (cfg.sound === 'file') {
        return playAlert(cfg)
      }
      if (cfg.semanticEarcons === false) {
        return playAlert(cfg)
      }
      const plan = buildSemanticEarconPlan(eventKind, {
        volume: Number.isFinite(Number(cfg.volume)) ? Number(cfg.volume) : 0.6,
        reducedMotion: prefersReducedMotion(),
      })
      return playPlan(plan) ? undefined : playAlert(cfg)
    }

    async function playAlert(config) {
      if (config.sound === 'file') {
        const dataUrl = await clipGet()
        if (dataUrl !== null) {
          try {
            const audio = new window.Audio(dataUrl)
            audio.volume = Math.min(1, Math.max(0, config.volume))
            await audio.play()
            return
          } catch (error) {
            // Fall through to the synthesised chime so a broken clip is still
            // audible rather than silently doing nothing.
          }
        }
      }
      synth(config.sound === 'file' ? 'chime' : config.sound, config.volume)
    }

    // ==== src/client/modules/explorer.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Module ①: Workspace folder opener button (`explorer`).
     */
    /* ---------------- ① workspace explorer ---------------- */

    /**
     * Open the Session's absolute workspace directory in the OS file manager.
     *
     * The shipped `open-in-app` host plugin already owns this: it registers the
     * `explorer` launcher (a `shell-open` handoff, because spawning
     * `explorer.exe <dir>` directly does not reliably raise a window) and fences
     * the route with the connection's Host/Origin check plus the login cookie.
     * So this button posts to that route rather than reimplementing it.
     *
     * @param root0 - standard Session props.
     * @param root0.useSessions - Session list snapshot (holds each row's cwd).
     * @param root0.sessionId - the Session this header belongs to.
     */
    let fileManagerAppPromise = null
    function resolveFileManagerApp() {
      if (fileManagerAppPromise === null) {
        const preferred = ['explorer', 'finder', 'files']
        fileManagerAppPromise = fetch(hostRouteUrl('open-in-app/apps'))
          .then(res => (res.ok ? res.json() : null))
          .then(data => {
            const apps = Array.isArray(data?.apps) ? data.apps : []
            return preferred.find(id => apps.includes(id)) ?? 'explorer'
          })
          .catch(() => 'explorer')
      }
      return fileManagerAppPromise
    }

    function ExplorerButton({ useSessions, sessionId }) {
      const enabled = useFeatureEnabled('explorer')
      const hubMode = useHubMode()
      const concealed = useSlotConcealed('explorer')
      const cwd = useSessions(s => {
        const row = s?.byId?.[sessionId]
        const projected = row?.projectionValues?.workingDirectory
        return typeof projected === 'string' && projected ? projected : row?.cwd
      })
      const [state, setState] = useState('idle')
      const title = cwd === undefined
        ? '工作区路径未知，暂不能打开'
        : `在资源管理器中打开：${cwd}`

      const open = useCallback(() => {
        if (cwd === undefined || state === 'busy') return
        setState('busy')
        // Relative route: the browser half must stay same-origin so the Host's
        // trust fence accepts the request.
        resolveFileManagerApp().then(app => fetch(hostRouteUrl('open-in-app/open'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ app, path: cwd }),
        })).then(
          response => setState(response.ok ? 'idle' : 'error'),
          () => setState('error'),
        ).then(() => {
          // Clear a transient failure mark so one bad click is not permanent.
          setTimeout(() => setState(current => (current === 'error' ? 'idle' : current)), 2600)
        })
      }, [cwd, state])

      if (!enabled || hubMode) return null

      return React.createElement('button', {
        type: 'button',
        className: 'dsh-powertoys-icon',
        'data-pt-flight-id': 'explorer',
        style: concealed ? { visibility: 'hidden' } : undefined,
        title,
        'aria-label': title,
        'data-busy': state === 'busy' ? 'true' : 'false',
        'data-state': state,
        disabled: cwd === undefined,
        onClick: open,
      }, React.createElement(FolderIcon))
    }

    // ==== src/client/modules/reload.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Module ②: Header Reload & DSH Lifecycle menu (`reload`).
     *
     * Clicking the top-right reload icon opens a Liquid Glass dropdown with:
     *   1. 刷新页面 — immediate `window.location.reload()`
     *   2. 重启 DSH — desktop-only (greyed out in Web mode), requires 2-step confirm
     *   3. 关闭 DSH — graceful host/app exit, requires 2-step confirm
     */
    const DEFAULT_LIFECYCLE = {
      mode: 'web',
      capabilities: {
        reload: { supported: true, reason: '' },
        restart: { supported: false, reason: '仅桌面端支持一键重启，Web 端请刷新页面或在终端重启' },
        quit: { supported: true, reason: '' },
      },
    }

    const STALE_LIFECYCLE = {
      mode: 'stale',
      capabilities: {
        reload: { supported: true, reason: '' },
        restart: { supported: false, reason: '宿主路由尚未加载，请先手动重启一次 DSH 生效' },
        quit: { supported: false, reason: '宿主路由尚未加载，请先手动重启一次 DSH 生效' },
      },
    }

    async function fetchLifecycleInfo() {
      try {
        const res = await fetch(hostRouteUrl('powertoys/lifecycle'))
        if (res.status === 404) return STALE_LIFECYCLE
        if (!res.ok) return null
        const body = await res.json().catch(() => null)
        if (body === null || typeof body !== 'object') return null
        return {
          mode: body.mode === 'desktop' ? 'desktop' : 'web',
          capabilities: {
            reload: body.capabilities?.reload ?? DEFAULT_LIFECYCLE.capabilities.reload,
            restart: body.capabilities?.restart ?? DEFAULT_LIFECYCLE.capabilities.restart,
            quit: body.capabilities?.quit ?? DEFAULT_LIFECYCLE.capabilities.quit,
          },
        }
      } catch {
        return null
      }
    }

    /* ---------------- ② reload & lifecycle menu ---------------- */

    function ReloadButton() {
      const enabled = useFeatureEnabled('reload')
      const hubMode = useHubMode()
      const concealed = useSlotConcealed('reload')
      const [open, setOpen] = useState(false)
      const [busy, setBusy] = useState('')
      const [confirming, setConfirming] = useState('')
      const [status, setStatus] = useState({ tone: '', text: '' })
      const [lifecycle, setLifecycle] = useState(DEFAULT_LIFECYCLE)
      const wrapRef = useRef(null)
      const recoveryTimerRef = useRef(null)

      useEffect(() => () => {
        if (recoveryTimerRef.current !== null) clearTimeout(recoveryTimerRef.current)
      }, [])

      const closeMenu = useCallback(() => {
        setOpen(false)
        setConfirming('')
      }, [])

      // Close on click-outside or Escape, and reset any armed 2-step confirmation.
      useEffect(() => {
        if (!open) return undefined
        const onPointerDown = event => {
          if (wrapRef.current !== null && !wrapRef.current.contains(event.target)) {
            closeMenu()
          }
        }
        const onKeyDown = event => {
          if (event.key === 'Escape') closeMenu()
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [open, closeMenu])

      // Refresh Desktop vs Web lifecycle capabilities whenever the menu opens.
      useEffect(() => {
        if (!open) return undefined
        let cancelled = false
        fetchLifecycleInfo().then(info => {
          if (!cancelled && info !== null) setLifecycle(info)
        })
        return () => { cancelled = true }
      }, [open])

      const onToggleMenu = useCallback(() => {
        setOpen(prev => {
          const next = !prev
          if (!next) setConfirming('')
          else setStatus({ tone: '', text: '' })
          return next
        })
      }, [])

      const onReloadPage = useCallback(() => {
        setBusy('reload')
        setConfirming('')
        window.location.reload()
      }, [])

      const onLifecycleAction = useCallback(async action => {
        if (busy !== '') return
        if (lifecycle.capabilities[action]?.supported !== true) return
        if (confirming !== action) {
          setConfirming(action)
          setStatus({ tone: '', text: '' })
          return
        }
        setBusy(action)
        setConfirming('')
        setStatus({ tone: '', text: action === 'restart' ? '正在重启 DSH…' : '正在关闭 DSH…' })
        try {
          const res = await fetch(hostRouteUrl('powertoys/lifecycle'), {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action }),
          })
          const body = await res.json().catch(() => ({}))
          if (!res.ok) {
            setBusy('')
            setStatus({
              tone: 'warn',
              text: body.message || `操作失败（HTTP ${res.status}）`,
            })
            return
          }
          if (body.dryRun === true) {
            setBusy('')
            setStatus({
              tone: '',
              text: body.message || `演练模式：已拦截${action === 'restart' ? '重启' : '关闭'}操作。`,
            })
            return
          }
          setStatus({
            tone: '',
            text: action === 'restart'
              ? '已发出重启指令，窗口即将重新打开…'
              : '已发出关闭指令，服务即将退出…',
          })
          // Never leave buttons permanently greyed out if the OS/app failed to close.
          if (recoveryTimerRef.current !== null) clearTimeout(recoveryTimerRef.current)
          recoveryTimerRef.current = setTimeout(() => {
            recoveryTimerRef.current = null
            setBusy('')
            setStatus({
              tone: 'warn',
              text: action === 'restart'
                ? '未检测到窗口自动重启，可重试或从托盘手动重启'
                : '未检测到窗口自动关闭，可重试或从托盘退出',
            })
          }, 10000)
        } catch (error) {
          setBusy('')
          setStatus({ tone: 'warn', text: `操作失败：${String(error?.message ?? error)}` })
        }
      }, [busy, confirming, lifecycle])

      if (!enabled || hubMode) return null

      const restartSupported = lifecycle.capabilities.restart.supported === true
      const quitSupported = lifecycle.capabilities.quit.supported === true
      const restartReason = lifecycle.capabilities.restart.reason || '仅桌面端支持'
      const quitReason = lifecycle.capabilities.quit.reason || ''
      const modeLabel = lifecycle.mode === 'desktop'
        ? '桌面端'
        : lifecycle.mode === 'stale'
          ? '需重启生效'
          : 'Web 端'

      return React.createElement('div', {
        ref: wrapRef,
        className: 'dsh-powertoys-menu-wrap',
        'data-pt-flight-id': 'reload',
        style: concealed ? { visibility: 'hidden' } : undefined,
      },
        React.createElement('button', {
          type: 'button',
          className: 'dsh-powertoys-icon',
          title: '刷新 / 重启 / 关闭 DSH',
          'aria-label': '刷新与控制菜单',
          'aria-haspopup': 'menu',
          'aria-expanded': open ? 'true' : 'false',
          'data-role': 'reload-menu-trigger',
          'data-open': open ? 'true' : 'false',
          'data-busy': busy !== '' ? 'true' : 'false',
          onClick: onToggleMenu,
        }, React.createElement(ReloadIcon)),

        !open
          ? null
          : React.createElement('div', {
            className: 'dsh-powertoys-glass-popover dsh-powertoys-glass-menu',
            role: 'menu',
            'aria-label': 'DSH 刷新与电源控制',
            'data-role': 'reload-menu',
          },
            React.createElement('div', { className: 'dsh-powertoys-glass-head' },
              React.createElement('span', { className: 'dsh-powertoys-glass-title' }, '界面与进程'),
              React.createElement('span', { className: 'dsh-powertoys-glass-pill' }, modeLabel),
            ),

            React.createElement('button', {
              type: 'button',
              role: 'menuitem',
              className: 'dsh-powertoys-menu-item',
              'data-role': 'reload-action-refresh',
              onClick: onReloadPage,
            },
              React.createElement('span', { className: 'dsh-powertoys-menu-ico' }, React.createElement(ReloadIcon)),
              React.createElement('span', { className: 'dsh-powertoys-menu-copy' },
                React.createElement('b', null, '刷新页面'),
                React.createElement('small', null, '重新拉取页面文档与插件清单'),
              ),
            ),

            React.createElement('button', {
              type: 'button',
              role: 'menuitem',
              className: 'dsh-powertoys-menu-item',
              'data-role': 'reload-action-restart',
              'data-confirm': confirming === 'restart' ? 'true' : 'false',
              disabled: !restartSupported || busy !== '',
              title: restartSupported ? '温和关闭并重新启动 DSH 桌面端' : restartReason,
              onClick: () => { void onLifecycleAction('restart') },
            },
              React.createElement('span', { className: 'dsh-powertoys-menu-ico' }, React.createElement(RestartIcon)),
              React.createElement('span', { className: 'dsh-powertoys-menu-copy' },
                React.createElement('b', null, confirming === 'restart' ? '确认重启 DSH？' : '重启 DSH'),
                React.createElement('small', null,
                  !restartSupported
                    ? restartReason
                    : confirming === 'restart'
                      ? '再次点击将重启应用，请留意未完成任务'
                      : '关闭当前窗口并自动重新打开'),
              ),
            ),

            React.createElement('button', {
              type: 'button',
              role: 'menuitem',
              className: 'dsh-powertoys-menu-item',
              'data-role': 'reload-action-quit',
              'data-danger': 'true',
              'data-confirm': confirming === 'quit' ? 'true' : 'false',
              disabled: !quitSupported || busy !== '',
              title: quitSupported ? undefined : quitReason,
              onClick: () => { void onLifecycleAction('quit') },
            },
              React.createElement('span', { className: 'dsh-powertoys-menu-ico' }, React.createElement(PowerIcon)),
              React.createElement('span', { className: 'dsh-powertoys-menu-copy' },
                React.createElement('b', null, confirming === 'quit' ? '确认关闭 DSH？' : '关闭 DSH'),
                React.createElement('small', null,
                  !quitSupported
                    ? quitReason
                    : confirming === 'quit'
                      ? '再次点击立即退出，请确认没有运行中长任务'
                      : lifecycle.mode === 'desktop' ? '优雅关闭桌面端主进程' : '优雅停止当前 DSH Web 服务'),
              ),
            ),

            status.text === ''
              ? null
              : React.createElement('div', {
                className: 'dsh-powertoys-menu-status',
                'data-tone': status.tone,
                'data-role': 'reload-menu-status',
              }, status.text),
          ),
      )
    }

    // ==== src/client/modules/find.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Module ③: In-conversation find bar, CSS Highlight API painting, and shortcuts (`find`).
     */
    /* ---------------- in-conversation find ---------------- */

    const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'svg'])

    /**
     * The chat's own scrollport, used for SCROLLING only.
     *
     * It is NOT a valid search root: the composer seat is a sibling of the chat
     * column inside this same scroll body, so walking its text also matches
     * whatever the user is currently typing (measured: 1 of 23 hits landed in
     * the composer). Search uses {@link findChatColumn} instead.
     * @returns the scrollable chat container, or null.
     */
    function findScroller() {
      const column = findChatColumn()
      if (column === null) return null
      let el = column.parentElement
      while (el !== null && el !== document.documentElement) {
        const style = getComputedStyle(el)
        if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 8) {
          return el
        }
        el = el.parentElement
      }
      return null
    }

    /**
     * The chat column itself — the only element whose text is conversation
     * content. The composer, the sidebar and the shell chrome are all outside it.
     * @returns the chat column, or null while no conversation is mounted.
     */
    function findChatColumn() {
      return document.querySelector('[data-chat-flow]:not([data-step-process-content])')
        ?? document.querySelector('[data-chat-flow]')
    }

    /**
     * Whether a text node is actually visible to the reader.
     *
     * `getClientRects()` is NOT enough: a collapsed reasoning block clips its
     * body with an ancestor's overflow/max-height, and the text still reports
     * two client rects. Measured on a real collapsed think row:
     * `rects: 2, height: 17, checkVisibility: false`. Searching that text made
     * the counter promise hits the reader could never see, and navigation then
     * "did nothing" for several presses.
     *
     * `checkVisibility` is the authority when present; the rect check stays as
     * the fallback for older engines.
     * @param node - candidate text node.
     * @returns whether at least part of it is rendered and visible.
     */
    function isVisibleText(node) {
      const parent = node.parentElement
      if (parent === null) return false
      if (typeof parent.checkVisibility === 'function') {
        if (!parent.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })) return false
      }
      const range = document.createRange()
      range.selectNodeContents(node)
      const rects = range.getClientRects()
      for (const rect of rects) {
        if (rect.height > 0 && rect.width > 0) return true
      }
      return false
    }

    // Per-root cached list of searchable text nodes so typing in the find bar does
    // not re-walk the entire DOM tree on every keystroke. Invalidated whenever the
    // MutationObserver bumps `textNodeCacheGeneration`.
    let textNodeCacheGeneration = 0
    const textNodeCache = new WeakMap() // Element -> { generation, nodes }

    function invalidateTextNodeCache() {
      textNodeCacheGeneration += 1
    }

    function getSearchableTextNodes(root) {
      if (root === null) return []
      const cached = textNodeCache.get(root)
      if (cached && cached.generation === textNodeCacheGeneration) {
        return cached.nodes
      }
      const nodes = []
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement
          if (parent === null) return NodeFilter.FILTER_REJECT
          if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT
          if (parent.closest('.dsh-powertoys-bar') !== null) return NodeFilter.FILTER_REJECT
          if ((node.nodeValue ?? '').trim() === '') return NodeFilter.FILTER_REJECT
          return NodeFilter.FILTER_ACCEPT
        },
      })
      let node = walker.nextNode()
      while (node !== null) {
        nodes.push(node)
        node = walker.nextNode()
      }
      textNodeCache.set(root, { generation: textNodeCacheGeneration, nodes })
      return nodes
    }

    /**
     * Create a lightweight range for `CSS.highlights`.
     * Uses `StaticRange` when available so Chromium does not pay live DOM-mutation
     * tracking overhead for hundreds of background highlights; geometry callers
     * materialize a single live `Range` on demand via `toLiveRange()`.
     */
    function createHighlightRange(node, startOffset, endOffset) {
      const StaticRangeCtor = typeof window !== 'undefined' ? window.StaticRange : undefined
      if (typeof StaticRangeCtor === 'function') {
        try {
          return new StaticRangeCtor({
            startContainer: node,
            startOffset,
            endContainer: node,
            endOffset,
          })
        } catch {
          // Fall back to live Range below.
        }
      }
      const range = document.createRange()
      range.setStart(node, startOffset)
      range.setEnd(node, endOffset)
      return range
    }

    /** Convert a `StaticRange` (which has no `getBoundingClientRect`) into a live `Range`. */
    function toLiveRange(range) {
      if (range === null || range === undefined) return null
      if (typeof range.getBoundingClientRect === 'function') return range
      try {
        const live = document.createRange()
        live.setStart(range.startContainer, range.startOffset)
        live.setEnd(range.endContainer, range.endOffset)
        return live
      } catch {
        return null
      }
    }

    /**
     * Collect every painted match of `query` inside `root`, in document order.
     * @param root - scope element.
     * @param query - literal needle (case-insensitive).
     * @param limit - hard cap so a one-letter query cannot freeze the tab.
     * @returns ranges, ready for the CSS Custom Highlight API.
     */
    function collectRanges(root, query, limit) {
      const ranges = []
      if (root === null || query === '') return ranges
      const needle = query.toLowerCase()
      const nodes = getSearchableTextNodes(root)
      for (let i = 0; i < nodes.length && ranges.length < limit; i += 1) {
        const node = nodes[i]
        if (node.isConnected === false) continue
        const haystack = (node.nodeValue ?? '').toLowerCase()
        if (haystack.includes(needle) && isVisibleText(node)) {
          let from = haystack.indexOf(needle)
          while (from !== -1 && ranges.length < limit) {
            ranges.push(createHighlightRange(node, from, from + needle.length))
            from = haystack.indexOf(needle, from + needle.length)
          }
        }
      }
      return ranges
    }

    /**
     * Painter for the matches; `current` also gets its own later-registered
     * highlight so it can be styled differently.
     *
     * The API is read off `window` explicitly, never as a bare `CSS`: inside the
     * plugin module scope a bare `CSS` resolves to something other than the
     * `window.CSS` namespace (verified — `CSS.highlights` read as undefined there
     * while `window.CSS.highlights` worked in the same document).
     * @param ranges - match ranges in document order.
     * @param current - index of the focused match.
     * @returns whether the runtime can paint at all.
     */
    function paint(ranges, current) {
      const api = typeof window !== 'undefined' ? window.CSS : undefined
      const HighlightCtor = typeof window !== 'undefined' ? window.Highlight : undefined
      if (api === undefined || api === null || api.highlights === undefined || typeof HighlightCtor !== 'function') {
        return false
      }
      if (ranges.length === 0) {
        api.highlights.delete(HIGHLIGHT_ALL)
        api.highlights.delete(HIGHLIGHT_CURRENT)
        return true
      }
      // A runtime can expose the API and still refuse a range (a detached node
      // between re-renders). Paint is decoration: swallowing that keeps the
      // counter and navigation working instead of blanking the bar.
      try {
        api.highlights.set(HIGHLIGHT_ALL, new HighlightCtor(...ranges))
        const one = ranges[current]
        if (one === undefined) api.highlights.delete(HIGHLIGHT_CURRENT)
        else api.highlights.set(HIGHLIGHT_CURRENT, new HighlightCtor(one))
      } catch {
        return false
      }
      return true
    }

    /** Nearest scrollable ancestor of `node` that is not `stopAt`. */
    function innerScroller(node, stopAt) {
      let el = node instanceof Element ? node : node?.parentElement ?? null
      while (el !== null && el !== stopAt && el !== document.documentElement) {
        const style = getComputedStyle(el)
        if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 4) {
          return el
        }
        el = el.parentElement
      }
      return null
    }

    /**
     * Centre `range` inside one scrollport.
     * @param scroller - the scrollport to move.
     * @param range - match to centre.
     * @param smooth - animate.
     */
    function centreIn(scroller, range, smooth) {
      const live = toLiveRange(range)
      if (live === null) return
      const rect = live.getBoundingClientRect()
      const box = scroller.getBoundingClientRect()
      if (rect.height === 0 && rect.width === 0) return
      // Release the app's follow pin. Its reading policy only needs the gesture
      // to have happened; `deltaY: 0` carries no scrolling of its own.
      scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: 0, bubbles: true, cancelable: true }))
      const desired = scroller.scrollTop + (rect.top - box.top) - (box.height - rect.height) / 2
      const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
      const clamped = Math.max(0, Math.min(desired, max))
      if (smooth) scroller.scrollTo({ top: clamped, behavior: 'smooth' })
      else scroller.scrollTop = clamped
    }

    /**
     * Bring one range into view, handling BOTH scrollports it can sit in.
     *
     * The chat has its own scrollport, and a match can also be buried inside a
     * nested one — a Markdown table gets `overflow: auto` and its own scroll
     * box, so centring the chat alone leaves the hit clipped inside the table.
     * Innermost first, then the chat, because moving the inner box changes what
     * the outer measurement should centre on.
     *
     * A bare `scrollTop` write does not survive a frame in this shell: the chat
     * restores its pinned position unless its reading policy saw a reader
     * gesture. `centreIn` dispatches one before writing.
     *
     * `scrollIntoView` is not used: it walks every scrollable ancestor and the
     * shell nests several, so it would drag the outer panel along.
     *
     * @param container - the chat scrollport.
     * @param range - the match to reveal.
     * @param smooth - animate (pointer navigation animates; a re-scan
     * correction does not).
     * @returns whether the chat scrollport was repositioned.
     */
    function reveal(container, range, smooth) {
      if (container === null || range === null) return false
      const inner = innerScroller(range.startContainer, container)
      if (inner !== null) centreIn(inner, range, smooth)
      centreIn(container, range, smooth)
      return true
    }

    function summarizeOutlineText(el, fallback) {
      const raw = String(el?.innerText ?? el?.textContent ?? '')
        .replace(/\s+/g, ' ')
        .trim()
      if (!raw) return fallback
      return raw.length > 58 ? `${raw.slice(0, 57)}…` : raw
    }

    function isNestedInAny(el, accepted) {
      for (const parent of accepted) {
        if (parent !== el && typeof parent.contains === 'function' && parent.contains(el)) {
          return true
        }
      }
      return false
    }

    function isInsidePowerToysChrome(el) {
      if (el === null || el === undefined || typeof el.closest !== 'function') return false
      return el.closest('.dsh-powertoys-find-wrap, .dsh-powertoys-alarm-card, .dsh-powertoys-tray, .dsh-powertoys-glass-popover') !== null
    }

    /**
     * Scan the active chat column for conversation outline anchors:
     *   - user questions (`[data-chat-flow-kind="user"]` / `[data-role="user"]`)
     *   - tool / runtime error cards (`[data-tool-status="error"]` / `[data-error="true"]` / `[role="alert"]`)
     */
    function collectOutlineItems(root) {
      if (root === null || root === undefined || typeof root.querySelectorAll !== 'function') return []
      const items = []

      const userEls = []
      const userCandidates = Array.from(root.querySelectorAll(
        '[data-chat-flow-kind="user"], [data-role="user"], [data-message-role="user"]',
      ))
      for (const el of userCandidates) {
        if (isInsidePowerToysChrome(el) || isNestedInAny(el, userEls)) continue
        userEls.push(el)
        items.push({
          kind: 'question',
          index: userEls.length,
          tag: `#${userEls.length}`,
          label: summarizeOutlineText(el, `第 ${userEls.length} 轮提问`),
          el,
          flowKey: el.getAttribute?.('data-chat-flow-key') || el.getAttribute?.('data-chat-anchor-key') || '',
        })
      }

      const errEls = []
      const errCandidates = Array.from(root.querySelectorAll(
        '[data-tool-status="error"], [data-status="error"], [data-error="true"], [data-is-error="true"], [role="alert"]',
      ))
      for (const el of errCandidates) {
        if (isInsidePowerToysChrome(el) || isNestedInAny(el, errEls)) continue
        errEls.push(el)
        const toolName = el.getAttribute?.('data-tool')
          || el.getAttribute?.('data-tool-name')
          || el.closest?.('[data-tool]')?.getAttribute?.('data-tool')
          || ''
        const summary = summarizeOutlineText(el, toolName ? `${toolName} 执行报错` : '执行报错')
        const label = toolName && !summary.toLowerCase().includes(toolName.toLowerCase())
          ? `${toolName}: ${summary}`
          : summary
        items.push({
          kind: 'error',
          index: errEls.length,
          tag: `报错 ${errEls.length}`,
          label,
          el,
          flowKey: el.getAttribute?.('data-chat-flow-key') || el.getAttribute?.('data-chat-anchor-key') || '',
        })
      }

      // Keep chronological order across interleaved questions and errors.
      items.sort((a, b) => {
        if (a.el === b.el) return 0
        if (typeof a.el?.compareDocumentPosition === 'function') {
          const pos = a.el.compareDocumentPosition(b.el)
          if (pos & 4) return -1
          if (pos & 2) return 1
        }
        return 0
      })

      return items
    }

    let outlineFlashTimer = null
    let outlineFlashedEl = null

    function jumpToOutlineItem(item) {
      let target = item?.el ?? null
      if ((target === null || target.isConnected === false) && item?.flowKey) {
        const col = findChatColumn() ?? document.body
        if (col !== null && typeof col.querySelector === 'function') {
          const escaped = item.flowKey.replace(/["\\]/g, '\\$&')
          target = col.querySelector(`[data-chat-flow-key="${escaped}"], [data-chat-anchor-key="${escaped}"]`)
        }
      }
      if (target === null) return

      const scroller = findScroller()
      if (scroller !== null && typeof target.getBoundingClientRect === 'function' && typeof scroller.getBoundingClientRect === 'function') {
        const rect = target.getBoundingClientRect()
        const box = scroller.getBoundingClientRect()
        const top = scroller.scrollTop + (rect.top - box.top) - Math.max(48, Math.round(scroller.clientHeight * 0.25))
        scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
      } else if (typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }

      if (outlineFlashedEl !== null) {
        outlineFlashedEl.classList?.remove('dsh-powertoys-outline-flash')
        outlineFlashedEl.removeAttribute?.('data-flash-kind')
      }
      clearTimeout(outlineFlashTimer)
      if (target.classList !== undefined) {
        target.classList.remove('dsh-powertoys-outline-flash')
        void target.offsetWidth
        if (item.kind === 'error') target.setAttribute?.('data-flash-kind', 'error')
        else target.removeAttribute?.('data-flash-kind')
        target.classList.add('dsh-powertoys-outline-flash')
        outlineFlashedEl = target
        outlineFlashTimer = setTimeout(() => {
          target.classList?.remove('dsh-powertoys-outline-flash')
          target.removeAttribute?.('data-flash-kind')
          if (outlineFlashedEl === target) outlineFlashedEl = null
        }, 1250)
      }
    }

    function renderHighlightedSnippet(snippet, query) {
      const text = String(snippet ?? '')
      const q = String(query ?? '').trim()
      if (!q) return text
      const lower = text.toLowerCase()
      const qLower = q.toLowerCase()
      const idx = lower.indexOf(qLower)
      if (idx === -1) return text
      return [
        text.slice(0, idx),
        React.createElement('mark', { key: 'm', className: 'dsh-powertoys-cross-mark' }, text.slice(idx, idx + q.length)),
        text.slice(idx + q.length),
      ]
    }

    function FindBar({ openSession, getSessionMeta, loadSessionHistory } = {}) {
      const enabled = useFeatureEnabled('find')
      const findPrefs = useFindPrefs()
      const bookmarks = useBookmarks()
      const outlineAllowed = enabled && findPrefs.outlineEnabled !== false
      const [open, setOpen] = useState(false)
      const [outlineOpen, setOutlineOpen] = useState(false)
      const [crossOpen, setCrossOpen] = useState(false)
      const [crossIncludeArchived, setCrossIncludeArchived] = useState(true)
      const [crossItems, setCrossItems] = useState([])
      const [crossBusy, setCrossBusy] = useState(false)
      const [crossError, setCrossError] = useState('')
      const [crossHasMore, setCrossHasMore] = useState(false)
      const [expandedCrossId, setExpandedCrossId] = useState('')
      const [jumpStatus, setJumpStatus] = useState('')
      const [outlineFilter, setOutlineFilter] = useState('all')
      const [query, setQuery] = useState('')
      const [index, setIndex] = useState(0)
      const [count, setCount] = useState(0)
      // True when `[data-chat-flow]` no longer matches and the search fell back to
      // the whole body — a signal that this DSH version moved the chat column.
      const [scopeFallback, setScopeFallback] = useState(false)
      const [wholePage, setWholePage] = useState(false)
      const [paintable, setPaintable] = useState(true)
      const [revision, setRevision] = useState(0)
      // Bumped only by an explicit navigation (step, new query, opening a bar
      // with a seed). Scrolling is driven by this counter alone, so a re-scan
      // caused by the reader's own scrolling cannot pull the view back.
      const [navigation, setNavigation] = useState(0)
      const queryRef = useRef('')
      queryRef.current = query
      const inputRef = useRef(null)
      const rangesRef = useRef([])
      const openSessionRef = useRef(openSession)
      const getSessionMetaRef = useRef(getSessionMeta)
      const loadSessionHistoryRef = useRef(loadSessionHistory)
      const jumpTokenRef = useRef(0)
      openSessionRef.current = openSession
      getSessionMetaRef.current = getSessionMeta
      loadSessionHistoryRef.current = loadSessionHistory

      // The shortcut and the header button both publish this event; a seed
      // carries the text the user already had selected, so opening the bar over
      // a highlighted phrase searches for it immediately.
      useEffect(() => {
        if (!enabled) return undefined
        const onOpen = event => {
          if (!isFeatureEnabled('find')) return
          const seed = typeof event.detail?.seed === 'string' ? event.detail.seed : ''
          setOpen(true)
          if (event.detail?.openOutline === true && outlineAllowed) {
            setOutlineOpen(true)
            setRevision(value => value + 1)
          }
          if (seed !== '') {
            setQuery(seed)
            setIndex(0)
          }
          // Opening is a navigation: centre the first (or seeded) hit once.
          setNavigation(value => value + 1)
        }
        window.addEventListener(FIND_OPEN_EVENT, onOpen)
        return () => window.removeEventListener(FIND_OPEN_EVENT, onOpen)
      }, [enabled, outlineAllowed])

      // Toggling the find module off closes the bar immediately and clears
      // any painted CSS Custom Highlights without requiring a reload.
      useEffect(() => {
        if (enabled) return
        if (open) setOpen(false)
        if (outlineOpen) setOutlineOpen(false)
        if (crossOpen) setCrossOpen(false)
        rangesRef.current = []
        paint([], 0)
      }, [enabled, open, outlineOpen, crossOpen])

      // Debounced cross-session full-text search via `/powertoys/search` (reuses
      // DSH's native `sessionQuery`, including archived sessions and body text).
      useEffect(() => {
        if (!enabled || !open || !crossOpen) return undefined
        const q = query.trim()
        if (!q) {
          setCrossItems([])
          setCrossBusy(false)
          setCrossError('')
          setCrossHasMore(false)
          return undefined
        }
        let cancelled = false
        setCrossBusy(true)
        setCrossError('')
        const timer = setTimeout(async () => {
          try {
            const params = new URLSearchParams({ q, limit: '25' })
            const res = await fetch(hostRouteUrl(`powertoys/search?${params.toString()}`))
            if (cancelled) return
            if (!res.ok) {
              setCrossItems([])
              setCrossError(res.status === 404 ? '请重启 DSH 以启用跨会话搜索后端路由' : `搜索失败（HTTP ${res.status}）`)
              setCrossBusy(false)
              return
            }
            const body = await res.json().catch(() => null)
            if (cancelled) return
            if (body && Array.isArray(body.items)) {
              const enriched = []
              for (const raw of body.items) {
                const meta = typeof getSessionMetaRef.current === 'function'
                  ? getSessionMetaRef.current(raw.sessionId)
                  : null
                const realTitle = (meta?.title || '').trim()
                enriched.push({
                  ...raw,
                  title: realTitle || (raw.title && raw.title !== '未命名会话' ? raw.title : (raw.snippet ? raw.snippet.replace(/^…/, '').slice(0, 32) : '未命名会话')),
                  archived: meta ? meta.archived === true : raw.archived === true,
                })
              }
              setCrossItems(enriched)
              setCrossHasMore(body.hasMore === true)
              // Cold-session scanning needs `zlib.zstdDecompressSync`. When the
              // runtime lacks it, only open sessions are searchable and an empty
              // result would otherwise read as "no matches anywhere".
              setCrossError(
                body.coldSearchSupported === false
                  ? '当前运行时不支持 zstd 解压，仅搜索已打开的会话（未打开的历史会话不参与）'
                  : '',
              )
            } else {
              setCrossItems([])
              setCrossError('跨会话搜索返回格式异常')
            }
          } catch {
            if (!cancelled) {
              setCrossItems([])
              setCrossError('跨会话搜索请求失败')
            }
          } finally {
            if (!cancelled) setCrossBusy(false)
          }
        }, 200)
        return () => {
          cancelled = true
          clearTimeout(timer)
        }
      }, [enabled, open, crossOpen, query])

      // Disabling the outline sub-toggle closes only the outline drawer while
      // keeping in-conversation find running undisturbed.
      useEffect(() => {
        if (!outlineAllowed && outlineOpen) setOutlineOpen(false)
      }, [outlineAllowed, outlineOpen])

      /**
       * Outline items plus the selector-mismatch signal, computed in ONE DOM pass.
       *
       * `[data-chat-flow]` is a host implementation detail. When it stops matching
       * the outline falls back to the whole body, which may still find nodes — the
       * user then sees an outline that works but is not scoped to the conversation,
       * or an empty drawer, with no clue the plugin is out of step with this DSH
       * version. `scopeFallback` reports that, and is only true when the fallback
       * actually found conversation nodes: an empty page stays silent.
       *
       * Scanning twice (once for items, once for the flag) would double the DOM
       * walk on every mutation, so both come out of this one computation.
       */
      const outlineScan = useMemo(() => {
        if (!enabled || !open || !outlineAllowed || !outlineOpen) {
          return { items: [], scopeFallback: false }
        }
        const column = findChatColumn()
        if (column !== null) return { items: collectOutlineItems(column), scopeFallback: false }
        const fallbackItems = collectOutlineItems(document.body)
        return { items: fallbackItems, scopeFallback: fallbackItems.length > 0 }
      }, [enabled, open, outlineAllowed, outlineOpen, revision])
      const outlineItems = outlineScan.items
      const outlineScopeFallback = outlineScan.scopeFallback

      useEffect(() => {
        if (!enabled || !open) return undefined
        const el = inputRef.current
        if (el !== null) {
          el.focus()
          el.select()
        }
        return undefined
      }, [enabled, open])

      // Re-collect whenever the flow mutates (a streaming reply, a new turn) so
      // the count never describes a stale DOM. Debounced: a token stream fires
      // mutations far faster than anyone can read a counter.
      useEffect(() => {
        if (!enabled || !open) return undefined
        let timer
        const observer = new MutationObserver(() => {
          invalidateTextNodeCache()
          clearTimeout(timer)
          timer = setTimeout(() => setRevision(value => value + 1), 220)
        })
        observer.observe(document.body, { childList: true, subtree: true, characterData: true })
        return () => {
          clearTimeout(timer)
          observer.disconnect()
        }
      }, [enabled, open])

      // Collect, paint, and reveal in ONE effect.
      //
      // Splitting them (collect on [query, revision], reveal on [index]) breaks
      // as soon as the flow mutates: scrolling itself lazy-loads more history,
      // which changes the match list while `index` stays put, so the reveal
      // would run against the previous array and leave the focused hit
      // thousands of pixels off screen (measured: -2576 px).
      useEffect(() => {
        if (!enabled || !open || crossOpen) {
          rangesRef.current = []
          setCount(0)
          setScopeFallback(false)
          paint([], 0)
          return
        }
        // Search scope is the CHAT COLUMN, never its scroll body: the composer
        // lives in the same scroll body, so using it matched the user's draft.
        const column = wholePage ? null : findChatColumn()
        const root = wholePage ? document.body : (column ?? document.body)
        const ranges = collectRanges(root, query, 2000)
        // Selector-mismatch signal: `[data-chat-flow]` is a host implementation
        // detail. When it stops matching, the fallback searches the whole body —
        // which can still find hits — so the user would see results in the wrong
        // places (sidebar, composer) or none at all, with no clue that the plugin
        // is out of step with this DSH version. Report it only when the fallback
        // actually matched something: an empty page has no conversation either way.
        setScopeFallback(!wholePage && column === null && ranges.length > 0)
        rangesRef.current = ranges
        setCount(ranges.length)
        const next = ranges.length === 0 ? 0 : Math.min(index, ranges.length - 1)
        if (next !== index) {
          setIndex(next)
          return
        }
        setPaintable(paint(ranges, next))
        // Deliberately NO reveal here. `revision` bumps on every DOM mutation —
        // including the paging that scrolling itself triggers — so revealing on
        // it re-centres the hit continuously and the reader cannot scroll away.
        // Only `navigation` (an explicit step, a new query, or the bar opening)
        // is allowed to move the viewport.
      }, [enabled, open, crossOpen, query, wholePage, revision, index])

      const close = useCallback(() => {
        jumpTokenRef.current += 1
        setJumpStatus('')
        setOpen(false)
        setOutlineOpen(false)
        setCrossOpen(false)
        invalidateTextNodeCache()
        paint([], 0)
        rangesRef.current = []
        // Manually closing FindBar must dismiss workspace-search auto-open for
        // the current sidebar query until the user actually changes it.
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
          try {
            window.dispatchEvent(new CustomEvent(FIND_DISMISS_EVENT, {
              detail: { query: String(queryRef.current ?? '') },
            }))
          } catch { /* ignore */ }
        }
      }, [])

      const totalRef = useRef(0)

      const step = useCallback(direction => {
        setIndex(current => {
          const total = rangesRef.current.length
          if (total === 0) {
            totalRef.current = 0
            return 0
          }
          // The match list GROWS underneath us as scrolling lazily loads older
          // history. Wrapping there is wrong: the reader pressed "next" at hit
          // 4 of 4 because that was the end a moment ago, and wrapping to 0
          // teleports them to the bottom of a list they never saw. Only wrap
          // around a list that did not change since the previous step.
          const grew = total > totalRef.current
          totalRef.current = total
          const next = current + direction
          if (next < 0) return total - 1
          if (next >= total) return grew ? total - 1 : 0
          return next
        })
        setNavigation(value => value + 1)
      }, [])

      // The one place that scrolls. Runs on an explicit navigation only, never on
      // a re-scan, so the reader's own scrolling is never fought.
      //
      // One corrective re-check follows, because a query change can force the
      // chat to lazily load history, which shifts everything the first reveal
      // measured. The correction is abandoned the moment the reader scrolls, so
      // it can never pull the viewport back out from under them.
      const readerMovedRef = useRef(false)
      const indexRef = useRef(index)
      indexRef.current = index
      useEffect(() => {
        if (!enabled || !open || navigation === 0) return undefined
        const container = wholePage ? document.scrollingElement : (findScroller() ?? findChatColumn())
        reveal(container, rangesRef.current[indexRef.current] ?? null, true)
        if (container === null) return undefined
        const generation = navigation
        readerMovedRef.current = false
        const markMoved = () => { readerMovedRef.current = true }
        container.addEventListener('wheel', markMoved, { passive: true })
        container.addEventListener('touchstart', markMoved, { passive: true })
        const timer = setTimeout(() => {
          if (readerMovedRef.current) return
          if (generation !== navigation) return
          const target = rangesRef.current[indexRef.current] ?? null
          if (target === null) return
          const rect = target.getBoundingClientRect()
          const box = container.getBoundingClientRect()
          if (rect.bottom >= box.top && rect.top <= box.bottom) return
          reveal(container, target, false)
        }, 420)
        return () => {
          clearTimeout(timer)
          container.removeEventListener('wheel', markMoved)
          container.removeEventListener('touchstart', markMoved)
        }
      }, [enabled, open, navigation])

      const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks])
      const outlineWithKeys = useMemo(
        () => outlineItems.map(item => ({
          ...item,
          bookmarkKey: item.flowKey || `${item.kind}:${String(item.label || '').slice(0, 64)}`,
        })),
        [outlineItems],
      )

      if (!enabled || !open) return null

      const onKeyDown = event => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          close()
          return
        }
        if (event.key === 'Enter') {
          event.preventDefault()
          step(event.shiftKey ? -1 : 1)
          return
        }
        if (event.key === 'ArrowDown' || event.key === 'F3') {
          event.preventDefault()
          step(1)
          return
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          step(-1)
        }
      }

      const questionCount = outlineWithKeys.filter(item => item.kind === 'question').length
      const errorCount = outlineWithKeys.filter(item => item.kind === 'error').length
      const bookmarkCount = outlineWithKeys.filter(item => bookmarkSet.has(item.bookmarkKey)).length
      const visibleOutline = outlineFilter === 'all'
        ? outlineWithKeys
        : outlineFilter === 'bookmark'
          ? outlineWithKeys.filter(item => bookmarkSet.has(item.bookmarkKey))
          : outlineWithKeys.filter(item => item.kind === outlineFilter)

      const visibleCrossItems = crossIncludeArchived
        ? crossItems
        : crossItems.filter(item => !item.archived)

      return React.createElement('div', { className: 'dsh-powertoys-find-wrap' },
        React.createElement('div', {
          className: 'dsh-powertoys-bar',
          role: 'search',
          'aria-label': '在会话中查找',
          onKeyDown,
        },
          React.createElement('input', {
            ref: inputRef,
            type: 'text',
            value: query,
            placeholder: crossOpen
              ? '跨会话全文搜索（含正文与已归档）…'
              : (wholePage ? '在当前页面查找…' : '在当前会话中查找…'),
            'aria-label': '查找内容',
            onChange: event => {
              jumpTokenRef.current += 1
              setJumpStatus('')
              setQuery(event.target.value)
              setIndex(0)
              setNavigation(value => value + 1)
            },
          }),
          React.createElement('span', {
            className: 'dsh-powertoys-count',
            'data-empty': query !== '' && !jumpStatus && (crossOpen ? crossItems.length === 0 && !crossBusy : count === 0) ? 'true' : 'false',
            title: scopeFallback
              ? '未找到聊天区容器 [data-chat-flow]：已退回全页搜索，结果可能包含侧栏或输入框内容。当前 DSH 版本可能已更改该结构。'
              : (paintable ? undefined : '当前运行时没有 CSS Custom Highlight API：计数与跳转可用，高亮不可用'),
          }, query === ''
            ? ''
            : (crossOpen
                ? (crossBusy ? '搜…' : `${crossItems.length} 话`)
                : (jumpStatus || `${count === 0 ? 0 : index + 1}/${count}${scopeFallback ? ' · 全页' : ''}`))),
          React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-btn',
            title: '上一处（Shift+Enter / ↑）',
            disabled: crossOpen || count === 0,
            onClick: () => step(-1),
          }, '↑'),
          React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-btn',
            title: '下一处（Enter / ↓）',
            disabled: crossOpen || count === 0,
            onClick: () => step(1),
          }, '↓'),
          React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-scope',
            title: wholePage ? '只搜当前会话' : '搜整个页面',
            onClick: () => {
              setCrossOpen(false)
              setWholePage(value => !value)
              setIndex(0)
              setNavigation(value => value + 1)
            },
          }, wholePage ? '整页' : '会话'),
          React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-outline-btn',
            'data-powertoys-cross-toggle': 'true',
            'data-active': crossOpen ? 'true' : 'false',
            'aria-expanded': crossOpen ? 'true' : 'false',
            title: '跨会话全文搜索（搜全部会话正文与标题，点击直达并高亮）',
            onClick: () => {
              setCrossOpen(value => {
                const next = !value
                if (next) setOutlineOpen(false)
                return next
              })
              inputRef.current?.focus()
            },
          }, '跨会话'),
          outlineAllowed
            ? React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-outline-btn',
                'data-powertoys-outline-toggle': 'true',
                'data-active': outlineOpen ? 'true' : 'false',
                'aria-expanded': outlineOpen ? 'true' : 'false',
                title: '长会话大纲导航（跳提问 / 跳报错）',
                onClick: () => {
                  setOutlineOpen(value => {
                    const next = !value
                    if (next) setCrossOpen(false)
                    return next
                  })
                  setRevision(value => value + 1)
                },
              },
                React.createElement(OutlineIcon),
                '大纲',
              )
            : null,
          React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-btn',
            title: '关闭（Esc）',
            onClick: () => close(),
          }, '✕'),
        ),
        crossOpen
          ? React.createElement('div', {
              className: 'dsh-powertoys-glass-popover dsh-powertoys-outline-drawer dsh-powertoys-cross-drawer',
              role: 'region',
              'aria-label': '跨会话全文搜索结果',
              'data-powertoys-cross-drawer': 'true',
            },
              React.createElement('div', { className: 'dsh-powertoys-glass-head' },
                React.createElement('span', { className: 'dsh-powertoys-glass-title' }, '跨会话全文搜索'),
                React.createElement('span', { className: 'dsh-powertoys-glass-pill' },
                  crossBusy ? '检索中…' : `${visibleCrossItems.length}${crossHasMore ? '+' : ''} 条会话`),
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-outline-filter',
                  'data-active': crossIncludeArchived ? 'true' : 'false',
                  title: crossIncludeArchived ? '点击隐藏已归档会话' : '点击显示已归档会话',
                  onClick: () => setCrossIncludeArchived(v => !v),
                }, '含已归档'),
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-glass-close',
                  'aria-label': '关闭跨会话搜索',
                  onClick: () => setCrossOpen(false),
                }, '×'),
              ),
              crossError
                ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' }, crossError)
                : query.trim() === ''
                  ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' }, '输入关键词即可检索全部会话正文（含标题未包含与已归档会话）')
                  : crossBusy
                    ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' }, '正在检索历史会话…')
                    : visibleCrossItems.length === 0
                      ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' }, `未找到包含「${query.trim()}」的会话`)
                      : (() => {
        const jumpToCrossHit = async (item, specificMatch = null) => {
          const token = ++jumpTokenRef.current
          const targetQuery = query.trim()
          const targetSeq = Number.isFinite(specificMatch?.seq)
            ? Number(specificMatch.seq)
            : (Number.isFinite(item.matchSeq) ? Number(item.matchSeq) : null)
          const anchorPhrase = typeof specificMatch?.anchorPhrase === 'string'
            ? specificMatch.anchorPhrase.trim().toLowerCase()
            : ''
          const prevCol = findChatColumn()
          const prevColText = prevCol ? (prevCol.textContent || '').slice(0, 120) : ''
          if (typeof openSessionRef.current === 'function') {
            await openSessionRef.current(item.sessionId, item.archived === true)
          }
          setCrossOpen(false)
          setWholePage(false)
          setIndex(0)
          setJumpStatus('切换会话…')

          const wait = ms => new Promise(r => setTimeout(r, ms))
          const probeDomLoadOlderBtn = () => {
            const col = findChatColumn() ?? document.body
            const buttons = col.querySelectorAll('button')
            for (const btn of buttons) {
              const txt = (btn.textContent || '').trim()
              if (txt.includes('加载更早') || /load\s+older/i.test(txt)) {
                if (btn.disabled || txt.includes('正在加载') || /loading/i.test(txt)) {
                  return { status: 'busy', btn }
                }
                return { status: 'ready', btn }
              }
            }
            return { status: 'none', btn: null }
          }
          const pickBestHitIndex = hits => {
            if (!Array.isArray(hits) || hits.length === 0) return -1
            if (anchorPhrase) {
              for (let i = hits.length - 1; i >= 0; i -= 1) {
                const container = hits[i]?.startContainer?.parentElement?.closest?.('[data-chat-anchor-key], [data-reader-turn], [data-reader-anchor], p, div, li')
                  ?? hits[i]?.startContainer?.parentElement
                const txt = (container?.textContent || '').replace(/\s+/g, ' ').toLowerCase()
                if (txt.includes(anchorPhrase)) return i
              }
              return -1
            }
            return hits.length - 1
          }
          const focusMatchedHit = async (hits, chosenIdx) => {
            if (jumpTokenRef.current !== token) return
            setJumpStatus('')
            const targetIdx = chosenIdx >= 0 && chosenIdx < hits.length ? chosenIdx : Math.max(0, hits.length - 1)
            const hitRange = hits[targetIdx]
            const scroller = findScroller()
            if (scroller) {
              scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: 0, bubbles: true, cancelable: true }))
            }
            setIndex(targetIdx)
            setRevision(v => v + 1)
            await wait(70)
            if (jumpTokenRef.current !== token) return
            setNavigation(v => v + 1)
            const anchorEl = hitRange?.startContainer?.parentElement?.closest?.('[data-chat-anchor-key], [data-reader-turn], [data-reader-anchor]')
            if (anchorEl && anchorEl.classList) {
              anchorEl.classList.remove('dsh-powertoys-outline-flash')
              void anchorEl.offsetWidth
              anchorEl.classList.add('dsh-powertoys-outline-flash')
              setTimeout(() => anchorEl.classList.remove('dsh-powertoys-outline-flash'), 1800)
            }
          }

          const locateExactMatch = async () => {
            // 1. Wait until the target session FINISHES its initial cold load
            //    (not merely mounting a "正在读取会话…" placeholder before the
            //    "加载更早记录" button appears — fixes the "need 2 clicks" race!).
            let sawReadySession = false
            for (let i = 0; i < 28; i += 1) {
              await wait(i < 4 ? 60 : 85)
              if (jumpTokenRef.current !== token) return
              const curCol = findChatColumn()
              if (!curCol) continue
              const fullSample = (curCol.textContent || '').slice(0, 220)
              const stillLoadingPlaceholder = fullSample.includes('正在读取会话') || fullSample.trim().length < 8
              const switched = curCol !== prevCol || fullSample.slice(0, 120) !== prevColText || i >= 3
              if (!switched || stillLoadingPlaceholder) continue

              const initialHits = collectRanges(curCol, targetQuery, 2000)
              const matchedIdx = pickBestHitIndex(initialHits)
              if (matchedIdx !== -1) {
                await focusMatchedHit(initialHits, matchedIdx)
                return
              }
              const btnProbe = probeDomLoadOlderBtn()
              if (btnProbe.status === 'ready' || btnProbe.status === 'busy') {
                sawReadySession = true
                break
              }
              if (i >= 16) {
                sawReadySession = true
                break
              }
            }

            const loader = loadSessionHistoryRef.current
            let canUseApi = typeof loader === 'function'
            let hasMore = true

            // 2. Direct jump via `loadThrough(targetSeq)` if available
            if (canUseApi && targetSeq !== null) {
              setJumpStatus('跳载历史…')
              try {
                const res = await loader(item.sessionId, { mode: 'through', seq: targetSeq })
                if (res && res.ok === false) canUseApi = false
                else if (res && res.hasMore === false) hasMore = false
              } catch { /* fallback to paging loop */ }
              for (let k = 0; k < 12; k += 1) {
                await wait(110)
                if (jumpTokenRef.current !== token) return
                const col = findChatColumn() ?? document.body
                const hits = collectRanges(col, targetQuery, 2000)
                const matchedIdx = pickBestHitIndex(hits)
                if (matchedIdx !== -1) {
                  await focusMatchedHit(hits, matchedIdx)
                  return
                }
              }
            }

            // 3. Deterministic paging loop (API `loadOlder` or DOM "加载更早记录" button)
            for (let page = 1; page <= 45 && hasMore; page += 1) {
              if (jumpTokenRef.current !== token) return
              setJumpStatus(`翻历史 ${page}…`)
              let usedDom = false
              if (canUseApi) {
                try {
                  const res = await loader(item.sessionId, { mode: 'older' })
                  if (res?.ok) {
                    hasMore = res.hasMore !== false
                  } else {
                    canUseApi = false
                  }
                } catch {
                  canUseApi = false
                }
              }
              if (!canUseApi) {
                // Wait if initial cold load or previous page load is still in flight
                let probe = probeDomLoadOlderBtn()
                const waitLimit = (page === 1 && !sawReadySession) ? 24 : 42
                for (let w = 0; w < waitLimit && (probe.status === 'busy' || (page === 1 && probe.status === 'none' && w < 14)); w += 1) {
                  await wait(70)
                  if (jumpTokenRef.current !== token) return
                  const col = findChatColumn() ?? document.body
                  const quickHits = collectRanges(col, targetQuery, 2000)
                  const qIdx = pickBestHitIndex(quickHits)
                  if (qIdx !== -1) {
                    await focusMatchedHit(quickHits, qIdx)
                    return
                  }
                  probe = probeDomLoadOlderBtn()
                }
                if (probe.status !== 'ready') break
                probe.btn.click()
                usedDom = true
              }
              for (let k = 0; k < (usedDom ? 48 : 10); k += 1) {
                await wait(65)
                if (jumpTokenRef.current !== token) return
                const col = findChatColumn() ?? document.body
                const hits = collectRanges(col, targetQuery, 2000)
                const matchedIdx = pickBestHitIndex(hits)
                if (matchedIdx !== -1) {
                  await focusMatchedHit(hits, matchedIdx)
                  return
                }
                if (usedDom && k >= 2 && probeDomLoadOlderBtn().status !== 'busy') {
                  break
                }
              }
            }

            // If an exact anchorPhrase wasn't matched (e.g. text formatting split across nodes),
            // still focus any available match in the loaded conversation.
            if (jumpTokenRef.current !== token) return
            const finalCol = findChatColumn() ?? document.body
            const fallbackHits = collectRanges(finalCol, targetQuery, 2000)
            if (fallbackHits.length > 0) {
              await focusMatchedHit(fallbackHits, fallbackHits.length - 1)
              return
            }
            setRevision(v => v + 1)
            setNavigation(v => v + 1)
            setJumpStatus('已载完毕')
            setTimeout(() => {
              if (jumpTokenRef.current === token) setJumpStatus('')
            }, 2200)
          }
          void locateExactMatch()
        }

        return React.createElement('div', {
          className: 'dsh-powertoys-cross-drawer-list-wrap',
        },
          React.createElement('div', { className: 'dsh-powertoys-outline-list' },
            ...visibleCrossItems.map(item => {
              const subMatches = Array.isArray(item.matches) ? item.matches : []
              const totalHits = Number.isInteger(item.matchCount) && item.matchCount > 0 ? item.matchCount : subMatches.length
              const hasMulti = subMatches.length > 1
              const isExpanded = expandedCrossId === item.sessionId
              return React.createElement('div', {
                key: item.sessionId,
                className: 'dsh-powertoys-cross-group',
                'data-expanded': isExpanded ? 'true' : 'false',
              },
                React.createElement('div', { className: 'dsh-powertoys-cross-row-wrap' },
                  React.createElement('button', {
                    type: 'button',
                    className: 'dsh-powertoys-cross-row',
                    'data-powertoys-cross-item': item.sessionId,
                    onClick: () => { void jumpToCrossHit(item, subMatches[0] ?? null) },
                  },
                    React.createElement('div', { className: 'dsh-powertoys-cross-head' },
                      React.createElement('b', { className: 'dsh-powertoys-cross-title' }, item.title || '未命名会话'),
                      item.archived
                        ? React.createElement('span', { className: 'dsh-powertoys-cross-badge is-archived' }, '已归档·点此恢复并跳转')
                        : null,
                      item.workspace
                        ? React.createElement('span', { className: 'dsh-powertoys-cross-badge' }, item.workspace)
                        : null,
                    ),
                    React.createElement('div', { className: 'dsh-powertoys-cross-snippet' },
                      renderHighlightedSnippet(item.snippet, query),
                    ),
                  ),
                  hasMulti
                    ? React.createElement('button', {
                        type: 'button',
                        className: 'dsh-powertoys-cross-expand',
                        'data-expanded': isExpanded ? 'true' : 'false',
                        'data-powertoys-cross-expand': item.sessionId,
                        title: isExpanded ? '收起该会话内全部命中位置' : `展开查看该会话内的 ${totalHits} 处命中上下文`,
                        onClick: event => {
                          event.stopPropagation()
                          setExpandedCrossId(cur => (cur === item.sessionId ? '' : item.sessionId))
                        },
                      }, `${isExpanded ? '▾' : '▸'} ${totalHits} 处`)
                    : null,
                ),
                hasMulti && isExpanded
                  ? React.createElement('div', {
                      className: 'dsh-powertoys-cross-sublist',
                      'data-powertoys-cross-sublist': item.sessionId,
                    },
                      ...subMatches.map((m, mIdx) => React.createElement('button', {
                        key: `${item.sessionId}-m-${m.seq ?? mIdx}`,
                        type: 'button',
                        className: 'dsh-powertoys-cross-subrow',
                        onClick: () => { void jumpToCrossHit(item, m) },
                      },
                        React.createElement('span', { className: 'dsh-powertoys-cross-submeta' },
                          `${Number.isFinite(m.turn) ? `第 ${m.turn} 轮` : `#${mIdx + 1}`} · ${m.role === 'user' ? '提问' : '回复'}`,
                        ),
                        React.createElement('span', { className: 'dsh-powertoys-cross-subsnip' },
                          renderHighlightedSnippet(m.snippet, query),
                        ),
                      )),
                    )
                  : null,
              )
            }),
          ),
        )
                      })(),
            )
          : null,
        outlineAllowed && outlineOpen
          ? React.createElement('div', {
              className: 'dsh-powertoys-glass-popover dsh-powertoys-outline-drawer',
              role: 'region',
              'aria-label': '长会话大纲导航',
              'data-powertoys-outline-drawer': 'true',
            },
              React.createElement('div', { className: 'dsh-powertoys-glass-head' },
                React.createElement('span', { className: 'dsh-powertoys-glass-title' }, '会话大纲'),
                React.createElement('span', { className: 'dsh-powertoys-glass-pill' }, `${outlineItems.length} 项`),
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-glass-close',
                  'aria-label': '收起大纲',
                  onClick: () => setOutlineOpen(false),
                }, '×'),
              ),
              React.createElement('div', { className: 'dsh-powertoys-outline-filters' },
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-outline-filter',
                  'data-powertoys-outline-filter': 'all',
                  'data-active': outlineFilter === 'all' ? 'true' : 'false',
                  onClick: () => setOutlineFilter('all'),
                }, `全部 (${outlineItems.length})`),
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-outline-filter',
                  'data-powertoys-outline-filter': 'question',
                  'data-active': outlineFilter === 'question' ? 'true' : 'false',
                  onClick: () => setOutlineFilter('question'),
                }, `提问 (${questionCount})`),
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-outline-filter',
                  'data-powertoys-outline-filter': 'error',
                  'data-kind': 'error',
                  'data-active': outlineFilter === 'error' ? 'true' : 'false',
                  onClick: () => setOutlineFilter('error'),
                }, `报错 (${errorCount})`),
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-outline-filter',
                  'data-powertoys-outline-filter': 'bookmark',
                  'data-kind': 'bookmark',
                  'data-active': outlineFilter === 'bookmark' ? 'true' : 'false',
                  onClick: () => setOutlineFilter('bookmark'),
                }, `★ 书签 (${bookmarkCount})`),
              ),
              visibleOutline.length === 0
                ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' },
                    outlineScopeFallback
                      ? '未找到聊天区容器 [data-chat-flow]，无法定位提问与报错节点。当前 DSH 版本可能已更改该结构，请升级插件。'
                      : outlineFilter === 'bookmark'
                        ? '暂无书签，点右侧星标即可收藏关键节点'
                        : outlineFilter === 'error'
                          ? '当前已加载消息中无报错节点'
                          : '当前会话暂无可导航的提问或报错节点',
                  )
                : React.createElement('div', { className: 'dsh-powertoys-outline-list' },
                    ...visibleOutline.map((item, idx) => {
                      const starred = bookmarkSet.has(item.bookmarkKey)
                      return React.createElement('div', {
                        key: `${item.kind}-${item.index}-${idx}`,
                        className: 'dsh-powertoys-outline-row',
                        'data-starred': starred ? 'true' : 'false',
                      },
                        React.createElement('button', {
                          type: 'button',
                          className: 'dsh-powertoys-outline-item',
                          'data-powertoys-outline-item': item.kind,
                          'data-kind': item.kind,
                          title: item.label,
                          onClick: () => jumpToOutlineItem(item),
                        },
                          React.createElement('span', { className: 'dsh-powertoys-outline-tag' }, item.tag),
                          React.createElement('span', { className: 'dsh-powertoys-outline-text' }, item.label),
                        ),
                        React.createElement('button', {
                          type: 'button',
                          className: 'dsh-powertoys-outline-star',
                          'data-powertoys-outline-star': item.bookmarkKey,
                          'data-starred': starred ? 'true' : 'false',
                          'aria-label': starred ? '取消书签' : '收藏到书签',
                          title: starred ? '取消书签' : '收藏到书签',
                          onClick: () => bookmarksStore.toggle(item.bookmarkKey),
                        }, React.createElement(StarIcon, { filled: starred })),
                      )
                    }),
                  ),
            )
          : null,
      )
    }

    /** Header magnifier that opens the find bar by pointer. */
    function FindButton() {
      const enabled = useFeatureEnabled('find')
      const hubMode = useHubMode()
      const concealed = useSlotConcealed('find')
      if (!enabled || hubMode) return null
      return React.createElement('button', {
        type: 'button',
        className: 'dsh-powertoys-icon',
        'data-pt-flight-id': 'find',
        style: concealed ? { visibility: 'hidden' } : undefined,
        title: '在会话中查找（Ctrl+Alt+Shift+F，或 Ctrl+Shift+F）',
        'aria-label': '在会话中查找',
        // Seed from the current selection so a highlighted phrase becomes the
        // query. The bar picks it up and selects the field for replacement.
        onClick: () => openFindBar(),
      }, React.createElement(SearchIcon))
    }

    /** Publish the find-open event, seeding from the current selection. */
    function openFindBar(opts = {}) {
      if (!isFeatureEnabled('find')) return
      const seed = typeof opts?.seed === 'string'
        ? opts.seed
        : (window.getSelection()?.toString() ?? '')
      window.dispatchEvent(new CustomEvent(FIND_OPEN_EVENT, {
        detail: { seed, openOutline: opts?.openOutline === true },
      }))
    }

    /**
     * Document-level Ctrl/Cmd+Shift+F fallback.
     *
     * Deliberately NOT routed through the shortcut registry: this listener needs
     * no registration, so the feature keeps working when a default binding is
     * refused, when the profile is web:linux (whose allowlist admits only three
     * combinations), or when another plugin claims the same chord later.
     * @param ctx - client root context, used for the effect's lifetime.
     */
    function scope_onKeydown(ctx) {
      ctx.effect(() => {
        const onKeyDown = event => {
          // When `find` is disabled, bail immediately without preventing default
          // or stopping propagation so native/host Ctrl/Cmd+Shift+F still works.
          if (!isFeatureEnabled('find')) return
          if (event.defaultPrevented) return
          if (event.isComposing || event.repeat) return
          const primary = event.ctrlKey || event.metaKey
          if (!primary || !event.shiftKey || event.altKey) return
          if (event.code !== 'KeyF') return
          event.preventDefault()
          event.stopPropagation()
          openFindBar()
        }
        window.addEventListener('keydown', onKeyDown, true)
        return () => window.removeEventListener('keydown', onKeyDown, true)
      }, 'powertoys: find fallback binding')
    }

    /**
     * Whether a sidebar input is a usable, visible workspace-search candidate.
     * Hidden inputs (`type="hidden"`, `hidden` attr, `aria-hidden="true"`, CSS
     * display:none/visibility:hidden) must never contribute a query.
     */
    function isUsableWorkspaceSearchInput(inp) {
      if (!inp) return false
      if (inp.hidden === true) return false
      const type = String(inp.getAttribute?.('type') ?? inp.type ?? '').trim().toLowerCase()
      if (type === 'hidden') return false
      if (typeof inp.getAttribute === 'function') {
        if (inp.getAttribute('hidden') !== null) return false
        if (String(inp.getAttribute('aria-hidden') ?? '').toLowerCase() === 'true') return false
      }
      const style = inp.style
      if (style && (style.display === 'none' || style.visibility === 'hidden')) return false
      return true
    }

    /**
     * Explicit search semantics: type="search" or placeholder/aria-label/title
     * containing 搜/找/search/filter.
     */
    function workspaceInputHasSearchSemantics(inp) {
      if (!inp) return false
      const type = String(inp.getAttribute?.('type') ?? inp.type ?? '').trim().toLowerCase()
      if (type === 'search') return true
      const hint = `${String(inp.getAttribute?.('placeholder') ?? inp.placeholder ?? '')} ${String(inp.getAttribute?.('aria-label') ?? inp.getAttribute?.('title') ?? '')}`.toLowerCase()
      return /搜|找|search|filter/.test(hint)
    }

    /**
     * Extract the active query from DSH's native workspace sidebar search input
     * when a user clicks a search result item (`[role="treeitem"]` inside a
     * `[role="tree"]`). Returns `''` when the click is not on a search result.
     */
    function extractWorkspaceSearchQuery(targetEl, doc = document) {
      if (!targetEl || typeof targetEl.closest !== 'function') return ''
      if (targetEl.closest('button') !== null) return ''
      const item = targetEl.closest('[role="treeitem"]')
      if (item === null) return ''
      if (item.closest('.dsh-powertoys-find-wrap, .dsh-powertoys-hub-backdrop, .dsh-powertoys-glass-popover') !== null) {
        return ''
      }
      const tree = item.closest('[role="tree"]')
      if (tree === null) return ''

      const collectInputs = scope => {
        if (!scope || typeof scope.querySelectorAll !== 'function') return []
        const nodes = scope.querySelectorAll('input[type="search"], input[type="text"], input:not([type])')
        return Array.from(nodes).filter(inp => {
          if (inp.closest?.('.dsh-powertoys-find-wrap, .dsh-powertoys-hub-backdrop') !== null) return false
          return isUsableWorkspaceSearchInput(inp)
        })
      }

      const readNonEmpty = inputs => {
        const nonEmpty = inputs.filter(inp => typeof inp.value === 'string' && inp.value.trim() !== '')
        if (nonEmpty.length === 0) return ''
        if (nonEmpty.length > 1) {
          const semantic = nonEmpty.find(workspaceInputHasSearchSemantics)
          if (semantic) return semantic.value.trim()
        }
        return nonEmpty[0].value.trim()
      }

      let scope = tree.parentElement
      while (scope && scope !== doc.body && scope.tagName !== 'ASIDE' && scope.tagName !== 'NAV') {
        const inputs = collectInputs(scope)
        if (inputs.length > 0) {
          const value = readNonEmpty(inputs)
          if (value !== '') return value
          // An ancestor scope with inputs but no text yet: keep walking to the
          // sidebar container, which may already hold the real search field.
        }
        scope = scope.parentElement
      }
      if (scope) {
        return readNonEmpty(collectInputs(scope))
      }
      return ''
    }

    /**
     * Pure dismiss tracker for workspace-search -> FindBar auto-open suppression.
     * Ensures closing FindBar prevents the same sidebar query from immediately
     * re-opening it on the next session click until the user edits the search.
     */
    function createWorkspaceSearchDismissTracker() {
      // Track every dismissed query, not just the most recent one: the user can
      // close the FindBar after editing a query away from what the sidebar holds
      // (sidebar `foo`, FindBar edited to `bar` then closed). Dismissing both keeps
      // `foo` suppressed on the next session switch, while `getDismissedQuery()`
      // still reports the most recently dismissed query for compatibility.
      const dismissed = new Set()
      let lastDismissed = null

      const clearAll = () => {
        dismissed.clear()
        lastDismissed = null
      }

      return {
        isDismissed(query) {
          const q = String(query ?? '').trim()
          if (!q) return false
          return dismissed.has(q)
        },
        dismiss(query) {
          const q = String(query ?? '').trim()
          if (q === '') return null
          dismissed.add(q)
          lastDismissed = q
          return q
        },
        notifyInput(nextValue) {
          const v = String(nextValue ?? '').trim()
          if (v === '') {
            clearAll()
            return true
          }
          if (dismissed.size > 0 && !dismissed.has(v)) {
            clearAll()
            return true
          }
          return false
        },
        getDismissedQuery() {
          return lastDismissed
        },
        reset() {
          clearAll()
        },
      }
    }

    /**
     * Bridge DSH's native workspace sidebar search (`Ctrl+K`) into in-conversation
     * Find & Highlight: clicking any cross-session search result automatically
     * seeds the Find bar with the query once the target session renders, scrolls
     * to the match, and highlights every hit.
     */
    function scope_onWorkspaceSearchSync(ctx) {
      ctx.effect(() => {
        let pendingTimer = null
        let pendingObserver = null
        let pendingDeadline = 0
        const dismissTracker = createWorkspaceSearchDismissTracker()

        const cancelPending = () => {
          if (pendingTimer !== null) {
            clearTimeout(pendingTimer)
            pendingTimer = null
          }
          if (pendingObserver !== null) {
            try { pendingObserver.disconnect() } catch { /* ignore */ }
            pendingObserver = null
          }
        }

        const findSidebarSearchInput = () => {
          if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return null
          const inputs = Array.from(document.querySelectorAll('input[type="search"], input[type="text"], input:not([type])'))
            .filter(inp => isUsableWorkspaceSearchInput(inp))
          if (inputs.length === 0) return null
          const semantic = inputs.find(workspaceInputHasSearchSemantics)
          return semantic ?? inputs[0]
        }

        const onFindDismiss = event => {
          cancelPending()
          const eventQuery = typeof event?.detail?.query === 'string' ? event.detail.query.trim() : ''
          const sidebarInput = findSidebarSearchInput()
          const sidebarQuery = sidebarInput && typeof sidebarInput.value === 'string'
            ? sidebarInput.value.trim()
            : ''
          // Dismiss BOTH the FindBar query and the current sidebar search value:
          // the user may have edited the query inside FindBar (sidebar still holds
          // `foo`, FindBar closed with `bar`), and `foo` must stay suppressed when
          // switching sessions.
          if (eventQuery) dismissTracker.dismiss(eventQuery)
          if (sidebarQuery) dismissTracker.dismiss(sidebarQuery)
        }

        const onInputChanged = event => {
          const target = event?.target
          if (!target) return
          const tag = String(target.tagName || '').toUpperCase()
          if (tag !== 'INPUT') return
          if (target.closest?.('.dsh-powertoys-find-wrap, .dsh-powertoys-hub-backdrop')) return
          const value = typeof target.value === 'string' ? target.value : ''
          dismissTracker.notifyInput(value)
        }

        const scheduleSeedOpen = query => {
          if (dismissTracker.isDismissed(query)) return
          cancelPending()
          pendingDeadline = Date.now() + 2600
          const initialCol = findChatColumn()
          const initialLen = initialCol ? (initialCol.textContent?.length ?? 0) : 0

          const triggerNow = () => {
            cancelPending()
            if (dismissTracker.isDismissed(query)) return
            if (!isFeatureEnabled('find')) return
            if (findPrefsStore.getSnapshot().value.workspaceSync === false) return
            openFindBar({ seed: query, openOutline: false })
          }

          const tryCheck = () => {
            if (dismissTracker.isDismissed(query)) {
              cancelPending()
              return
            }
            const col = findChatColumn()
            const text = col?.textContent ?? ''
            const lower = text.toLowerCase()
            if (lower.includes(query.toLowerCase()) || Date.now() >= pendingDeadline) {
              triggerNow()
              return
            }
            if (col && text.length > 0 && text.length !== initialLen) {
              pendingTimer = setTimeout(triggerNow, 180)
              return
            }
            pendingTimer = setTimeout(tryCheck, 220)
          }

          if (typeof MutationObserver === 'function' && document.body) {
            try {
              pendingObserver = new MutationObserver(() => {
                if (dismissTracker.isDismissed(query)) {
                  cancelPending()
                  return
                }
                const col = findChatColumn()
                if (col && (col.textContent ?? '').toLowerCase().includes(query.toLowerCase())) {
                  if (pendingTimer !== null) clearTimeout(pendingTimer)
                  pendingTimer = setTimeout(triggerNow, 120)
                }
              })
              pendingObserver.observe(document.body, { childList: true, subtree: true })
            } catch {
              pendingObserver = null
            }
          }

          pendingTimer = setTimeout(tryCheck, 260)
        }

        const onClick = event => {
          if (!isFeatureEnabled('find')) return
          if (findPrefsStore.getSnapshot().value.workspaceSync === false) return
          const query = extractWorkspaceSearchQuery(event.target, document)
          if (!query) return
          if (dismissTracker.isDismissed(query)) return
          scheduleSeedOpen(query)
        }

        if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') {
          return undefined
        }
        document.addEventListener('click', onClick, true)
        document.addEventListener('input', onInputChanged, true)
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          window.addEventListener(FIND_DISMISS_EVENT, onFindDismiss)
        }
        return () => {
          cancelPending()
          document.removeEventListener('click', onClick, true)
          document.removeEventListener('input', onInputChanged, true)
          if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener(FIND_DISMISS_EVENT, onFindDismiss)
          }
        }
      }, 'powertoys: workspace search highlight bridge')
    }

    // ==== src/client/modules/content-tools.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * T1 Content Utilities (zero dependencies):
     *   - #16 Markdown table -> RFC 4180 CSV download with UTF-8 BOM (Excel-safe CJK)
     *   - #43 Dual-MIME rich text copy (`ClipboardItem` text/html + text/plain)
     *         for pasting cleanly into Feishu / Word / Notion / terminals.
     */
    const TABLE_CSV_BTN_ATTR = 'data-powertoys-table-csv'

    /**
     * Escape one CSV field according to RFC 4180.
     * @param {string} raw
     * @returns {string}
     */
    function escapeCsvCell(raw) {
      const s = String(raw ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
      if (/[",\n]/.test(s)) {
        return `"${s.replace(/"/g, '""')}"`
      }
      return s
    }

    /**
     * Serialize a DOM `<table>` element (or structural stub `{ rows: [[...]] }`)
     * into RFC 4180 CSV text, prepending a UTF-8 BOM by default so Microsoft Excel
     * on Windows opens Chinese cells without mojibake.
     * @param {object} tableEl - HTMLTableElement or mock with `querySelectorAll('tr')`.
     * @param {{ bom?: boolean }} [options]
     * @returns {{ csv: string, rows: number, cols: number }}
     */
    function serializeTableToCsv(tableEl, options = {}) {
      const includeBom = options.bom !== false
      if (!tableEl) return { csv: '', rows: 0, cols: 0 }

      let rawRows = []
      if (typeof tableEl.querySelectorAll === 'function') {
        const trNodes = Array.from(tableEl.querySelectorAll('tr'))
        rawRows = trNodes.map(tr => {
          const cells = typeof tr.querySelectorAll === 'function'
            ? Array.from(tr.querySelectorAll('th, td'))
            : []
          return cells.map(cell => String(cell.innerText ?? cell.textContent ?? '').replace(/\s+/g, ' ').trim())
        }).filter(r => r.length > 0)
      } else if (Array.isArray(tableEl.rows)) {
        rawRows = tableEl.rows.map(r => (Array.isArray(r) ? r.map(c => String(c ?? '')) : [])).filter(r => r.length > 0)
      }

      if (rawRows.length === 0) return { csv: '', rows: 0, cols: 0 }
      let maxCols = 0
      for (const row of rawRows) {
        if (row.length > maxCols) maxCols = row.length
      }
      const body = rawRows.map(row => row.map(escapeCsvCell).join(',')).join('\r\n')
      return {
        csv: `${includeBom ? '\uFEFF' : ''}${body}\r\n`,
        rows: rawRows.length,
        cols: maxCols,
      }
    }

    /**
     * Extract clean semantic HTML + plain text from a DOM subtree, stripping
     * PowerToys chrome buttons, scripts, and style tags.
     * @param {Element} rootEl
     * @returns {{ html: string, plainText: string }}
     */
    function extractRichFromElement(rootEl) {
      if (!rootEl || typeof rootEl.cloneNode !== 'function') {
        const plain = String(rootEl?.innerText ?? rootEl?.textContent ?? '').trim()
        return { html: plain, plainText: plain }
      }
      const clone = rootEl.cloneNode(true)
      if (typeof clone.querySelectorAll === 'function') {
        const junk = clone.querySelectorAll(
          '[data-powertoys-ui], [data-powertoys-notice], [data-powertoys-table-csv], script, style, button',
        )
        for (const node of Array.from(junk)) {
          try { node.remove() } catch { /* ignore */ }
        }
      }
      const html = String(clone.innerHTML || '').trim()
      const plainText = String(clone.innerText ?? clone.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim()
      return { html, plainText }
    }

    /**
     * Write both `text/html` and `text/plain` to the system clipboard via
     * `ClipboardItem`, falling back gracefully to `writeText` when unsupported.
     * @param {{ html: string, plainText: string }} payload
     * @param {object} [env] - optional DI overrides for unit testing.
     * @returns {Promise<{ ok: boolean, mode: 'rich'|'plain'|'none' }>}
     */
    async function copyRichContentToClipboard({ html, plainText }, env = {}) {
      const nav = 'navigator' in env ? env.navigator : (typeof navigator !== 'undefined' ? navigator : null)
      const ClipboardItemCtor = 'ClipboardItem' in env
        ? env.ClipboardItem
        : (typeof window !== 'undefined' ? window.ClipboardItem : undefined)
      const BlobCtor = 'Blob' in env ? env.Blob : (typeof Blob === 'function' ? Blob : undefined)

      const safePlain = String(plainText || '')
      const safeHtml = String(html || safePlain)
      if (!safePlain && !safeHtml) return { ok: false, mode: 'none' }

      if (
        nav?.clipboard
        && typeof nav.clipboard.write === 'function'
        && typeof ClipboardItemCtor === 'function'
        && typeof BlobCtor === 'function'
      ) {
        try {
          const wrappedHtml = `<!doctype html><html><head><meta charset="utf-8"></head><body>${safeHtml}</body></html>`
          const item = new ClipboardItemCtor({
            'text/html': new BlobCtor([wrappedHtml], { type: 'text/html' }),
            'text/plain': new BlobCtor([safePlain], { type: 'text/plain' }),
          })
          await nav.clipboard.write([item])
          return { ok: true, mode: 'rich' }
        } catch {
          // Fall through to plain text below.
        }
      }

      if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
        try {
          await nav.clipboard.writeText(safePlain)
          return { ok: true, mode: 'plain' }
        } catch { /* fall through */ }
      }
      return { ok: false, mode: 'none' }
    }

    /**
     * Copy either the user's current non-empty DOM selection or the active
     * `[data-chat-flow]` conversation column as dual-MIME rich text.
     */
    async function copyActiveConversationRichText() {
      if (typeof document === 'undefined') {
        return { ok: false, mode: 'none', chars: 0, message: '当前环境不支持复制' }
      }
      let target = null
      try {
        const sel = window.getSelection?.()
        if (sel && sel.rangeCount > 0 && String(sel.toString() || '').trim().length > 0) {
          const box = document.createElement('div')
          box.appendChild(sel.getRangeAt(0).cloneContents())
          target = box
        }
      } catch { /* ignore */ }

      if (!target) {
        target = document.querySelector('[data-chat-flow]')
      }
      if (!target) {
        return { ok: false, mode: 'none', chars: 0, message: '未找到可复制的对话正文区域' }
      }
      const { html, plainText } = extractRichFromElement(target)
      if (!plainText) {
        return { ok: false, mode: 'none', chars: 0, message: '当前对话正文为空' }
      }
      const res = await copyRichContentToClipboard({ html, plainText })
      if (!res.ok) {
        return { ok: false, mode: 'none', chars: 0, message: '浏览器拒绝了剪贴板写入' }
      }
      return {
        ok: true,
        mode: res.mode,
        chars: plainText.length,
        message: res.mode === 'rich'
          ? `已复制富文本（${plainText.length} 字，可直接粘贴到飞书/Word/Notion）`
          : `已复制纯文本（${plainText.length} 字，当前环境不支持富文本剪贴板）`,
      }
    }

    function triggerCsvDownload(csvText, filename) {
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.style.display = 'none'
      document.body.appendChild(link)
      link.click()
      setTimeout(() => {
        link.remove()
        URL.revokeObjectURL(url)
      }, 1000)
    }

    function removeInjectedTableCsvButtons() {
      if (typeof document === 'undefined') return
      try {
        const nodes = document.querySelectorAll(`[${TABLE_CSV_BTN_ATTR}]`)
        for (const node of Array.from(nodes)) {
          try { node.remove() } catch { /* ignore */ }
        }
      } catch { /* ignore */ }
    }

    function injectTableCsvButtons() {
      if (typeof document === 'undefined') return
      const flow = document.querySelector('[data-chat-flow]')
      if (!flow || typeof flow.querySelectorAll !== 'function') return
      const tables = Array.from(flow.querySelectorAll('table'))
      for (let i = 0; i < tables.length; i += 1) {
        const table = tables[i]
        const parent = table.parentElement
        if (!parent) continue
        // Skip if already preceded by our button bar or inside PowerToys chrome
        if (table.closest?.('[data-powertoys-ui], .dsh-powertoys-bar')) continue
        const prev = table.previousElementSibling
        if (prev && prev.hasAttribute?.(TABLE_CSV_BTN_ATTR)) continue
        const rowCount = typeof table.querySelectorAll === 'function'
          ? table.querySelectorAll('tr').length
          : 0
        if (rowCount < 2) continue

        const bar = document.createElement('div')
        bar.setAttribute(TABLE_CSV_BTN_ATTR, 'true')
        bar.setAttribute('data-powertoys-ui', 'table-csv')
        bar.style.cssText = 'display:flex;justify-content:flex-end;margin:6px 0 3px;'

        const btn = document.createElement('button')
        btn.type = 'button'
        btn.textContent = '导出 CSV'
        btn.title = '导出当前表格为带 UTF-8 BOM 的 CSV（Excel 打开中文不乱码）'
        btn.style.cssText = 'appearance:none;border:1px solid var(--dsw-alias-border-primary, rgba(128,128,128,.28));background:var(--dsw-alias-bg-layer-2, rgba(128,128,128,.12));color:var(--dsw-alias-label-secondary, inherit);border-radius:6px;padding:2px 8px;font-size:11px;line-height:1.5;cursor:pointer;'
        btn.addEventListener('click', event => {
          event.preventDefault()
          event.stopPropagation()
          const { csv, rows } = serializeTableToCsv(table, { bom: true })
          if (!csv || rows === 0) return
          const now = new Date()
          const pad = n => String(n).padStart(2, '0')
          const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
          triggerCsvDownload(csv, `table-${stamp}.csv`)
          btn.textContent = `已导出 (${rows} 行)`
          setTimeout(() => { btn.textContent = '导出 CSV' }, 1600)
        })
        bar.appendChild(btn)
        try {
          parent.insertBefore(bar, table)
        } catch { /* ignore */ }
      }
    }

    /**
     * React hook that decorates conversation Markdown tables with one-click CSV
     * export buttons while enabled and removes every button cleanly on disable.
     */
    function useTableCsvEnhancer(enabled) {
      useEffect(() => {
        if (!enabled || typeof document === 'undefined' || typeof MutationObserver !== 'function') {
          removeInjectedTableCsvButtons()
          return undefined
        }
        let timer = null
        const schedule = () => {
          clearTimeout(timer)
          timer = setTimeout(injectTableCsvButtons, 280)
        }
        injectTableCsvButtons()
        const observer = new MutationObserver(schedule)
        try {
          observer.observe(document.body, { childList: true, subtree: true })
        } catch { /* minimal DOM stub */ }
        return () => {
          clearTimeout(timer)
          observer.disconnect()
          removeInjectedTableCsvButtons()
        }
      }, [enabled])
    }

    // ==== src/client/modules/export-md.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Module ⑦: One-click Clean Markdown Exporter (`exportMd`).
     *
     * Mounts a compact download button in the session header utility row. Clicking
     * opens a Liquid Glass popover with persisted checkboxes (thinking, folded
     * tool details, AI working time summary) and two actions: download `.md` or
     * copy to clipboard. Reads the complete session log from `/powertoys/export-md`
     * and falls back transparently to loaded client nodes if the host has not yet
     * been restarted after plugin upgrade.
     */
    /* ---------------- ⑦ export markdown ---------------- */

    function formatClientStamp(ms) {
      const d = new Date(ms)
      const pad = n => String(n).padStart(2, '0')
      return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
    }

    function buildClientExportFilename(title, now = Date.now(), ext = 'md') {
      const cleaned = String(title || 'dsh-session')
        .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 48)
        .trim()
      const safeExt = ext === 'html' || ext === 'json' ? ext : 'md'
      return `${cleaned || 'dsh-session'}-${formatClientStamp(now)}.${safeExt}`
    }

    function extractClientContentText(content) {
      if (typeof content === 'string') return content.trim()
      if (!Array.isArray(content)) return ''
      const parts = []
      for (const item of content) {
        if (typeof item === 'string') {
          if (item.trim()) parts.push(item.trim())
          continue
        }
        if (item === null || typeof item !== 'object') continue
        if (item.type === 'text' && typeof item.text === 'string' && item.text.trim()) {
          parts.push(item.text.trim())
        } else if (item.type === 'image' || item.type === 'image_url') {
          parts.push('*[图片附件]*')
        }
      }
      return parts.join('\n\n').trim()
    }

    /**
     * Client-side fallback renderer used only when `/powertoys/export-md` returns
     * HTTP 404 (e.g. frontend reloaded before host restart).
     */
    function renderLoadedNodesFallback(nodesIterable, { title, prefs, stats }) {
      const list = nodesIterable ? Array.from(nodesIterable) : []
      const now = Date.now()
      const blocks = []
      let firstUserLine = ''
      let userCount = 0

      const pushBlock = (role, text) => {
        const trimmed = String(text || '').trim()
        if (!trimmed) return
        const prev = blocks[blocks.length - 1]
        if (prev && prev.role === role && role === 'assistant') {
          prev.text = `${prev.text}\n\n${trimmed}`
        } else {
          blocks.push({ role, text: trimmed })
        }
      }

      for (const node of list) {
        if (node === null || typeof node !== 'object') continue
        if (node.kind === 'user') {
          const text = extractClientContentText(node.content ?? node.text ?? node.message?.content)
          if (!text) continue
          if (!firstUserLine) firstUserLine = text.split(/\r?\n/)[0].trim().slice(0, 60)
          userCount += 1
          pushBlock('user', text)
          continue
        }
        if (node.kind === 'assistant') {
          const raw = node.content ?? node.message?.content ?? node.text
          const parts = []
          if (typeof raw === 'string') {
            if (raw.trim()) parts.push(raw.trim())
          } else if (Array.isArray(raw)) {
            for (const item of raw) {
              if (item === null || typeof item !== 'object') continue
              if ((item.type === 'reasoning' || item.type === 'thinking') && prefs.includeThinking) {
                const thought = String(item.text ?? item.thinking ?? '').trim()
                if (thought) {
                  parts.push(`<details>\n<summary>💭 思考过程（${thought.length} 字）</summary>\n\n${thought}\n\n</details>`)
                }
              } else if (item.type === 'text' && typeof item.text === 'string' && item.text.trim()) {
                parts.push(item.text.trim())
              }
            }
          }
          if (parts.length > 0) pushBlock('assistant', parts.join('\n\n'))
          continue
        }
        if (node.kind === 'tool-result' && prefs.includeTools) {
          const name = String(node.name || node.call?.name || '(tool)')
          const badge = node.isError === true ? '❌ 失败' : '✅ 成功'
          const text = extractClientContentText(node.content ?? node.output ?? '')
          const body = text ? `\`\`\`text\n${text.slice(0, 4000)}\n\`\`\`` : '*（无输出）*'
          pushBlock('assistant', `<details>\n<summary>🔧 工具调用：<code>${name}</code>（${badge}）</summary>\n\n${body}\n\n</details>`)
        }
      }

      const resolvedTitle = String(title || '').trim() || firstUserLine || 'DSH 会话记录'
      const lines = [`# ${resolvedTitle}`]
      const meta = [`导出时间：${new Date(now).toLocaleString('zh-CN', { hour12: false })}`]
      if (prefs.includeStats && stats !== null && stats !== undefined) {
        const turns = Math.max(Number(stats.turns) || 0, userCount)
        if (turns > 0) meta.push(`轮次：${turns}`)
        if ((stats.aiWorkingMs ?? 0) > 0) {
          meta.push(`AI 实际工作时长：${span(stats.aiWorkingMs)}（模型 ${span(stats.llmMs ?? 0)} · 工具 ${span(stats.toolMs ?? 0)}）`)
        }
      }
      lines.push('', `> ${meta.join(' ｜ ')}`)

      if (blocks.length === 0) {
        lines.push('', '*当前会话暂无可导出的对话内容。*')
      } else {
        for (const block of blocks) {
          lines.push('', block.role === 'user' ? '## 👤 用户' : '## 🤖 助手', '', block.text)
        }
      }

      const markdown = `${lines.join('\n')}\n`
      return {
        filename: buildClientExportFilename(resolvedTitle, now),
        markdown,
        fallback: true,
      }
    }

    function triggerMarkdownDownload(filename, content, mimeType = 'text/markdown;charset=utf-8') {
      if (typeof Blob !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        return false
      }
      const blob = new Blob([content], { type: mimeType })
      const href = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = href
      link.download = filename
      link.style.display = 'none'
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => {
        try { URL.revokeObjectURL(href) } catch { /* ignore */ }
      }, 1500)
      return true
    }

    async function copyMarkdownText(markdown) {
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(markdown)
        return true
      }
      if (typeof document === 'undefined' || typeof document.execCommand !== 'function') return false
      const area = document.createElement('textarea')
      area.value = markdown
      area.setAttribute('readonly', 'true')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      let ok = false
      try {
        ok = document.execCommand('copy')
      } finally {
        area.remove()
      }
      return ok
    }

    function ExportMdButton({ sessionId, useSessions, useChat, useProjection }) {
      const enabled = useFeatureEnabled('exportMd')
      const hubMode = useHubMode()
      const concealed = useSlotConcealed('exportMd')
      const prefs = useExportPrefs()
      const sessionTitle = typeof useSessions === 'function'
        ? useSessions(s => s?.byId?.[sessionId]?.title ?? '')
        : ''
      const nodes = typeof useChat === 'function'
        ? useChat(s => s?.legacy?.nodes)
        : undefined
      const stats = typeof useProjection === 'function'
        ? useProjection('powertoysStats')
        : undefined

      let loadedUserTurns = 0
      if (nodes !== undefined && typeof nodes.values === 'function') {
        for (const node of nodes.values()) {
          if (node && (node.kind === 'user' || node.role === 'user')) loadedUserTurns += 1
        }
      }
      const totalTurns = Math.max(Number(stats?.turns) || 0, loadedUserTurns)

      const [open, setOpen] = useState(false)
      const [busy, setBusy] = useState('')
      const [status, setStatus] = useState({ tone: '', text: '' })
      const wrapRef = useRef(null)

      const closeMenu = useCallback(() => {
        setOpen(false)
      }, [])

      useTableCsvEnhancer(enabled && prefs.tableCsvEnabled !== false)

      useEffect(() => {
        if (!enabled && open) setOpen(false)
      }, [enabled, open])

      useEffect(() => {
        if (!open) return undefined
        const onPointerDown = event => {
          if (wrapRef.current !== null && !wrapRef.current.contains(event.target)) {
            closeMenu()
          }
        }
        const onKeyDown = event => {
          if (event.key === 'Escape') closeMenu()
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [open, closeMenu])

      const resolveExportPayload = useCallback(async () => {
        const id = String(sessionId ?? '').trim()
        if (!id) {
          throw new Error('当前会话尚未就绪')
        }
        const exportFormat = prefs.format === 'html' || prefs.format === 'json' ? prefs.format : 'md'
        const params = new URLSearchParams({
          sessionId: id,
          includeThinking: prefs.includeThinking ? '1' : '0',
          includeTools: prefs.includeTools ? '1' : '0',
          includeStats: prefs.includeStats ? '1' : '0',
          format: 'json',
          exportFormat,
        })
        if (prefs.rangeMode === 'last') {
          params.set('last', String(prefs.lastTurns || 5))
        } else if (prefs.rangeMode === 'custom') {
          params.set('from', String(prefs.fromTurn || 1))
          params.set('to', String(prefs.toTurn || 10))
        }
        if (sessionTitle) params.set('title', String(sessionTitle))

        const mimeByFormat = {
          md: 'text/markdown;charset=utf-8',
          html: 'text/html;charset=utf-8',
          json: 'application/json;charset=utf-8',
        }

        try {
          const res = await fetch(hostRouteUrl(`powertoys/export-md?${params.toString()}`))
          if (res.ok) {
            const body = await res.json().catch(() => null)
            const content = typeof body?.content === 'string'
              ? body.content
              : (typeof body?.markdown === 'string' ? body.markdown : null)
            if (body !== null && content !== null) {
              return {
                filename: body.filename || buildClientExportFilename(sessionTitle, Date.now(), exportFormat),
                content,
                markdown: content,
                mimeType: body.mimeType || mimeByFormat[exportFormat],
                exportFormat,
                fallback: false,
                // Long sessions can stop at the loaded window; say so rather than
                // hand over a file that silently lost the rest of the conversation.
                truncated: body.truncated === true,
                truncatedReason: typeof body.truncatedReason === 'string' ? body.truncatedReason : '',
              }
            }
          }
          if (res.status === 404) {
            const fb = renderLoadedNodesFallback(nodes?.values?.(), {
              title: sessionTitle,
              prefs,
              stats,
            })
            return { ...fb, content: fb.markdown, mimeType: 'text/markdown;charset=utf-8', exportFormat: 'md' }
          }
          const err = await res.json().catch(() => null)
          throw new Error(err?.message || `导出请求失败（HTTP ${res.status}）`)
        } catch (error) {
          if (nodes !== undefined && typeof nodes.values === 'function') {
            const fb = renderLoadedNodesFallback(nodes.values(), {
              title: sessionTitle,
              prefs,
              stats,
            })
            return { ...fb, content: fb.markdown, mimeType: 'text/markdown;charset=utf-8', exportFormat: 'md' }
          }
          throw error
        }
      }, [sessionId, sessionTitle, prefs, nodes, stats])

      const runAction = useCallback(async mode => {
        if (busy !== '') return
        setBusy(mode)
        setStatus({ tone: '', text: '' })
        try {
          const payload = await resolveExportPayload()
          const text = payload.content ?? payload.markdown
          const charCount = text.length
          // A host-side gap beats a fallback explanation: the export really is
          // partial, and the reason names where it stopped.
          const gapNote = payload.truncated === true
            ? `；${payload.truncatedReason || '导出内容不完整'}`
            : (payload.fallback ? '；重启 DSH 后可导出完整历史' : '')
          const tone = (payload.truncated === true || payload.fallback) ? 'warn' : 'ok'
          if (mode === 'download') {
            const ok = triggerMarkdownDownload(payload.filename, text, payload.mimeType)
            if (!ok) throw new Error('当前环境不支持浏览器文件下载')
            setStatus({
              tone,
              text: payload.fallback
                ? `已下载已加载内容（${charCount} 字${gapNote}）`
                : `已下载 ${payload.filename}（${charCount} 字${gapNote}）`,
            })
          } else {
            const ok = await copyMarkdownText(text)
            if (!ok) throw new Error('剪贴板写入被拒绝')
            const fmtLabel = payload.exportFormat === 'html' ? 'HTML' : (payload.exportFormat === 'json' ? 'JSON' : 'Markdown')
            setStatus({
              tone,
              text: payload.fallback
                ? `已复制已加载内容（${charCount} 字${gapNote}）`
                : `已复制 ${fmtLabel}（${charCount} 字${gapNote}）`,
            })
          }
        } catch (error) {
          setStatus({ tone: 'warn', text: error?.message || '导出失败' })
        } finally {
          setBusy('')
        }
      }, [busy, resolveExportPayload])

      /**
       * One-click direct write into the user's Obsidian vault
       * (`POST /powertoys/export-obsidian`). Requires `exportPrefs.obsidianDir`.
       */
      const runObsidianAction = useCallback(async () => {
        if (busy !== '') return
        const targetDir = String(prefs.obsidianDir || '').trim()
        if (targetDir === '') {
          setStatus({ tone: 'warn', text: '请先在设置页填写 Obsidian 归档目录' })
          return
        }
        const id = String(sessionId ?? '').trim()
        if (!id) {
          setStatus({ tone: 'warn', text: '当前会话尚未就绪' })
          return
        }
        setBusy('obsidian')
        setStatus({ tone: '', text: '' })
        try {
          const res = await fetch(hostRouteUrl('powertoys/export-obsidian'), {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId: id, targetDir, title: sessionTitle || undefined }),
          })
          const body = await res.json().catch(() => null)
          if (!res.ok || !body?.ok) {
            throw new Error(body?.message || body?.error || `直写 Obsidian 失败（HTTP ${res.status}）`)
          }
          setStatus({
            tone: 'ok',
            text: `已写入 Obsidian：${body.filename || body.filePath || '交接笔记.md'}（${body.filePath || targetDir}）`,
          })
        } catch (error) {
          setStatus({ tone: 'warn', text: error?.message || '直写 Obsidian 失败' })
        } finally {
          setBusy('')
        }
      }, [busy, sessionId, sessionTitle, prefs.obsidianDir])

      if (!enabled || hubMode) return null

      const togglePref = key => {
        exportPrefsStore.set({ [key]: !prefs[key] })
        setStatus({ tone: '', text: '' })
      }

      return React.createElement('div', {
        ref: wrapRef,
        className: 'dsh-powertoys-menu-wrap',
        'data-pt-flight-id': 'exportMd',
        style: concealed ? { visibility: 'hidden' } : undefined,
      },
        React.createElement('button', {
          type: 'button',
          className: 'dsh-powertoys-icon',
          'data-powertoys-export-trigger': 'true',
          'data-open': open ? 'true' : 'false',
          'aria-label': '导出当前会话为 Markdown',
          'aria-haspopup': 'dialog',
          'aria-expanded': open ? 'true' : 'false',
          title: '导出纯净 Markdown（.md）',
          onClick: () => {
            setOpen(prev => {
              const next = !prev
              if (next) setStatus({ tone: '', text: '' })
              return next
            })
          },
        }, React.createElement(DownloadIcon)),
        open
          ? React.createElement('div', {
              className: 'dsh-powertoys-glass-popover dsh-powertoys-glass-menu dsh-powertoys-export-menu',
              role: 'dialog',
              'aria-label': '导出纯净 Markdown',
              'data-powertoys-export-menu': 'true',
            },
              React.createElement('div', { className: 'dsh-powertoys-glass-head' },
                React.createElement('span', { className: 'dsh-powertoys-glass-title' }, '导出会话记录'),
                React.createElement('span', { className: 'dsh-powertoys-glass-pill' },
                  totalTurns > 0 ? `.${prefs.format || 'md'} · 共 ${totalTurns} 轮` : `.${prefs.format || 'md'}`),
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-glass-close',
                  'aria-label': '关闭导出菜单',
                  onClick: closeMenu,
                }, '×'),
              ),
              React.createElement('div', { className: 'dsh-powertoys-export-seg', role: 'group', 'aria-label': '导出格式' },
                ...EXPORT_FORMAT_OPTIONS.map(opt => React.createElement('button', {
                  key: opt.id,
                  type: 'button',
                  className: 'dsh-powertoys-export-seg-btn',
                  'data-active': (prefs.format || 'md') === opt.id ? 'true' : 'false',
                  onClick: () => {
                    exportPrefsStore.set({ format: opt.id })
                    setStatus({ tone: '', text: '' })
                  },
                }, opt.id.toUpperCase())),
              ),
              React.createElement('div', { className: 'dsh-powertoys-export-range' },
                React.createElement('div', { className: 'dsh-powertoys-export-seg', role: 'group', 'aria-label': '轮次范围' },
                  React.createElement('button', {
                    type: 'button',
                    className: 'dsh-powertoys-export-seg-btn',
                    'data-active': (prefs.rangeMode || 'all') === 'all' ? 'true' : 'false',
                    onClick: () => exportPrefsStore.set({ rangeMode: 'all' }),
                  }, '全部轮次'),
                  React.createElement('button', {
                    type: 'button',
                    className: 'dsh-powertoys-export-seg-btn',
                    'data-active': prefs.rangeMode === 'last' ? 'true' : 'false',
                    onClick: () => exportPrefsStore.set({ rangeMode: 'last' }),
                  }, '最近 N 轮'),
                  React.createElement('button', {
                    type: 'button',
                    className: 'dsh-powertoys-export-seg-btn',
                    'data-active': prefs.rangeMode === 'custom' ? 'true' : 'false',
                    onClick: () => {
                      const patch = { rangeMode: 'custom' }
                      if (totalTurns > 0) {
                        patch.fromTurn = Math.min(prefs.fromTurn ?? 1, totalTurns)
                        patch.toTurn = totalTurns
                      }
                      exportPrefsStore.set(patch)
                    },
                  }, '指定起止'),
                ),
                prefs.rangeMode === 'last'
                  ? React.createElement('div', { className: 'dsh-powertoys-export-range-inputs' },
                      React.createElement('span', null, '最近'),
                      React.createElement('input', {
                        type: 'number',
                        min: 1,
                        max: totalTurns > 0 ? totalTurns : 200,
                        'aria-label': '最近轮次数',
                        value: prefs.lastTurns ?? 5,
                        onChange: event => exportPrefsStore.set({ lastTurns: Number(event.target.value) || 1 }),
                      }),
                      React.createElement('span', null, totalTurns > 0 ? `轮（共 ${totalTurns} 轮）` : '轮'),
                    )
                  : null,
                prefs.rangeMode === 'custom'
                  ? React.createElement('div', { className: 'dsh-powertoys-export-range-inputs' },
                      React.createElement('span', null, '第'),
                      React.createElement('input', {
                        type: 'number',
                        min: 1,
                        max: totalTurns > 0 ? totalTurns : 999,
                        'aria-label': '起始轮次',
                        value: prefs.fromTurn ?? 1,
                        onChange: event => exportPrefsStore.set({ fromTurn: Number(event.target.value) || 1 }),
                      }),
                      React.createElement('span', null, '～'),
                      React.createElement('input', {
                        type: 'number',
                        min: 1,
                        max: totalTurns > 0 ? totalTurns : 999,
                        'aria-label': '结束轮次',
                        value: prefs.toTurn ?? (totalTurns > 0 ? totalTurns : 10),
                        onChange: event => exportPrefsStore.set({ toTurn: Number(event.target.value) || 1 }),
                      }),
                      React.createElement('span', null, totalTurns > 0 ? `轮 / 共 ${totalTurns} 轮` : '轮'),
                    )
                  : null,
              ),
              React.createElement('label', { className: 'dsh-powertoys-glass-row dsh-powertoys-export-opt' },
                React.createElement('span', { className: 'dsh-powertoys-glass-label' }, '包含思考过程'),
                React.createElement('span', { className: 'dsh-powertoys-switch' },
                  React.createElement('input', {
                    type: 'checkbox',
                    checked: prefs.includeThinking,
                    'aria-label': '包含思考过程',
                    onChange: () => togglePref('includeThinking'),
                  }),
                  React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
                ),
              ),
              React.createElement('label', { className: 'dsh-powertoys-glass-row dsh-powertoys-export-opt' },
                React.createElement('span', { className: 'dsh-powertoys-glass-label' }, '折叠附带工具调用'),
                React.createElement('span', { className: 'dsh-powertoys-switch' },
                  React.createElement('input', {
                    type: 'checkbox',
                    checked: prefs.includeTools,
                    'aria-label': '折叠附带工具调用',
                    onChange: () => togglePref('includeTools'),
                  }),
                  React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
                ),
              ),
              React.createElement('label', { className: 'dsh-powertoys-glass-row dsh-powertoys-export-opt' },
                React.createElement('span', { className: 'dsh-powertoys-glass-label' }, '附带 AI 耗时摘要'),
                React.createElement('span', { className: 'dsh-powertoys-switch' },
                  React.createElement('input', {
                    type: 'checkbox',
                    checked: prefs.includeStats,
                    'aria-label': '附带 AI 耗时摘要',
                    onChange: () => togglePref('includeStats'),
                  }),
                  React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
                ),
              ),
              React.createElement('div', { className: 'dsh-powertoys-export-actions' },
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-alarm-btn',
                  'data-powertoys-export-action': 'download',
                  disabled: busy !== '',
                  onClick: () => runAction('download'),
                }, busy === 'download' ? '导出中…' : `下载 .${prefs.format || 'md'}`),
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-alarm-btn',
                  'data-secondary': 'true',
                  'data-powertoys-export-action': 'copy',
                  disabled: busy !== '',
                  onClick: () => runAction('copy'),
                }, busy === 'copy' ? '复制中…' : '复制内容'),
              ),
              React.createElement('div', { className: 'dsh-powertoys-export-actions', style: { marginTop: '6px' } },
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-alarm-btn',
                  'data-secondary': 'true',
                  'data-powertoys-export-action': 'obsidian',
                  disabled: busy !== '',
                  style: { width: '100%' },
                  onClick: () => { void runObsidianAction() },
                }, busy === 'obsidian' ? '写入 Obsidian 中…' : '直写 Obsidian 交接笔记'),
              ),
              prefs.richCopyEnabled !== false
                ? React.createElement('div', { className: 'dsh-powertoys-export-actions', style: { marginTop: '6px' } },
                    React.createElement('button', {
                      type: 'button',
                      className: 'dsh-powertoys-alarm-btn',
                      'data-secondary': 'true',
                      'data-powertoys-export-action': 'copy-rich',
                      disabled: busy !== '',
                      style: { width: '100%' },
                      onClick: async () => {
                        setBusy('rich')
                        try {
                          const res = await copyActiveConversationRichText()
                          setStatus({ tone: res.ok ? 'ok' : 'warn', text: res.message })
                        } finally {
                          setBusy('')
                        }
                      },
                    }, busy === 'rich' ? '复制富文本中…' : '复制富文本（飞书 / Word / Notion）'),
                  )
                : null,
              status.text !== ''
                ? React.createElement('div', {
                    className: 'dsh-powertoys-menu-status',
                    'data-tone': status.tone,
                  }, status.text)
                : null,
            )
          : null,
      )
    }

    // ==== src/client/modules/duration.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Module ④: Honest AI working duration badge and breakdown popover (`duration`).
     */
    /* ---------------- ② duration badge (unchanged contract) ---------------- */

    /**
     * Fallback fold over the loaded chat nodes, used only until the host
     * projection arrives.
     * @param nodes - loaded chat nodes of the current Session.
     * @returns figures shaped like the projection's view.
     */
    function foldNodes(nodes) {
      let llmMs = 0
      let toolMs = 0
      let askMs = 0
      let asks = 0
      let toolCalls = 0
      let steps = 0
      const tools = {}
      const turns = new Set()
      for (const node of nodes) {
        if (node === null || typeof node !== 'object') continue
        if (node.kind === 'tool-result') {
          if (node.callTime === null || node.callTime === undefined) continue
          const ms = Math.max(0, node.time - node.callTime)
          toolCalls += 1
          const name = node.name || node.call?.name || '(unnamed)'
          if (name === 'ask_user_question') {
            askMs += ms
            asks += 1
            continue
          }
          toolMs += ms
          const row = tools[name] ?? { calls: 0, ms: 0, maxMs: 0, errors: 0 }
          tools[name] = {
            calls: row.calls + 1,
            ms: row.ms + ms,
            maxMs: Math.max(row.maxMs, ms),
            errors: row.errors + (node.isError === true ? 1 : 0),
          }
          continue
        }
        if (node.kind !== 'assistant') continue
        steps += 1
        if (typeof node.turn === 'number') turns.add(node.turn)
        const timing = node.timing
        if (timing === undefined || timing === null) continue
        if (timing.stepStartTime !== null && timing.stepStartTime !== undefined) {
          llmMs += Math.max(0, timing.completedTime - timing.stepStartTime)
        }
      }
      // The window carries no step/end event, so a closed step is recovered as
      // its model span plus the tool spans (and question waits excluded from
      // aiWorkingMs, matching the host projection).
      const aiWorkingMs = llmMs + toolMs
      const busyMs = aiWorkingMs + askMs
      return {
        aiWorkingMs,
        busyMs,
        llmMs,
        toolMs,
        askMs,
        asks,
        toolCalls,
        steps,
        turns: turns.size,
        tools,
        approvals: 0,
        approvalMs: 0,
        approvalByTool: {},
        openStep: null,
      }
    }

    function PowerToysBadge({ useProjection, useChat }) {
      const enabled = useFeatureEnabled('duration')
      const hubMode = useHubMode()
      const concealed = useSlotConcealed('duration')
      const stats = useProjection('powertoysStats')
      const nodes = useChat(s => s.legacy.nodes)
      const fallback = useMemo(
        () => enabled && (stats === undefined || stats === null) && nodes !== undefined
          ? foldNodes(nodes.values())
          : null,
        [enabled, stats, nodes],
      )
      const source = stats ?? fallback
      const openStep = source?.openStep ?? null

      const [now, setNow] = useState(() => Date.now())
      useEffect(() => {
        if (!enabled || openStep === null) return undefined
        setNow(Date.now())
        const timer = setInterval(() => setNow(Date.now()), 1000)
        return () => clearInterval(timer)
      }, [enabled, openStep === null ? null : openStep.start])

      const [open, setOpen] = useState(false)
      const [tab, setTab] = useState('session')
      const [globalStats, setGlobalStats] = useState(null)
      const [globalBusy, setGlobalBusy] = useState(false)
      const anchorRef = useRef(null)
      const panelRef = useRef(null)
      const [pos, setPos] = useState(null)

      const liveStepMs = openStep === null ? 0 : Math.max(0, now - openStep.start)
      const workingMs = (source?.aiWorkingMs ?? 0) + liveStepMs

      useEffect(() => {
        if (!enabled && open) setOpen(false)
      }, [enabled, open])

      useEffect(() => {
        if (!enabled || !open || tab !== 'global') return undefined
        let cancelled = false
        setGlobalBusy(true)
        fetch(hostRouteUrl('powertoys/stats-summary?days=7'))
          .then(res => (res.ok ? res.json() : null))
          .then(data => {
            if (!cancelled && data && data.ok) setGlobalStats(data)
          })
          .catch(() => {})
          .finally(() => {
            if (!cancelled) setGlobalBusy(false)
          })
        return () => { cancelled = true }
      }, [enabled, open, tab])

      useEffect(() => {
        if (!enabled || !open) return undefined
        const place = () => {
          const anchor = anchorRef.current
          const panel = panelRef.current
          if (anchor === null || panel === null) return
          const box = anchor.getBoundingClientRect()
          const width = panel.offsetWidth
          const height = panel.offsetHeight
          const left = Math.min(Math.max(8, box.right - width), window.innerWidth - width - 8)
          const below = box.bottom + 8
          const top = below + height > window.innerHeight - 8
            ? Math.max(8, box.top - height - 8)
            : below
          setPos({ left, top })
        }
        place()
        window.addEventListener('resize', place)
        window.addEventListener('scroll', place, true)
        return () => {
          window.removeEventListener('resize', place)
          window.removeEventListener('scroll', place, true)
        }
      }, [enabled, open])

      useEffect(() => {
        if (!enabled || !open) return undefined
        const onDown = event => {
          const inPanel = panelRef.current?.contains(event.target) === true
          const inAnchor = anchorRef.current?.contains(event.target) === true
          if (!inPanel && !inAnchor) setOpen(false)
        }
        const onKey = event => { if (event.key === 'Escape') setOpen(false) }
        document.addEventListener('pointerdown', onDown, true)
        document.addEventListener('keydown', onKey, true)
        return () => {
          document.removeEventListener('pointerdown', onDown, true)
          document.removeEventListener('keydown', onKey, true)
        }
      }, [enabled, open])

      const tools = useMemo(() => {
        const approvalByTool = source?.approvalByTool ?? {}
        const rows = Object.entries(source?.tools ?? {}).map(([tool, value]) => {
          const waitMs = approvalByTool[tool]?.ms ?? 0
          return {
            tool,
            calls: value.calls ?? 0,
            rawMs: value.ms ?? 0,
            waitMs,
            execMs: Math.max(0, (value.ms ?? 0) - waitMs),
          }
        })
        rows.sort((a, b) => (b.execMs - a.execMs) || (b.calls - a.calls))
        return rows
      }, [source?.tools, source?.approvalByTool])

      const toolCallsShown = useMemo(
        () => tools.reduce((sum, item) => sum + item.calls, 0),
        [tools],
      )

      if (!enabled || hubMode) return null

      if (source === undefined || source === null) {
        // Neither the projection nor the window fold has data yet. Show a
        // placeholder instead of vanishing, so a missing number is visible.
        return React.createElement('button', {
          type: 'button',
          className: 'dsh-powertoys-badge',
          'data-pt-flight-id': 'duration',
          style: concealed ? { visibility: 'hidden' } : undefined,
          'data-live': 'false',
          title: '会话耗时：正在读取…',
          disabled: true,
        },
          React.createElement('span', { className: 'dsh-powertoys-dot' }),
          React.createElement('span', null, '—'),
        )
      }

      const badge = React.createElement('button', {
        ref: anchorRef,
        type: 'button',
        className: 'dsh-powertoys-badge',
        'data-pt-flight-id': 'duration',
        style: concealed ? { visibility: 'hidden' } : undefined,
        'data-live': openStep === null ? 'false' : 'true',
        title: '本会话 AI 实际工作时长（不含等待你审批和回答的时间）',
        'aria-expanded': open,
        'aria-controls': open ? PANEL_ID : undefined,
        onClick: () => setOpen(value => !value),
      },
        React.createElement('span', { className: 'dsh-powertoys-dot' }),
        React.createElement('span', null, span(workingMs)),
      )

      if (!open) return badge

      const approvalMs = source.approvalMs ?? 0
      const askMs = source.askMs ?? 0
      const toolMs = source.toolMs ?? 0
      const modelMs = source.llmMs ?? 0

      const row = (label, ms, hint) => [
        React.createElement('dt', { key: `l:${label}`, title: hint }, label),
        React.createElement('dd', { key: `v:${label}`, 'data-zero': ms === 0 ? 'true' : 'false' }, precise(ms)),
      ]

      const renderGlobalOverview = () => {
        if (globalBusy && globalStats === null) {
          return React.createElement('div', { className: 'dsh-powertoys-note' }, '正在汇总最近 7 天 AI 工作时长…')
        }
        if (globalStats === null) {
          return React.createElement('div', { className: 'dsh-powertoys-note' }, '暂未获取到跨会话统计汇总，请确认已重启 DSH 启用宿主路由。')
        }
        const daily = Array.isArray(globalStats.daily) ? globalStats.daily : []
        const maxMs = Math.max(1, ...daily.map(d => d.workMs || 0))
        const barW = 28
        const gap = 10
        const chartW = Math.max(220, daily.length * (barW + gap))
        const chartH = 74

        return React.createElement('div', { 'data-powertoys-global-stats': 'true' },
          React.createElement('dl', { className: 'dsh-powertoys-rows', style: { marginTop: '6px' } },
            React.createElement('dt', null, '今日活跃'),
            React.createElement('dd', null, `${span(globalStats.today?.workMs ?? 0)} · ${globalStats.today?.turns ?? 0} 轮`),
            React.createElement('dt', null, '近 7 天'),
            React.createElement('dd', null, `${span(globalStats.week?.workMs ?? 0)} · ${globalStats.week?.turns ?? 0} 轮`),
            React.createElement('dt', null, '历史累计'),
            React.createElement('dd', null, `${span(globalStats.allTime?.workMs ?? 0)} · ${globalStats.allTime?.sessions ?? 0} 会话`),
          ),
          daily.length > 0
            ? React.createElement('div', { style: { marginTop: '10px' } },
                React.createElement('div', { className: 'dsh-powertoys-sec' }, '近 7 日 AI 实际工作时长'),
                React.createElement('svg', {
                  viewBox: `0 0 ${chartW} ${chartH + 18}`,
                  width: '100%',
                  height: 92,
                  role: 'img',
                  'aria-label': '近 7 日 AI 工作时长柱状图',
                },
                  ...daily.map((d, idx) => {
                    const h = d.workMs > 0 ? Math.max(5, Math.round((d.workMs / maxMs) * chartH)) : 2
                    const x = idx * (barW + gap) + 4
                    const y = chartH - h
                    return React.createElement('g', { key: d.date },
                      React.createElement('rect', {
                        x,
                        y,
                        width: barW,
                        height: h,
                        rx: 5,
                        fill: d.workMs > 0 ? '#d97706' : 'rgba(148,163,184,0.28)',
                      }),
                      React.createElement('text', {
                        x: x + barW / 2,
                        y: chartH + 13,
                        textAnchor: 'middle',
                        fontSize: '9.5',
                        fill: 'currentColor',
                        opacity: 0.68,
                      }, String(d.date || '').slice(5)),
                    )
                  }),
                ),
              )
            : null,
          Array.isArray(globalStats.topSessions) && globalStats.topSessions.length > 0
            ? React.createElement('div', null,
                React.createElement('div', { className: 'dsh-powertoys-sec' }, '最耗时活跃会话 Top 5'),
                React.createElement('div', { className: 'dsh-powertoys-tools' },
                  React.createElement('span', { className: 'n', style: { opacity: .5 } }, '会话'),
                  React.createElement('span', { className: 'c' }, '轮次'),
                  React.createElement('span', { className: 't', style: { opacity: .5 } }, '工作时长'),
                  ...globalStats.topSessions.flatMap(s => [
                    React.createElement('span', {
                      key: `sn:${s.sessionId}`,
                      className: 'n',
                      title: `${s.title}${s.workspace ? ` (${s.workspace})` : ''}`,
                    }, s.title),
                    React.createElement('span', { key: `sc:${s.sessionId}`, className: 'c' }, String(s.turns ?? 0)),
                    React.createElement('span', { key: `st:${s.sessionId}`, className: 't' }, span(s.workMs ?? 0)),
                  ]),
                ),
              )
            : null,
        )
      }

      const panel = React.createElement('div', {
        ref: panelRef,
        id: PANEL_ID,
        className: 'dsh-powertoys-panel',
        role: 'dialog',
        'aria-label': '会话耗时分解',
        style: pos === null ? { right: 26, top: 56 } : { left: pos.left, top: pos.top },
      },
        React.createElement('div', { className: 'dsh-powertoys-title' },
          React.createElement('span', null, tab === 'global' ? 'AI 效率总览' : 'AI 工作时长'),
          React.createElement('div', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center' } },
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-outline-filter',
              'data-active': tab === 'session' ? 'true' : 'false',
              onClick: () => setTab('session'),
            }, '本会话'),
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-outline-filter',
              'data-active': tab === 'global' ? 'true' : 'false',
              onClick: () => setTab('global'),
            }, '7 日总览'),
          ),
        ),
        tab === 'global'
          ? renderGlobalOverview()
          : React.createElement(React.Fragment, null,
              React.createElement('div', { className: 'dsh-powertoys-hero' },
                React.createElement('b', null, precise(workingMs)),
                React.createElement('span', null,
                  openStep === null
                    ? `${source.turns ?? 0} 轮 · ${source.steps ?? 0} 步（不含等待你审批和回答的时间）`
                    : '进行中：已计入当前步骤'),
              ),
              React.createElement('dl', { className: 'dsh-powertoys-rows' },
                [
                  row('模型输出', modelMs, 'step/start → assistant/message'),
                  row('工具执行', toolMs, 'tool/call → tool/result，已减去审批和提问等待'),
                  row('等待你审批', approvalMs, 'approval/asked → approval/decided'),
                  askMs > 0 ? row('等待你回答', askMs, 'ask_user_question 的 tool/call → tool/result') : null,
                  row('步骤总跨度', source.busyMs ?? 0, 'step/start → step/end，含等待'),
                ].filter(part => part !== null).flat(),
              ),
              (approvalMs > 0 || askMs > 0)
                ? React.createElement('div', { className: 'dsh-powertoys-wait' },
                  `其中 ${precise(approvalMs + askMs)} 是在等你（审批 ${precise(approvalMs)} + 回答 ${precise(askMs)}），已从「工具执行」和「AI 工作时长」里扣除。`)
                : null,
              tools.length > 0
                ? React.createElement('div', null,
                  React.createElement('div', { className: 'dsh-powertoys-sec' }, `工具明细 · ${toolCallsShown} 次`),
                  React.createElement('div', { className: 'dsh-powertoys-tools' },
                    React.createElement('span', { className: 'n', style: { opacity: .5 } }, '名称'),
                    React.createElement('span', { className: 'c' }, '次数'),
                    React.createElement('span', { className: 't', style: { opacity: .5 } }, '总耗时'),
                    ...tools.slice(0, 14).flatMap(({ tool, calls, rawMs, waitMs, execMs }) => [
                      React.createElement('span', {
                        key: `n:${tool}`,
                        className: 'n',
                        title: waitMs > 0
                          ? `${tool}（原始 ${precise(rawMs)}，已扣审批 ${precise(waitMs)}）`
                          : tool,
                      }, tool),
                      React.createElement('span', { key: `c:${tool}`, className: 'c' }, String(calls)),
                      React.createElement('span', { key: `t:${tool}`, className: 't' }, precise(execMs)),
                    ]),
                  ),
                )
                : null,
              React.createElement('div', { className: 'dsh-powertoys-note' },
                '数字来自宿主对会话日志的整体折叠，翻页、刷新都不改变它。'
                + '各工具耗时已扣除审批等待。'),
            ),
      )

      return React.createElement(React.Fragment, null, badge, panel)
    }

    // ==== src/client/modules/alert.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Module ⑤: Repeating audible alert while any session awaits human input (`alert`).
     */
    /**
     * Play the approval alert sound: the semantic earcon matrix when the user has
     * opted in (or a custom uploaded clip, which always wins), otherwise the
     * classic repeating chime whose two-note figure existing users expect.
     */
    function playApprovalSound(config) {
      if (config.sound === 'file') return playAlert(config)
      if (config.semanticEarcons !== false && readExplicitSemanticEarcons() === true) {
        return playSemanticEarcon('approval-needed', config)
      }
      return playAlert(config)
    }

    /**
     * Repeat the alert while any session has a prompt open.
     *
     * Mounted in `shell.overlay`, so it exists regardless of which session view
     * is showing. The timer restarts whenever the interval setting changes and
     * stops the moment the prompt is answered — that stop is the whole point of
     * reading `pendingInteraction` instead of a one-shot event.
     */
    function AlertRuntime({ useSessionStatus }) {
      const alertEnabled = useFeatureEnabled('alert')
      const config = useNotifyConfig()
      const effectiveEnabled = alertEnabled && config.enabled
      const pending = useSessionStatus(snapshot => {
        for (const status of snapshot.values()) {
          if (status.pendingInteraction !== undefined) return true
        }
        return false
      })

      const startedAtRef = useRef(0)

      useEffect(() => {
        if (!effectiveEnabled || pending !== true) {
          startedAtRef.current = 0
          return undefined
        }
        let cancelled = false
        startedAtRef.current = Date.now()
        // Fire immediately, then every `intervalSec`. Waiting a full interval
        // first would miss the case where the user is still at the keyboard.
        playApprovalSound(config)
        if (config.intervalSec <= 0) {
          return () => { cancelled = true }
        }
        const timer = setInterval(() => {
          if (cancelled || !isFeatureEnabled('alert')) {
            clearInterval(timer)
            return
          }
          if (config.maxSeconds > 0 && Date.now() - startedAtRef.current > config.maxSeconds * 1000) {
            clearInterval(timer)
            return
          }
          playApprovalSound(config)
        }, config.intervalSec * 1000)
        return () => {
          cancelled = true
          clearInterval(timer)
        }
        // Re-arm when the interval, clip, or volume changes mid-wait.
      }, [effectiveEnabled, config.intervalSec, config.sound, config.volume, config.maxSeconds, config.semanticEarcons, pending])

      return null
    }

    // ==== src/client/modules/turn-end.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Module ⑥: Non-persistent turn-end alarm and delayed Windows power actions (`turnEnd`).
     * Includes the frame-wide `TurnEndRuntime` overlay AND the `TurnEndComposerControls`
     * quick switches (with Liquid Glass popovers) mounted inside the chat composer bar.
     */
    /**
     * Sync the in-memory host keep-awake lock (`/powertoys/keep-awake`).
     * Non-fatal when the host lacks the route or runs in headless/test mode.
     */
    async function syncKeepAwakeOnHost(action, { keepDisplay = false, reason = 'running-session' } = {}) {
      if (typeof fetch !== 'function') return null
      try {
        const res = await fetch(hostRouteUrl('powertoys/keep-awake'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(action === 'release' ? { action: 'release' } : { action, keepDisplay, reason }),
        })
        return await res.json().catch(() => null)
      } catch {
        return null
      }
    }

    /**
     * Watch one Session's `running` flag and act once when it falls to false.
     *
     * Why `running` and not a log event: the log lives in the host, and a
     * browser half that folded it would have to duplicate the whole projection
     * just to learn "the turn is over". `SessionStatus.running` is the host's
     * own answer to that question, already published per session, and it drops
     * only when the turn really ends — including a cancelled one.
     *
     * Frame-wide (`shell.overlay`), so the reminder fires for whichever Session
     * is actually finishing, not just the one on screen.
     *
     * @param root0 - standard overlay props.
     * @param root0.useSessionStatus - per-Session running/pending snapshot.
     */
    function powerActionLabel(action) {
      return POWER_ACTION_LABELS[action] ?? '关机'
    }

    async function rehydrateShutdownFromHost() {
      try {
        const res = await fetch(hostRouteUrl('powertoys/shutdown'))
        if (!res.ok) return null
        const body = await res.json().catch(() => null)
        if (body === null) return null
        if (body.capabilities && typeof body.capabilities === 'object') {
          turnEndStore.setCapabilities(body.capabilities)
        }
        if (body.scheduled && typeof body.scheduled.at === 'number' && body.scheduled.at > Date.now()) {
          turnEndStore.setShutdown(body.scheduled)
          return body.scheduled
        }
        return null
      } catch {
        return null
      }
    }

    async function cancelShutdownOnHost() {
      const currentAction = turnEndStore.getSnapshot().shutdown?.action ?? turnEndStore.getSnapshot().value.powerAction
      const label = powerActionLabel(currentAction)
      turnEndStore.setStatus('cancel', { tone: '', text: `正在取消自动${label}…` })
      try {
        const response = await fetch(hostRouteUrl('powertoys/shutdown'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ cancel: true }),
        })
        const body = await response.json().catch(() => ({}))
        if (!response.ok) {
          if (body.scheduled === null) turnEndStore.setShutdown(null)
          turnEndStore.setStatus('', {
            tone: 'warn',
            text: body.message === undefined || body.message === ''
              ? `取消${label}失败（HTTP ${response.status}）`
              : `取消${label}失败：${body.message}`,
          })
          return
        }
        turnEndStore.setShutdown(null)
        turnEndStore.setStatus('', { tone: '', text: `已取消自动${label}。` })
      } catch (error) {
        turnEndStore.setStatus('', { tone: 'warn', text: `取消${label}失败：${String(error?.message ?? error)}` })
      }
    }

    function TurnEndRuntime({ useSessionStatus }) {
      const config = useNotifyConfig()
      const enabled = useFeatureEnabled('turnEnd')
      const { value: turnEnd, busy, alarm, shutdown } = useTurnEnd()
      const [nowMs, setNowMs] = useState(() => Date.now())

      /** sessionId → last observed running flag, so an all-idle fall can be detected. */
      const runningRef = useRef(new Map())
      /** Interval handle for the repeating alarm. */
      const repeatRef = useRef(null)
      /** Live notify config ref so an active alarm uses latest sound/volume. */
      const configRef = useRef(config)
      configRef.current = config

      const stopRepeat = useCallback(() => {
        if (repeatRef.current !== null) {
          clearInterval(repeatRef.current.timer)
          repeatRef.current = null
        }
      }, [])

      const dismissAlarm = useCallback(() => {
        stopRepeat()
        turnEndStore.stopAlarm()
      }, [stopRepeat])

      // Stop the interval, alarm popup, and any un-fired armed intents whenever
      // the module is turned off — leaving an already-scheduled OS shutdown intact.
      useEffect(() => {
        if (!enabled) {
          stopRepeat()
          turnEndStore.stopAlarm()
          turnEndStore.disarm('all')
          return
        }
        if (alarm === null || !alarm.repeating) stopRepeat()
      }, [enabled, alarm, stopRepeat])

      // Re-hydrate an already-scheduled host shutdown on mount (e.g. after page reload)
      // EVEN when `turnEnd` is toggled off, so an active OS countdown never loses its
      // one-click Cancel button.
      useEffect(() => {
        let cancelled = false
        rehydrateShutdownFromHost().then(scheduled => {
          if (!cancelled && scheduled !== null) setNowMs(Date.now())
        })
        return () => { cancelled = true }
      }, [])

      // Live 1s countdown while a real shutdown is scheduled — runs regardless of
      // `enabled` so toggling the module off cannot freeze the remaining seconds.
      useEffect(() => {
        if (shutdown === null || shutdown.dryRun || typeof shutdown.at !== 'number') {
          return undefined
        }
        setNowMs(Date.now())
        const timer = setInterval(() => {
          const t = Date.now()
          setNowMs(t)
          if (t >= shutdown.at) {
            clearInterval(timer)
            turnEndStore.setShutdown(null)
          }
        }, 1000)
        return () => clearInterval(timer)
      }, [shutdown])

      const requestShutdown = useCallback(async (delaySeconds, action = 'shutdown') => {
        const label = powerActionLabel(action)
        turnEndStore.setStatus('shutdown', { tone: '', text: `正在请求${label}（延迟 ${delaySeconds} 秒）…` })
        try {
          const response = await fetch(hostRouteUrl('powertoys/shutdown'), {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ delaySeconds, action }),
          })
          const body = await response.json().catch(() => ({}))
          if (body.capabilities && typeof body.capabilities === 'object') {
            turnEndStore.setCapabilities(body.capabilities)
          }
          if (!response.ok) {
            turnEndStore.setStatus('', {
              tone: 'warn',
              text: body.message === undefined
                ? `${label}请求失败（HTTP ${response.status}）`
                : `${label}请求失败：${body.message}`,
            })
            return
          }
          if (body.dryRun === true || body.disabled === true) {
            const previewCmd = typeof body.command === 'string' ? body.command : 'shutdown'
            const previewArgv = Array.isArray(body.argv) ? body.argv : []
            const previewDelay = Number.isFinite(body.delaySeconds) ? body.delaySeconds : delaySeconds
            const previewAction = typeof body.action === 'string' ? body.action : action
            turnEndStore.setShutdown({
              at: null,
              action: previewAction,
              delaySeconds: previewDelay,
              dryRun: true,
              command: previewCmd,
              argv: previewArgv,
              message: typeof body.message === 'string' ? body.message : '',
            })
            turnEndStore.setStatus('', {
              tone: '',
              text: `演练模式：未执行真实${powerActionLabel(previewAction)}（模拟命令：${previewCmd} ${previewArgv.join(' ')}）。`,
            })
            return
          }
          const scheduled = body.scheduled && typeof body.scheduled.at === 'number'
            ? { action, ...body.scheduled }
            : { at: Date.now() + delaySeconds * 1000, delaySeconds, action }
          turnEndStore.setShutdown(scheduled)
          setNowMs(Date.now())
          const schedLabel = powerActionLabel(scheduled.action)
          const cancelTip = scheduled.action === 'shutdown' ? '可点击弹窗或运行 shutdown /a 取消' : '可点击弹窗立即取消'
          turnEndStore.setStatus('', {
            tone: '',
            text: `已安排在 ${scheduled.delaySeconds ?? delaySeconds} 秒后${schedLabel}，${cancelTip}。`,
          })
        } catch (error) {
          turnEndStore.setStatus('', { tone: 'warn', text: `${label}请求失败：${String(error?.message ?? error)}` })
        }
      }, [])

      // A selector returning only the running IDs: an unrelated status publish
      // (pendingInteraction, completionUnread) cannot retrigger the effect.
      const runningBits = useSessionStatus(snapshot => {
        const ids = []
        for (const [id, status] of snapshot) {
          if (status.running === true) ids.push(id)
        }
        return ids.join('|')
      })

      const layoutPrefs = useLayoutPrefs()
      const keepAwakeHeldRef = useRef(false)

      // #17 Keep Awake: hold an OS execution-state lock strictly while at least one
      // session is actively running, and release immediately on idle/toggle/unmount.
      useEffect(() => {
        const shouldHold = enabled && layoutPrefs.keepAwakeWhileRunning === true && runningBits !== ''
        const keepDisplay = layoutPrefs.keepAwakeDisplay === true
        if (!shouldHold) {
          if (keepAwakeHeldRef.current) {
            keepAwakeHeldRef.current = false
            void syncKeepAwakeOnHost('release')
          }
          return undefined
        }
        const pulse = () => {
          if (!tabSync.isLeader()) return
          keepAwakeHeldRef.current = true
          void syncKeepAwakeOnHost('acquire', { keepDisplay, reason: 'running-session' })
        }
        pulse()
        const timer = setInterval(pulse, 60_000)
        return () => {
          clearInterval(timer)
        }
      }, [enabled, runningBits, layoutPrefs.keepAwakeWhileRunning, layoutPrefs.keepAwakeDisplay])

      useEffect(() => () => {
        if (keepAwakeHeldRef.current) {
          keepAwakeHeldRef.current = false
          void syncKeepAwakeOnHost('release')
        }
      }, [])

      useEffect(() => {
        if (!enabled) {
          runningRef.current = new Map()
          return undefined
        }
        const nowRunning = new Set(runningBits === '' ? [] : runningBits.split('|'))
        const previous = runningRef.current

        // Fire only when at least one session was running and ALL running
        // sessions have now finished, so a quick side conversation never
        // prematurely rings or shuts down while a long task is still running.
        const allIdleAfterRun = previous.size > 0 && nowRunning.size === 0
        runningRef.current = new Map([...nowRunning].map(id => [id, true]))
        if (!allIdleAfterRun) return undefined

        const state = turnEndStore.getSnapshot().value
        if (!state.alertArmed && !state.shutdownArmed) return undefined

        if (state.alertArmed) {
          stopRepeat()
          playSemanticEarcon('turn-completed', configRef.current)
          turnEndStore.disarm('alert')
          const intervalSec = Math.max(3, state.alertIntervalSec)
          turnEndStore.startAlarm({ repeating: state.alertRepeat, intervalSec })
          if (state.alertRepeat) {
            const timer = setInterval(() => {
              const snap = turnEndStore.getSnapshot()
              if (snap.alarm === null || !snap.alarm.repeating) {
                stopRepeat()
                return
              }
              if (snap.value.alertMaxSeconds > 0 && Date.now() - snap.alarm.startedAt >= snap.value.alertMaxSeconds * 1000) {
                stopRepeat()
                turnEndStore.markAlarmTimedOut()
                return
              }
              playSemanticEarcon('turn-completed', configRef.current)
              turnEndStore.bumpAlarmCount()
            }, intervalSec * 1000)
            repeatRef.current = { timer }
          }
        }

        if (state.shutdownArmed) {
          turnEndStore.disarm('shutdown')
          if (keepAwakeHeldRef.current) {
            keepAwakeHeldRef.current = false
            void syncKeepAwakeOnHost('release').finally(() => {
              void requestShutdown(state.shutdownDelaySec, state.powerAction)
            })
          } else {
            void requestShutdown(state.shutdownDelaySec, state.powerAction)
          }
        }
        return undefined
      }, [enabled, runningBits, requestShutdown, stopRepeat])

      useEffect(() => () => stopRepeat(), [stopRepeat])

      const armed = turnEnd.alertArmed || turnEnd.shutdownArmed
      const showAlarm = enabled && alarm !== null
      const showArmed = enabled && armed
      // Always keep a real OS shutdown countdown visible even when `turnEnd` is off.
      const showShutdown = shutdown !== null && (enabled || shutdown.dryRun !== true)
      if (!showAlarm && !showArmed && !showShutdown) return null

      const remainingSec = shutdown !== null && !shutdown.dryRun && typeof shutdown.at === 'number'
        ? Math.max(0, Math.ceil((shutdown.at - nowMs) / 1000))
        : 0

      const armedParts = []
      if (turnEnd.alertArmed) {
        armedParts.push(turnEnd.alertRepeat ? `完成后每 ${turnEnd.alertIntervalSec}s 响铃` : '完成后响铃')
      }
      if (turnEnd.shutdownArmed) {
        armedParts.push(`完成后 ${turnEnd.shutdownDelaySec}s ${powerActionLabel(turnEnd.powerAction)}`)
      }

      const activePowerAction = shutdown?.action ?? turnEnd.powerAction
      const activePowerLabel = powerActionLabel(activePowerAction)

      return React.createElement('div', {
        className: 'dsh-powertoys-toast-stack',
        'data-role': 'turnend-overlay',
      },
        !showAlarm
          ? null
          : React.createElement('div', {
            className: 'dsh-powertoys-alarm-card',
            role: 'alertdialog',
            'aria-label': '任务完成闹铃提醒',
            'data-kind': 'alarm',
            'data-role': 'turnend-alarm-dialog',
          },
            React.createElement('div', { className: 'dsh-powertoys-alarm-head' },
              React.createElement('span', { className: 'dsh-powertoys-alarm-title' }, '本轮任务已完成'),
              React.createElement('span', { className: 'dsh-powertoys-alarm-badge' },
                alarm.repeating ? `响铃中 · 第 ${alarm.count} 次` : `已响 ${alarm.count} 次`),
            ),
            React.createElement('div', { className: 'dsh-powertoys-alarm-desc' },
              alarm.repeating
                ? `每隔 ${alarm.intervalSec} 秒重复响铃，点击下方按钮立即停止。`
                : alarm.timedOut
                  ? '已达最长提醒时长，响铃已自动停止。'
                  : '单次提醒已完成，本次开关已自动复位。'),
            React.createElement('div', { className: 'dsh-powertoys-alarm-actions' },
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-alarm-btn',
                'data-role': 'turnend-alarm-stop',
                onClick: dismissAlarm,
              }, alarm.repeating ? '停止响铃' : '知道了'),
            ),
          ),

        !showShutdown
          ? null
          : shutdown.dryRun === true
            ? React.createElement('div', {
              className: 'dsh-powertoys-alarm-card',
              role: 'status',
              'data-kind': 'dryrun',
              'data-role': 'turnend-dryrun-dialog',
            },
              React.createElement('div', { className: 'dsh-powertoys-alarm-head' },
                React.createElement('span', { className: 'dsh-powertoys-alarm-title' }, `${activePowerLabel}演练已触发（未真实执行）`),
                React.createElement('span', { className: 'dsh-powertoys-alarm-badge' }, 'DRY RUN'),
              ),
              React.createElement('div', { className: 'dsh-powertoys-alarm-desc' },
                `已拦截真实${activePowerLabel}，模拟命令：${shutdown.command ?? 'shutdown'} ${(shutdown.argv ?? []).join(' ')}`),
              React.createElement('div', { className: 'dsh-powertoys-alarm-actions' },
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-alarm-btn',
                  'data-secondary': 'true',
                  'data-role': 'turnend-dryrun-dismiss',
                  onClick: () => turnEndStore.setShutdown(null),
                }, '关闭'),
              ),
            )
            : React.createElement('div', {
              className: 'dsh-powertoys-alarm-card',
              role: 'alertdialog',
              'aria-label': `自动${activePowerLabel}倒计时`,
              'data-kind': 'shutdown',
              'data-role': 'turnend-shutdown-dialog',
            },
              React.createElement('div', { className: 'dsh-powertoys-alarm-head' },
                React.createElement('span', { className: 'dsh-powertoys-alarm-title' }, `即将自动${activePowerLabel}`),
                React.createElement('span', { className: 'dsh-powertoys-alarm-badge' }, `${remainingSec} 秒`),
              ),
              React.createElement('div', { className: 'dsh-powertoys-alarm-desc' },
                activePowerAction === 'shutdown'
                  ? `本轮输出已完成，系统将在 ${remainingSec} 秒后关机。点击下方按钮或运行 shutdown /a 可立即取消。`
                  : `本轮输出已完成，系统将在 ${remainingSec} 秒后进入${activePowerLabel}。点击下方按钮可立即取消。`),
              React.createElement('div', { className: 'dsh-powertoys-alarm-actions' },
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-alarm-btn',
                  'data-danger': 'true',
                  'data-role': 'turnend-shutdown-cancel',
                  disabled: busy === 'cancel',
                  onClick: () => { void cancelShutdownOnHost() },
                }, busy === 'cancel' ? '正在取消…' : `立即取消${activePowerLabel}`),
              ),
            ),

        !showArmed
          ? null
          : React.createElement('div', {
            className: 'dsh-powertoys-armed-pill',
            role: 'status',
            'data-danger': turnEnd.shutdownArmed ? 'true' : 'false',
            'data-role': 'turnend-armed-pill',
          },
            React.createElement('span', { className: 'dsh-powertoys-armed-dot', 'aria-hidden': 'true' }),
            React.createElement('span', null, `${armedParts.join(' · ')}（待命）`),
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-pill-close',
              title: '取消待命',
              'aria-label': '取消本轮结束待命',
              'data-role': 'turnend-armed-cancel',
              onClick: () => turnEndStore.disarm('all'),
            }, '×'),
          ),
      )
    }

    /**
     * Composer-bar quick switches for `turnEnd` (mounted in `conversation.input.right`).
     *
     * Clicking a switch from OFF -> ON arms it immediately and opens a Liquid Glass
     * secondary popover to fine-tune parameters; clicking ON -> OFF disarms directly
     * without popping up the menu.
     */
    function TurnEndComposerControls() {
      const enabled = useFeatureEnabled('turnEnd')
      const hubMode = useHubMode()
      const layoutPrefs = useLayoutPrefs()
      const concealed = useSlotConcealed('turnEnd')
      const notifyConfig = useNotifyConfig()
      const { value: turnEnd, busy, shutdown, capabilities } = useTurnEnd()
      const [openPopover, setOpenPopover] = useState(null)
      const wrapRef = useRef(null)

      // Close popover on click-outside or Escape (keeps armed switches intact).
      useEffect(() => {
        if (openPopover === null) return undefined
        const onPointerDown = event => {
          if (wrapRef.current !== null && !wrapRef.current.contains(event.target)) {
            setOpenPopover(null)
          }
        }
        const onKeyDown = event => {
          if (event.key === 'Escape') setOpenPopover(null)
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [openPopover])

      // Close popover if the module itself is switched off.
      useEffect(() => {
        if (!enabled) setOpenPopover(null)
      }, [enabled])

      const onToggleAlert = useCallback(() => {
        if (!turnEnd.alertArmed) {
          turnEndStore.set({ alertArmed: true })
          setOpenPopover('alert')
        } else {
          turnEndStore.set({ alertArmed: false })
          setOpenPopover(prev => (prev === 'alert' ? null : prev))
        }
      }, [turnEnd.alertArmed])

      const onTogglePower = useCallback(() => {
        if (!turnEnd.shutdownArmed) {
          turnEndStore.set({ shutdownArmed: true })
          setOpenPopover('power')
          void rehydrateShutdownFromHost()
        } else {
          turnEndStore.set({ shutdownArmed: false })
          setOpenPopover(prev => (prev === 'power' ? null : prev))
        }
      }, [turnEnd.shutdownArmed])

      const onToggleKeepAwake = useCallback(() => {
        const next = !(layoutPrefs.keepAwakeWhileRunning === true)
        layoutPrefsStore.set({ keepAwakeWhileRunning: next })
        if (next) {
          setOpenPopover('awake')
        } else {
          setOpenPopover(prev => (prev === 'awake' ? null : prev))
        }
      }, [layoutPrefs.keepAwakeWhileRunning])

      if (!enabled || hubMode) return null

      const powerLabel = powerActionLabel(turnEnd.powerAction)
      const keepAwakeOn = layoutPrefs.keepAwakeWhileRunning === true
      const keepDisplayOn = layoutPrefs.keepAwakeDisplay === true
      const hibernateSupported = capabilities?.hibernate?.supported !== false
      const sleepSupported = capabilities?.sleep?.supported !== false
      const shutdownSupported = capabilities?.shutdown?.supported !== false
      const hasLiveShutdown = shutdown !== null && shutdown.dryRun !== true

      return React.createElement('div', {
        ref: wrapRef,
        className: 'dsh-powertoys-composer-group',
        'data-role': 'composer-turnend-controls',
        'data-powertoys-composer-item': 'turnEnd',
        'data-pt-flight-id': 'turnEnd',
        style: concealed ? { visibility: 'hidden' } : undefined,
      },
        React.createElement('button', {
          type: 'button',
          className: 'dsh-powertoys-composer-btn',
          title: turnEnd.alertArmed
            ? (turnEnd.alertRepeat ? `本轮完成后每 ${turnEnd.alertIntervalSec}s 响铃（点击关闭）` : '本轮完成后响铃一次（点击关闭）')
            : '本轮完成后响铃提醒（开启并设置参数）',
          'aria-label': '本轮完成后响铃开关',
          'aria-pressed': turnEnd.alertArmed ? 'true' : 'false',
          'data-role': 'composer-turnend-alert-btn',
          'data-armed': turnEnd.alertArmed ? 'true' : 'false',
          onClick: onToggleAlert,
        },
          React.createElement(BellIcon),
          turnEnd.alertArmed ? React.createElement('span', { className: 'dsh-powertoys-composer-dot', 'aria-hidden': 'true' }) : null,
        ),

        React.createElement('button', {
          type: 'button',
          className: 'dsh-powertoys-composer-btn',
          title: turnEnd.shutdownArmed
            ? `本轮完成后 ${turnEnd.shutdownDelaySec}s ${powerLabel}（点击关闭）`
            : `本轮完成后自动${powerLabel}（开启并设置参数）`,
          'aria-label': '本轮完成后电源动作开关',
          'aria-pressed': turnEnd.shutdownArmed ? 'true' : 'false',
          'data-role': 'composer-turnend-power-btn',
          'data-armed': turnEnd.shutdownArmed ? 'true' : 'false',
          'data-danger': 'true',
          onClick: onTogglePower,
        },
          React.createElement(PowerIcon),
          turnEnd.shutdownArmed ? React.createElement('span', { className: 'dsh-powertoys-composer-dot', 'aria-hidden': 'true' }) : null,
        ),

        React.createElement('button', {
          type: 'button',
          className: 'dsh-powertoys-composer-btn',
          title: keepAwakeOn
            ? `长任务运行中防休眠：已开启（${keepDisplayOn ? '同时保持亮屏' : '允许息屏'}，点击关闭）`
            : '长任务运行中防休眠（点击独立开启，不会触发关机）',
          'aria-label': '长任务运行中防休眠开关',
          'aria-pressed': keepAwakeOn ? 'true' : 'false',
          'data-role': 'composer-turnend-keepawake-btn',
          'data-armed': keepAwakeOn ? 'true' : 'false',
          'data-tone': 'awake',
          onClick: onToggleKeepAwake,
        },
          React.createElement(KeepAwakeIcon),
          keepAwakeOn ? React.createElement('span', { className: 'dsh-powertoys-composer-dot', 'aria-hidden': 'true' }) : null,
        ),

        openPopover !== 'alert'
          ? null
          : React.createElement('div', {
            className: 'dsh-powertoys-glass-popover dsh-powertoys-composer-popover',
            role: 'dialog',
            'aria-label': '本轮结束响铃设置',
            'data-role': 'composer-turnend-alert-popover',
          },
            React.createElement('div', { className: 'dsh-powertoys-glass-head' },
              React.createElement('span', { className: 'dsh-powertoys-glass-title' }, '本轮结束响铃'),
              React.createElement('span', { className: 'dsh-powertoys-glass-pill', 'data-tone': 'accent' }, '已待命'),
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-glass-close',
                'aria-label': '收起面板',
                onClick: () => setOpenPopover(null),
              }, '×'),
            ),

            React.createElement('div', { className: 'dsh-powertoys-glass-row' },
              React.createElement('span', { className: 'dsh-powertoys-glass-label' }, '重复提醒'),
              React.createElement('label', { className: 'dsh-powertoys-switch' },
                React.createElement('input', {
                  type: 'checkbox',
                  'aria-label': '重复提醒',
                  'data-role': 'composer-alert-repeat',
                  checked: turnEnd.alertRepeat,
                  onChange: event => turnEndStore.set({ alertRepeat: event.target.checked }),
                }),
                React.createElement('span', {
                  className: 'dsh-powertoys-switch-track',
                  'aria-hidden': 'true',
                }),
              ),
            ),

            React.createElement('div', { className: 'dsh-powertoys-glass-row' },
              React.createElement('span', { className: 'dsh-powertoys-glass-label' }, '响铃间隔'),
              React.createElement('div', { className: 'dsh-powertoys-glass-ctrl' },
                React.createElement('input', {
                  type: 'number', min: 3, max: 600, step: 1,
                  'data-role': 'composer-alert-interval',
                  value: turnEnd.alertIntervalSec,
                  disabled: !turnEnd.alertRepeat,
                  onChange: event => {
                    const value = Number(event.target.value)
                    if (Number.isFinite(value)) turnEndStore.set({ alertIntervalSec: value })
                  },
                }),
                React.createElement('span', { className: 'dsh-powertoys-num' }, '秒'),
              ),
            ),

            React.createElement('div', { className: 'dsh-powertoys-glass-row' },
              React.createElement('span', { className: 'dsh-powertoys-glass-label' }, '最长重复'),
              React.createElement('div', { className: 'dsh-powertoys-glass-ctrl' },
                React.createElement('input', {
                  type: 'number', min: 0, max: 7200, step: 30,
                  'data-role': 'composer-alert-max',
                  value: turnEnd.alertMaxSeconds,
                  disabled: !turnEnd.alertRepeat,
                  onChange: event => {
                    const value = Number(event.target.value)
                    if (Number.isFinite(value)) turnEndStore.set({ alertMaxSeconds: value })
                  },
                }),
                React.createElement('span', { className: 'dsh-powertoys-num' }, '秒'),
              ),
            ),

            React.createElement('div', { className: 'dsh-powertoys-glass-row' },
              React.createElement('span', { className: 'dsh-powertoys-glass-label' }, '提示音'),
              React.createElement('div', { className: 'dsh-powertoys-glass-ctrl' },
                React.createElement('select', {
                  'data-role': 'composer-alert-sound',
                  value: notifyConfig.sound,
                  onChange: event => notifyStore.set({ sound: event.target.value }),
                },
                  ...BUILTIN_SOUNDS.map(s => React.createElement('option', { key: s.id, value: s.id }, s.label)),
                  React.createElement('option', { value: 'file', disabled: notifyConfig.fileName === '' },
                    notifyConfig.fileName === '' ? '自定义（设置页导入）' : `自定义：${notifyConfig.fileName}`),
                ),
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-glass-mini-btn',
                  onClick: () => playAlert(notifyConfig),
                }, '试听'),
              ),
            ),
          ),

        openPopover !== 'power'
          ? null
          : React.createElement('div', {
            className: 'dsh-powertoys-glass-popover dsh-powertoys-composer-popover',
            role: 'dialog',
            'aria-label': '本轮结束电源动作设置',
            'data-role': 'composer-turnend-power-popover',
          },
            React.createElement('div', { className: 'dsh-powertoys-glass-head' },
              React.createElement('span', { className: 'dsh-powertoys-glass-title' }, '本轮结束电源'),
              React.createElement('span', { className: 'dsh-powertoys-glass-pill', 'data-tone': 'danger' }, '已待命'),
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-glass-close',
                'aria-label': '收起面板',
                onClick: () => setOpenPopover(null),
              }, '×'),
            ),

            React.createElement('div', { className: 'dsh-powertoys-glass-row' },
              React.createElement('span', { className: 'dsh-powertoys-glass-label' }, '执行动作'),
              React.createElement('div', { className: 'dsh-powertoys-glass-ctrl' },
                React.createElement('select', {
                  'data-role': 'composer-power-action',
                  value: turnEnd.powerAction,
                  onChange: event => turnEndStore.set({ powerAction: event.target.value }),
                },
                  React.createElement('option', { value: 'shutdown', disabled: !shutdownSupported }, '关机'),
                  React.createElement('option', { value: 'sleep', disabled: !sleepSupported }, '睡眠'),
                  React.createElement('option', { value: 'hibernate', disabled: !hibernateSupported },
                    hibernateSupported ? '休眠' : '休眠（系统未启用）'),
                ),
              ),
            ),

            React.createElement('div', { className: 'dsh-powertoys-glass-row' },
              React.createElement('span', { className: 'dsh-powertoys-glass-label' }, '反悔延迟'),
              React.createElement('div', { className: 'dsh-powertoys-glass-ctrl' },
                React.createElement('input', {
                  type: 'number', min: 10, max: 3600, step: 10,
                  'data-role': 'composer-power-delay',
                  value: turnEnd.shutdownDelaySec,
                  onChange: event => {
                    const value = Number(event.target.value)
                    if (Number.isFinite(value)) turnEndStore.set({ shutdownDelaySec: value })
                  },
                }),
                React.createElement('span', { className: 'dsh-powertoys-num' }, '秒'),
              ),
            ),

            React.createElement('div', { className: 'dsh-powertoys-glass-presets' },
              ...[30, 60, 180].map(sec => React.createElement('button', {
                key: sec,
                type: 'button',
                className: 'dsh-powertoys-glass-chip',
                'data-active': turnEnd.shutdownDelaySec === sec ? 'true' : 'false',
                onClick: () => turnEndStore.set({ shutdownDelaySec: sec }),
              }, `${sec}s`)),
            ),

            !hasLiveShutdown
              ? null
              : React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-alarm-btn',
                'data-danger': 'true',
                disabled: busy === 'cancel',
                onClick: () => { void cancelShutdownOnHost() },
              }, busy === 'cancel' ? '正在取消…' : `立即取消当前${powerActionLabel(shutdown.action)}`),
          ),

        openPopover !== 'awake'
          ? null
          : React.createElement('div', {
            className: 'dsh-powertoys-glass-popover dsh-powertoys-composer-popover',
            role: 'dialog',
            'aria-label': '长任务运行中防休眠设置',
            'data-role': 'composer-turnend-keepawake-popover',
          },
            React.createElement('div', { className: 'dsh-powertoys-glass-head' },
              React.createElement('span', { className: 'dsh-powertoys-glass-title' }, '运行中防休眠'),
              React.createElement('span', { className: 'dsh-powertoys-glass-pill', 'data-tone': 'awake' }, '保活已开启'),
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-glass-close',
                'aria-label': '收起面板',
                onClick: () => setOpenPopover(null),
              }, '×'),
            ),

            React.createElement('div', { className: 'dsh-powertoys-glass-row' },
              React.createElement('span', { className: 'dsh-powertoys-glass-label' }, '同时保持亮屏'),
              React.createElement('label', { className: 'dsh-powertoys-switch' },
                React.createElement('input', {
                  type: 'checkbox',
                  'aria-label': '防休眠时同时保持亮屏',
                  'data-role': 'composer-keep-awake-display',
                  checked: keepDisplayOn,
                  onChange: event => layoutPrefsStore.set({ keepAwakeDisplay: event.target.checked }),
                }),
                React.createElement('span', {
                  className: 'dsh-powertoys-switch-track',
                  'aria-hidden': 'true',
                }),
              ),
            ),

            React.createElement('div', { className: 'dsh-powertoys-glass-hint' },
              '仅在有会话运行时阻止系统自动睡眠，全部跑完后立即释放；独立生效，不会启动任务完成关机。'),
          ),
      )
    }

    // ==== src/client/modules/watchdog.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Module ⑧: Read-only Watchdog overlay (`watchdog`).
     *
     * Subscribes to `/powertoys/watchdog/stream` (SSE) while enabled, syncs user
     * preferences to `/powertoys/watchdog/config`, renders Liquid Glass alert cards
     * with matched evidence excerpts, and reuses `playAlert` + optional browser
     * notifications. Intentionally NEVER offers an auto-abort or one-click stop
     * button — jumping to the session lets the user decide with DSH's native Stop.
     */
    /**
     * In-memory bridge of the currently active watchdog alerts (written by
     * `WatchdogOverlay` on every SSE snapshot). Sibling runtimes — most notably
     * `RemindersRuntime`'s Win11 taskbar progress bar — subscribe read-only instead
     * of opening a second SSE connection.
     */
    let watchdogAlertsSnapshot = { value: [] }
    const watchdogAlertsListeners = new Set()

    const watchdogAlertsStore = {
      getSnapshot: () => watchdogAlertsSnapshot,
      subscribe(listener) {
        watchdogAlertsListeners.add(listener)
        return () => watchdogAlertsListeners.delete(listener)
      },
      set(alerts) {
        const next = Array.isArray(alerts) ? alerts.slice() : []
        const prev = watchdogAlertsSnapshot.value
        if (
          prev.length === next.length
          && prev.every((item, i) => item?.id === next[i]?.id && item?.severity === next[i]?.severity)
        ) {
          return
        }
        watchdogAlertsSnapshot = { value: next }
        for (const listener of [...watchdogAlertsListeners]) {
          try { listener() } catch { /* isolate subscriber failures */ }
        }
      },
      clear() {
        watchdogAlertsStore.set([])
      },
      hasCritical() {
        return watchdogAlertsSnapshot.value.some(alert => alert?.severity === 'critical')
      },
    }

    function syncWatchdogConfigToHost(enabled, prefs) {
      if (typeof fetch !== 'function') return Promise.resolve(false)
      return fetch(hostRouteUrl('powertoys/watchdog/config'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          enabled: enabled === true,
          sensitivity: prefs.sensitivity,
          budgetTokens: prefs.budgetTokens,
          ringOnCritical: prefs.ringOnCritical,
          ringOnWarning: prefs.ringOnWarning,
          desktopNotify: prefs.desktopNotify,
          detectTextLoop: prefs.detectTextLoop !== false,
          detectToolLoop: prefs.detectToolLoop !== false,
          detectTurnChurn: prefs.detectTurnChurn !== false,
          contextRotEnabled: prefs.contextRotEnabled !== false,
        }),
      })
        .then(res => res.ok)
        .catch(() => false)
    }

    function dismissWatchdogAlertOnHost(sessionId, alertId, scope = 'step') {
      if (typeof fetch !== 'function') return Promise.resolve(false)
      return fetch(hostRouteUrl('powertoys/watchdog/dismiss'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId, alertId, scope }),
      })
        .then(res => res.ok)
        .catch(() => false)
    }

    function watchdogCategoryLabel(alert) {
      const cat = alert?.category || ''
      const kind = String(alert?.kind || '')
      if (cat === 'context_rot' || kind.startsWith('context-')) return '上下文健康'
      if (cat === 'text' || kind.startsWith('text-')) return '正文复读'
      if (cat === 'tool' || kind.startsWith('tool-')) return '工具循环'
      if (cat === 'turn' || kind.startsWith('turn-')) return '整轮空转'
      return '思考监控'
    }

    function formatWatchdogTurnStats(turnStats) {
      if (!turnStats || typeof turnStats !== 'object') return ''
      const parts = []
      const tok = Number(turnStats.reasoningTokens) || 0
      const steps = Number(turnStats.reasoningSteps) || 0
      const tools = Number(turnStats.toolCalls) || 0
      const errs = Number(turnStats.errorCalls) || 0
      if (tok > 0) {
        const label = tok >= 1000 ? `${(tok / 1000).toFixed(1)}k tok` : `${tok} tok`
        parts.push(steps > 1 ? `思考 ${label}（${steps} 步）` : `思考 ${label}`)
      }
      if (tools > 0) parts.push(`工具 ${tools} 次`)
      if (errs > 0) parts.push(`失败 ${errs} 次`)
      return parts.join(' · ')
    }

    function fireDesktopNotification(alert, onOpenSession) {
      if (typeof window.Notification !== 'function') return
      if (window.Notification.permission !== 'granted') return
      if (!claimCrossTabNotification(`watchdog:${alert.sessionId || 'global'}:${alert.id || alert.severity}`, 10000)) return
      try {
        const prefix = alert.severity === 'critical' ? '⚠️ ' : '💭 '
        const body = alert.excerpt
          ? `${alert.summary}\n「${alert.excerpt}」`
          : alert.summary
        const n = new window.Notification(`${prefix}${alert.title}`, {
          body,
          tag: `dsh-powertoys-watchdog:${alert.sessionId}`,
        })
        n.onclick = () => {
          try { window.focus() } catch {}
          if (typeof onOpenSession === 'function' && alert.sessionId) {
            onOpenSession(alert.sessionId)
          }
          try { n.close() } catch {}
        }
      } catch {
        // Notification constructor may throw in restricted webviews.
      }
    }

    /**
     * One-click context handoff archive for `context_rot` alerts.
     *
     * - With `exportPrefs.obsidianDir` configured: writes the handoff note straight
     *   into the Obsidian vault via `POST /powertoys/export-obsidian`.
     * - Otherwise: falls back to a plain Markdown download from `/powertoys/export-md`
     *   and returns a gentle hint telling the user to configure the vault path.
     */
    async function archiveWatchdogHandoff(alert) {
      const sessionId = String(alert?.sessionId || '').trim()
      if (!sessionId) return { ok: false, message: '当前告警没有可归档的会话' }
      const obsidianDir = String(exportPrefsStore.getSnapshot().value.obsidianDir || '').trim()
      if (typeof fetch !== 'function') return { ok: false, message: '当前环境不支持导出' }
      if (obsidianDir) {
        try {
          const res = await fetch(hostRouteUrl('powertoys/export-obsidian'), {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId, targetDir: obsidianDir }),
          })
          const body = await res.json().catch(() => null)
          if (!res.ok || !body?.ok) {
            return { ok: false, message: body?.message || body?.error || `写入失败（HTTP ${res.status}）` }
          }
          return {
            ok: true,
            message: `已写入 Obsidian：${body.filename || body.filePath || '交接笔记.md'}`,
          }
        } catch (error) {
          return { ok: false, message: `写入失败：${String(error?.message ?? error)}` }
        }
      }
      try {
        const url = hostRouteUrl(`powertoys/export-md?sessionId=${encodeURIComponent(sessionId)}&format=raw`)
        const res = await fetch(url)
        if (!res.ok) return { ok: false, message: `导出失败（HTTP ${res.status}）` }
        const markdown = await res.text()
        const filename = `dsh-handoff-${sessionId.slice(0, 12)}.md`
        triggerMarkdownDownload(filename, markdown)
        return { ok: true, message: '未配置 Obsidian 目录，已改为下载 Markdown 交接笔记' }
      } catch (error) {
        return { ok: false, message: `导出失败：${String(error?.message ?? error)}` }
      }
    }

    /**
     * Pure presentation + SSE runtime component mounted in `shell.overlay`.
     */
    function WatchdogOverlay({ openSession }) {
      const enabled = useFeatureEnabled('watchdog')
      const prefs = useWatchdogPrefs()
      const notifyConfig = useNotifyConfig()
      const [alerts, setAlerts] = useState([])
      const [handoffMsg, setHandoffMsg] = useState({ id: '', tone: '', text: '' })
      const notifiedIdsRef = useRef(new Set())
      const notifyConfigRef = useRef(notifyConfig)
      const prefsRef = useRef(prefs)
      const openSessionRef = useRef(openSession)

      notifyConfigRef.current = notifyConfig
      prefsRef.current = prefs
      openSessionRef.current = openSession

      const applyIncomingAlerts = useCallback(nextList => {
        const list = Array.isArray(nextList) ? nextList : []
        setAlerts(list)
        watchdogAlertsStore.set(list)
        const activeIds = new Set(list.map(a => a.id))
        // Keep notifiedIds bounded to active alerts
        for (const id of notifiedIdsRef.current) {
          if (!activeIds.has(id)) notifiedIdsRef.current.delete(id)
        }
        const p = prefsRef.current
        const nCfg = notifyConfigRef.current
        for (const alert of list) {
          if (!alert || !alert.id || notifiedIdsRef.current.has(alert.id)) continue
          notifiedIdsRef.current.add(alert.id)
          notifyBus.emit({
            type: 'watchdog-alert',
            sessionId: alert.sessionId || '',
            title: alert.title || '思考看门狗告警',
            summary: alert.summary || alert.evidence || '',
            level: alert.severity === 'critical' ? 'critical' : 'warn',
          })
          const shouldRing = alert.severity === 'critical'
            ? p.ringOnCritical !== false
            : p.ringOnWarning === true
          if (shouldRing) {
            try {
              playSemanticEarcon('watchdog-alert', nCfg)
            } catch {
              // ignore audio failures in locked autoplay contexts
            }
          }
          if (p.desktopNotify !== false && (alert.severity === 'critical' || p.ringOnWarning === true)) {
            fireDesktopNotification(alert, openSessionRef.current)
          }
        }
      }, [])

      // Sync user config to host whenever feature switch or watchdog prefs change
      useEffect(() => {
        syncWatchdogConfigToHost(enabled, prefs)
      }, [
        enabled,
        prefs.sensitivity,
        prefs.budgetTokens,
        prefs.ringOnCritical,
        prefs.ringOnWarning,
        prefs.desktopNotify,
        prefs.contextRotEnabled,
      ])

      // Subscribe to SSE stream only while feature is enabled
      useEffect(() => {
        if (!enabled) {
          setAlerts([])
          watchdogAlertsStore.clear()
          notifiedIdsRef.current.clear()
          return undefined
        }

        let disposed = false
        let source = null
        let pollTimer = null

        const fetchStateOnce = () => {
          if (typeof fetch !== 'function') return Promise.resolve(false)
          return fetch(hostRouteUrl('powertoys/watchdog/state'))
            .then(res => (res.ok ? res.json() : null))
            .then(data => {
              if (disposed || !data || data.ok !== true) return false
              applyIncomingAlerts(data.alerts)
              return true
            })
            .catch(() => false)
        }

        if (typeof window.EventSource === 'function') {
          try {
            source = new window.EventSource(hostRouteUrl('powertoys/watchdog/stream'))
            const onSnapshot = event => {
              if (disposed) return
              try {
                const payload = JSON.parse(event.data)
                if (payload && Array.isArray(payload.alerts)) {
                  applyIncomingAlerts(payload.alerts)
                }
              } catch {
                // ignore malformed frame
              }
            }
            source.addEventListener('snapshot', onSnapshot)
            source.onmessage = onSnapshot
            // A stream that dies after the handshake (host restart, session
            // rotation, proxy idle timeout) leaves `source` non-null forever, so
            // the polling fallback below would never start and the watchdog would
            // go silent with no visible symptom. Drop back to polling instead:
            // EventSource reconnects on its own only while the host is reachable,
            // and this keeps alerts flowing even when it is not.
            source.onerror = () => {
              if (disposed) return
              try { source?.close() } catch { /* already closed */ }
              source = null
              if (pollTimer === null) {
                pollTimer = window.setInterval(() => {
                  if (!disposed) fetchStateOnce()
                }, 4000)
              }
            }
            // Also fetch initial state in case SSE handshake is delayed behind a proxy
            fetchStateOnce()
          } catch {
            source = null
          }
        }

        if (source === null) {
          fetchStateOnce()
          pollTimer = window.setInterval(() => {
            if (!disposed) fetchStateOnce()
          }, 4000)
        }

        return () => {
          disposed = true
          if (source !== null) {
            try { source.close() } catch {}
          }
          if (pollTimer !== null) window.clearInterval(pollTimer)
        }
      }, [enabled, applyIncomingAlerts])

      const handleDismiss = useCallback(alert => {
        setAlerts(prev => prev.filter(item => item.id !== alert.id))
        dismissWatchdogAlertOnHost(alert.sessionId, alert.id, 'step')
      }, [])

      const handleMuteTurn = useCallback(alert => {
        setAlerts(prev => prev.filter(item => item.sessionId !== alert.sessionId))
        dismissWatchdogAlertOnHost(alert.sessionId, alert.id, 'turn')
      }, [])

      const handleJump = useCallback(alert => {
        if (typeof openSessionRef.current === 'function' && alert.sessionId) {
          openSessionRef.current(alert.sessionId)
        }
      }, [])

      const handleArchiveHandoff = useCallback(async alert => {
        setHandoffMsg({ id: alert.id, tone: '', text: '正在归档交接笔记…' })
        const result = await archiveWatchdogHandoff(alert)
        setHandoffMsg({ id: alert.id, tone: result.ok ? 'ok' : 'warn', text: result.message })
      }, [])

      if (!enabled || alerts.length === 0) return null

      const visible = alerts.slice(0, 3)

      return React.createElement('div', {
        className: 'dsh-powertoys-wd-stack',
        'data-powertoys-watchdog': 'true',
        role: 'region',
        'aria-label': '思考看门狗告警',
      },
        visible.map(alert => {
          const isCritical = alert.severity === 'critical'
          return React.createElement('section', {
            key: alert.id,
            className: 'dsh-powertoys-wd-card',
            'data-severity': alert.severity,
            'data-kind': alert.kind,
            role: isCritical ? 'alert' : 'status',
          },
            React.createElement('div', { className: 'dsh-powertoys-wd-head' },
              React.createElement('span', { className: 'dsh-powertoys-wd-ico', 'aria-hidden': 'true' },
                React.createElement(WatchdogIcon),
              ),
              React.createElement('div', { className: 'dsh-powertoys-wd-title-wrap' },
                React.createElement('strong', { className: 'dsh-powertoys-wd-title' }, alert.title),
                React.createElement('div', { className: 'dsh-powertoys-wd-meta' },
                  React.createElement('span', { className: 'dsh-powertoys-wd-session', title: alert.sessionTitle },
                    alert.sessionTitle || alert.sessionId),
                  React.createElement('span', { className: 'dsh-powertoys-wd-tag' }, watchdogCategoryLabel(alert)),
                  alert.isSubagent
                    ? React.createElement('span', { className: 'dsh-powertoys-wd-tag' }, '子代理')
                    : null,
                ),
              ),
              React.createElement('span', {
                className: 'dsh-powertoys-wd-badge',
                'data-severity': alert.severity,
              }, isCritical ? '确诊异常' : '温和提醒'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-wd-summary' }, alert.summary),
            (() => {
              const turnLine = formatWatchdogTurnStats(alert.turnStats)
              return turnLine
                ? React.createElement('div', { className: 'dsh-powertoys-wd-metrics' }, `本轮累计：${turnLine}`)
                : null
            })(),
            alert.excerpt
              ? React.createElement('blockquote', { className: 'dsh-powertoys-wd-excerpt' }, `「${alert.excerpt}」`)
              : null,
            alert.category === 'context_rot'
              ? React.createElement('div', { className: 'dsh-powertoys-wd-actions' },
                  React.createElement('button', {
                    type: 'button',
                    className: 'dsh-powertoys-wd-btn',
                    'data-action': 'archive-handoff',
                    title: '把当前会话整理成带 Frontmatter 与问答目录的交接笔记，写入 Obsidian 或下载 Markdown',
                    onClick: () => { void handleArchiveHandoff(alert) },
                  }, '归档交接笔记'),
                  handoffMsg.id === alert.id && handoffMsg.text !== ''
                    ? React.createElement('span', {
                        className: 'dsh-powertoys-wd-status-bar',
                        'data-tone': handoffMsg.tone,
                        'data-wd-handoff-msg': 'true',
                      }, handoffMsg.text)
                    : null,
                )
              : null,
            React.createElement('div', { className: 'dsh-powertoys-wd-actions' },
              typeof openSession === 'function'
                ? React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-wd-btn',
                  'data-primary': 'true',
                  'data-action': 'jump',
                  onClick: () => handleJump(alert),
                }, '跳转该会话')
                : null,
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-wd-btn',
                'data-action': 'mute-turn',
                title: '本轮内不再提醒此会话，下一轮提问自动恢复',
                onClick: () => handleMuteTurn(alert),
              }, '本轮静音'),
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-wd-btn',
                'data-action': 'dismiss',
                onClick: () => handleDismiss(alert),
              }, '忽略本步'),
            ),
          )
        }),
      )
    }

    // ==== src/client/modules/composer-assist.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * T1 Composer Productivity Utilities (zero dependencies):
     *   - #42 Per-session Draft Vault (`dsh-powertoys:draft:<sessionId>`):
     *         400 ms debounced persistence, synchronous purge on submit, 14-day /
     *         30-session LRU pruning, automatic restore when returning to a session
     *         with an empty composer.
     *   - #38 Mixed CJK / English / Code Token Estimator pill:
     *         script-aware heuristic (~5-10% vs o200k/cl100k, < 1 KB, zero WASM),
     *         gentle large-payload warning above 20k tokens.
     */
    /**
     * Locate the active DSH chat composer input while ignoring PowerToys own UI.
     */
    function locateComposerInput(doc = typeof document !== 'undefined' ? document : null) {
      if (doc === null || typeof doc.querySelectorAll !== 'function') return null
      const isPowerToysEl = el => typeof el?.closest === 'function' && el.closest('[class*="dsh-powertoys-"]') !== null
      const isVisible = el => {
        if (!el) return false
        if (el.disabled || el.readOnly) return false
        if (typeof el.getBoundingClientRect === 'function') {
          const box = el.getBoundingClientRect()
          if (box.width === 0 && box.height === 0) return false
        }
        return true
      }

      const isEditable = el => {
        if (!el) return false
        if (String(el.tagName || '').toUpperCase() === 'TEXTAREA') return true
        const ce = typeof el.getAttribute === 'function' ? el.getAttribute('contenteditable') : el.contentEditable
        return ce === 'true' || ce === '' || el.isContentEditable === true
      }

      // Prefer DSH 0.3.0+ canonical Lexical composer host `[data-composer-input]`
      // so unrelated side-panel `<textarea>` elements cannot hijack composer tools.
      const canonical = Array.from(doc.querySelectorAll('[data-composer-input]'))
      for (let i = canonical.length - 1; i >= 0; i -= 1) {
        const el = canonical[i]
        if (!isPowerToysEl(el) && isVisible(el) && isEditable(el)) return el
      }

      const textareas = Array.from(doc.querySelectorAll('textarea'))
      for (let i = textareas.length - 1; i >= 0; i -= 1) {
        const el = textareas[i]
        if (!isPowerToysEl(el) && isVisible(el)) return el
      }

      const editables = Array.from(doc.querySelectorAll('[contenteditable="true"]'))
      for (let i = editables.length - 1; i >= 0; i -= 1) {
        const el = editables[i]
        if (!isPowerToysEl(el) && isVisible(el)) return el
      }
      return null
    }

    const DRAFT_MAX_ENTRIES = 30
    const DRAFT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000
    const LARGE_TOKEN_WARN_THRESHOLD = 20_000
    const CJK_RE = /[\u3000-\u9fff\uac00-\ud7af\u3040-\u309f\u30a0-\u30ff]/g
    const CODE_SYMBOL_RE = /[{}()[\]<>+\-*/=\\_#@$%^&|~`.,;:!?]/g
    const HIGH_ENTROPY_RE = /[A-Za-z0-9+/=_-]{64,}/

    /**
     * Estimate LLM token count for mixed Chinese/Japanese/Korean, English, and
     * source code text with zero dictionary overhead.
     * @param {string} rawText
     * @returns {{ tokens: number, chars: number, cjkCount: number, isCodeHeavy: boolean, highEntropy: boolean, warnLarge: boolean }}
     */
    function estimateMixedTokens(rawText) {
      const text = String(rawText ?? '')
      const chars = text.length
      if (chars === 0) {
        return { tokens: 0, chars: 0, cjkCount: 0, isCodeHeavy: false, highEntropy: false, warnLarge: false }
      }
      const cjkMatches = text.match(CJK_RE)
      const cjkCount = cjkMatches ? cjkMatches.length : 0
      const nonCjk = cjkCount > 0 ? text.replace(CJK_RE, '') : text
      const nonCjkChars = nonCjk.length

      let nonCjkTokens = 0
      let isCodeHeavy = false
      if (nonCjkChars > 0) {
        const symMatches = nonCjk.match(CODE_SYMBOL_RE)
        const symDensity = symMatches ? symMatches.length / nonCjkChars : 0
        isCodeHeavy = symDensity > 0.25
        if (isCodeHeavy) {
          nonCjkTokens = nonCjkChars / 3.1
        } else {
          const words = nonCjk.trim().split(/\s+/).filter(Boolean).length
          const byChars = nonCjkChars / 4.0
          const byWords = words > 0 ? words * 1.3 : byChars
          nonCjkTokens = Math.min(byChars, byWords)
        }
      }

      const highEntropy = HIGH_ENTROPY_RE.test(nonCjk)
      const tokens = Math.max(1, Math.round(nonCjkTokens + cjkCount * 0.95))
      return {
        tokens,
        chars,
        cjkCount,
        isCodeHeavy,
        highEntropy,
        warnLarge: tokens >= LARGE_TOKEN_WARN_THRESHOLD,
      }
    }

    /**
     * Format compact composer badge string for estimated tokens & characters.
     * Returns empty string below `minChars` to stay invisible during short replies.
     */
    function formatTokenPillText(metrics, minChars = 12) {
      if (!metrics || metrics.chars < minChars) return ''
      const tokStr = metrics.tokens >= 1000
        ? `${(metrics.tokens / 1000).toFixed(metrics.tokens >= 10000 ? 0 : 1)}k`
        : String(metrics.tokens)
      const charStr = metrics.chars >= 1000
        ? `${(metrics.chars / 1000).toFixed(1)}k`
        : String(metrics.chars)
      return `${metrics.warnLarge ? '⚠️ ' : ''}~${tokStr} tok · ${charStr} 字`
    }

    /**
     * Build the storage key for a per-session draft, returning '' for an empty
     * session id so callers can NEVER read or write a shared `__new__` slot.
     */
    function draftKeyFor(sessionId) {
      const id = String(sessionId ?? '').trim()
      if (!id) return ''
      return `${DRAFT_VAULT_PREFIX}${id}`
    }

    /**
     * Pure state-machine decision for switching sessions (or first entering one).
     * Keeps an old conversation's text from leaking into another conversation when
     * the host reuses the same textarea DOM node across navigation.
     *
     * @returns {{ action: 'noop'|'clear'|'restore', text: string, showNotice: boolean }}
     */
    function reconcileSessionDraftSwitch({
      prevSessionId,
      nextSessionId,
      prevCachedText,
      currentComposerText,
      nextSavedDraft,
    }) {
      const nextSid = String(nextSessionId ?? '').trim()
      if (!nextSid) return { action: 'noop', text: '', showNotice: false }

      const prevSid = String(prevSessionId ?? '').trim()
      const current = String(currentComposerText ?? '')
      const cached = String(prevCachedText ?? '')
      const saved = String(nextSavedDraft ?? '')

      if (prevSid && prevSid !== nextSid) {
        if (!current.trim()) {
          return saved.trim()
            ? { action: 'restore', text: saved, showNotice: true }
            : { action: 'noop', text: '', showNotice: false }
        }
        if (current.trim() === cached.trim()) {
          return saved.trim()
            ? { action: 'restore', text: saved, showNotice: true }
            : { action: 'clear', text: '', showNotice: false }
        }
        return { action: 'noop', text: '', showNotice: false }
      }

      if (!prevSid) {
        if (!current.trim() && saved.trim()) {
          return { action: 'restore', text: saved, showNotice: true }
        }
        return { action: 'noop', text: '', showNotice: false }
      }

      return { action: 'noop', text: '', showNotice: false }
    }

    function resolveStorage(customStorage) {
      if (customStorage) return customStorage
      try {
        return typeof localStorage !== 'undefined' ? localStorage : null
      } catch {
        return null
      }
    }

    /**
     * Prune expired (> 14 days) or overflow (> 30 sessions) draft entries.
     */
    function pruneExpiredDrafts(storage, now = Date.now(), maxEntries = DRAFT_MAX_ENTRIES, maxAgeMs = DRAFT_MAX_AGE_MS) {
      const store = resolveStorage(storage)
      if (!store || typeof store.length !== 'number' || typeof store.key !== 'function') return 0
      const entries = []
      let removed = 0
      const keys = []
      for (let i = 0; i < store.length; i += 1) {
        const k = store.key(i)
        if (typeof k === 'string' && k.startsWith(DRAFT_VAULT_PREFIX)) keys.push(k)
      }
      for (const key of keys) {
        let parsed = null
        try {
          parsed = JSON.parse(store.getItem(key) || 'null')
        } catch {
          parsed = null
        }
        const updatedAt = Number(parsed?.updatedAt)
        const text = typeof parsed?.text === 'string' ? parsed.text : ''
        if (!text.trim() || !Number.isFinite(updatedAt) || now - updatedAt > maxAgeMs) {
          try { store.removeItem(key) } catch { /* ignore */ }
          removed += 1
        } else {
          entries.push({ key, updatedAt })
        }
      }
      if (entries.length > maxEntries) {
        entries.sort((a, b) => b.updatedAt - a.updatedAt)
        for (let i = maxEntries; i < entries.length; i += 1) {
          try { store.removeItem(entries[i].key) } catch { /* ignore */ }
          removed += 1
        }
      }
      return removed
    }

    function saveSessionDraft(sessionId, text, storage, now = Date.now()) {
      const key = draftKeyFor(sessionId)
      if (!key) return false
      const store = resolveStorage(storage)
      if (!store) return false
      const str = String(text ?? '')
      if (!str.trim()) {
        try { store.removeItem(key) } catch { /* ignore */ }
        return false
      }
      try {
        store.setItem(key, JSON.stringify({ text: str.slice(0, 120_000), updatedAt: Math.round(now) }))
        pruneExpiredDrafts(store, now)
        return true
      } catch {
        return false
      }
    }

    function loadSessionDraft(sessionId, storage, now = Date.now()) {
      const key = draftKeyFor(sessionId)
      if (!key) return ''
      const store = resolveStorage(storage)
      if (!store) return ''
      try {
        const raw = store.getItem(key)
        if (!raw) return ''
        const parsed = JSON.parse(raw)
        if (!parsed || typeof parsed.text !== 'string' || !parsed.text.trim()) return ''
        const updatedAt = Number(parsed.updatedAt)
        if (!Number.isFinite(updatedAt) || now - updatedAt > DRAFT_MAX_AGE_MS) {
          store.removeItem(key)
          return ''
        }
        return parsed.text
      } catch {
        return ''
      }
    }

    function clearSessionDraft(sessionId, storage) {
      const key = draftKeyFor(sessionId)
      if (!key) return false
      const store = resolveStorage(storage)
      if (!store) return false
      try {
        store.removeItem(key)
        return true
      } catch {
        return false
      }
    }

    function readComposerText(el) {
      if (!el) return ''
      return String(el.tagName || '').toUpperCase() === 'TEXTAREA'
        ? String(el.value ?? '')
        : String(el.innerText ?? el.textContent ?? '')
    }

    function writeComposerText(el, nextVal, doc = typeof document !== 'undefined' ? document : null) {
      if (!el) return false
      try {
        if (String(el.tagName || '').toUpperCase() === 'TEXTAREA') {
          const nativeSetter = typeof HTMLTextAreaElement !== 'undefined'
            ? Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
            : null
          if (typeof nativeSetter === 'function') nativeSetter.call(el, nextVal)
          else el.value = nextVal
        } else {
          if (typeof el.focus === 'function') el.focus()
          // DSH 0.3.0+ uses Lexical (`[data-composer-input]`); route through
          // `execCommand('insertText')` so Lexical reconciles the restored text
          // into its EditorState instead of discarding raw `textContent` writes.
          if (doc && typeof doc.execCommand === 'function') {
            try {
              const sel = typeof window !== 'undefined' && typeof window.getSelection === 'function'
                ? window.getSelection()
                : null
              if (sel && typeof doc.createRange === 'function') {
                const range = doc.createRange()
                range.selectNodeContents(el)
                sel.removeAllRanges()
                sel.addRange(range)
              }
            } catch {
              // Best-effort selection setup
            }
            if (doc.execCommand('insertText', false, nextVal)) return true
          }
          el.textContent = nextVal
        }
        if (typeof Event === 'function' && typeof el.dispatchEvent === 'function') {
          el.dispatchEvent(new Event('input', { bubbles: true }))
        }
        return true
      } catch {
        return false
      }
    }

    /**
     * Combined composer hook managing per-session draft persistence and live
     * token estimation with zero layout mutation on host elements.
     */
    function useComposerAssist({ sessionId, draftVaultEnabled, tokenEstimateEnabled }) {
      const [metrics, setMetrics] = useState(() => estimateMixedTokens(''))
      const [restoredNotice, setRestoredNotice] = useState('')
      const restoredForSessionRef = useRef('')
      const prevTextRef = useRef('')
      const activeSessionRef = useRef('')
      const sessionTextCacheRef = useRef(new Map())

      useEffect(() => {
        if ((!draftVaultEnabled && !tokenEstimateEnabled) || typeof document === 'undefined') {
          setMetrics(estimateMixedTokens(''))
          setRestoredNotice('')
          return undefined
        }

        let saveTimer = null
        let noticeTimer = null
        const sid = String(sessionId || '').trim()
        const cache = sessionTextCacheRef.current

        const updateMetrics = val => {
          if (tokenEstimateEnabled) setMetrics(estimateMixedTokens(val))
          else setMetrics(estimateMixedTokens(''))
        }

        const purgeCurrentDraft = () => {
          if (!sid) return
          if (draftVaultEnabled) clearSessionDraft(sid)
          cache.delete(sid)
        }

        const syncFromComposer = () => {
          const el = locateComposerInput(document)
          const val = readComposerText(el)
          updateMetrics(val)
          if (draftVaultEnabled && sid) {
            if (!val.trim() && prevTextRef.current.trim()) {
              // Composer just became empty (e.g. user clicked Send button) -> purge immediately.
              clearTimeout(saveTimer)
              purgeCurrentDraft()
            } else if (val.trim()) {
              clearTimeout(saveTimer)
              saveTimer = setTimeout(() => saveSessionDraft(sid, val), 400)
              cache.set(sid, val)
            } else if (!val.trim()) {
              cache.delete(sid)
            }
          } else if (sid) {
            cache.set(sid, val)
          }
          prevTextRef.current = val
        }

        const persistPrevSession = prevSid => {
          if (!draftVaultEnabled || !prevSid) return
          const prevText = cache.has(prevSid) ? String(cache.get(prevSid) ?? '') : prevTextRef.current
          if (String(prevText).trim()) saveSessionDraft(prevSid, prevText)
          else clearSessionDraft(prevSid)
          prevTextRef.current = prevText
        }

        const applyDecision = (el, current, decision) => {
          if (decision.action === 'restore') {
            const wrote = el ? writeComposerText(el, decision.text) : false
            if (wrote || el) {
              prevTextRef.current = decision.text
              cache.set(sid, decision.text)
              updateMetrics(decision.text)
              setRestoredNotice('已恢复本会话草稿')
              noticeTimer = setTimeout(() => setRestoredNotice(''), 2600)
              return
            }
            prevTextRef.current = current
            cache.set(sid, current)
            updateMetrics(current)
            return
          }
          if (decision.action === 'clear') {
            if (el) writeComposerText(el, '')
            prevTextRef.current = ''
            cache.set(sid, '')
            updateMetrics('')
            return
          }
          prevTextRef.current = current
          cache.set(sid, current)
          updateMetrics(current)
        }

        const prevSid = activeSessionRef.current
        const el = locateComposerInput(document)
        const current = readComposerText(el)

        if (sid && prevSid && prevSid !== sid) {
          // Persist the previous session's unsent text before leaving it.
          persistPrevSession(prevSid)
          const prevCached = cache.has(prevSid) ? String(cache.get(prevSid) ?? '') : prevTextRef.current
          const nextSaved = draftVaultEnabled ? loadSessionDraft(sid) : ''
          const decision = reconcileSessionDraftSwitch({
            prevSessionId: prevSid,
            nextSessionId: sid,
            prevCachedText: prevCached,
            currentComposerText: current,
            nextSavedDraft: nextSaved,
          })
          activeSessionRef.current = sid
          restoredForSessionRef.current = sid
          applyDecision(el, current, decision)
        } else if (sid && restoredForSessionRef.current !== sid) {
          // First entry into a valid session: restore only when composer is empty.
          const nextSaved = draftVaultEnabled ? loadSessionDraft(sid) : ''
          const decision = reconcileSessionDraftSwitch({
            prevSessionId: '',
            nextSessionId: sid,
            prevCachedText: '',
            currentComposerText: current,
            nextSavedDraft: nextSaved,
          })
          activeSessionRef.current = sid
          restoredForSessionRef.current = sid
          applyDecision(el, current, decision)
        } else if (sid) {
          activeSessionRef.current = sid
          syncFromComposer()
        } else {
          // No valid session id: never touch shared draft storage keys.
          prevTextRef.current = current
          updateMetrics(current)
        }

        const onInput = event => {
          const target = event?.target
          if (!target) return
          const isTextarea = String(target.tagName || '').toUpperCase() === 'TEXTAREA'
          const isEditable = target.getAttribute?.('contenteditable') === 'true'
          if (!isTextarea && !isEditable) return
          if (target.closest?.('[class*="dsh-powertoys-"]')) return
          syncFromComposer()
        }

        const onKeyDown = event => {
          if (!draftVaultEnabled || !event) return
          if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
            const target = event.target
            if (!target || target.closest?.('[class*="dsh-powertoys-"]')) return
            const isTextarea = String(target.tagName || '').toUpperCase() === 'TEXTAREA'
            const isEditable = target.getAttribute?.('contenteditable') === 'true'
            if (isTextarea || isEditable) {
              clearTimeout(saveTimer)
              purgeCurrentDraft()
              prevTextRef.current = ''
              updateMetrics('')
            }
          }
        }

        const onSendButtonClick = event => {
          if (!draftVaultEnabled || !sid) return
          const target = event?.target
          if (!target || typeof target.closest !== 'function') return
          // Ignore PowerToys' own UI buttons.
          if (target.closest('[class*="dsh-powertoys-"]') !== null) return
          const button = typeof target.closest === 'function' ? target.closest('button') : null
          if (button === null) return
          const label = `${button.getAttribute?.('aria-label') ?? ''} ${button.getAttribute?.('title') ?? ''}`
          const isSubmit = button.getAttribute?.('type') === 'submit'
          const isSendLabel = /发送|Send/i.test(label)
          if (!isSubmit && !isSendLabel) return
          // Wait one tick for DSH to clear the composer after sending, then purge
          // the persisted draft so switching away and back can never resurrect it.
          setTimeout(() => {
            const composer = locateComposerInput(document)
            const after = readComposerText(composer)
            if (after.trim() !== '') return
            clearTimeout(saveTimer)
            purgeCurrentDraft()
            prevTextRef.current = ''
            updateMetrics('')
          }, 120)
        }

        document.addEventListener('input', onInput, true)
        document.addEventListener('keydown', onKeyDown, true)
        document.addEventListener('click', onSendButtonClick, true)
        return () => {
          clearTimeout(saveTimer)
          clearTimeout(noticeTimer)
          document.removeEventListener('input', onInput, true)
          document.removeEventListener('keydown', onKeyDown, true)
          document.removeEventListener('click', onSendButtonClick, true)
        }
      }, [sessionId, draftVaultEnabled, tokenEstimateEnabled])

      return {
        metrics,
        pillText: tokenEstimateEnabled ? formatTokenPillText(metrics) : '',
        restoredNotice: draftVaultEnabled ? restoredNotice : '',
      }
    }

    // ==== src/client/modules/snippets.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Module ⑨: Local Prompt Snippets Library (`snippets`).
     *
     * Provides one-click prompt template insertion into DSH's chat composer
     * (supporting both React-controlled `<textarea>` and `contenteditable` inputs
     * plus `{{cursor}}` caret placement and dynamic context variables, falling
     * back gracefully to clipboard copy).
     *
     * In expanded layout, renders a sleek composer button beside TurnEnd controls;
     * in Hub Mode (`hubMode === true`), packs seamlessly into the Command Hub.
     */
    const CURSOR_TOKEN = '{{cursor}}'
    const SNIPPET_BUILTIN_VAR_NAMES = ['clipboard', 'selected', 'cwd', 'sessionTitle', 'date', 'cursor']
    const SNIPPET_BUILTIN_VAR_SET = new Set(SNIPPET_BUILTIN_VAR_NAMES)
    const SNIPPET_CUSTOM_VAR_RE = /^[\u4e00-\u9fffa-zA-Z0-9_-]+$/
    const SNIPPET_VAR_TOKEN_RE = /\{\{\s*([^{}]+?)\s*\}\}/g

    /**
     * Extract `{{...}}` placeholders from a snippet template, separating built-in
     * context variables from de-duplicated custom variables (CJK / ASCII / digits /
     * underscore / hyphen).
     */
    function extractSnippetVariables(template) {
      const str = String(template ?? '')
      const builtins = []
      const customVars = []
      const seenBuiltin = new Set()
      const seenCustom = new Set()
      const re = new RegExp(SNIPPET_VAR_TOKEN_RE.source, 'g')
      let match
      while ((match = re.exec(str)) !== null) {
        const rawName = match[1].trim()
        if (!rawName) continue
        if (SNIPPET_BUILTIN_VAR_SET.has(rawName)) {
          if (!seenBuiltin.has(rawName)) {
            seenBuiltin.add(rawName)
            builtins.push(rawName)
          }
          continue
        }
        if (!SNIPPET_CUSTOM_VAR_RE.test(rawName)) continue
        if (seenCustom.has(rawName)) continue
        seenCustom.add(rawName)
        customVars.push(rawName)
      }
      return {
        builtins,
        customVars,
        hasCursor: seenBuiltin.has('cursor'),
      }
    }

    /** Local `YYYY-MM-DD` date string used by the built-in `{{date}}` variable. */
    function snippetFormatLocalDate(input = new Date()) {
      const date = input instanceof Date ? input : new Date(input)
      if (Number.isNaN(date.getTime())) return ''
      const year = date.getFullYear()
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      return `${year}-${month}-${day}`
    }

    /**
     * Resolve built-in and custom variables in one pass, returning final text and
     * the caret position of the (first) `{{cursor}}` placeholder (or null).
     */
    function resolveSnippetTemplate(template, builtins = {}, customValues = {}) {
      const str = String(template ?? '')
      let out = ''
      let lastIndex = 0
      let cursorIndex = null
      const re = new RegExp(SNIPPET_VAR_TOKEN_RE.source, 'g')
      let match
      while ((match = re.exec(str)) !== null) {
        out += str.slice(lastIndex, match.index)
        const name = match[1].trim()
        if (name === 'cursor') {
          if (cursorIndex === null) cursorIndex = out.length
        } else if (SNIPPET_BUILTIN_VAR_SET.has(name)) {
          const value = builtins?.[name]
          out += value === undefined || value === null ? '' : String(value)
        } else if (SNIPPET_CUSTOM_VAR_RE.test(name)) {
          const value = customValues?.[name]
          out += value === undefined || value === null ? '' : String(value)
        } else {
          out += match[0]
        }
        lastIndex = match.index + match[0].length
      }
      out += str.slice(lastIndex)
      return { text: out, cursorIndex }
    }

    /**
     * Collect built-in context values for a snippet template. Clipboard access is
     * best-effort and degrades to an empty string when unavailable/denied.
     */
    async function collectSnippetBuiltinValues(template) {
      const used = new Set(extractSnippetVariables(template).builtins)
      let selected = ''
      try {
        if (typeof window !== 'undefined' && typeof window.getSelection === 'function') {
          selected = String(window.getSelection()?.toString() ?? '')
        }
      } catch {
        selected = ''
      }
      let clipboard = ''
      if (used.has('clipboard')) {
        try {
          if (
            typeof navigator !== 'undefined'
            && navigator.clipboard
            && typeof navigator.clipboard.readText === 'function'
          ) {
            clipboard = String((await navigator.clipboard.readText()) ?? '')
          }
        } catch {
          clipboard = ''
        }
      }
      let bridge = {}
      try {
        bridge = hubBridgeStore.getSnapshot()?.value ?? {}
      } catch {
        bridge = {}
      }
      return {
        clipboard,
        selected,
        cwd: typeof bridge.cwd === 'string' ? bridge.cwd : '',
        sessionTitle: typeof bridge.sessionTitle === 'string' ? bridge.sessionTitle : '',
        date: snippetFormatLocalDate(new Date()),
        cursor: '',
      }
    }

    /**
     * Strip `{{cursor}}` from template text and return clean string + caret offset.
     */
    function resolveSnippetText(rawText) {
      const str = String(rawText ?? '')
      const markerIdx = str.indexOf(CURSOR_TOKEN)
      if (markerIdx === -1) {
        return { text: str, cursorOffset: str.length }
      }
      const clean = str.slice(0, markerIdx) + str.slice(markerIdx + CURSOR_TOKEN.length)
      return { text: clean, cursorOffset: markerIdx }
    }

    function findComposerInput(doc) {
      return locateComposerInput(doc)
    }

    /**
     * Insert snippet text into the DSH composer (updating React's value tracker),
     * or fall back to clipboard copy if no active composer exists on the current screen.
     *
     * Second argument accepts either a document (legacy signature) or an options
     * object `{ doc, cursorOffset, raw }`.
     */
    async function insertTextIntoComposer(rawText, optsOrDoc = undefined) {
      let doc = typeof document !== 'undefined' ? document : null
      let opts = {}
      if (optsOrDoc && typeof optsOrDoc === 'object') {
        if (typeof optsOrDoc.querySelectorAll === 'function') {
          doc = optsOrDoc
        } else {
          opts = optsOrDoc
          if (opts.doc && typeof opts.doc.querySelectorAll === 'function') doc = opts.doc
        }
      }

      let text
      let cursorOffset
      if (opts.raw === true) {
        text = String(rawText ?? '')
        cursorOffset = Number.isFinite(opts.cursorOffset)
          ? Math.max(0, Math.min(text.length, Math.trunc(opts.cursorOffset)))
          : text.length
      } else {
        const resolved = resolveSnippetText(rawText)
        text = resolved.text
        cursorOffset = Number.isFinite(opts.cursorOffset)
          ? Math.max(0, Math.min(text.length, Math.trunc(opts.cursorOffset)))
          : resolved.cursorOffset
      }
      if (!text) return { ok: false, mode: 'empty', message: '提示词内容为空' }

      const target = findComposerInput(doc)
      if (target !== null) {
        try {
          if (typeof target.focus === 'function') target.focus()
          if (String(target.tagName || '').toUpperCase() === 'TEXTAREA') {
            const current = String(target.value ?? '')
            const start = typeof target.selectionStart === 'number' ? target.selectionStart : current.length
            const end = typeof target.selectionEnd === 'number' ? target.selectionEnd : current.length
            const nextVal = current.slice(0, start) + text + current.slice(end)
            const nativeSetter = typeof HTMLTextAreaElement !== 'undefined'
              ? Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
              : null
            if (typeof nativeSetter === 'function') nativeSetter.call(target, nextVal)
            else target.value = nextVal

            const nextCaret = start + cursorOffset
            if (typeof target.setSelectionRange === 'function') {
              target.setSelectionRange(nextCaret, nextCaret)
            }
            if (typeof Event === 'function' && typeof target.dispatchEvent === 'function') {
              target.dispatchEvent(new Event('input', { bubbles: true }))
            }
            return { ok: true, mode: 'textarea', message: '已插入输入框' }
          }

          // contenteditable editor (including DSH 0.3.0+ Lexical `[data-composer-input]`)
          if (doc && typeof doc.execCommand === 'function') {
            try {
              const sel = typeof window !== 'undefined' && typeof window.getSelection === 'function'
                ? window.getSelection()
                : null
              const insideTarget = sel && sel.rangeCount > 0
                && typeof target.contains === 'function'
                && target.contains(sel.anchorNode)
              if (sel && !insideTarget && typeof doc.createRange === 'function') {
                const range = doc.createRange()
                range.selectNodeContents(target)
                range.collapse(false)
                sel.removeAllRanges()
                sel.addRange(range)
              }
            } catch {
              // Best-effort caret placement for Lexical before execCommand
            }
            const inserted = doc.execCommand('insertText', false, text)
            if (inserted) return { ok: true, mode: 'contenteditable', message: '已插入输入框' }
          }
          target.textContent = `${target.textContent || ''}${text}`
          if (typeof Event === 'function' && typeof target.dispatchEvent === 'function') {
            target.dispatchEvent(new Event('input', { bubbles: true }))
          }
          return { ok: true, mode: 'contenteditable', message: '已插入输入框' }
        } catch {
          // Fall through to clipboard fallback
        }
      }

      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text)
          return { ok: true, mode: 'clipboard', message: '已复制到剪贴板（当前页面无输入框）' }
        }
      } catch {
        // ignore
      }
      return { ok: false, mode: 'none', message: '未找到输入框，请先进入会话页' }
    }

    /**
     * Resolve dynamic context variables and insert a snippet template.
     * When custom variables exist and `opts.customValues` is omitted, returns
     * `{ ok: false, mode: 'needs-input', customVars }` so UI can prompt in place.
     */
    async function insertSnippetTemplate(template, opts = {}) {
      const { customVars } = extractSnippetVariables(template)
      if (customVars.length > 0 && (opts.customValues === undefined || opts.customValues === null)) {
        return {
          ok: false,
          mode: 'needs-input',
          customVars,
          message: `该提示词包含 ${customVars.length} 个自定义变量，请填写后插入`,
        }
      }
      const builtins = await collectSnippetBuiltinValues(template)
      const customValues = opts.customValues && typeof opts.customValues === 'object' ? opts.customValues : {}
      const { text, cursorIndex } = resolveSnippetTemplate(template, builtins, customValues)
      const cursorOffset = cursorIndex !== null ? cursorIndex : text.length
      const res = await insertTextIntoComposer(text, {
        doc: opts.doc,
        raw: true,
        cursorOffset,
      })
      return { ...res, resolvedText: text, cursorIndex, customVars }
    }

    function readSnippetDragPayload(event) {
      try {
        const raw = event?.dataTransfer?.getData?.('text/plain')
        if (!raw) return null
        const parsed = JSON.parse(raw)
        return parsed && typeof parsed === 'object' ? parsed : null
      } catch {
        return null
      }
    }

    /**
     * Compact composer button mounted in `conversation.input.right` (Expanded Mode).
     * Automatically hides when Hub Mode packs all controls into the paper box.
     */
    function SnippetsComposerButton() {
      const enabled = useFeatureEnabled('snippets')
      const hubMode = useHubMode()
      const layoutPrefs = useLayoutPrefs()
      const bridge = useHubBridge()
      const concealed = useSlotConcealed('snippets')
      const snippets = useSnippets()
      const groupOrder = useSnippetGroupOrder()
      const assist = useComposerAssist({
        sessionId: bridge.sessionId,
        draftVaultEnabled: layoutPrefs.draftVaultEnabled !== false,
        tokenEstimateEnabled: layoutPrefs.tokenEstimateEnabled !== false,
      })
      const [open, setOpen] = useState(false)
      const [query, setQuery] = useState('')
      const [group, setGroup] = useState('全部')
      const [adding, setAdding] = useState(false)
      const [draftTitle, setDraftTitle] = useState('')
      const [draftGroup, setDraftGroup] = useState('常用')
      const [draftContent, setDraftContent] = useState('')
      const [status, setStatus] = useState('')
      const [fillState, setFillState] = useState(null)
      const [dragGroupName, setDragGroupName] = useState('')
      const [dragSnippetId, setDragSnippetId] = useState('')
      const wrapRef = useRef(null)

      useEffect(() => {
        if (!enabled || hubMode) setOpen(false)
      }, [enabled, hubMode])

      useEffect(() => {
        if (!open) return undefined
        const onPointerDown = event => {
          if (wrapRef.current !== null && !wrapRef.current.contains(event.target)) {
            setOpen(false)
            setFillState(null)
          }
        }
        const onKeyDown = event => {
          if (event.key !== 'Escape') return
          if (fillState !== null) {
            setFillState(null)
            setStatus('')
            return
          }
          setOpen(false)
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [open, fillState])

      const groups = useMemo(() => sortSnippetGroups(snippets, groupOrder), [snippets, groupOrder])

      const groupScoped = useMemo(() => {
        if (group === '全部') return snippets
        return snippets.filter(item => (item.group || '常用') === group)
      }, [snippets, group])

      const filtered = useMemo(() => {
        const q = query.trim().toLowerCase()
        return groupScoped.filter(item => {
          if (!q) return true
          return item.title.toLowerCase().includes(q)
            || item.group.toLowerCase().includes(q)
            || item.content.toLowerCase().includes(q)
        })
      }, [groupScoped, query])

      const moveGroupTab = useCallback((groupName, delta) => {
        snippetGroupOrderStore.move(groupName, delta, groups)
      }, [groups])

      const reorderGroupsByDrag = useCallback((source, target) => {
        if (!source || !target || source === target || source === '全部' || target === '全部') return
        const ordered = groups.filter(name => name !== '全部')
        const from = ordered.indexOf(source)
        const to = ordered.indexOf(target)
        if (from === -1 || to === -1) return
        const next = ordered.slice()
        const [moved] = next.splice(from, 1)
        next.splice(to, 0, moved)
        snippetGroupOrderStore.setOrder(next)
      }, [groups])

      const moveSnippetItem = useCallback((item, delta) => {
        snippetsStore.move(item.id, delta, group !== '全部' ? { group } : undefined)
      }, [group])

      const reorderSnippetsByDrag = useCallback((sourceId, targetId) => {
        if (!sourceId || !targetId || sourceId === targetId) return
        const scoped = group === '全部' ? snippets : snippets.filter(item => (item.group || '常用') === group)
        const ids = scoped.map(item => item.id)
        const from = ids.indexOf(sourceId)
        const to = ids.indexOf(targetId)
        if (from === -1 || to === -1) return
        const [moved] = ids.splice(from, 1)
        ids.splice(to, 0, moved)
        if (group === '全部') {
          snippetsStore.reorder(ids)
          return
        }
        const result = snippets.map(item => item.id)
        const positions = []
        snippets.forEach((item, index) => {
          if ((item.group || '常用') === group) positions.push(index)
        })
        positions.forEach((position, index) => {
          if (ids[index] !== undefined) result[position] = ids[index]
        })
        snippetsStore.reorder(result)
      }, [snippets, group])

      const submitInsert = useCallback(async (item, customValues) => {
        const res = await insertSnippetTemplate(item.content, customValues === undefined ? {} : { customValues })
        setStatus(res.message)
        if (res.ok && res.mode !== 'clipboard') {
          setOpen(false)
          setFillState(null)
        }
      }, [])

      const onPickSnippet = useCallback(item => {
        const vars = extractSnippetVariables(item.content).customVars
        if (vars.length > 0) {
          const values = {}
          for (const name of vars) values[name] = ''
          setFillState({ item, vars, values })
          setStatus('')
          return
        }
        void submitInsert(item)
      }, [submitInsert])

      const onCreate = useCallback(() => {
        const created = snippetsStore.add({
          title: draftTitle,
          group: draftGroup || '常用',
          content: draftContent,
        })
        if (created === null) {
          setStatus('请填写标题和提示词正文')
          return
        }
        setDraftTitle('')
        setDraftContent('')
        setAdding(false)
        setStatus(`已新增「${created.title}」`)
      }, [draftTitle, draftGroup, draftContent])

      const showSnippetBtn = enabled && !hubMode
      const showAssistPill = Boolean(assist.restoredNotice || (assist.pillText && assist.metrics.chars > 0))
      if (!showSnippetBtn && !showAssistPill) return null

      const pillStyle = {
        fontSize: '11px',
        lineHeight: 1.3,
        padding: '2px 7px',
        borderRadius: '999px',
        whiteSpace: 'nowrap',
        userSelect: 'none',
        flex: '0 0 auto',
        border: assist.metrics.warnLarge
          ? '1px solid rgba(245, 158, 11, 0.55)'
          : '1px solid var(--dsw-alias-border-primary, rgba(128,128,128,.22))',
        background: assist.metrics.warnLarge
          ? 'rgba(245, 158, 11, 0.14)'
          : 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.1))',
        color: assist.metrics.warnLarge
          ? '#f59e0b'
          : 'var(--dsw-alias-label-secondary, inherit)',
      }

      const assistPill = showAssistPill
        ? React.createElement(React.Fragment, null,
            showSnippetBtn
              ? React.createElement('span', {
                  className: 'dsh-powertoys-composer-divider',
                  'data-powertoys-ui': 'composer-divider',
                  'aria-hidden': 'true',
                })
              : null,
            React.createElement('span', {
              className: 'dsh-powertoys-token-pill',
              'data-powertoys-ui': 'token-pill',
              'data-warn': assist.metrics.warnLarge ? 'true' : 'false',
              title: assist.metrics.warnLarge
                ? '输入体积较大（估算超过 20k Token），建议裁剪日志以防上下文退化'
                : (assist.metrics.highEntropy ? '含长高熵串，实际 Token 可能高于估算值' : '估算 Token 与字数（中英代码混合启发式，零依赖）'),
              style: pillStyle,
            }, assist.restoredNotice ? `${assist.restoredNotice}${assist.pillText ? ` · ${assist.pillText}` : ''}` : assist.pillText),
          )
        : null

      if (!showSnippetBtn) {
        return React.createElement('div', {
          className: 'dsh-powertoys-composer-bar',
          'data-powertoys-ui': 'composer-assist',
        }, assistPill)
      }

      const renderGroupTabs = () => React.createElement('div', {
        className: 'dsh-powertoys-outline-filters dsh-powertoys-snippet-groups',
        'data-snippet-groups': 'true',
      }, ...groups.map((name, groupIdx) => {
        const realIdx = groupIdx - 1
        const canLeft = realIdx > 0
        const canRight = realIdx >= 0 && realIdx < groups.length - 2
        return React.createElement('div', {
          key: name,
          className: 'dsh-powertoys-snippet-group-tab',
          'data-snippet-group-tab': name,
          draggable: name !== '全部',
          'data-dragging': dragGroupName === name ? 'true' : 'false',
          onDragStart: event => {
            if (name === '全部') return
            setDragGroupName(name)
            try {
              event?.dataTransfer?.setData?.('text/plain', JSON.stringify({ type: 'group', name }))
              if (event?.dataTransfer) event.dataTransfer.effectAllowed = 'move'
            } catch { /* ignore */ }
          },
          onDragEnd: () => setDragGroupName(''),
          onDragOver: event => {
            if (name === '全部') return
            event?.preventDefault?.()
          },
          onDrop: event => {
            if (name === '全部') return
            event?.preventDefault?.()
            const payload = readSnippetDragPayload(event)
            const source = payload?.type === 'group' && typeof payload.name === 'string'
              ? payload.name
              : dragGroupName
            reorderGroupsByDrag(source, name)
            setDragGroupName('')
          },
        },
          React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-outline-filter',
            'data-active': group === name ? 'true' : 'false',
            onClick: () => setGroup(name),
          }, name),
          name !== '全部'
            ? React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-mini-move',
                'data-snippet-group-move': 'left',
                'data-group': name,
                'aria-label': `左移分组 ${name}`,
                title: '左移分组',
                disabled: !canLeft,
                onClick: event => {
                  event?.stopPropagation?.()
                  moveGroupTab(name, -1)
                },
              }, '‹')
            : null,
          name !== '全部'
            ? React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-mini-move',
                'data-snippet-group-move': 'right',
                'data-group': name,
                'aria-label': `右移分组 ${name}`,
                title: '右移分组',
                disabled: !canRight,
                onClick: event => {
                  event?.stopPropagation?.()
                  moveGroupTab(name, 1)
                },
              }, '›')
            : null,
        )
      }))

      const renderFillView = () => React.createElement('div', {
        className: 'dsh-powertoys-snippet-fill',
        'data-snippet-fill-view': 'true',
      },
        React.createElement('div', { className: 'dsh-powertoys-snippet-fill-title' }, `填写变量 · ${fillState.item.title}`),
        ...fillState.vars.map(varName => React.createElement('label', {
          key: varName,
          className: 'dsh-powertoys-snippet-fill-row',
        },
          React.createElement('span', null, `{{${varName}}}`),
          React.createElement('input', {
            type: 'text',
            autoFocus: fillState.vars[0] === varName,
            'data-snippet-var-input': varName,
            placeholder: `请输入 ${varName}`,
            value: fillState.values[varName] ?? '',
            onChange: event => {
              const nextVal = event.target.value
              setFillState(prev => {
                if (prev === null) return prev
                return { ...prev, values: { ...prev.values, [varName]: nextVal } }
              })
            },
            onKeyDown: event => {
              if (event.key === 'Enter' && !event.isComposing) {
                event.preventDefault?.()
                event.stopPropagation?.()
                void submitInsert(fillState.item, fillState.values)
              } else if (event.key === 'Escape') {
                event.preventDefault?.()
                event.stopPropagation?.()
                setFillState(null)
                setStatus('')
              }
            },
          }),
        )),
        React.createElement('div', { className: 'dsh-powertoys-snippet-form-actions' },
          React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-glass-mini-btn',
            'data-snippet-fill-cancel': 'true',
            onClick: () => {
              setFillState(null)
              setStatus('')
            },
          }, '返回列表'),
          React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-glass-action is-primary',
            'data-snippet-fill-submit': 'true',
            onClick: () => { void submitInsert(fillState.item, fillState.values) },
          }, '插入'),
        ),
        React.createElement('div', { className: 'dsh-powertoys-glass-hint' }, 'Enter 提交插入 · Esc 返回列表'),
      )

      const renderPopover = () => React.createElement('div', {
        className: 'dsh-powertoys-glass-popover dsh-powertoys-snippets-popover',
        role: 'dialog',
        'aria-label': '快捷提示词库',
      },
        React.createElement('div', { className: 'dsh-powertoys-glass-head' },
          React.createElement('span', { className: 'dsh-powertoys-glass-title' }, '快捷提示词'),
          React.createElement('span', { className: 'dsh-powertoys-glass-pill' }, `${snippets.length} 条`),
          React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-glass-mini-btn',
            onClick: () => {
              setAdding(prev => !prev)
              setFillState(null)
              setStatus('')
            },
          }, adding ? '返回列表' : '+ 新增'),
        ),
        fillState !== null
          ? renderFillView()
          : adding
            ? React.createElement('div', { className: 'dsh-powertoys-snippet-form' },
                React.createElement('div', { className: 'dsh-powertoys-snippet-form-row' },
                  React.createElement('input', {
                    type: 'text',
                    placeholder: '标题（如：边界单测）',
                    value: draftTitle,
                    onChange: event => setDraftTitle(event.target.value),
                  }),
                  React.createElement('input', {
                    type: 'text',
                    placeholder: '分组',
                    className: 'is-group',
                    value: draftGroup,
                    onChange: event => setDraftGroup(event.target.value),
                  }),
                ),
                React.createElement('textarea', {
                  rows: 4,
                  placeholder: '输入提示词正文，可用 {{cursor}}、{{date}}、{{clipboard}} 或自定义 {{变量}}…',
                  value: draftContent,
                  onChange: event => setDraftContent(event.target.value),
                }),
                React.createElement('div', { className: 'dsh-powertoys-snippet-form-actions' },
                  React.createElement('button', {
                    type: 'button',
                    className: 'dsh-powertoys-glass-action is-primary',
                    onClick: onCreate,
                  }, '保存片段'),
                ),
              )
            : React.createElement(React.Fragment, null,
                React.createElement('input', {
                  type: 'text',
                  className: 'dsh-powertoys-snippet-search',
                  placeholder: '搜索提示词标题或内容…',
                  value: query,
                  onChange: event => setQuery(event.target.value),
                }),
                renderGroupTabs(),
                filtered.length === 0
                  ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' }, '没有匹配的提示词片段')
                  : React.createElement('div', { className: 'dsh-powertoys-snippet-list' },
                      ...filtered.map(item => {
                        const scopedIdx = groupScoped.findIndex(s => s.id === item.id)
                        const canUp = scopedIdx > 0
                        const canDown = scopedIdx >= 0 && scopedIdx < groupScoped.length - 1
                        return React.createElement('div', {
                          key: item.id,
                          className: 'dsh-powertoys-snippet-row',
                          'data-snippet-id': item.id,
                          draggable: true,
                          'data-dragging': dragSnippetId === item.id ? 'true' : 'false',
                          onDragStart: event => {
                            setDragSnippetId(item.id)
                            try {
                              event?.dataTransfer?.setData?.('text/plain', JSON.stringify({ type: 'snippet', id: item.id }))
                              if (event?.dataTransfer) event.dataTransfer.effectAllowed = 'move'
                            } catch { /* ignore */ }
                          },
                          onDragEnd: () => setDragSnippetId(''),
                          onDragOver: event => {
                            event?.preventDefault?.()
                          },
                          onDrop: event => {
                            event?.preventDefault?.()
                            const payload = readSnippetDragPayload(event)
                            const sourceId = payload?.type === 'snippet' && typeof payload.id === 'string'
                              ? payload.id
                              : dragSnippetId
                            reorderSnippetsByDrag(sourceId, item.id)
                            setDragSnippetId('')
                          },
                        },
                          React.createElement('button', {
                            type: 'button',
                            className: 'dsh-powertoys-snippet-pick',
                            onClick: () => { onPickSnippet(item) },
                          },
                            React.createElement('div', { className: 'dsh-powertoys-snippet-head' },
                              React.createElement('b', null, item.title),
                              React.createElement('span', { className: 'dsh-powertoys-snippet-group' }, item.group),
                            ),
                            React.createElement('small', null, item.content.replace(CURSOR_TOKEN, '').slice(0, 72)),
                          ),
                          React.createElement('div', { className: 'dsh-powertoys-snippet-sort', 'data-snippet-sort': item.id },
                            React.createElement('button', {
                              type: 'button',
                              className: 'dsh-powertoys-mini-move',
                              'data-snippet-move': 'up',
                              'data-id': item.id,
                              'aria-label': `上移 ${item.title}`,
                              title: '上移',
                              disabled: !canUp,
                              onClick: event => {
                                event?.stopPropagation?.()
                                moveSnippetItem(item, -1)
                              },
                            }, '↑'),
                            React.createElement('button', {
                              type: 'button',
                              className: 'dsh-powertoys-mini-move',
                              'data-snippet-move': 'down',
                              'data-id': item.id,
                              'aria-label': `下移 ${item.title}`,
                              title: '下移',
                              disabled: !canDown,
                              onClick: event => {
                                event?.stopPropagation?.()
                                moveSnippetItem(item, 1)
                              },
                            }, '↓'),
                          ),
                        )
                      }),
                    ),
              ),
        status
          ? React.createElement('div', { className: 'dsh-powertoys-glass-status' }, status)
          : null,
      )

      return React.createElement('div', {
        ref: wrapRef,
        className: 'dsh-powertoys-composer-bar',
        'data-powertoys-composer-item': 'snippets',
        'data-powertoys-snippets': 'true',
        'data-pt-flight-id': 'snippets',
        style: concealed ? { visibility: 'hidden' } : undefined,
      },
        React.createElement('button', {
          type: 'button',
          className: 'dsh-powertoys-composer-btn',
          'data-powertoys-snippets-trigger': 'true',
          'data-armed': open ? 'true' : 'false',
          'aria-label': '快捷提示词库',
          'aria-haspopup': 'dialog',
          'aria-expanded': open ? 'true' : 'false',
          title: '快捷提示词库（一键插入常用指令）',
          onClick: () => {
            setOpen(prev => {
              const next = !prev
              if (!next) setFillState(null)
              return next
            })
            setStatus('')
          },
        }, React.createElement(SnippetIcon)),
        open ? renderPopover() : null,
        assistPill,
      )
    }

    // ==== src/client/modules/reminders.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Module ⑪: Background completion notifications & customizable taskbar/favicon badge (`reminders`).
     *
     * Bridges DSH's native session status snapshot (`completionUnread` & `pendingInteraction`)
     * into three complementary channels via `notifyBus`:
     *   1. Native OS toast notification (`new Notification`, opt-in so it never collides with `dsh-pet`).
     *   2. Web dynamic Canvas Favicon dot + document title marker (custom color & size).
     *   3. Windows Desktop taskbar overlay dot via authenticated `POST /powertoys/badge`
     *      (`ITaskbarList3::SetOverlayIcon`, custom color & size, zero terminal flash).
     */
    const BADGE_SIZE_DIAMETER = { sm: 14, md: 20, lg: 26 }
    const FAVICON_SIZE_RATIO = { sm: 0.30, md: 0.42, lg: 0.54 }

    let originalFaviconHref = null
    let originalDocTitle = null
    let faviconApplied = false

    function resolveBadgePx(size) {
      if (typeof size === 'string' && size in BADGE_SIZE_DIAMETER) return BADGE_SIZE_DIAMETER[size]
      const n = Number(size)
      if (Number.isFinite(n)) return Math.max(10, Math.min(30, Math.round(n)))
      return 20
    }

    function resolveFaviconRatio(size) {
      if (typeof size === 'string' && size in FAVICON_SIZE_RATIO) return FAVICON_SIZE_RATIO[size]
      const px = resolveBadgePx(size)
      return Math.max(0.24, Math.min(0.58, px / 48))
    }

    function getOrCreateFaviconLink() {
      if (typeof document === 'undefined' || !document.head) return null
      let link = document.querySelector('link[rel~="icon"]')
      if (link === null) {
        link = document.createElement('link')
        link.rel = 'icon'
        document.head.appendChild(link)
      }
      return link
    }

    /**
     * Draw a crisp customizable circle badge onto the page's favicon (Web / tab fallback)
     * and prepend a subtle `●` marker to `document.title`.
     */
    function applyFaviconBadge(active, color = '#22c55e', size = 'md') {
      if (typeof document === 'undefined') return false
      const link = getOrCreateFaviconLink()

      if (!active) {
        if (faviconApplied) {
          if (link !== null && originalFaviconHref !== null) {
            link.href = originalFaviconHref
          }
          if (originalDocTitle !== null && document.title.startsWith('● ')) {
            document.title = document.title.slice(2)
          }
          faviconApplied = false
        }
        return true
      }

      if (!faviconApplied) {
        originalFaviconHref = link ? link.getAttribute('href') || '' : ''
        originalDocTitle = document.title || ''
      }

      if (typeof document.title === 'string' && !document.title.startsWith('● ')) {
        document.title = `● ${document.title}`
      }

      if (link === null || typeof document.createElement !== 'function') {
        faviconApplied = true
        return false
      }

      try {
        const canvas = document.createElement('canvas')
        canvas.width = 64
        canvas.height = 64
        const ctx = canvas.getContext?.('2d')
        if (!ctx) {
          faviconApplied = true
          return false
        }
        const drawDot = () => {
          const r = Math.round(64 * resolveFaviconRatio(size) * 0.5)
          const cx = 64 - r - 4
          const cy = 64 - r - 4
          ctx.beginPath()
          ctx.arc(cx, cy, r + 3, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(255,255,255,0.92)'
          ctx.fill()
          ctx.beginPath()
          ctx.arc(cx, cy, r, 0, Math.PI * 2)
          ctx.fillStyle = color
          ctx.fill()
          link.href = canvas.toDataURL('image/png')
          faviconApplied = true
        }

        if (originalFaviconHref && typeof Image === 'function') {
          const img = new Image()
          img.crossOrigin = 'anonymous'
          img.onload = () => {
            ctx.clearRect(0, 0, 64, 64)
            ctx.drawImage(img, 0, 0, 64, 64)
            drawDot()
          }
          img.onerror = () => {
            ctx.clearRect(0, 0, 64, 64)
            drawDot()
          }
          img.src = originalFaviconHref
        } else {
          ctx.clearRect(0, 0, 64, 64)
          drawDot()
        }
        return true
      } catch {
        faviconApplied = true
        return false
      }
    }

    /**
     * Push a taskbar overlay dot / Win11 four-state progress bar update to the
     * Windows Desktop host (`/powertoys/badge`).
     * Fails silently on web / unsupported platforms.
     *
     * @param {'set'|'clear'|'state'|'focus'} action
     * @param {object} [prefs] reminders preferences
     * @param {string} [description] accessible description for the overlay icon
     * @param {object} [options] optional `{ color, progressState, progressValue, flash }`
     */
    async function syncHostTaskbarBadge(action, prefs = remindersPrefsStore.getSnapshot().value, description = 'DSH 后台提醒', options = {}) {
      const safeAction = action === 'clear'
        ? 'clear'
        : (action === 'focus' ? 'focus' : (action === 'state' ? 'state' : 'set'))
      const payload = {
        action: safeAction,
        color: options?.color !== undefined ? options.color : prefs.badgeColor,
        size: resolveBadgePx(prefs.badgeSize),
        description,
      }
      if (options?.progressState !== undefined) payload.progressState = options.progressState
      if (options?.progressValue !== undefined) payload.progressValue = options.progressValue
      if (options?.flash !== undefined) payload.flash = options.flash === true
      try {
        const res = await fetch(hostRouteUrl('powertoys/badge'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const body = await res.json().catch(() => null)
        return body ?? { ok: res.ok, supported: false }
      } catch {
        return { ok: false, supported: false, error: 'badge route unavailable' }
      }
    }

    /**
     * Pure decision function mapping the combined session state into the Win11
     * taskbar four-state progress bar (`TBPFLAG`) + gentle tray flash.
     *
     * Priority order (first match wins):
     *   1. progress bar disabled          -> none
     *   2. watchdog critical alert        -> error (100%)
     *   3. pending approval prompt        -> paused (100%) + optional gentle flash
     *   4. background running session     -> indeterminate
     *   5. idle                           -> none
     */
    function resolveTaskbarVisualState({
      hasWatchdogError = false,
      hasPendingApproval = false,
      hasRunningSession = false,
      progressEnabled = true,
      flashOnApproval = false,
    } = {}) {
      if (progressEnabled === false) {
        return { progressState: 'none', progressValue: 0, flash: false }
      }
      if (hasWatchdogError) {
        return { progressState: 'error', progressValue: 100, flash: false }
      }
      if (hasPendingApproval) {
        return { progressState: 'paused', progressValue: 100, flash: Boolean(flashOnApproval) }
      }
      if (hasRunningSession) {
        return { progressState: 'indeterminate', progressValue: 0, flash: false }
      }
      return { progressState: 'none', progressValue: 0, flash: false }
    }

    /**
     * Fire a native OS toast notification (`window.Notification`), optionally
     * focusing the window and navigating to the target session on click.
     */
    async function sendNativeNotification({ title, body, sessionId, openSession, force = false }) {
      if (typeof window === 'undefined' || typeof window.Notification !== 'function') {
        return { ok: false, reason: 'unsupported' }
      }
      let perm = window.Notification.permission
      if (perm === 'default' && force) {
        try {
          perm = await window.Notification.requestPermission()
        } catch {
          return { ok: false, reason: 'denied' }
        }
      }
      if (perm !== 'granted') {
        return { ok: false, reason: perm }
      }
      try {
        // Do NOT pass a long or reused `tag`: Windows 10/11 ToastNotification silently
        // drops or replaces banners without re-popping when `tag` exceeds WinRT limits
        // or repeats across turns in the same session.
        const opts = {}
        if (body) opts.body = String(body).slice(0, 200)
        const n = new window.Notification(String(title || 'DSH PowerToys'), opts)
        n.onclick = () => {
          if (sessionId && typeof openSession === 'function') {
            try { openSession(sessionId) } catch { /* ignore */ }
          }
          try { window.focus() } catch { /* ignore */ }
          void syncHostTaskbarBadge('focus')
          try { n.close() } catch { /* ignore */ }
        }
        return { ok: true }
      } catch (err) {
        return { ok: false, reason: String(err?.message ?? err) }
      }
    }

    /**
     * Manual test helpers exposed for Settings & Command Hub.
     */
    async function testReminderBadge(prefs = remindersPrefsStore.getSnapshot().value) {
      applyFaviconBadge(true, prefs.badgeColor, prefs.badgeSize)
      return syncHostTaskbarBadge('set', prefs, 'DSH PowerToys 测试圆点')
    }

    async function clearReminderBadge(prefs = remindersPrefsStore.getSnapshot().value) {
      applyFaviconBadge(false, prefs.badgeColor, prefs.badgeSize)
      return syncHostTaskbarBadge('clear', prefs, '')
    }

    function isWindowFocused() {
      if (typeof document === 'undefined') return true
      if (document.visibilityState === 'hidden') return false
      if (typeof document.hasFocus === 'function') {
        return document.hasFocus()
      }
      return true
    }

    /**
     * Pure transition detector for RemindersRuntime (exported for unit tests).
     *
     * Detects newly completed turns BOTH when DSH marks a non-active session as
     * `completionUnread` (even while DSH is focused in the foreground!) AND when
     * the currently viewed session finishes running (`running: true -> false`)
     * while the DSH window is blurred/minimized.
     */
    function evaluateReminderTransition({
      prevRunning,
      nowRunning,
      prevUnread,
      nowUnread,
      prevPending,
      nowPending,
      windowFocused,
    }) {
      const finishedIds = []
      for (const id of prevRunning) {
        if (!nowRunning.has(id)) finishedIds.push(id)
      }
      for (const id of nowUnread) {
        if (!prevUnread.has(id) && !finishedIds.includes(id)) {
          finishedIds.push(id)
        }
      }
      const newPendingIds = []
      for (const id of nowPending) {
        if (!prevPending.has(id)) newPendingIds.push(id)
      }

      const finishedWhileBlurred = !windowFocused
        ? finishedIds.filter(id => !nowUnread.has(id))
        : []
      const finishedBackground = finishedIds.filter(id => nowUnread.has(id) || !windowFocused)
      return {
        finishedIds,
        finishedBackground,
        finishedWhileBlurred,
        newPendingIds,
        hasBackgroundAlert: finishedBackground.length > 0 || nowUnread.size > 0 || nowPending.size > 0,
      }
    }

    /**
     * Decide whether the taskbar / favicon dot should remain lit:
     *   - Stays lit as long as ANY DSH native unread green dot (`nowUnread`) or
     *     pending interaction (`nowPending`) exists, EVEN when DSH is focused.
     *   - Also stays lit for `blurredDone` (active session finished while window
     *     was blurred/minimized) until the user returns focus to DSH.
     */
    function shouldKeepBadgeLit({ nowUnread, nowPending, blurredDone }) {
      return (nowUnread?.size ?? 0) > 0
        || (nowPending?.size ?? 0) > 0
        || (blurredDone?.size ?? 0) > 0
    }

    /**
     * Headless runtime mounted in `shell.overlay`.
     * Watches DSH session status transitions (`running: true -> false`,
     * `completionUnread`, and `pendingInteraction`), emits normalized events on
     * `notifyBus`, fires opt-in OS toast notifications, and keeps Windows taskbar /
     * Web favicon badges synchronized with native unread dots.
     */
    function RemindersRuntime({ useSessionStatus, useSessions, openSession, getSessionTitle }) {
      const enabled = useFeatureEnabled('reminders')
      const prefs = useRemindersPrefs()
      const [watchdogCritical, setWatchdogCritical] = useState(() => watchdogAlertsStore.hasCritical())

      const statusSummary = useSessionStatus(snapshot => {
        const runningIds = []
        const unreadIds = []
        const pendingIds = []
        if (snapshot && typeof snapshot.entries === 'function') {
          for (const [id, st] of snapshot.entries()) {
            if (st?.running === true) runningIds.push(id)
            if (st?.completionUnread === true) unreadIds.push(id)
            if (st?.pendingInteraction !== undefined) pendingIds.push(id)
          }
        }
        runningIds.sort()
        unreadIds.sort()
        pendingIds.sort()
        return `${runningIds.join(',')}|${unreadIds.join(',')}|${pendingIds.join(',')}`
      })

      // Watchdog alerts are published by `WatchdogOverlay` into an in-memory
      // store; subscribe read-only so the taskbar progress bar can show the red
      // `error` state without opening a second SSE stream.
      useEffect(() => {
        const sync = () => setWatchdogCritical(watchdogAlertsStore.hasCritical())
        sync()
        return watchdogAlertsStore.subscribe(sync)
      }, [])

      const sessionsById = typeof useSessions === 'function'
        ? useSessions(state => state?.byId ?? null)
        : null

      const prevRunningRef = useRef(new Set())
      const prevUnreadRef = useRef(new Set())
      const prevPendingRef = useRef(new Set())
      const blurredDoneRef = useRef(new Set())
      const badgeActiveRef = useRef(false)
      const taskbarVisualRef = useRef(null)
      const focusedRef = useRef(isWindowFocused())
      const sessionsRef = useRef(sessionsById)
      const openSessionRef = useRef(openSession)
      const getSessionTitleRef = useRef(getSessionTitle)
      sessionsRef.current = sessionsById
      openSessionRef.current = openSession
      getSessionTitleRef.current = getSessionTitle

      const titleOf = sessionId => {
        if (typeof getSessionTitleRef.current === 'function') {
          const fromSvc = String(getSessionTitleRef.current(sessionId) || '').trim()
          if (fromSvc) return fromSvc
        }
        const row = sessionsRef.current?.[sessionId]
        const fromSessions = String(row?.title || row?.name || '').trim()
        if (fromSessions) return fromSessions
        const bridge = hubBridgeStore.getSnapshot()
        if (bridge.sessionId === sessionId && bridge.sessionTitle) return bridge.sessionTitle
        return '当前会话'
      }

      // Track window focus/blur accurately on Electron Desktop. Returning focus
      // clears ONLY `blurredDoneRef` (the active session the user is now viewing),
      // NEVER clearing the taskbar dot while any native unread green dot remains!
      useEffect(() => {
        const markFocused = () => {
          focusedRef.current = true
          if (blurredDoneRef.current.size > 0) {
            blurredDoneRef.current.clear()
          }
          if (!isFeatureEnabled('reminders')) return
          const curPrefs = remindersPrefsStore.getSnapshot().value
          if (!curPrefs.badgeEnabled) return
          const stillNeedsBadge = shouldKeepBadgeLit({
            nowUnread: prevUnreadRef.current,
            nowPending: prevPendingRef.current,
            blurredDone: blurredDoneRef.current,
          })
          if (!stillNeedsBadge && curPrefs.badgeAutoClearOnFocus && badgeActiveRef.current) {
            badgeActiveRef.current = false
            applyFaviconBadge(false, curPrefs.badgeColor, curPrefs.badgeSize)
            // Only clear the overlay dot; the four-state progress bar is re-synced
            // by the main effect from the live session/watchdog state.
            taskbarVisualRef.current = null
            void syncHostTaskbarBadge('clear', curPrefs, '')
          }
        }
        const markBlurred = () => {
          focusedRef.current = false
        }
        const onVisibility = () => {
          if (document.visibilityState === 'hidden') markBlurred()
          else if (isWindowFocused()) markFocused()
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          window.addEventListener('focus', markFocused)
          window.addEventListener('blur', markBlurred)
        }
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
          document.addEventListener('visibilitychange', onVisibility)
        }
        return () => {
          if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('focus', markFocused)
            window.removeEventListener('blur', markBlurred)
          }
          if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
            document.removeEventListener('visibilitychange', onVisibility)
          }
        }
      }, [])

      // Detect newly completed sessions (`running: true -> false` or `completionUnread`)
      // and newly opened pending prompts, and keep the taskbar dot strictly synced
      // with native unread green dots + pending prompts + blurred active completions.
      useEffect(() => {
        const [runningPart = '', unreadPart = '', pendingPart = ''] = String(statusSummary || '').split('|')
        const nowRunning = new Set(runningPart ? runningPart.split(',') : [])
        const nowUnread = new Set(unreadPart ? unreadPart.split(',') : [])
        const nowPending = new Set(pendingPart ? pendingPart.split(',') : [])

        const windowFocused = focusedRef.current && isWindowFocused()
        const transition = evaluateReminderTransition({
          prevRunning: prevRunningRef.current,
          nowRunning,
          prevUnread: prevUnreadRef.current,
          nowUnread,
          prevPending: prevPendingRef.current,
          nowPending,
          windowFocused,
        })

        for (const id of transition.finishedWhileBlurred) {
          blurredDoneRef.current.add(id)
        }
        for (const id of nowRunning) {
          blurredDoneRef.current.delete(id)
        }

        prevRunningRef.current = nowRunning
        prevUnreadRef.current = nowUnread
        prevPendingRef.current = nowPending

        if (!enabled) {
          blurredDoneRef.current.clear()
          if (badgeActiveRef.current) {
            badgeActiveRef.current = false
            applyFaviconBadge(false, prefs.badgeColor, prefs.badgeSize)
            void syncHostTaskbarBadge('clear', prefs, '', { progressState: 'none' })
          }
          taskbarVisualRef.current = null
          return
        }

        for (const id of transition.finishedIds) {
          const title = titleOf(id)
          const isBg = nowUnread.has(id) || !windowFocused
          notifyBus.emit({
            type: 'turn-completed',
            sessionId: id,
            sessionTitle: title,
            title: `${title} · 已完成`,
            summary: '本轮输出已完成，点击返回查看。',
            level: 'ok',
          })
          if (prefs.systemNotifyEnabled && (!prefs.systemNotifyOnlyHidden || isBg)) {
            if (claimCrossTabNotification(`toast:done:${id}`, 10000)) {
              void sendNativeNotification({
                title: `${title} · 已完成`,
                body: '本轮输出已完成，点击直达该会话。',
                sessionId: id,
                openSession: openSessionRef.current,
                force: true,
              })
            }
          }
        }

        for (const id of transition.newPendingIds) {
          const title = titleOf(id)
          const isBg = nowUnread.has(id) || !windowFocused
          notifyBus.emit({
            type: 'approval-needed',
            sessionId: id,
            sessionTitle: title,
            title: `${title} · 等待确认`,
            summary: '会话正在等待你确认审批或回答提问。',
            level: 'warn',
          })
          if (prefs.systemNotifyEnabled && (!prefs.systemNotifyOnlyHidden || isBg)) {
            if (claimCrossTabNotification(`toast:pending:${id}`, 10000)) {
              void sendNativeNotification({
                title: `${title} · 等待确认`,
                body: '会话正在等待你确认审批或回答提问，点击直达。',
                sessionId: id,
                openSession: openSessionRef.current,
                force: true,
              })
            }
          }
        }

        const wantBadge = prefs.badgeEnabled && shouldKeepBadgeLit({
          nowUnread,
          nowPending,
          blurredDone: blurredDoneRef.current,
        })

        if (wantBadge) {
          badgeActiveRef.current = true
          applyFaviconBadge(true, prefs.badgeColor, prefs.badgeSize)
        } else if (badgeActiveRef.current) {
          badgeActiveRef.current = false
          applyFaviconBadge(false, prefs.badgeColor, prefs.badgeSize)
        }

        // Win11 four-state taskbar progress bar + gentle approval flash. Host
        // spawns a helper process per update, so dedupe strictly on the combined
        // visual signature (dot + progress + flash).
        const visual = resolveTaskbarVisualState({
          hasWatchdogError: watchdogCritical,
          hasPendingApproval: nowPending.size > 0,
          hasRunningSession: nowRunning.size > 0,
          progressEnabled: prefs.taskbarProgressEnabled !== false,
          flashOnApproval: prefs.taskbarFlashOnApproval !== false,
        })
        const visualSignature = `${wantBadge ? 1 : 0}|${visual.progressState}|${visual.progressValue}|${visual.flash ? 1 : 0}|${prefs.badgeColor}|${prefs.badgeSize}`
        const isIdleInitial = taskbarVisualRef.current === null
          && !wantBadge
          && visual.progressState === 'none'
          && visual.flash !== true
        if (visualSignature !== taskbarVisualRef.current && !isIdleInitial) {
          taskbarVisualRef.current = visualSignature
          if (wantBadge) {
            void syncHostTaskbarBadge(
              'set',
              prefs,
              nowPending.size > 0 ? 'DSH 有待确认操作' : 'DSH 有未读完成会话',
              {
                progressState: visual.progressState,
                progressValue: visual.progressValue,
                flash: visual.flash,
              },
            )
          } else if (visual.progressState !== 'none' || visual.flash) {
            // No dot, but progress bar / flash still wanted: clear the dot and
            // keep the progress bar in sync via `state`.
            void syncHostTaskbarBadge('state', prefs, '', {
              color: 'clear',
              progressState: visual.progressState,
              progressValue: visual.progressValue,
              flash: visual.flash,
            })
          } else {
            void syncHostTaskbarBadge('clear', prefs, '', { progressState: 'none' })
          }
        } else if (isIdleInitial) {
          taskbarVisualRef.current = visualSignature
        }
      }, [
        enabled,
        statusSummary,
        watchdogCritical,
        prefs.systemNotifyEnabled,
        prefs.systemNotifyOnlyHidden,
        prefs.badgeEnabled,
        prefs.badgeColor,
        prefs.badgeSize,
        prefs.badgeAutoClearOnFocus,
        prefs.taskbarProgressEnabled,
        prefs.taskbarFlashOnApproval,
      ])

      // Clean up on unmount.
      useEffect(() => () => {
        if (badgeActiveRef.current) {
          badgeActiveRef.current = false
          applyFaviconBadge(false)
        }
        if (taskbarVisualRef.current !== null) {
          taskbarVisualRef.current = null
          void syncHostTaskbarBadge('clear', remindersPrefsStore.getSnapshot().value, '', { progressState: 'none' })
        }
      }, [])

      return null
    }

    // ==== src/client/modules/remote-notify.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Module ⑫: Multi-channel mobile remote push runtime (`remoteNotify`).
     *
     * Subscribes to the unified `notifyBus` (`turn-completed`, `approval-needed`,
     * `watchdog-alert`), applies anti-spam cooldown & visibility gates, and
     * forwards normalized events to the authenticated Host route
     * `/powertoys/remote-notify` so outbound requests never hit browser CORS.
     */
    function hasChannelCredentials(prefs) {
      if (!prefs || typeof prefs !== 'object') return false
      if (prefs.provider === 'bark') return Boolean(prefs.url || prefs.key)
      if (prefs.provider === 'telegram') return Boolean(prefs.botToken && prefs.chatId)
      if (prefs.provider === 'ntfy') return Boolean(prefs.topic || (prefs.url && prefs.url !== 'https://ntfy.sh'))
      return Boolean(prefs.url)
    }

    function buildRemoteChannelPayload(prefs) {
      return {
        provider: prefs.provider,
        name: prefs.provider,
        url: prefs.url,
        key: prefs.key,
        secret: prefs.secret,
        botToken: prefs.botToken,
        chatId: prefs.chatId,
        topic: prefs.topic,
        token: prefs.token,
        group: prefs.group,
        sound: prefs.sound,
      }
    }

    async function postRemoteNotify({ action = 'send', prefs, event, fetchFn } = {}) {
      const fn = fetchFn ?? (typeof fetch === 'function' ? fetch : null)
      if (typeof fn !== 'function') return { ok: false, error: '当前运行环境不支持 fetch' }
      const cfg = prefs ?? remoteNotifyStore.getSnapshot().value
      if (!hasChannelCredentials(cfg)) {
        return { ok: false, error: '请先填写对应推送通道的 URL / Token 等凭据' }
      }
      try {
        const res = await fn(hostRouteUrl('powertoys/remote-notify'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            action,
            channel: buildRemoteChannelPayload(cfg),
            event,
          }),
        })
        const data = await res.json().catch(() => null)
        if (!res.ok) {
          return { ok: false, error: data?.error || `HTTP ${res.status}` }
        }
        return data ?? { ok: true }
      } catch (err) {
        return { ok: false, error: err?.message || '推送请求失败' }
      }
    }

    function shouldForwardRemoteEvent(entry, prefs, env = {}) {
      if (!entry || !prefs) return false
      if (!hasChannelCredentials(prefs)) return false
      const isUrgent = entry.type === 'approval-needed' || entry.type === 'watchdog-alert'
      if (entry.type === 'turn-completed' && !prefs.notifyOnComplete) return false
      if (entry.type === 'approval-needed' && !prefs.notifyOnApproval) return false
      if (entry.type === 'watchdog-alert' && !prefs.notifyOnWatchdog) return false
      if (entry.type !== 'turn-completed' && entry.type !== 'approval-needed' && entry.type !== 'watchdog-alert') {
        return false
      }
      if (prefs.onlyWhenHidden && env.isForeground === true) return false
      if (!isUrgent && Number.isFinite(entry.durationSec) && entry.durationSec < prefs.minDurationSec) {
        return false
      }
      return true
    }

    function RemoteNotifyRuntime() {
      const enabled = useFeatureEnabled('remoteNotify')
      const prefs = useRemoteNotifyPrefs()
      const cooldownRef = useRef(new Map())
      const prefsRef = useRef(prefs)
      prefsRef.current = prefs

      useEffect(() => {
        if (!enabled) return undefined
        const unsubscribe = notifyBus.subscribe(entry => {
          const cfg = prefsRef.current
          const isForeground = typeof document !== 'undefined'
            && document.visibilityState === 'visible'
            && (typeof document.hasFocus !== 'function' || document.hasFocus())
          if (!shouldForwardRemoteEvent(entry, cfg, { isForeground })) return

          const dedupeKey = `${entry.sessionId || 'global'}:${entry.type}`
          const now = Date.now()
          const lastSent = cooldownRef.current.get(dedupeKey) ?? 0
          if (cfg.cooldownSec > 0 && now - lastSent < cfg.cooldownSec * 1000) return
          const crossTabTtl = Math.max(10000, (Number(cfg.cooldownSec) || 0) * 1000)
          if (!claimCrossTabNotification(`remote:${dedupeKey}`, crossTabTtl)) return
          cooldownRef.current.set(dedupeKey, now)

          const title = entry.title || (entry.sessionTitle ? `${entry.sessionTitle} · 状态提醒` : 'DeepSeek Harness 提醒')
          const body = cfg.privacyMode === 'with-summary' && entry.summary
            ? entry.summary
            : (entry.sessionTitle ? `会话：${entry.sessionTitle}` : title)

          void postRemoteNotify({
            action: 'send',
            prefs: cfg,
            event: {
              type: entry.type,
              level: entry.level,
              title,
              body,
              sessionId: entry.sessionId,
              sessionTitle: entry.sessionTitle,
            },
          })
        })
        return unsubscribe
      }, [enabled])

      return null
    }

    // ==== src/client/modules/hub.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Module ⑩: Unified PowerToys Command Hub (`commandPalette`).
     *
     * Includes three coordinated pieces:
     *   1. `SessionHeaderBridge` — headless header subscriber publishing live
     *      `sessionId`, `cwd`, `sessionTitle`, `stats`, and `nodes` into
     *      `hubBridgeStore` so every header utility stays 100% functional even
     *      when packed inside Hub Mode.
     *   2. `HubComposerButton` — mounted in `conversation.input.right` (the exact
     *      composer spot beside the chat input) ONLY when `hubMode === true`,
     *      acting as the sole paper-box trigger button on the entire UI.
     *   3. `CommandHubModal` — centered Liquid Glass command palette (`shell.overlay`),
     *      always reachable via `Ctrl/Cmd+Alt+Shift+P` (or clicking `HubComposerButton`).
     */
    /**
     * Headless header slot bridge: keeps active session metadata synchronized in
     * `hubBridgeStore` regardless of whether header icons are expanded or packed.
     */
    function SessionHeaderBridge({ sessionId, useSessions, useChat, useProjection }) {
      const cwd = typeof useSessions === 'function'
        ? useSessions(s => {
          const row = s?.byId?.[sessionId]
          const projected = row?.projectionValues?.workingDirectory
          return typeof projected === 'string' && projected ? projected : row?.cwd
        })
        : undefined
      const sessionTitle = typeof useSessions === 'function' ? (useSessions(s => s?.byId?.[sessionId]?.title) ?? '') : ''
      const stats = typeof useProjection === 'function' ? useProjection('powertoysStats') : null
      const nodes = typeof useChat === 'function' ? useChat(s => s?.legacy?.nodes) : undefined

      useEffect(() => {
        hubBridgeStore.publish({
          sessionId: String(sessionId ?? ''),
          cwd,
          sessionTitle: String(sessionTitle ?? ''),
          stats: stats ?? null,
          nodes,
        })
      }, [sessionId, cwd, sessionTitle, stats, nodes])

      return null
    }

    /**
     * Single unified PowerToys Hub button seated in `conversation.input.right`
     * (the exact original composer toolbar spot) when `hubMode === true`.
     */
    function HubComposerButton() {
      const hubMode = useHubMode()
      const concealed = useSlotConcealed('hub')
      const bridge = useHubBridge()
      const { value: turnEnd, shutdown } = useTurnEnd()
      const [now, setNow] = useState(() => Date.now())

      const source = useMemo(() => {
        if (bridge.stats) return bridge.stats
        if (bridge.nodes) return foldNodes(bridge.nodes.values())
        return null
      }, [bridge.stats, bridge.nodes])

      const openStep = source?.openStep ?? null
      useEffect(() => {
        if (!hubMode || openStep === null) return undefined
        setNow(Date.now())
        const timer = setInterval(() => setNow(Date.now()), 1000)
        return () => clearInterval(timer)
      }, [hubMode, openStep === null ? null : openStep.start])

      if (!hubMode) return null

      const liveStepMs = openStep === null ? 0 : Math.max(0, now - openStep.start)
      const workingMs = (source?.aiWorkingMs ?? 0) + liveStepMs
      const armed = turnEnd.alertArmed || turnEnd.shutdownArmed || shutdown !== null
      const live = openStep !== null

      const titleParts = ['DSH PowerToys 总控台（Ctrl+Alt+Shift+P）']
      if (workingMs > 0) titleParts.push(`AI 耗时 ${span(workingMs)}`)
      if (turnEnd.alertArmed) titleParts.push('本轮响铃已开')
      if (turnEnd.shutdownArmed || shutdown !== null) {
        titleParts.push(`自动${POWER_ACTION_LABELS[turnEnd.powerAction] ?? '关机'}已预约`)
      }

      return React.createElement('div', {
        className: 'dsh-powertoys-composer-bar',
        'data-powertoys-composer-item': 'hub',
        'data-powertoys-hub-trigger-wrap': 'true',
        'data-pt-flight-id': 'hub',
        style: concealed ? { visibility: 'hidden' } : undefined,
      },
        React.createElement('button', {
          type: 'button',
          className: 'dsh-powertoys-composer-btn dsh-powertoys-hub-btn',
          'data-powertoys-hub-trigger': 'true',
          'data-armed': armed ? 'true' : 'false',
          'data-live': live ? 'true' : 'false',
          'aria-label': '打开 DSH PowerToys 总控台',
          title: titleParts.join(' · '),
          onClick: () => openCommandHub({ source: 'composer' }),
        },
          React.createElement(HubBoxIcon),
          (armed || live)
            ? React.createElement('span', {
                className: 'dsh-powertoys-hub-dot',
                'data-kind': armed ? 'armed' : 'live',
                'aria-hidden': 'true',
              })
            : null,
        ),
      )
    }

    /**
     * Pure command-list builder (exported for deterministic unit tests).
     */
    function buildHubCommands({
      features,
      hubMode,
      bridge,
      turnEnd,
      shutdown,
      watchdogPrefs,
      snippets,
      confirmAction,
      lifecycle,
      layoutPrefs = {},
    }) {
      const items = []
      const on = id => features[id] !== false

      if (on('explorer')) {
        items.push({
          id: 'explorer-open',
          group: '会话工具',
          title: '在系统文件管理器打开工作区',
          subtitle: bridge.cwd || '等待工作区路径',
          keywords: 'explorer folder dir 目录 文件夹 工作区',
          disabled: !bridge.cwd,
          icon: 'folder',
        })
      }
      if (on('find')) {
        items.push({
          id: 'find-open',
          group: '会话工具',
          title: '在当前会话中查找',
          subtitle: '高亮匹配项并快速上下跳转（Ctrl+Shift+F）',
          keywords: 'find search 查找 搜索 高亮',
          icon: 'search',
        })
        items.push({
          id: 'find-outline',
          group: '会话工具',
          title: '打开长会话大纲与书签导航',
          subtitle: '按提问、报错或 ★ 书签一键定位',
          keywords: 'outline bookmark 大纲 书签 提问 报错 导航',
          icon: 'outline',
        })
      }
      if (on('exportMd')) {
        items.push({
          id: 'export-download',
          group: '会话工具',
          title: '下载纯净 Markdown（.md）',
          subtitle: bridge.sessionTitle ? `当前会话：${bridge.sessionTitle}` : '导出当前会话对话记录',
          keywords: 'export markdown download md 导出 下载',
          disabled: !bridge.sessionId,
          icon: 'download',
        })
        items.push({
          id: 'export-html',
          group: '会话工具',
          title: '导出排版网页（.html）',
          subtitle: '生成单文件离线可打印对话归档',
          keywords: 'export html print web 导出 网页 打印',
          disabled: !bridge.sessionId,
          icon: 'download',
        })
        items.push({
          id: 'export-json',
          group: '会话工具',
          title: '导出结构化数据（.json）',
          subtitle: '导出带轮次与统计元数据的标准 JSON',
          keywords: 'export json data 导出 数据',
          disabled: !bridge.sessionId,
          icon: 'download',
        })
        items.push({
          id: 'export-copy',
          group: '会话工具',
          title: '复制纯净 Markdown 到剪贴板',
          subtitle: '按已设导出选项生成干净对话正文',
          keywords: 'copy markdown clipboard 复制',
          disabled: !bridge.sessionId,
          icon: 'download',
        })
        items.push({
          id: 'export-rich-copy',
          group: '会话工具',
          title: '复制当前会话富文本（飞书 / Word / Notion）',
          subtitle: '双格式写入 HTML + 纯文本，粘贴保留标题与表格',
          keywords: 'copy rich html word feishu notion 富文本 复制 表格',
          icon: 'download',
        })
      }
      if (on('reminders')) {
        items.push({
          id: 'reminders-clear-badge',
          group: '提醒与守卫',
          title: '清除任务栏 / 标签页提醒圆点',
          subtitle: '立即消掉当前任务栏图标与网页标题上的未读圆点',
          keywords: 'badge dot clear taskbar favicon 圆点 清除 提醒',
          icon: 'bell',
        })
      }
      if (on('turnEnd')) {
        items.push({
          id: 'turnend-alert',
          group: '提醒与守卫',
          title: turnEnd.alertArmed ? '取消本轮结束响铃' : '开启本轮结束响铃提醒',
          subtitle: turnEnd.alertArmed ? '当前已预约：全部会话空闲后自动响铃' : '当前会话跑完后自动响铃（单次有效）',
          keywords: 'bell ring alarm turnend 响铃 提醒 完成',
          badge: turnEnd.alertArmed ? '已预约' : '',
          icon: 'bell',
        })
        const powerLabel = POWER_ACTION_LABELS[turnEnd.powerAction] ?? '关机'
        items.push({
          id: 'turnend-power',
          group: '提醒与守卫',
          title: (turnEnd.shutdownArmed || shutdown !== null)
            ? `取消自动${powerLabel}`
            : `开启本轮结束后自动${powerLabel}`,
          subtitle: shutdown !== null
            ? '已进入系统倒计时，点击立即中止'
            : `全部会话空闲后延迟 ${turnEnd.shutdownDelaySec} 秒执行`,
          keywords: 'power shutdown sleep hibernate 关机 睡眠 休眠 电源',
          badge: (turnEnd.shutdownArmed || shutdown !== null) ? '已武装' : '',
          icon: 'power',
        })
        const keepAwakeOn = layoutPrefs.keepAwakeWhileRunning === true
        items.push({
          id: 'turnend-keep-awake',
          group: '提醒与守卫',
          title: keepAwakeOn ? '关闭长任务运行中防休眠' : '开启长任务运行中防休眠',
          subtitle: keepAwakeOn ? '当前已开启：会话跑动时阻止系统自动睡眠，结束后立即释放' : '跑长代码任务或夜间挂机时防止电脑中途自动睡死',
          keywords: 'keep awake sleep caffeinate 防休眠 保活 挂机 睡眠',
          badge: keepAwakeOn ? '保活中' : '',
          icon: 'power',
        })
      }
      if (on('watchdog')) {
        const curOpt = WATCHDOG_SENSITIVITY_OPTIONS.find(o => o.id === watchdogPrefs.sensitivity)
        items.push({
          id: 'watchdog-cycle',
          group: '提醒与守卫',
          title: '切换思考看门狗灵敏度',
          subtitle: `当前档位：${curOpt ? curOpt.label : watchdogPrefs.sensitivity}`,
          keywords: 'watchdog sensitivity 看门狗 灵敏度 保守 标准 敏感',
          badge: watchdogPrefs.sensitivity,
          icon: 'watchdog',
        })
      }
      if (on('reload')) {
        items.push({
          id: 'reload-page',
          group: '进程与控制',
          title: '刷新当前页面',
          subtitle: '重新加载前端界面，不中断宿主进程',
          keywords: 'reload refresh 刷新 页面',
          icon: 'reload',
        })
        const restartOk = lifecycle?.capabilities?.restart?.supported === true
        items.push({
          id: 'lifecycle-restart',
          group: '进程与控制',
          title: confirmAction === 'restart' ? '再次点击确认重启 DSH' : '重启 DSH（桌面端）',
          subtitle: restartOk ? '平滑退出并重新拉起桌面客户端' : (lifecycle?.capabilities?.restart?.reason || '仅桌面端支持'),
          keywords: 'restart reboot 重启',
          disabled: !restartOk,
          danger: confirmAction === 'restart',
          icon: 'reload',
        })
        const quitOk = lifecycle?.capabilities?.quit?.supported !== false
        items.push({
          id: 'lifecycle-quit',
          group: '进程与控制',
          title: confirmAction === 'quit' ? '再次点击确认关闭 DSH' : '关闭 DSH',
          subtitle: quitOk ? '安全退出宿主服务' : (lifecycle?.capabilities?.quit?.reason || '暂不可用'),
          keywords: 'quit exit close 关闭 退出',
          disabled: !quitOk,
          danger: confirmAction === 'quit',
          icon: 'power',
        })
      }

      if (on('snippets') && Array.isArray(snippets)) {
        for (const snip of snippets) {
          items.push({
            id: `snippet:${snip.id}`,
            group: '快捷提示词',
            title: snip.title,
            subtitle: snip.content.replace('{{cursor}}', '').slice(0, 68),
            keywords: `snippet prompt 提示词 模板 ${snip.group} ${snip.title} ${snip.content}`,
            badge: snip.group,
            snippetContent: snip.content,
            icon: 'snippet',
          })
        }
      }

      items.push({
        id: 'layout-toggle',
        group: '排布与设置',
        title: hubMode ? '取消总控收纳（展开所有功能按钮）' : '切换为总控收纳（收进纸盒）',
        subtitle: hubMode ? '各开启功能将恢复到顶栏与对话框原位' : '将全部界面按钮收进对话框右侧的单枚纸盒总控按钮',
        keywords: 'layout hub box pack 纸盒 总控 收纳 展开 排布',
        badge: hubMode ? '当前：总控' : '当前：平铺',
        icon: 'hub',
      })

      return items
    }

    function renderHubIcon(kind) {
      switch (kind) {
        case 'folder': return React.createElement(FolderIcon)
        case 'search': return React.createElement(SearchIcon)
        case 'outline': return React.createElement(OutlineIcon)
        case 'download': return React.createElement(DownloadIcon)
        case 'bell': return React.createElement(BellIcon)
        case 'power': return React.createElement(PowerIcon)
        case 'watchdog': return React.createElement(WatchdogIcon)
        case 'reload': return React.createElement(ReloadIcon)
        case 'snippet': return React.createElement(SnippetIcon)
        default: return React.createElement(HubBoxIcon)
      }
    }

    /**
     * Compute time-decayed Frecency score (48-hour half-life) for one Command Hub entry.
     */
    function computeFrecencyScore(entry, now = Date.now()) {
      if (!entry || typeof entry !== 'object') return 0
      const count = Number(entry.count)
      const lastUsedAt = Number(entry.lastUsedAt)
      if (!Number.isFinite(count) || count <= 0 || !Number.isFinite(lastUsedAt) || lastUsedAt <= 0) {
        return 0
      }
      const ageHours = Math.max(0, (now - lastUsedAt) / 3_600_000)
      return count / (1 + ageHours / 48)
    }

    /**
     * Stable Frecency ranking: used commands bubble to the top by score; unused
     * commands strictly preserve their original curated group order.
     */
    function sortHubCommandsByFrecency(commands, usageMap, now = Date.now()) {
      if (!Array.isArray(commands) || commands.length <= 1) return commands
      if (!usageMap || typeof usageMap !== 'object') return commands
      return commands
        .map((item, idx) => ({
          item,
          idx,
          score: computeFrecencyScore(usageMap[item.id], now),
        }))
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score
          return a.idx - b.idx
        })
        .map(row => row.item)
    }

    /**
     * Centered Liquid Glass Command Hub overlay (`shell.overlay`).
     */
    function CommandHubModal() {
      const paletteEnabled = useFeatureEnabled('commandPalette')
      const hubMode = useHubMode()
      const layoutPrefs = useLayoutPrefs()
      const hubFrecency = useHubFrecency()
      const features = useFeatures()
      const bridge = useHubBridge()
      const exportPrefs = useExportPrefs()
      const watchdogPrefs = useWatchdogPrefs()
      const snippets = useSnippets()
      const { value: turnEnd, shutdown } = useTurnEnd()

      const [open, setOpen] = useState(false)
      const [query, setQuery] = useState('')
      const [activeIdx, setActiveIdx] = useState(0)
      const [status, setStatus] = useState({ tone: '', text: '' })
      const [confirmAction, setConfirmAction] = useState('')
      const [lifecycle, setLifecycle] = useState({
        mode: 'unknown',
        capabilities: { restart: { supported: false }, quit: { supported: true } },
      })
      const inputRef = useRef(null)

      const canOpen = paletteEnabled || hubMode

      useEffect(() => {
        if (!canOpen) setOpen(false)
      }, [canOpen])

      useEffect(() => {
        const onOpen = () => {
          if (!isFeatureEnabled('commandPalette') && layoutPrefsStore.getSnapshot().value.hubMode !== true) return
          setOpen(prev => {
            const next = !prev
            if (next) {
              setQuery('')
              setActiveIdx(0)
              setStatus({ tone: '', text: '' })
              setConfirmAction('')
            }
            return next
          })
        }
        window.addEventListener(HUB_OPEN_EVENT, onOpen)
        return () => window.removeEventListener(HUB_OPEN_EVENT, onOpen)
      }, [])

      useEffect(() => {
        if (!open) return undefined
        let cancelled = false
        fetchLifecycleInfo().then(info => {
          if (!cancelled && info !== null) setLifecycle(info)
        })
        setTimeout(() => {
          try { inputRef.current?.focus() } catch { /* ignore */ }
        }, 0)
        return () => { cancelled = true }
      }, [open])

      const allCommands = useMemo(() => buildHubCommands({
        features,
        hubMode,
        bridge,
        turnEnd,
        shutdown,
        watchdogPrefs,
        snippets,
        confirmAction,
        lifecycle,
        layoutPrefs,
      }), [features, hubMode, bridge, turnEnd, shutdown, watchdogPrefs, snippets, confirmAction, lifecycle, layoutPrefs])

      const filtered = useMemo(() => {
        const q = query.trim().toLowerCase()
        const base = !q
          ? allCommands
          : allCommands.filter(item => {
              const terms = q.split(/\s+/).filter(Boolean)
              const hay = `${item.title} ${item.subtitle || ''} ${item.group} ${item.keywords || ''}`.toLowerCase()
              return terms.every(t => hay.includes(t))
            })
        if (layoutPrefs.frecencyEnabled === false) return base
        return sortHubCommandsByFrecency(base, hubFrecency)
      }, [allCommands, query, layoutPrefs.frecencyEnabled, hubFrecency])

      const clampedIdx = filtered.length === 0 ? 0 : Math.min(activeIdx, filtered.length - 1)

      const runExport = useCallback(async (mode, exportFormat = 'md') => {
        const id = String(bridge.sessionId || '').trim()
        if (!id) {
          setStatus({ tone: 'warn', text: '当前会话尚未就绪' })
          return
        }
        const fmtLabel = exportFormat === 'html' ? 'HTML' : (exportFormat === 'json' ? 'JSON' : 'Markdown')
        setStatus({ tone: '', text: mode === 'download' ? `正在打包 ${fmtLabel}…` : `正在生成 ${fmtLabel}…` })
        const params = new URLSearchParams({
          sessionId: id,
          includeThinking: exportPrefs.includeThinking ? '1' : '0',
          includeTools: exportPrefs.includeTools ? '1' : '0',
          includeStats: exportPrefs.includeStats ? '1' : '0',
          format: 'json',
          exportFormat,
        })
        if (bridge.sessionTitle) params.set('title', bridge.sessionTitle)

        let payload = null
        try {
          const res = await fetch(hostRouteUrl(`powertoys/export-md?${params.toString()}`))
          if (res.ok) {
            const body = await res.json().catch(() => null)
            const content = typeof body?.content === 'string'
              ? body.content
              : (typeof body?.markdown === 'string' ? body.markdown : null)
            if (body !== null && content !== null) {
              payload = {
                filename: body.filename || buildClientExportFilename(bridge.sessionTitle, Date.now(), exportFormat),
                content,
                mimeType: body.mimeType || 'text/markdown;charset=utf-8',
              }
            }
          }
          if (payload === null) {
            const fb = renderLoadedNodesFallback(bridge.nodes?.values?.(), {
              title: bridge.sessionTitle,
              prefs: exportPrefs,
              stats: bridge.stats,
            })
            payload = { filename: fb.filename, content: fb.markdown, mimeType: 'text/markdown;charset=utf-8' }
          }
          if (mode === 'download') {
            const ok = triggerMarkdownDownload(payload.filename, payload.content, payload.mimeType)
            setStatus({ tone: ok ? 'ok' : 'warn', text: ok ? `已下载 ${payload.filename}` : '触发下载失败' })
          } else {
            const ok = await copyMarkdownText(payload.content)
            setStatus({ tone: ok ? 'ok' : 'warn', text: ok ? `已复制 ${fmtLabel}（${payload.content.length} 字）` : '剪贴板写入失败' })
          }
        } catch (error) {
          setStatus({ tone: 'warn', text: error?.message || '导出失败' })
        }
      }, [bridge, exportPrefs])

      const execute = useCallback(async item => {
        if (!item || item.disabled) return
        if (layoutPrefs.frecencyEnabled !== false) {
          recordHubCommandUsage(item.id)
        }
        if (item.id !== 'lifecycle-restart' && item.id !== 'lifecycle-quit') {
          setConfirmAction('')
        }

        if (item.id === 'explorer-open') {
          try {
            const app = await resolveFileManagerApp()
            const res = await fetch(hostRouteUrl('open-in-app/open'), {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ app, path: bridge.cwd }),
            })
            if (res.ok) setOpen(false)
            else setStatus({ tone: 'warn', text: '打开目录失败' })
          } catch {
            setStatus({ tone: 'warn', text: '打开目录失败' })
          }
          return
        }

        if (item.id === 'find-open') {
          setOpen(false)
          openFindBar({ openOutline: false })
          return
        }
        if (item.id === 'find-outline') {
          setOpen(false)
          openFindBar({ openOutline: true })
          return
        }
        if (item.id === 'export-download') {
          await runExport('download', 'md')
          return
        }
        if (item.id === 'export-html') {
          await runExport('download', 'html')
          return
        }
        if (item.id === 'export-json') {
          await runExport('download', 'json')
          return
        }
        if (item.id === 'export-copy') {
          await runExport('copy', 'md')
          return
        }
        if (item.id === 'export-rich-copy') {
          const res = await copyActiveConversationRichText()
          setStatus({ tone: res.ok ? 'ok' : 'warn', text: res.message })
          return
        }
        if (item.id === 'reminders-clear-badge') {
          await clearReminderBadge()
          setStatus({ tone: 'ok', text: '已清除任务栏与标签页提醒圆点' })
          return
        }
        if (item.id === 'turnend-alert') {
          const next = !turnEnd.alertArmed
          turnEndStore.set({ alertArmed: next })
          setStatus({ tone: 'ok', text: next ? '已开启本轮结束响铃' : '已取消本轮结束响铃' })
          return
        }
        if (item.id === 'turnend-power') {
          if (shutdown !== null) {
            await cancelShutdownOnHost()
            setStatus({ tone: 'ok', text: '已取消系统电源倒计时' })
          } else {
            const next = !turnEnd.shutdownArmed
            turnEndStore.set({ shutdownArmed: next })
            if (next) void rehydrateShutdownFromHost()
            const lbl = POWER_ACTION_LABELS[turnEnd.powerAction] ?? '关机'
            setStatus({ tone: 'ok', text: next ? `已预约本轮结束后自动${lbl}` : `已取消自动${lbl}` })
          }
          return
        }
        if (item.id === 'watchdog-cycle') {
          const order = ['conservative', 'standard', 'sensitive']
          const idx = order.indexOf(watchdogPrefs.sensitivity)
          const next = order[(idx + 1) % order.length]
          watchdogPrefsStore.set({ sensitivity: next })
          const opt = WATCHDOG_SENSITIVITY_OPTIONS.find(o => o.id === next)
          setStatus({ tone: 'ok', text: `看门狗已切换为：${opt ? opt.label : next}` })
          return
        }
        if (item.id === 'reload-page') {
          setOpen(false)
          window.location.reload()
          return
        }
        if (item.id === 'lifecycle-restart' || item.id === 'lifecycle-quit') {
          const act = item.id === 'lifecycle-restart' ? 'restart' : 'quit'
          if (confirmAction !== act) {
            setConfirmAction(act)
            setStatus({ tone: 'warn', text: `请再次点击确认${act === 'restart' ? '重启' : '关闭'} DSH` })
            return
          }
          setConfirmAction('')
          try {
            const res = await fetch(hostRouteUrl('powertoys/lifecycle'), {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ action: act }),
            })
            const body = await res.json().catch(() => ({}))
            setStatus({
              tone: res.ok ? 'ok' : 'warn',
              // Surface the host's own explanation (e.g. script host disabled,
              // helper exited non-zero) instead of a bare status code: the Command
              // Hub is the only route to these actions when Hub Mode hides the
              // header menu, so losing the reason here loses it entirely.
              text: res.ok
                ? (act === 'restart' ? '已发出重启指令…' : '已发出关闭指令…')
                : (body.message || `操作失败（HTTP ${res.status}）`),
            })
          } catch (err) {
            setStatus({ tone: 'warn', text: String(err?.message || '请求失败') })
          }
          return
        }
        if (item.id.startsWith('snippet:')) {
          const res = await insertSnippetTemplate(item.snippetContent)
          if (res.mode === 'needs-input') {
            setStatus({ tone: 'warn', text: `${res.message}：请打开输入框右侧「快捷提示词库」浮层填写` })
            return
          }
          setStatus({ tone: res.ok ? 'ok' : 'warn', text: res.message })
          if (res.ok && res.mode !== 'clipboard') setOpen(false)
          return
        }
        if (item.id === 'turnend-keep-awake') {
          const next = layoutPrefs.keepAwakeWhileRunning !== true
          layoutPrefsStore.set({ keepAwakeWhileRunning: next })
          setStatus({ tone: 'ok', text: next ? '已开启长任务运行中防休眠' : '已关闭长任务防休眠' })
          return
        }
        if (item.id === 'layout-toggle') {
          const next = !hubMode
          layoutFlightStore.requestFlight(next ? 'pack' : 'burst')
          layoutPrefsStore.set({ hubMode: next })
          setOpen(false)
        }
      }, [bridge.cwd, confirmAction, hubMode, layoutPrefs.keepAwakeWhileRunning, runExport, shutdown, turnEnd, watchdogPrefs.sensitivity])

      const onKeyDown = useCallback(event => {
        if (event.key === 'Escape') {
          event.preventDefault()
          setOpen(false)
          return
        }
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          setActiveIdx(i => (filtered.length === 0 ? 0 : (i + 1) % filtered.length))
          return
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          setActiveIdx(i => (filtered.length === 0 ? 0 : (i - 1 + filtered.length) % filtered.length))
          return
        }
        if (event.key === 'Enter' && !event.isComposing) {
          event.preventDefault()
          const target = filtered[clampedIdx]
          if (target) void execute(target)
        }
      }, [clampedIdx, execute, filtered])

      if (!canOpen || !open) return null

      const source = bridge.stats || (bridge.nodes ? foldNodes(bridge.nodes.values()) : null)
      const workingMs = source ? ((source.aiWorkingMs ?? 0) + (source.openStep ? Math.max(0, Date.now() - source.openStep.start) : 0)) : 0

      return React.createElement('div', {
        className: 'dsh-powertoys-hub-backdrop',
        'data-powertoys-hub-modal': 'true',
        onMouseDown: event => {
          if (event.target === event.currentTarget) setOpen(false)
        },
      },
        React.createElement('div', {
          className: 'dsh-powertoys-hub-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': 'DSH PowerToys 命令总控台',
          onKeyDown,
        },
          React.createElement('div', { className: 'dsh-powertoys-hub-search-row' },
            React.createElement('span', { className: 'dsh-powertoys-hub-lead-ico' }, React.createElement(HubBoxIcon)),
            React.createElement('input', {
              ref: inputRef,
              type: 'text',
              className: 'dsh-powertoys-hub-input',
              placeholder: '搜索 PowerToys 工具、快捷提示词或控制命令…',
              'aria-label': '搜索命令',
              value: query,
              onChange: event => {
                setQuery(event.target.value)
                setActiveIdx(0)
              },
            }),
            workingMs > 0
              ? React.createElement('span', { className: 'dsh-powertoys-glass-pill' }, `AI ${span(workingMs)}`)
              : null,
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-glass-close',
              'aria-label': '关闭总控台',
              onClick: () => setOpen(false),
            }, '×'),
          ),
          React.createElement('div', { className: 'dsh-powertoys-hub-list', role: 'listbox' },
            filtered.length === 0
              ? React.createElement('div', { className: 'dsh-powertoys-outline-empty' }, '没有匹配的命令或提示词')
              : filtered.map((item, idx) => React.createElement('button', {
                  key: item.id,
                  type: 'button',
                  role: 'option',
                  'aria-selected': idx === clampedIdx ? 'true' : 'false',
                  className: 'dsh-powertoys-hub-item',
                  'data-hub-item': item.id,
                  'data-active': idx === clampedIdx ? 'true' : 'false',
                  'data-danger': item.danger ? 'true' : 'false',
                  disabled: item.disabled === true,
                  onMouseEnter: () => setActiveIdx(idx),
                  onClick: () => { void execute(item) },
                },
                  React.createElement('span', { className: 'dsh-powertoys-hub-item-ico' }, renderHubIcon(item.icon)),
                  React.createElement('div', { className: 'dsh-powertoys-hub-item-copy' },
                    React.createElement('b', null, item.title),
                    item.subtitle ? React.createElement('small', null, item.subtitle) : null,
                  ),
                  item.badge
                    ? React.createElement('span', { className: 'dsh-powertoys-hub-item-badge' }, item.badge)
                    : React.createElement('span', { className: 'dsh-powertoys-hub-item-group' }, item.group),
                )),
          ),
          React.createElement('div', { className: 'dsh-powertoys-hub-foot' },
            React.createElement('span', {
              className: 'dsh-powertoys-hub-status',
              'data-tone': status.tone || '',
            }, status.text || '↑↓ 选择 · Enter 执行 · Esc 关闭'),
            React.createElement('span', { className: 'dsh-powertoys-hub-kbd' }, 'Ctrl+Alt+Shift+P'),
          ),
        ),
      )
    }

    /**
     * Document-level fallback keybinding (`Ctrl/Cmd+Shift+K` or `Ctrl/Cmd+Alt+Shift+P`)
     * so the Command Hub opens reliably even when a host shortcut profile omits defaults.
     */
    function scope_onHubKeydown(ctx) {
      ctx.effect(() => {
        const onKeyDown = event => {
          if (!isFeatureEnabled('commandPalette') && layoutPrefsStore.getSnapshot().value.hubMode !== true) return
          if (event.defaultPrevented) return
          if (event.isComposing || event.repeat) return
          const primary = event.ctrlKey || event.metaKey
          if (!primary || !event.shiftKey) return
          const isChordP = event.altKey && event.code === 'KeyP'
          if (!isChordP) return
          event.preventDefault()
          event.stopPropagation()
          openCommandHub({ source: 'shortcut' })
        }
        window.addEventListener('keydown', onKeyDown, true)
        return () => window.removeEventListener('keydown', onKeyDown, true)
      }, 'powertoys: hub fallback binding')
    }

    // ==== src/client/modules/layout-flight.js ====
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
    function computeFlightArc(x0, y0, x1, y1, idx = 0) {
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
    function buildFlightPlan({ kind, rects, originRect, features, viewportW, viewportH }) {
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

    function LayoutFlightOverlay() {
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

    // ==== src/client/components/layout-stage.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Compact layout-mode selector card inside Settings → DSH PowerToys.
     *
     * Switches between Expanded layout (default) and unified Paper-Box Hub Mode.
     * The real full-screen FLIP paper-box Pack / Burst animation runs directly on
     * the live DSH conversation window via `LayoutFlightOverlay`.
     */
    function LayoutModeStage() {
      const features = useFeatures()
      const layoutPrefs = useLayoutPrefs()
      const hubMode = layoutPrefs.hubMode === true
      const activeCount = ALL_FLIGHT_SLOTS.filter(id => features?.[id] !== false).length

      const onSelectMode = nextHub => {
        if (nextHub === hubMode) return
        // Synchronously pre-conceals destination slots before flipping `hubMode` so
        // real buttons reserve blank space with zero flash and appear one-by-one as
        // each flying icon lands on the real DSH window.
        layoutFlightStore.requestFlight(nextHub ? 'pack' : 'burst')
        layoutPrefsStore.set({ hubMode: nextHub })
      }

      return React.createElement('section', {
        className: 'dsh-powertoys-layout-card',
        'data-powertoys-layout-stage': 'true',
        'data-hub-mode': hubMode ? 'true' : 'false',
      },
        React.createElement('div', { className: 'dsh-powertoys-layout-head' },
          React.createElement('div', { className: 'dsh-powertoys-module-meta' },
            React.createElement('b', null, '界面排布方式'),
            React.createElement('small', null, hubMode
              ? '总控收纳已开启：全部顶栏与对话框按钮已收进纸盒，仅在对话框右侧保留 1 枚总控按钮'
              : '平铺展开（默认）：已开启的功能按原位展示在顶栏与对话框右侧，快捷键随时可呼出总控台'),
          ),
          React.createElement('div', { className: 'dsh-powertoys-layout-controls' },
            React.createElement('div', {
              className: 'dsh-powertoys-segmented',
              role: 'radiogroup',
              'aria-label': '界面排布方式',
            },
              React.createElement('button', {
                type: 'button',
                role: 'radio',
                'aria-checked': !hubMode ? 'true' : 'false',
                'data-layout-option': 'expanded',
                'data-active': !hubMode ? 'true' : 'false',
                onClick: () => onSelectMode(false),
              }, '平铺展开'),
              React.createElement('button', {
                type: 'button',
                role: 'radio',
                'aria-checked': hubMode ? 'true' : 'false',
                'data-layout-option': 'hub',
                'data-active': hubMode ? 'true' : 'false',
                onClick: () => onSelectMode(true),
              }, '总控收纳'),
            ),
          ),
        ),
        React.createElement('div', { className: 'dsh-powertoys-layout-foot' },
          React.createElement('span', null,
            `当前已开启 ${activeCount} / ${ALL_FLIGHT_SLOTS.length} 项界面按钮`),
          React.createElement('span', { className: 'dsh-powertoys-layout-hint' },
            '快捷键 Ctrl+Alt+Shift+P 随时呼出总控台'),
        ),
      )
    }

    // ==== src/client/components/error-boundary.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Per-slot React ErrorBoundary isolation so a runtime render failure in one
     * PowerToys button/overlay degrades only that slot and never crashes DSH's
     * host layout or Settings screen.
     *
     * Works in both real React (class component with `getDerivedStateFromError` +
     * `componentDidCatch`) and lightweight function-only test stubs.
     */
    const slotCrashLog = new Map() // slotId -> { count, lastError, lastAt }

    function recordSlotCrash(slotId, error) {
      const prev = slotCrashLog.get(slotId)
      const msg = String(error?.message ?? error ?? 'unknown error').slice(0, 240)
      slotCrashLog.set(slotId, {
        count: (prev?.count ?? 0) + 1,
        lastError: msg,
        lastAt: Date.now(),
      })
      try {
        console.warn(`[powertoys] 槽位 ${slotId} 渲染异常，已自动隔离降级：${msg}`)
      } catch { /* ignore */ }
    }

    function getSlotCrashSnapshot() {
      const out = {}
      for (const [id, info] of slotCrashLog.entries()) {
        out[id] = { ...info }
      }
      return out
    }

    function resetSlotCrashLog() {
      slotCrashLog.clear()
    }

    function renderFallbackCard(slotId, message, onRetry) {
      return React.createElement('div', {
        className: 'dsh-powertoys-slot-error',
        'data-powertoys-slot-error': slotId,
        role: 'alert',
        style: {
          padding: '12px 14px',
          borderRadius: '10px',
          border: '1px solid var(--dsw-alias-border-danger, #a94442)',
          background: 'var(--dsw-alias-bg-layer-2, rgba(169, 68, 66, 0.12))',
          color: 'var(--dsw-alias-label-primary, inherit)',
          fontSize: '13px',
          lineHeight: 1.5,
        },
      },
      React.createElement('div', { style: { fontWeight: 600, marginBottom: '4px' } },
        `DSH PowerToys 局部渲染异常（${slotId}）`,
      ),
      React.createElement('div', { style: { opacity: 0.85, marginBottom: '8px' } },
        `该模块已自动隔离，不影响 DSH 其余功能。原因：${String(message || '未知错误')}`,
      ),
      typeof onRetry === 'function'
        ? React.createElement('button', {
          type: 'button',
          onClick: onRetry,
          style: {
            padding: '4px 10px',
            borderRadius: '6px',
            border: 'none',
            cursor: 'pointer',
            background: 'var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #4f8cff))',
            color: 'var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-layer-1, #fff))',
            fontSize: '12px',
          },
        }, '重试渲染')
        : null)
    }

    /**
     * Wrap a slot component in an error boundary.
     * @param {string} slotId - slot identifier for diagnostics.
     * @param {Function} InnerComponent - original slot component.
     * @param {{ showFallback?: boolean }} [options] - show visible card on settings panel; silent null elsewhere.
     */
    function withSlotErrorBoundary(slotId, InnerComponent, options = {}) {
      const showFallback = options.showFallback === true
      const BaseComponent = React && typeof React.Component === 'function' ? React.Component : null

      if (BaseComponent) {
        class SlotErrorBoundary extends BaseComponent {
          constructor(props) {
            super(props)
            this.state = { hasError: false, errorMessage: '' }
            this.handleRetry = () => this.setState({ hasError: false, errorMessage: '' })
          }

          static getDerivedStateFromError(error) {
            return {
              hasError: true,
              errorMessage: String(error?.message ?? error ?? 'unknown error').slice(0, 240),
            }
          }

          componentDidCatch(error) {
            recordSlotCrash(slotId, error)
          }

          render() {
            if (this.state.hasError) {
              return showFallback
                ? renderFallbackCard(slotId, this.state.errorMessage, this.handleRetry)
                : null
            }
            return React.createElement(InnerComponent, this.props)
          }
        }
        SlotErrorBoundary.displayName = `PowerToysBoundary(${slotId})`
        return SlotErrorBoundary
      }

      // Fallback for lightweight function-only React test harnesses without `React.Component`.
      const SafeSlotWrapper = props => {
        try {
          return InnerComponent(props)
        } catch (error) {
          recordSlotCrash(slotId, error)
          return showFallback
            ? renderFallbackCard(slotId, String(error?.message ?? error), null)
            : null
        }
      }
      SafeSlotWrapper.displayName = `PowerToysSafe(${slotId})`
      return SafeSlotWrapper
    }

    // ==== src/client/settings.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Settings → DSH PowerToys modular control panel.
     */
    /**
     * Settings → DSH PowerToys.
     *
     * PowerToys-style modular control surface inside DSH's `settings.section`
     * slot: every module declared in `MODULES` gets its own instant toggle, and
     * module-specific parameters (currently `alert`) sit cleanly inside that
     * module's card.
     */
    function PowerToysSettings() {
      const features = useFeatures()
      const config = useNotifyConfig()
      const findPrefs = useFindPrefs()
      const exportPrefs = useExportPrefs()
      const layoutPrefs = useLayoutPrefs()
      const watchdogPrefs = useWatchdogPrefs()
      const remindersPrefs = useRemindersPrefs()
      const remotePrefs = useRemoteNotifyPrefs()
      const snippets = useSnippets()
      const snippetGroupOrder = useSnippetGroupOrder()
      const turnEndState = useTurnEnd()
      const turnEnd = turnEndState.value
      const notice = turnEndState.notice
      const alertEnabled = features.alert !== false && config.enabled
      const [clipName, setClipName] = useState('')
      const [clipWarning, setClipWarning] = useState('')
      const [wdSnapshot, setWdSnapshot] = useState(null)
      const [newSnipTitle, setNewSnipTitle] = useState('')
      const [newSnipGroup, setNewSnipGroup] = useState('常用')
      const [newSnipContent, setNewSnipContent] = useState('')
      const [updateInfo, setUpdateInfo] = useState(null)
      const [updateBusy, setUpdateBusy] = useState('')
      const [updateMsg, setUpdateMsg] = useState({ tone: '', text: '' })
      const [reminderMsg, setReminderMsg] = useState({ tone: '', text: '' })
      const [remoteMsg, setRemoteMsg] = useState({ tone: '', text: '' })
      const [remoteBusy, setRemoteBusy] = useState(false)
      const [moduleFilter, setModuleFilter] = useState('')
      const [moduleCategory, setModuleCategory] = useState('all')
      const [compactModules, setCompactModules] = useState(false)
      /**
       * Which category groups are open (level 2 → level 3 navigation).
       *
       * Absent means open: the page must render every module on first paint, so the
       * default state is "everything visible" and a group is only hidden once the
       * user explicitly collapses it.
       */
      const [collapsedCats, setCollapsedCats] = useState({})
      /**
       * Which module cards have their detail panel open (level 3 → level 4).
       * Same absent-means-open convention, so `compactModules` stays the global
       * "collapse everything" shortcut without changing this per-card state.
       */
      const [collapsedModules, setCollapsedModules] = useState({})
      const [diagBusy, setDiagBusy] = useState(false)
      const [diagReport, setDiagReport] = useState(null)
      const [diagCopyMsg, setDiagCopyMsg] = useState('')
      // Host environment probe (separate from the route self-check above): this one
      // reports what the *machine* can actually do — script host, .NET compiler,
      // PowerShell, shutdown — which the browser cannot see at all.
      const [envDiagBusy, setEnvDiagBusy] = useState(false)
      const [envDiagMsg, setEnvDiagMsg] = useState({ tone: '', text: '' })
      const [configMsg, setConfigMsg] = useState({ tone: '', text: '' })
      const inputRef = useRef(null)
      const configFileRef = useRef(null)

      // The clip itself lives in IndexedDB (a data URL is far past the
      // localStorage quota); only its name is in the config.
      useEffect(() => {
        let alive = true
        clipGet().then(dataUrl => {
          if (alive) setClipName(dataUrl === null ? '' : config.fileName)
        })
        return () => { alive = false }
      }, [config.fileName])

      // Always check whether the host has an active OS shutdown so Settings shows
      // the Cancel button even if `turnEnd` is disabled or Settings opened standalone.
      useEffect(() => {
        if (turnEndStore.getSnapshot().shutdown === null) {
          void rehydrateShutdownFromHost()
        }
      }, [])

      // Fetch local plugin version & install context once for the self-updater card.
      useEffect(() => {
        let alive = true
        fetch(hostRouteUrl('powertoys/update'))
          .then(res => (res.ok ? res.json() : null))
          .then(data => {
            if (alive && data && data.ok) setUpdateInfo(data)
          })
          .catch(() => {})
        return () => { alive = false }
      }, [])

      const onCheckPluginUpdate = async () => {
        if (updateBusy) return
        setUpdateBusy('check')
        setUpdateMsg({ tone: '', text: '正在检查最新版本…' })
        try {
          const res = await fetch(hostRouteUrl('powertoys/update?check=1'))
          const data = await res.json().catch(() => null)
          if (!res.ok || !data?.ok) {
            setUpdateMsg({
              tone: 'warn',
              text: data?.message || (res.status === 404 ? '重启 DSH 后即可使用内置检查更新' : `检查更新失败（HTTP ${res.status}）`),
            })
            if (data) setUpdateInfo(prev => ({ ...(prev || {}), ...data }))
            return
          }
          setUpdateInfo(data)
          if (data.updateAvailable) {
            setUpdateMsg({
              tone: 'ok',
              text: `发现新版本 v${data.latestVersion}（来源：${data.registry || 'npm'}）`,
            })
          } else {
            setUpdateMsg({ tone: 'ok', text: `已是最新版本（v${data.currentVersion}）` })
          }
        } catch (error) {
          setUpdateMsg({ tone: 'warn', text: `检查更新失败：${String(error?.message ?? error)}` })
        } finally {
          setUpdateBusy('')
        }
      }

      const onInstallPluginUpdate = async () => {
        if (updateBusy) return
        setUpdateBusy('install')
        setUpdateMsg({ tone: '', text: '正在单独下载并更新 dsh-powertoys…' })
        try {
          const payload = updateInfo?.updateAvailable && updateInfo?.latestVersion
            ? { version: updateInfo.latestVersion, registryUrl: updateInfo.registryUrl }
            : {}
          const res = await fetch(hostRouteUrl('powertoys/update'), {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
          })
          const data = await res.json().catch(() => null)
          if (!res.ok || !data?.ok) {
            setUpdateMsg({
              tone: 'warn',
              text: data?.message || (res.status === 404 ? '重启 DSH 后即可使用内置一键更新' : `更新失败（HTTP ${res.status}）`),
            })
            if (data) setUpdateInfo(prev => ({ ...(prev || {}), ...data }))
            return
          }
          setUpdateInfo(prev => ({
            ...(prev || {}),
            ...data,
            currentVersion: data.installedVersion || prev?.currentVersion,
            updateAvailable: false,
          }))
          setUpdateMsg({ tone: 'ok', text: data.message || `已更新至 v${data.installedVersion}，重启 DSH 后生效` })
        } catch (error) {
          setUpdateMsg({ tone: 'warn', text: `更新失败：${String(error?.message ?? error)}` })
        } finally {
          setUpdateBusy('')
        }
      }

      // Fetch read-only Watchdog runtime overview when Settings opens (best-effort)
      useEffect(() => {
        if (features.watchdog === false || typeof fetch !== 'function') return undefined
        let alive = true
        fetch(hostRouteUrl('powertoys/watchdog/state'))
          .then(res => (res.ok ? res.json() : null))
          .then(data => {
            if (alive && data && data.ok === true) setWdSnapshot(data)
          })
          .catch(() => {})
        return () => { alive = false }
      }, [features.watchdog])

      const set = patch => notifyStore.set(patch)

      const onPick = event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file === undefined) return
        if (file.size > 4 * 1024 * 1024) {
          setClipWarning('文件超过 4 MB，选择短一点的提示音更合适。')
          return
        }
        setClipWarning('')
        const reader = new FileReader()
        reader.onload = async () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : ''
          if (dataUrl === '') {
            setClipWarning('读不出这个文件，换一个试试。')
            return
          }
          const saved = await clipPut(dataUrl)
          if (!saved) {
            setClipWarning('浏览器拒绝了存储（可能是隐私模式），只有本次会话有效。')
          }
          setClipName(file.name)
          set({ sound: 'file', fileName: file.name })
          // Preview right away so the user knows what they picked.
          playAlert({ ...config, sound: 'file', fileName: file.name })
        }
        reader.onerror = () => setClipWarning('读取文件失败。')
        reader.readAsDataURL(file)
      }

      const clearClip = async () => {
        await clipDel()
        setClipName('')
        setClipWarning('')
        set({ sound: 'chime', fileName: '' })
      }

      const preview = () => playAlert(config)

      const enabledCount = MODULES.filter(mod => features[mod.id] !== false).length

      const renderTurnEndSubSettings = () => {
        const armed = turnEnd.alertArmed || turnEnd.shutdownArmed
        const activeAlarm = turnEndState.alarm
        const activeShutdown = turnEndState.shutdown
        const capabilities = turnEndState.capabilities
        const turnEndDisabled = features.turnEnd === false
        const powerLabel = POWER_ACTION_LABELS[turnEnd.powerAction] ?? '关机'
        const activePowerLabel = POWER_ACTION_LABELS[activeShutdown?.action ?? turnEnd.powerAction] ?? '关机'
        const hibernateSupported = capabilities?.hibernate?.supported !== false
        const sleepSupported = capabilities?.sleep?.supported !== false
        const shutdownSupported = capabilities?.shutdown?.supported !== false
        const hibernateReason = capabilities?.hibernate?.reason || '未检测到 hiberfil.sys，系统尚未启用休眠'
        return React.createElement('div', {
          className: 'dsh-powertoys-module-body',
          'data-disabled': turnEndDisabled ? 'true' : 'false',
        },
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '本轮结束后提醒'),
              React.createElement('small', null,
                turnEnd.alertArmed
                  ? '已待命，所有运行中会话完成后弹出闹铃并自动复位'
                  : '非持久化单次开关：开一次用一次，点击弹窗按钮停铃'),
            ),
            React.createElement('label', { className: 'dsh-powertoys-check' },
              React.createElement('input', {
                type: 'checkbox',
                'data-role': 'turnend-alert-arm',
                checked: turnEnd.alertArmed,
                disabled: turnEndDisabled,
                onChange: event => turnEndStore.set({ alertArmed: event.target.checked }),
              }),
              React.createElement('span', null, turnEnd.alertArmed ? '已待命' : '未开启'),
            ),
          ),

          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '响过一次后继续重复'),
              React.createElement('small', null, '像闹铃一样按间隔反复响，点击弹窗后停止；关掉则只响一次'),
            ),
            React.createElement('label', { className: 'dsh-powertoys-check' },
              React.createElement('input', {
                type: 'checkbox',
                'data-role': 'turnend-alert-repeat',
                checked: turnEnd.alertRepeat,
                disabled: turnEndDisabled,
                onChange: event => turnEndStore.set({ alertRepeat: event.target.checked }),
              }),
              React.createElement('span', null, turnEnd.alertRepeat ? '重复提醒' : '只响一次'),
            ),
          ),

          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '重复间隔'),
              React.createElement('small', null, '仅在开启重复时生效'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('input', {
                type: 'number', min: 3, max: 600, step: 1,
                value: turnEnd.alertIntervalSec,
                disabled: turnEndDisabled || !turnEnd.alertRepeat,
                onChange: event => {
                  const value = Number(event.target.value)
                  if (Number.isFinite(value)) turnEndStore.set({ alertIntervalSec: value })
                },
              }),
              React.createElement('span', { className: 'dsh-powertoys-num' }, '秒'),
            ),
          ),

          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '最长重复'),
              React.createElement('small', null, '超过就停，0 表示一直响直到手动点停'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('input', {
                type: 'number', min: 0, max: 7200, step: 30,
                value: turnEnd.alertMaxSeconds,
                disabled: turnEndDisabled || !turnEnd.alertRepeat,
                onChange: event => {
                  const value = Number(event.target.value)
                  if (Number.isFinite(value)) turnEndStore.set({ alertMaxSeconds: value })
                },
              }),
              React.createElement('span', { className: 'dsh-powertoys-num' }, '秒'),
            ),
          ),

          activeAlarm === null
            ? null
            : React.createElement('div', { className: 'dsh-powertoys-field' },
              React.createElement('div', { className: 'dsh-powertoys-field-label' },
                React.createElement('b', null, '当前闹铃状态'),
                React.createElement('small', null,
                  activeAlarm.repeating ? `正在重复响铃（已响 ${activeAlarm.count} 次）` : `已响铃 ${activeAlarm.count} 次`),
              ),
              React.createElement('div', { className: 'dsh-powertoys-field-body' },
                React.createElement('button', {
                  type: 'button',
                  'data-primary': 'true',
                  'data-role': 'turnend-settings-stop-alarm',
                  onClick: () => turnEndStore.stopAlarm(),
                }, activeAlarm.repeating ? '停止当前响铃' : '关闭提醒弹窗'),
              ),
            ),

          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, `本轮结束后${powerLabel}`),
              React.createElement('small', null,
                turnEnd.shutdownArmed
                  ? `已待命，所有运行中会话完成后触发延迟${powerLabel}并自动复位`
                  : '非持久化单次开关：开一次用一次，也可在对话框右下角快捷开启'),
            ),
            React.createElement('label', { className: 'dsh-powertoys-check' },
              React.createElement('input', {
                type: 'checkbox',
                'data-role': 'turnend-shutdown-arm',
                checked: turnEnd.shutdownArmed,
                disabled: turnEndDisabled,
                onChange: event => turnEndStore.set({ shutdownArmed: event.target.checked }),
              }),
              React.createElement('span', null, turnEnd.shutdownArmed ? '已待命' : '未开启'),
            ),
          ),

          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '电源动作'),
              React.createElement('small', null,
                hibernateSupported
                  ? '可选关机、睡眠或休眠（与对话框快捷菜单同步）'
                  : hibernateReason),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('select', {
                'data-role': 'turnend-power-action',
                value: turnEnd.powerAction,
                disabled: turnEndDisabled,
                onChange: event => turnEndStore.set({ powerAction: event.target.value }),
              },
                React.createElement('option', { value: 'shutdown', disabled: !shutdownSupported }, '关机'),
                React.createElement('option', { value: 'sleep', disabled: !sleepSupported }, '睡眠'),
                React.createElement('option', { value: 'hibernate', disabled: !hibernateSupported },
                  hibernateSupported ? '休眠' : '休眠（系统未启用）'),
              ),
            ),
          ),

          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '反悔延迟'),
              React.createElement('small', null, '10–3600 秒，留出倒计时取消窗口'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('input', {
                type: 'number', min: 10, max: 3600, step: 10,
                value: turnEnd.shutdownDelaySec,
                disabled: turnEndDisabled,
                onChange: event => {
                  const value = Number(event.target.value)
                  if (Number.isFinite(value)) turnEndStore.set({ shutdownDelaySec: value })
                },
              }),
              React.createElement('span', { className: 'dsh-powertoys-num' }, '秒'),
            ),
          ),

          React.createElement('div', { className: 'dsh-powertoys-subdivider' },
            '运行中防休眠（独立保活开关，无需开启上方关机待命；输入框亦有独立咖啡杯按钮一键切换）'),

          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '长任务运行中自动防休眠'),
              React.createElement('small', null, '有任意会话在运行期间通过系统保活锁防止电脑自动睡眠；全部跑完后立即释放（不阻塞结束后自动睡眠/休眠）'),
            ),
            React.createElement('label', { className: 'dsh-powertoys-check' },
              React.createElement('input', {
                type: 'checkbox',
                'data-role': 'turnend-keep-awake',
                checked: layoutPrefs.keepAwakeWhileRunning === true,
                disabled: turnEndDisabled,
                onChange: event => layoutPrefsStore.set({ keepAwakeWhileRunning: event.target.checked }),
              }),
              React.createElement('span', null, layoutPrefs.keepAwakeWhileRunning === true ? '已启用' : '未开启'),
            ),
          ),

          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '防休眠时同时保持亮屏'),
              React.createElement('small', null, '默认仅阻止系统睡眠、允许显示器自动息屏省电；开启后屏幕也会保持常亮'),
            ),
            React.createElement('label', { className: 'dsh-powertoys-check' },
              React.createElement('input', {
                type: 'checkbox',
                'data-role': 'turnend-keep-awake-display',
                checked: layoutPrefs.keepAwakeDisplay === true,
                disabled: turnEndDisabled || layoutPrefs.keepAwakeWhileRunning !== true,
                onChange: event => layoutPrefsStore.set({ keepAwakeDisplay: event.target.checked }),
              }),
              React.createElement('span', null, layoutPrefs.keepAwakeDisplay === true ? '保持亮屏' : '允许息屏'),
            ),
          ),

          activeShutdown === null || activeShutdown.dryRun === true
            ? null
            : React.createElement('div', { className: 'dsh-powertoys-field', 'data-safety': 'true' },
              React.createElement('div', { className: 'dsh-powertoys-field-label' },
                React.createElement('b', null, `已安排${activePowerLabel}`),
                React.createElement('small', null, `点击可立即中止当前 Windows ${activePowerLabel}倒计时`),
              ),
              React.createElement('div', { className: 'dsh-powertoys-field-body' },
                React.createElement('button', {
                  type: 'button',
                  'data-primary': 'true',
                  'data-role': 'turnend-settings-cancel-shutdown',
                  disabled: turnEndState.busy === 'cancel',
                  onClick: () => { void cancelShutdownOnHost() },
                }, turnEndState.busy === 'cancel' ? '正在取消…' : `立即取消${activePowerLabel}`),
              ),
            ),

          notice.text === ''
            ? null
            : React.createElement('div', { className: 'dsh-powertoys-field', 'data-safety': 'true' },
              React.createElement('div', { className: 'dsh-powertoys-field-label' }, ''),
              React.createElement('div', { className: 'dsh-powertoys-field-body' },
                React.createElement('span', {
                  className: notice.tone === 'warn' ? 'dsh-powertoys-warn' : 'dsh-powertoys-file',
                  'data-role': 'turnend-notice',
                }, notice.text),
              ),
            ),

          armed
            ? null
            : React.createElement('div', { className: 'dsh-powertoys-field' },
              React.createElement('div', { className: 'dsh-powertoys-field-label' }, ''),
              React.createElement('div', { className: 'dsh-powertoys-field-body' },
                React.createElement('span', { className: 'dsh-powertoys-file' },
                  '两个开关均不持久化：刷新页面或触发一次后即复位，多会话同时运行时会等全部结束再触发。'),
              ),
            ),
        )
      }

      const renderAlertSubSettings = () => React.createElement('div', {
        className: 'dsh-powertoys-module-body',
        'data-disabled': alertEnabled ? 'false' : 'true',
      },
        React.createElement('div', { className: 'dsh-powertoys-field' },
          React.createElement('div', { className: 'dsh-powertoys-field-label' },
            React.createElement('b', null, '提醒间隔'),
            React.createElement('small', null, '弹窗还开着就每这么多秒响一次'),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field-body' },
            React.createElement('input', {
              type: 'number', min: 3, max: 600, step: 1,
              value: config.intervalSec,
              disabled: !alertEnabled,
              onChange: event => {
                const value = Number(event.target.value)
                if (Number.isFinite(value)) set({ intervalSec: value })
              },
            }),
            React.createElement('span', { className: 'dsh-powertoys-num' }, '秒'),
          ),
        ),

        React.createElement('div', { className: 'dsh-powertoys-field' },
          React.createElement('div', { className: 'dsh-powertoys-field-label' },
            React.createElement('b', null, '最长提醒'),
            React.createElement('small', null, '超过这个时长就停，0 表示不限'),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field-body' },
            React.createElement('input', {
              type: 'number', min: 0, max: 7200, step: 30,
              value: config.maxSeconds,
              disabled: !alertEnabled,
              onChange: event => {
                const value = Number(event.target.value)
                if (Number.isFinite(value)) set({ maxSeconds: value })
              },
            }),
            React.createElement('span', { className: 'dsh-powertoys-num' }, '秒'),
          ),
        ),

        React.createElement('div', { className: 'dsh-powertoys-field' },
          React.createElement('div', { className: 'dsh-powertoys-field-label' },
            React.createElement('b', null, '提示音'),
            React.createElement('small', null, '内置三种，也可以导入自己的'),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field-body' },
            React.createElement('select', {
              value: config.sound,
              disabled: !alertEnabled,
              onChange: event => {
                const value = event.target.value
                if (value === 'file' && clipName === '') {
                  inputRef.current?.click()
                  return
                }
                set({ sound: value })
                playAlert({ ...config, sound: value === 'file' ? 'file' : value })
              },
            }, BUILTIN_SOUNDS.map(sound => React.createElement('option', {
              key: sound.id, value: sound.id,
            }, sound.id === 'file' && clipName !== '' ? `自定义：${clipName}` : sound.label))),
            React.createElement('button', {
              type: 'button',
              disabled: !alertEnabled,
              onClick: preview,
            }, '试听'),
            React.createElement('input', {
              ref: inputRef, type: 'file', accept: 'audio/*',
              style: { display: 'none' },
              onChange: onPick,
            }),
            React.createElement('button', {
              type: 'button',
              disabled: !alertEnabled,
              onClick: () => inputRef.current?.click(),
            }, clipName === '' ? '导入音效' : '更换'),
            clipName === ''
              ? null
              : React.createElement('button', {
                type: 'button',
                disabled: !alertEnabled,
                onClick: clearClip,
              }, '移除'),
          ),
        ),

        clipName === ''
          ? null
          : React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' }, ''),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('span', { className: 'dsh-powertoys-file' }, `当前音效：${clipName}`),
            ),
          ),

        clipWarning === ''
          ? null
          : React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' }, ''),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('span', { className: 'dsh-powertoys-warn' }, clipWarning),
            ),
          ),

        React.createElement('div', { className: 'dsh-powertoys-field' },
          React.createElement('div', { className: 'dsh-powertoys-field-label' },
            React.createElement('b', null, '按事件区分语义声效（完成 / 审批 / 看门狗）'),
            React.createElement('small', null, '完成 / 等待审批 / 看门狗告警分别使用不同音色，带 ±1.5% 防疲劳微漂移；关闭后回退为上方传统提示音'),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field-body' },
            React.createElement('label', { className: 'dsh-powertoys-switch' },
              React.createElement('input', {
                id: 'dsh-powertoys-toggle-semantic-earcons',
                type: 'checkbox',
                'data-role': 'notify-semantic-earcons',
                'aria-label': '按事件区分语义声效',
                checked: config.semanticEarcons !== false,
                disabled: !alertEnabled,
                onChange: event => set({ semanticEarcons: event.target.checked }),
              }),
              React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
              React.createElement('span', { className: 'dsh-powertoys-switch-state' },
                config.semanticEarcons !== false ? '已开启' : '已关闭'),
            ),
          ),
        ),

        React.createElement('div', { className: 'dsh-powertoys-field' },
          React.createElement('div', { className: 'dsh-powertoys-field-label' },
            React.createElement('b', null, '音量'),
            React.createElement('small', null, '对内置音和导入音都生效'),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field-body' },
            React.createElement('input', {
              type: 'range', min: 0, max: 1, step: 0.05,
              value: config.volume,
              disabled: !alertEnabled,
              onChange: event => set({ volume: Number(event.target.value) }),
              onPointerUp: preview,
            }),
            React.createElement('span', { className: 'dsh-powertoys-num' }, `${Math.round(config.volume * 100)}%`),
          ),
        ),
      )

      const renderFindSubSettings = () => {
        const findDisabled = features.find === false
        const outlineOn = !findDisabled && findPrefs.outlineEnabled !== false
        return React.createElement('div', {
          className: 'dsh-powertoys-sub',
          'data-disabled': findDisabled ? 'true' : 'false',
        },
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '大纲导航（跳提问 / 跳报错）'),
              React.createElement('small', null, '需开启「会话内查找」才可使用；关闭仅隐藏大纲按钮，不影响查找'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('label', { className: 'dsh-powertoys-switch' },
                React.createElement('input', {
                  id: 'dsh-powertoys-toggle-find-outline',
                  type: 'checkbox',
                  'data-find-outline-toggle': 'true',
                  'aria-label': '启用大纲导航',
                  checked: findPrefs.outlineEnabled !== false,
                  disabled: findDisabled,
                  onChange: event => findPrefsStore.set({ outlineEnabled: event.target.checked }),
                }),
                React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
                React.createElement('span', { className: 'dsh-powertoys-switch-state' },
                  outlineOn ? '已开启' : '已关闭'),
              ),
            ),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '联动工作区搜索定位高亮'),
              React.createElement('small', null, '在左侧原生工作区搜索框点进命中的会话后，自动带入搜索词滚动定位并高亮'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('label', { className: 'dsh-powertoys-switch' },
                React.createElement('input', {
                  id: 'dsh-powertoys-toggle-workspace-sync',
                  type: 'checkbox',
                  'data-find-workspace-sync': 'true',
                  'aria-label': '联动工作区搜索定位高亮',
                  checked: findPrefs.workspaceSync !== false,
                  disabled: findDisabled,
                  onChange: event => findPrefsStore.set({ workspaceSync: event.target.checked }),
                }),
                React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
                React.createElement('span', { className: 'dsh-powertoys-switch-state' },
                  findPrefs.workspaceSync !== false ? '已开启' : '已关闭'),
              ),
            ),
          ),
        )
      }

      const renderExportMdSubSettings = () => {
        const exportDisabled = features.exportMd === false
        const row = (id, label, desc, key) => React.createElement('div', { className: 'dsh-powertoys-field' },
          React.createElement('div', { className: 'dsh-powertoys-field-label' },
            React.createElement('b', null, label),
            React.createElement('small', null, desc),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field-body' },
            React.createElement('label', { className: 'dsh-powertoys-switch' },
              React.createElement('input', {
                id,
                type: 'checkbox',
                'data-export-pref': key,
                'aria-label': label,
                checked: exportPrefs[key] === true,
                disabled: exportDisabled,
                onChange: event => exportPrefsStore.set({ [key]: event.target.checked }),
              }),
              React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
              React.createElement('span', { className: 'dsh-powertoys-switch-state' },
                exportPrefs[key] === true ? '已开启' : '已关闭'),
            ),
          ),
        )

        return React.createElement('div', {
          className: 'dsh-powertoys-sub',
          'data-disabled': exportDisabled ? 'true' : 'false',
        },
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '默认导出格式'),
              React.createElement('small', null, '可在导出弹窗中随时临时切换，并支持按轮次范围切片'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('select', {
                'aria-label': '默认导出格式',
                'data-export-format': 'true',
                value: exportPrefs.format || 'md',
                disabled: exportDisabled,
                onChange: event => exportPrefsStore.set({ format: event.target.value }),
              },
                ...EXPORT_FORMAT_OPTIONS.map(opt => React.createElement('option', {
                  key: opt.id,
                  value: opt.id,
                }, opt.label)),
              ),
            ),
          ),
          row('dsh-powertoys-export-thinking', '默认包含思考过程', '以 <details> 折叠块保留模型思考内容', 'includeThinking'),
          row('dsh-powertoys-export-tools', '默认折叠附带工具调用', '勾选后附带折叠的工具参数与截断输出', 'includeTools'),
          row('dsh-powertoys-export-stats', '默认附带 AI 耗时摘要', '在导出文档顶部写入 AI 实际工作时长摘要', 'includeStats'),
          row('dsh-powertoys-export-rich-copy', '富文本双格式拷贝', '导出菜单与总控台支持同时写入 HTML 与纯文本，粘贴到飞书 / Word / Notion 保留排版', 'richCopyEnabled'),
          row('dsh-powertoys-export-table-csv', '对话表格一键导出 CSV', '在对话内 Markdown 表格上方显示「导出 CSV」按钮（带 UTF-8 BOM，Excel 打开中文不乱码）', 'tableCsvEnabled'),
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, 'Obsidian 归档目录（本地绝对路径）'),
              React.createElement('small', null, '填写本地 Obsidian 仓库目录后，导出弹层与上下文健康预警卡片可一键直写交接笔记（自动生成 Frontmatter 与问答目录）'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('input', {
                type: 'text',
                id: 'dsh-powertoys-export-obsidian-dir',
                'data-export-pref': 'obsidianDir',
                'aria-label': 'Obsidian 归档目录',
                placeholder: '例如 D:\\Notes\\Obsidian\\DSH',
                value: exportPrefs.obsidianDir || '',
                disabled: exportDisabled,
                onChange: event => exportPrefsStore.set({ obsidianDir: event.target.value }),
              }),
            ),
          ),
        )
      }

      const renderCommandPaletteSubSettings = () => {
        const paletteDisabled = features.commandPalette === false && layoutPrefs.hubMode !== true
        const toggleRow = (id, label, desc, key, disabled) => React.createElement('div', { className: 'dsh-powertoys-field' },
          React.createElement('div', { className: 'dsh-powertoys-field-label' },
            React.createElement('b', null, label),
            React.createElement('small', null, desc),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field-body' },
            React.createElement('label', { className: 'dsh-powertoys-switch' },
              React.createElement('input', {
                id,
                type: 'checkbox',
                'data-layout-pref': key,
                'aria-label': label,
                checked: layoutPrefs[key] !== false,
                disabled,
                onChange: event => layoutPrefsStore.set({ [key]: event.target.checked }),
              }),
              React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
              React.createElement('span', { className: 'dsh-powertoys-switch-state' },
                layoutPrefs[key] !== false ? '已开启' : '已关闭'),
            ),
          ),
        )

        return React.createElement('div', { className: 'dsh-powertoys-sub' },
          toggleRow(
            'dsh-powertoys-hub-frecency',
            '命令总控台 Frecency 智能排序',
            '按使用频次与 48 小时时间衰减自动把常用命令排在前面',
            'frecencyEnabled',
            paletteDisabled,
          ),
          toggleRow(
            'dsh-powertoys-draft-vault',
            '输入框按会话防丢草稿箱',
            '按会话隔离 400ms 防抖暂存草稿，发送时同步清理，切会话或刷新不丢字',
            'draftVaultEnabled',
            false,
          ),
          toggleRow(
            'dsh-powertoys-token-pill',
            '输入框实时 Token 估算胶囊',
            '中英代码混合轻量估算（零依赖），输入超 20k Token 时温和提醒',
            'tokenEstimateEnabled',
            false,
          ),
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '常用命令排序记录'),
              React.createElement('small', null, '清空后命令总控台恢复默认分组顺序'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-btn',
                onClick: () => clearHubFrecency(),
              }, '清空常用记录'),
            ),
          ),
        )
      }

      const renderWatchdogSubSettings = () => {
        const wdDisabled = features.watchdog === false
        const notifPerm = typeof window.Notification === 'function' ? window.Notification.permission : 'unsupported'
        const switchRow = (id, label, desc, key) => React.createElement('div', { className: 'dsh-powertoys-field' },
          React.createElement('div', { className: 'dsh-powertoys-field-label' },
            React.createElement('b', null, label),
            React.createElement('small', null, desc),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field-body' },
            React.createElement('label', { className: 'dsh-powertoys-switch' },
              React.createElement('input', {
                id,
                type: 'checkbox',
                'data-watchdog-pref': key,
                'aria-label': label,
                checked: watchdogPrefs[key] === true,
                disabled: wdDisabled,
                onChange: event => watchdogPrefsStore.set({ [key]: event.target.checked }),
              }),
              React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
              React.createElement('span', { className: 'dsh-powertoys-switch-state' },
                watchdogPrefs[key] === true ? '已开启' : '已关闭'),
            ),
          ),
        )

        return React.createElement('div', {
          className: 'dsh-powertoys-sub',
          'data-disabled': wdDisabled ? 'true' : 'false',
        },
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '检测灵敏度'),
              React.createElement('small', null, '按混合词元流统一衡量中英文思考；保守档更耐长推理，敏感档更早介入'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('select', {
                'data-watchdog-pref': 'sensitivity',
                'aria-label': '检测灵敏度',
                value: watchdogPrefs.sensitivity,
                disabled: wdDisabled,
                onChange: event => watchdogPrefsStore.set({ sensitivity: event.target.value }),
              },
                WATCHDOG_SENSITIVITY_OPTIONS.map(opt => React.createElement('option', { key: opt.id, value: opt.id }, opt.label)),
              ),
            ),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '单步预算提醒上限'),
              React.createElement('small', null, '单步纯思考超此估算 Token 时弹温和提醒（10k 约中文 1.3 万字 / 英文 4 万字符，填 0 关闭）'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('input', {
                type: 'number',
                min: 0,
                max: 60000,
                step: 1000,
                'data-watchdog-pref': 'budgetTokens',
                'aria-label': '单步预算提醒上限',
                value: watchdogPrefs.budgetTokens,
                disabled: wdDisabled,
                onChange: event => {
                  const value = Number(event.target.value)
                  if (Number.isFinite(value)) watchdogPrefsStore.set({ budgetTokens: value })
                },
              }),
              React.createElement('span', { className: 'dsh-powertoys-num' }, 'tok'),
            ),
          ),
          switchRow('dsh-powertoys-wd-detect-text', '检测正文复读死循环', '回复正文末尾出现周期复读、编号套娃或刷屏时预警（正常长文与代码块不打扰）', 'detectTextLoop'),
          switchRow('dsh-powertoys-wd-detect-tool', '检测工具循环与报错风暴', '捕获同参空转、A↔B 交替乒乓循环与跨工具连续报错', 'detectToolLoop'),
          switchRow('dsh-powertoys-wd-detect-turn', '整轮累计空转温和提醒', '跨多步累计超高思考体量或高频工具空转时温和提示（默认仅弹卡片）', 'detectTurnChurn'),
          switchRow('dsh-powertoys-wd-ring-critical', '确诊异常时响铃', '复读、打转或工具死循环时复用当前提示音立即提醒', 'ringOnCritical'),
          switchRow('dsh-powertoys-wd-ring-warning', '温和预警也响铃', '疑似发散、单步超限或整轮空转时默认仅弹卡片，开启后同步响铃', 'ringOnWarning'),
          switchRow('dsh-powertoys-wd-context-rot', '启用上下文健康 / 腐烂预警', '会话过长、工具连续报错或同一批文件反复返工超过阈值时，温和提醒先归档交接笔记再开新会话', 'contextRotEnabled'),
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '系统桌面通知'),
              React.createElement('small', null, notifPerm === 'denied'
                ? '系统通知权限已被拒绝，请在浏览器/系统设置中允许'
                : '切到其他窗口时弹出系统通知，点击可跳回异常会话'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              notifPerm === 'default'
                ? React.createElement('button', {
                  type: 'button',
                  disabled: wdDisabled,
                  onClick: () => {
                    try { window.Notification.requestPermission() } catch {}
                  },
                }, '授权通知')
                : null,
              React.createElement('label', { className: 'dsh-powertoys-switch' },
                React.createElement('input', {
                  id: 'dsh-powertoys-wd-desktop-notify',
                  type: 'checkbox',
                  'data-watchdog-pref': 'desktopNotify',
                  'aria-label': '系统桌面通知',
                  checked: watchdogPrefs.desktopNotify === true,
                  disabled: wdDisabled,
                  onChange: event => watchdogPrefsStore.set({ desktopNotify: event.target.checked }),
                }),
                React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
                React.createElement('span', { className: 'dsh-powertoys-switch-state' },
                  watchdogPrefs.desktopNotify === true ? '已开启' : '已关闭'),
              ),
            ),
          ),
          wdSnapshot && wdSnapshot.stats
            ? React.createElement('div', { className: 'dsh-powertoys-wd-status-bar', 'data-watchdog-status': 'true' },
              React.createElement('div', { className: 'dsh-powertoys-wd-status-row' },
                React.createElement('span', null,
                  `只读旁路运行中：监测 ${wdSnapshot.stats.trackedSessions ?? 0} 个会话 · 活跃流 ${wdSnapshot.stats.activeStreams ?? 0} · 累计预警 ${wdSnapshot.stats.totalAlertsRaised ?? 0} 次`
                  + ((wdSnapshot.stats.mutedSessions ?? 0) > 0 ? ` · 本轮静音 ${wdSnapshot.stats.mutedSessions}` : '')),
              ),
              Array.isArray(wdSnapshot.recentHistory) && wdSnapshot.recentHistory.length > 0
                ? React.createElement('details', { className: 'dsh-powertoys-wd-history' },
                  React.createElement('summary', null, `最近触发记录（${wdSnapshot.recentHistory.length} 条，仅驻留内存）`),
                  React.createElement('ul', { className: 'dsh-powertoys-wd-history-list' },
                    wdSnapshot.recentHistory.slice(0, 5).map(item => React.createElement('li', { key: item.id },
                      React.createElement('b', null, `[${item.severity === 'critical' ? '确诊' : '温和'}] ${item.title}`),
                      ' · ',
                      React.createElement('span', null, item.summary),
                    )),
                  ),
                )
                : null,
            )
            : null,
        )
      }

      const renderSnippetsSubSettings = () => {
        const disabled = features.snippets === false
        const orderedGroups = sortSnippetGroups(snippets, snippetGroupOrder)
        const reorderGroupsFromDrag = (sourceName, targetName) => {
          if (!sourceName || !targetName || sourceName === targetName || sourceName === '全部' || targetName === '全部') return
          const realGroups = orderedGroups.filter(name => name !== '全部')
          const from = realGroups.indexOf(sourceName)
          const to = realGroups.indexOf(targetName)
          if (from === -1 || to === -1) return
          const next = realGroups.slice()
          const [moved] = next.splice(from, 1)
          next.splice(to, 0, moved)
          snippetGroupOrderStore.setOrder(next)
        }
        const reorderSnippetsFromDrag = (sourceId, targetId) => {
          if (!sourceId || !targetId || sourceId === targetId) return
          const ids = snippets.map(item => item.id)
          const from = ids.indexOf(sourceId)
          const to = ids.indexOf(targetId)
          if (from === -1 || to === -1) return
          const [moved] = ids.splice(from, 1)
          ids.splice(to, 0, moved)
          snippetsStore.reorder(ids)
        }
        return React.createElement('div', {
          className: 'dsh-powertoys-subsettings',
          'data-disabled': disabled ? 'true' : 'false',
        },
          React.createElement('div', { className: 'dsh-powertoys-snippet-admin-add' },
            React.createElement('input', {
              type: 'text',
              placeholder: '提示词标题（如：安全审计）',
              value: newSnipTitle,
              disabled,
              onChange: event => setNewSnipTitle(event.target.value),
            }),
            React.createElement('input', {
              type: 'text',
              className: 'is-group',
              placeholder: '分组',
              value: newSnipGroup,
              disabled,
              onChange: event => setNewSnipGroup(event.target.value),
            }),
            React.createElement('button', {
              type: 'button',
              disabled,
              onClick: () => {
                const added = snippetsStore.add({
                  title: newSnipTitle,
                  group: newSnipGroup || '常用',
                  content: newSnipContent,
                })
                if (added !== null) {
                  setNewSnipTitle('')
                  setNewSnipContent('')
                }
              },
            }, '添加'),
          ),
          React.createElement('textarea', {
            className: 'dsh-powertoys-snippet-admin-body',
            rows: 2,
            placeholder: '提示词正文（可用 {{cursor}}、{{date}}、{{clipboard}} 或自定义 {{变量}}）',
            value: newSnipContent,
            disabled,
            onChange: event => setNewSnipContent(event.target.value),
          }),
          React.createElement('div', {
            className: 'dsh-powertoys-outline-filters dsh-powertoys-snippet-groups',
            'data-snippet-admin-groups': 'true',
          }, ...orderedGroups.map((name, groupIdx) => {        const realIdx = groupIdx - 1
            const canLeft = realIdx > 0
            const canRight = realIdx >= 0 && realIdx < orderedGroups.length - 2
            return React.createElement('div', {
              key: name,
              className: 'dsh-powertoys-snippet-group-tab',
              'data-snippet-admin-group-tab': name,
              draggable: !disabled && name !== '全部',
              onDragStart: event => {
                if (name === '全部') return
                try {
                  event?.dataTransfer?.setData?.('text/plain', JSON.stringify({ type: 'admin-group', name }))
                  if (event?.dataTransfer) event.dataTransfer.effectAllowed = 'move'
                } catch { /* ignore */ }
              },
              onDragOver: event => {
                if (name === '全部') return
                event?.preventDefault?.()
              },
              onDrop: event => {
                if (name === '全部') return
                event?.preventDefault?.()
                try {
                  const raw = event?.dataTransfer?.getData?.('text/plain')
                  const parsed = raw ? JSON.parse(raw) : null
                  if (parsed?.type === 'admin-group' && typeof parsed.name === 'string') {
                    reorderGroupsFromDrag(parsed.name, name)
                  }
                } catch { /* ignore */ }
              },
            },
              React.createElement('span', {
                className: 'dsh-powertoys-outline-filter dsh-powertoys-snippet-admin-group-chip',
                'data-snippet-admin-group': name,
              }, name),
              name !== '全部'
                ? React.createElement('button', {
                    type: 'button',
                    className: 'dsh-powertoys-mini-move',
                    'data-snippet-admin-group-move': 'left',
                    'data-group': name,
                    title: '左移分组',
                    disabled: disabled || !canLeft,
                    onClick: () => snippetGroupOrderStore.move(name, -1, orderedGroups),
                  }, '‹')
                : null,
              name !== '全部'
                ? React.createElement('button', {
                    type: 'button',
                    className: 'dsh-powertoys-mini-move',
                    'data-snippet-admin-group-move': 'right',
                    'data-group': name,
                    title: '右移分组',
                    disabled: disabled || !canRight,
                    onClick: () => snippetGroupOrderStore.move(name, 1, orderedGroups),
                  }, '›')
                : null,
            )
          })),
          React.createElement('div', { className: 'dsh-powertoys-snippet-admin-list' },
            ...snippets.map((item, index) => React.createElement('div', {
              key: item.id,
              className: 'dsh-powertoys-snippet-admin-row',
              'data-snippet-admin-row': item.id,
              draggable: !disabled,
              onDragStart: event => {
                try {
                  event?.dataTransfer?.setData?.('text/plain', JSON.stringify({ type: 'admin-snippet', id: item.id }))
                  if (event?.dataTransfer) event.dataTransfer.effectAllowed = 'move'
                } catch { /* ignore */ }
              },
              onDragOver: event => { event?.preventDefault?.() },
              onDrop: event => {
                event?.preventDefault?.()
                try {
                  const raw = event?.dataTransfer?.getData?.('text/plain')
                  const parsed = raw ? JSON.parse(raw) : null
                  if (parsed?.type === 'admin-snippet' && typeof parsed.id === 'string') {
                    reorderSnippetsFromDrag(parsed.id, item.id)
                  }
                } catch { /* ignore */ }
              },
            },
              React.createElement('div', { className: 'dsh-powertoys-snippet-admin-meta' },
                React.createElement('b', null, `[${item.group}] ${item.title}`),
                React.createElement('small', null, item.content.replace('{{cursor}}', '').slice(0, 84)),
              ),
              React.createElement('div', { className: 'dsh-powertoys-snippet-admin-actions' },
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-mini-move',
                  'data-snippet-admin-move': 'up',
                  'data-id': item.id,
                  title: '上移',
                  disabled: disabled || index === 0,
                  onClick: () => snippetsStore.move(item.id, -1),
                }, '↑'),
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-mini-move',
                  'data-snippet-admin-move': 'down',
                  'data-id': item.id,
                  title: '下移',
                  disabled: disabled || index === snippets.length - 1,
                  onClick: () => snippetsStore.move(item.id, 1),
                }, '↓'),
                React.createElement('button', {
                  type: 'button',
                  disabled,
                  onClick: () => snippetsStore.remove(item.id),
                }, '删除'),
              ),
            )),
          ),
        )
      }

      const renderRemindersSubSettings = () => {
        const disabled = features.reminders === false
        const sizePxMap = { sm: 9, md: 13, lg: 17 }
        const previewPx = sizePxMap[remindersPrefs.badgeSize] ?? 13

        return React.createElement('div', {
          className: 'dsh-powertoys-sub',
          'data-disabled': disabled ? 'true' : 'false',
        },
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '任务栏 / 标签页提醒圆点'),
              React.createElement('small', null, '后台会话完成或等待确认时，在 Windows 桌面端任务栏图标（及网页标签页）叠绘醒目圆点'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('label', { className: 'dsh-powertoys-switch' },
                React.createElement('input', {
                  id: 'dsh-powertoys-toggle-badge',
                  type: 'checkbox',
                  'data-reminders-pref': 'badgeEnabled',
                  'aria-label': '启用任务栏提醒圆点',
                  checked: remindersPrefs.badgeEnabled !== false,
                  disabled,
                  onChange: event => {
                    const next = event.target.checked
                    remindersPrefsStore.set({ badgeEnabled: next })
                    if (!next) void clearReminderBadge()
                  },
                }),
                React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
                React.createElement('span', { className: 'dsh-powertoys-switch-state' },
                  remindersPrefs.badgeEnabled !== false ? '已开启' : '已关闭'),
              ),
            ),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '圆点颜色与大小'),
              React.createElement('small', null, '支持预设色板、取色器自由调色及三档直径'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body dsh-powertoys-badge-controls' },
              React.createElement('span', {
                className: 'dsh-powertoys-badge-preview',
                title: `当前预览：${remindersPrefs.badgeColor} / ${remindersPrefs.badgeSize}`,
              },
                React.createElement('span', {
                  className: 'dsh-powertoys-badge-preview-dot',
                  style: {
                    width: `${previewPx}px`,
                    height: `${previewPx}px`,
                    backgroundColor: remindersPrefs.badgeColor,
                  },
                }),
              ),
              ...BADGE_COLOR_PRESETS.map(c => React.createElement('button', {
                key: c.id,
                type: 'button',
                className: 'dsh-powertoys-swatch',
                'data-active': remindersPrefs.badgeColor === c.id ? 'true' : 'false',
                title: c.label,
                'aria-label': `圆点颜色：${c.label}`,
                disabled: disabled || !remindersPrefs.badgeEnabled,
                style: { backgroundColor: c.id },
                onClick: () => remindersPrefsStore.set({ badgeColor: c.id }),
              })),
              React.createElement('input', {
                type: 'color',
                className: 'dsh-powertoys-color-input',
                'aria-label': '自定义圆点颜色',
                value: remindersPrefs.badgeColor,
                disabled: disabled || !remindersPrefs.badgeEnabled,
                onChange: event => remindersPrefsStore.set({ badgeColor: event.target.value }),
              }),
              React.createElement('select', {
                'aria-label': '圆点大小',
                'data-reminders-pref': 'badgeSize',
                value: remindersPrefs.badgeSize,
                disabled: disabled || !remindersPrefs.badgeEnabled,
                onChange: event => remindersPrefsStore.set({ badgeSize: event.target.value }),
              },
                ...BADGE_SIZE_OPTIONS.map(opt => React.createElement('option', {
                  key: opt.id,
                  value: opt.id,
                }, opt.label)),
              ),
            ),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, 'Win11 任务栏四态进度条'),
              React.createElement('small', null, '运行中显示不确定进度、等待审批显示黄色暂停、看门狗确诊告警显示红色错误、空闲自动清除'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('label', { className: 'dsh-powertoys-switch' },
                React.createElement('input', {
                  id: 'dsh-powertoys-toggle-taskbar-progress',
                  type: 'checkbox',
                  'data-reminders-pref': 'taskbarProgressEnabled',
                  'aria-label': '启用 Win11 任务栏四态进度条（运行/审批/告警）',
                  checked: remindersPrefs.taskbarProgressEnabled !== false,
                  disabled,
                  onChange: event => remindersPrefsStore.set({ taskbarProgressEnabled: event.target.checked }),
                }),
                React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
                React.createElement('span', { className: 'dsh-powertoys-switch-state' },
                  remindersPrefs.taskbarProgressEnabled !== false ? '已开启' : '已关闭'),
              ),
            ),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '等待审批时温和闪烁任务栏'),
              React.createElement('small', null, '有会话等待人工审批时轻轻闪烁任务栏图标，窗口切回前台自动停止'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('label', { className: 'dsh-powertoys-switch' },
                React.createElement('input', {
                  id: 'dsh-powertoys-toggle-taskbar-flash',
                  type: 'checkbox',
                  'data-reminders-pref': 'taskbarFlashOnApproval',
                  'aria-label': '等待审批时温和闪烁任务栏',
                  checked: remindersPrefs.taskbarFlashOnApproval !== false,
                  disabled: disabled || remindersPrefs.taskbarProgressEnabled === false,
                  onChange: event => remindersPrefsStore.set({ taskbarFlashOnApproval: event.target.checked }),
                }),
                React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
                React.createElement('span', { className: 'dsh-powertoys-switch-state' },
                  remindersPrefs.taskbarFlashOnApproval !== false ? '已开启' : '已关闭'),
              ),
            ),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '系统原生通知'),
              React.createElement('small', null, '任务完成或等待确认时弹出操作系统右下角原生通知，点击可直达对应会话'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('label', { className: 'dsh-powertoys-switch' },
                React.createElement('input', {
                  id: 'dsh-powertoys-toggle-sys-notify',
                  type: 'checkbox',
                  'data-reminders-pref': 'systemNotifyEnabled',
                  'aria-label': '启用系统原生通知',
                  checked: remindersPrefs.systemNotifyEnabled === true,
                  disabled,
                  onChange: async event => {
                    const next = event.target.checked
                    remindersPrefsStore.set({ systemNotifyEnabled: next })
                    if (next && typeof window.Notification === 'function') {
                      try {
                        const perm = window.Notification.permission === 'default'
                          ? await window.Notification.requestPermission()
                          : window.Notification.permission
                        if (perm !== 'granted') {
                          setReminderMsg({ tone: 'warn', text: `系统通知权限当前为「${perm}」，请在系统通知设置中允许 DeepSeek Harness 通知` })
                        }
                      } catch { /* ignore */ }
                    }
                  },
                }),
                React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
                React.createElement('span', { className: 'dsh-powertoys-switch-state' },
                  remindersPrefs.systemNotifyEnabled === true ? '已开启' : '已关闭'),
              ),
            ),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '仅后台 / 失焦时弹通知'),
              React.createElement('small', null, '开启时仅在切出 DSH 窗口或后台会话完成时弹窗；关闭时前台停留也会弹系统通知'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('label', { className: 'dsh-powertoys-switch' },
                React.createElement('input', {
                  id: 'dsh-powertoys-toggle-sys-notify-hidden',
                  type: 'checkbox',
                  'data-reminders-pref': 'systemNotifyOnlyHidden',
                  'aria-label': '仅后台或失焦时弹通知',
                  checked: remindersPrefs.systemNotifyOnlyHidden !== false,
                  disabled: disabled || remindersPrefs.systemNotifyEnabled !== true,
                  onChange: event => remindersPrefsStore.set({ systemNotifyOnlyHidden: event.target.checked }),
                }),
                React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
                React.createElement('span', { className: 'dsh-powertoys-switch-state' },
                  remindersPrefs.systemNotifyOnlyHidden !== false ? '仅后台' : '总是弹窗'),
              ),
            ),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '即时调试'),
              React.createElement('small', null, '直接点按验证任务栏叠加圆点与系统原生通知效果'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body dsh-powertoys-inline-btns' },
              React.createElement('button', {
                type: 'button',
                disabled,
                onClick: async () => {
                  const res = await testReminderBadge(remindersPrefs)
                  setReminderMsg({
                    tone: res?.ok ? 'ok' : 'warn',
                    text: res?.ok
                      ? '已点亮任务栏与标签页提醒圆点'
                      : (res?.error || '已点亮网页标签页圆点（当前环境不支持 Windows 任务栏叠加图标）'),
                  })
                },
              }, '测试圆点'),
              React.createElement('button', {
                type: 'button',
                disabled,
                onClick: async () => {
                  await clearReminderBadge(remindersPrefs)
                  setReminderMsg({ tone: 'ok', text: '已清除任务栏与标签页圆点' })
                },
              }, '清除圆点'),
              React.createElement('button', {
                type: 'button',
                disabled,
                onClick: async () => {
                  const res = await sendNativeNotification({
                    title: 'DSH PowerToys 测试通知',
                    body: '后台会话完成后将通过系统原生通知提醒你。',
                    force: true,
                  })
                  setReminderMsg({
                    tone: res.ok ? 'ok' : 'warn',
                    text: res.ok ? '已发送系统原生测试通知' : `发送失败（${res.reason || '未授权'}）`,
                  })
                },
              }, '测试通知'),
            ),
          ),
          reminderMsg.text
            ? React.createElement('div', {
                className: 'dsh-powertoys-updater-status',
                'data-tone': reminderMsg.tone || '',
              }, reminderMsg.text)
            : null,
        )
      }

      const renderRemoteNotifySubSettings = () => {
        const disabled = features.remoteNotify === false
        const p = remotePrefs.provider || 'bark'
        const textInput = (label, desc, field, placeholder, type = 'text') => React.createElement('div', { className: 'dsh-powertoys-field' },
          React.createElement('div', { className: 'dsh-powertoys-field-label' },
            React.createElement('b', null, label),
            React.createElement('small', null, desc),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field-body' },
            React.createElement('input', {
              type,
              'aria-label': label,
              'data-remote-field': field,
              value: remotePrefs[field] || '',
              placeholder,
              disabled,
              style: { minWidth: '220px' },
              onChange: event => remoteNotifyStore.set({ [field]: event.target.value }),
            }),
          ),
        )

        return React.createElement('div', {
          className: 'dsh-powertoys-sub',
          'data-disabled': disabled ? 'true' : 'false',
          'data-remote-notify-panel': 'true',
        },
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '推送通道'),
              React.createElement('small', null, '全部请求经由本地 Host 路由发出（零 CORS、自动继承系统代理，导出配置时默认脱敏凭据）'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('select', {
                'aria-label': '远程推送通道',
                'data-remote-provider': 'true',
                value: p,
                disabled,
                onChange: event => remoteNotifyStore.set({ provider: event.target.value }),
              },
                ...REMOTE_NOTIFY_PROVIDERS.map(item => React.createElement('option', {
                  key: item.id,
                  value: item.id,
                }, item.label)),
              ),
            ),
          ),
          p === 'bark' ? textInput('Bark URL 或设备 Key', '支持 https://api.day.app/<Key> 或自建 Bark 地址', 'url', 'https://api.day.app/你的Key') : null,
          (p === 'feishu' || p === 'dingtalk' || p === 'wecom' || p === 'webhook')
            ? textInput('Webhook URL', '群机器人或自定义 Webhook 接收地址（仅支持 http/https）', 'url', 'https://...', 'password')
            : null,
          (p === 'feishu' || p === 'dingtalk')
            ? textInput('加签密钥 Secret（可选）', '机器人启用签名校验时填写，将在 Host 侧自动计算 HMAC-SHA256', 'secret', 'SEC...（留空则不加签）', 'password')
            : null,
          p === 'telegram' ? textInput('Bot Token', '由 @BotFather 生成的 Bot Token', 'botToken', '123456:ABC...', 'password') : null,
          p === 'telegram' ? textInput('Chat ID', '接收提醒的个人或群组 Chat ID', 'chatId', '例如 123456789') : null,
          p === 'ntfy' ? textInput('ntfy Topic', '订阅主题名（默认走 https://ntfy.sh）', 'topic', '例如 dsh-my-alerts') : null,
          p === 'ntfy' ? textInput('自建服务器 URL（可选）', '留空默认使用 https://ntfy.sh', 'url', 'https://ntfy.sh') : null,
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '防打扰策略'),
              React.createElement('small', null, '默认仅在窗口失焦/后台且任务完成超过最短时长时推送（审批与看门狗告警免阈值直推）'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('label', { className: 'dsh-powertoys-switch' },
                React.createElement('input', {
                  type: 'checkbox',
                  'aria-label': '仅后台或失焦时推送',
                  checked: remotePrefs.onlyWhenHidden !== false,
                  disabled,
                  onChange: event => remoteNotifyStore.set({ onlyWhenHidden: event.target.checked }),
                }),
                React.createElement('span', { className: 'dsh-powertoys-switch-track', 'aria-hidden': 'true' }),
                React.createElement('span', { className: 'dsh-powertoys-switch-state' },
                  remotePrefs.onlyWhenHidden !== false ? '仅后台' : '总是推送'),
              ),
              React.createElement('select', {
                'aria-label': '隐私脱敏级别',
                value: remotePrefs.privacyMode || 'title-only',
                disabled,
                onChange: event => remoteNotifyStore.set({ privacyMode: event.target.value }),
              },
                React.createElement('option', { value: 'title-only' }, '仅标题（隐私保护）'),
                React.createElement('option', { value: 'with-summary' }, '标题 + 摘要'),
              ),
            ),
          ),
          React.createElement('div', { className: 'dsh-powertoys-field' },
            React.createElement('div', { className: 'dsh-powertoys-field-label' },
              React.createElement('b', null, '连通性测试'),
              React.createElement('small', null, '向当前配置的通道发送一条测试推送并显示真实耗时与返回状态'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-field-body' },
              React.createElement('button', {
                type: 'button',
                disabled: disabled || remoteBusy,
                'data-remote-test-btn': 'true',
                onClick: async () => {
                  setRemoteBusy(true)
                  setRemoteMsg({ tone: '', text: '正在通过 Host 路由发送测试推送…' })
                  const res = await postRemoteNotify({ action: 'test', prefs: remotePrefs })
                  const first = Array.isArray(res?.results) ? res.results[0] : null
                  setRemoteBusy(false)
                  setRemoteMsg({
                    tone: res?.ok ? 'ok' : 'warn',
                    text: res?.ok
                      ? `推送成功（${first?.provider || p} · ${first?.durationMs ?? 0}ms）`
                      : (first?.error || res?.error || '推送失败，请检查 URL/Token 或代理配置'),
                  })
                },
              }, remoteBusy ? '发送中…' : '发送测试推送'),
            ),
          ),
          remoteMsg.text
            ? React.createElement('div', {
                className: 'dsh-powertoys-updater-status',
                'data-tone': remoteMsg.tone || '',
              }, remoteMsg.text)
            : null,
        )
      }

      const onExportConfigFile = () => {
        const payload = exportAllConfig()
        const stamp = new Date().toISOString().slice(0, 10)
        const ok = triggerMarkdownDownload(
          `dsh-powertoys-config-${stamp}.json`,
          `${JSON.stringify(payload, null, 2)}\n`,
          'application/json;charset=utf-8',
        )
        setConfigMsg({
          tone: ok ? 'ok' : 'warn',
          text: ok ? `已导出配置备份 dsh-powertoys-config-${stamp}.json` : '浏览器不支持文件下载',
        })
      }

      const onImportConfigFile = async event => {
        const file = event.target?.files?.[0]
        if (event.target) event.target.value = ''
        if (!file) return
        try {
          const text = await file.text()
          const res = importAllConfig(text)
          setConfigMsg({
            tone: res.ok ? 'ok' : 'warn',
            text: res.ok ? `已导入 ${res.importedKeys.length} 组配置并即时生效` : res.error,
          })
        } catch {
          setConfigMsg({ tone: 'warn', text: '读取配置文件失败' })
        }
      }

      const onRunDiagnostics = async () => {
        setDiagBusy(true)
        setDiagCopyMsg('')
        const probes = [
          { id: 'search', label: '跨会话搜索 (/powertoys/search)', path: 'powertoys/search?q=' },
          { id: 'stats', label: '7 日效率汇总 (/powertoys/stats-summary)', path: 'powertoys/stats-summary?days=7' },
          { id: 'remote', label: '远程推送路由 (/powertoys/remote-notify)', path: 'powertoys/remote-notify' },
          { id: 'badge', label: '任务栏圆点 (/powertoys/badge)', path: 'powertoys/badge' },
          // `/watchdog/state` is the registered route; `/watchdog/status` never
          // existed, so this probe reported FAIL on a healthy host and made the
          // health check cry wolf about the one module that was fine.
          { id: 'watchdog', label: '思考看门狗 (/powertoys/watchdog/state)', path: 'powertoys/watchdog/state' },
          { id: 'update', label: '插件自更新 (/powertoys/update)', path: 'powertoys/update' },
          { id: 'keepAwake', label: '长任务防休眠 (/powertoys/keep-awake)', path: 'powertoys/keep-awake' },
          { id: 'env', label: '环境诊断 (/powertoys/diagnostics)', path: 'powertoys/diagnostics' },
        ]
        const routeResults = await Promise.all(probes.map(async p => {
          const t0 = Date.now()
          try {
            const res = await fetch(hostRouteUrl(p.path))
            return { ...p, ok: res.ok, status: res.status, ms: Date.now() - t0 }
          } catch (err) {
            return { ...p, ok: false, status: 0, ms: Date.now() - t0, error: err?.message || 'network' }
          }
        }))
        const highlightReady = typeof window !== 'undefined' && Boolean(window.CSS?.highlights)
        const notifyPerm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
        setDiagReport({
          checkedAt: new Date().toLocaleTimeString(),
          routes: routeResults,
          highlightReady,
          notifyPerm,
          enabledCount: MODULES.filter(m => features[m.id] !== false).length,
          totalCount: MODULES.length,
        })
        setDiagBusy(false)
      }

      /**
       * Probe the host machine's external capabilities and copy the report.
       *
       * Complements `onRunDiagnostics`: that one proves the plugin's own routes
       * answer; this one proves the *system* can do what the routes will ask of it
       * (Windows Script Host, .NET compiler, PowerShell, shutdown). Those failures
       * are invisible from the browser and unreproducible on the author's machine,
       * so one paste replaces a round of guesswork.
       */
      const onCopyEnvDiagnostics = async () => {
        if (envDiagBusy) return
        setEnvDiagBusy(true)
        setEnvDiagMsg({ tone: '', text: '正在探测本机环境…' })
        try {
          const res = await fetch(hostRouteUrl('powertoys/diagnostics?refresh=1'))
          const data = await res.json().catch(() => null)
          if (!res.ok || !data?.ok) {
            setEnvDiagMsg({
              tone: 'warn',
              text: data?.message || (res.status === 404
                ? '重启 DSH 后即可使用环境诊断'
                : `环境诊断失败（HTTP ${res.status}）`),
            })
            return
          }
          const text = JSON.stringify(data, null, 2)
          let copied = false
          try {
            if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(text)
              copied = true
            }
          } catch {
            copied = false
          }
          if (!copied) {
            setEnvDiagMsg({ tone: 'warn', text: `剪贴板不可用，请手动复制：\n${text}` })
            return
          }
          const wsh = data.wscript?.probe ?? {}
          setEnvDiagMsg({
            tone: wsh.ok === true ? 'ok' : 'warn',
            text: wsh.ok === true
              ? '已复制环境诊断到剪贴板（脚本宿主可用）'
              : `已复制环境诊断到剪贴板。脚本宿主不可用：${wsh.detail || '原因未知'}`,
          })
        } catch (error) {
          setEnvDiagMsg({ tone: 'warn', text: `环境诊断失败：${String(error?.message ?? error)}` })
        } finally {
          setEnvDiagBusy(false)
        }
      }

      const MODULE_CATEGORIES = [
        { id: 'all', label: '全部', ids: null },
        { id: 'nav', label: '导航与编辑', ids: new Set(['find', 'snippets', 'explorer', 'commandPalette']) },
        { id: 'guard', label: '守护与提醒', ids: new Set(['reminders', 'remoteNotify', 'watchdog', 'alert', 'turnEnd']) },
        { id: 'insight', label: '洞察与导出', ids: new Set(['duration', 'exportMd']) },
        { id: 'sys', label: '系统控制', ids: new Set(['reload']) },
      ]
      const activeCat = MODULE_CATEGORIES.find(c => c.id === moduleCategory) ?? MODULE_CATEGORIES[0]

      /**
       * Modules that own a level-4 detail panel — every module.
       *
       * Kept as an explicit set rather than deleted so the render loop reads the
       * same either way, and so a future module can be excluded deliberately rather
       * than by forgetting to add it here.
       */
      const MODULE_DETAIL_IDS = new Set(MODULES.map(mod => mod.id))

      /**
       * Level-4 panel for one module: its existing settings surface, unchanged.
       *
       * Every module gets one — the four modules without dedicated settings render
       * an explicit "this module has no options" panel rather than silently
       * omitting the level, so the navigation depth is uniform and a user who
       * expands `duration` learns why there is nothing to configure instead of
       * wondering whether the expander is broken.
       *
       * @param mod - the module registry entry.
       * @returns the level-4 panel element.
       */
      const renderModuleDetail = mod => {
        switch (mod.id) {
          case 'find': return renderFindSubSettings()
          case 'exportMd': return renderExportMdSubSettings()
          case 'alert': return renderAlertSubSettings()
          case 'turnEnd': return renderTurnEndSubSettings()
          case 'watchdog': return renderWatchdogSubSettings()
          case 'snippets': return renderSnippetsSubSettings()
          case 'commandPalette': return renderCommandPaletteSubSettings()
          case 'reminders': return renderRemindersSubSettings()
          case 'remoteNotify': return renderRemoteNotifySubSettings()
          default:
            return React.createElement('div', { className: 'dsh-powertoys-module-body' },
              React.createElement('small', {
                style: { color: 'var(--dsw-alias-label-secondary, rgba(233,233,236,.58))' },
              }, '该项没有可调参数：开关即全部设置。'),
            )
        }
      }

      const trimmedFilter = moduleFilter.trim()
      const hasSearchQuery = trimmedFilter.length > 0
      const moduleMatches = new Map(
        MODULES.map(mod => [mod.id, matchSettingsModule(mod, trimmedFilter)]),
      )
      const visibleCats = MODULE_CATEGORIES.filter(cat => {
        // The "all" bucket is a filter, not a group: when active it renders the
        // real categories below so the page keeps its level-2 structure.
        if (cat.id === 'all') return false
        if (!hasSearchQuery) return activeCat.id === 'all' || activeCat.id === cat.id
        return MODULES.some(mod => cat.ids.has(mod.id) && moduleMatches.get(mod.id)?.matched)
      })

      return React.createElement('div', { className: 'dsh-powertoys-settings' },
        React.createElement('div', { className: 'dsh-powertoys-settings-head' },
          React.createElement('div', { className: 'dsh-powertoys-settings-title' }, 'DSH PowerToys'),
          React.createElement('span', { className: 'dsh-powertoys-settings-badge' },
            `已启用 ${enabledCount} / ${MODULES.length} 项`),
        ),
        React.createElement('div', { className: 'dsh-powertoys-settings-lead' },
          '按需开启或关闭每个小工具模块，所有切换即时生效，无需刷新页面。'),

        React.createElement(LayoutModeStage),

        React.createElement('div', {
          style: { display: 'flex', flexDirection: 'column', gap: '8px', margin: '10px 0 8px' },
        },
          React.createElement('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
            React.createElement('input', {
              type: 'search',
              className: 'dsh-powertoys-snippet-search',
              'data-settings-module-search': 'true',
              'aria-label': '搜索 PowerToys 功能模块',
              placeholder: '按模块名或功能关键词搜索（如：防睡眠 / 红点 / 手机推送 / 导出 / 看门狗）…',
              value: moduleFilter,
              onChange: event => setModuleFilter(event.target.value),
            }),
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-updater-btn',
              'data-settings-compact-toggle': 'true',
              onClick: () => setCompactModules(v => !v),
            }, compactModules ? '展开详情' : '折叠详情'),
          ),
          React.createElement('div', {
            style: { display: 'flex', flexWrap: 'wrap', gap: '6px' },
            'data-settings-category-bar': 'true',
          },
            ...MODULE_CATEGORIES.map(cat => React.createElement('button', {
              key: cat.id,
              type: 'button',
              className: 'dsh-powertoys-outline-filter',
              'data-settings-category': cat.id,
              'data-active': moduleCategory === cat.id ? 'true' : 'false',
              onClick: () => setModuleCategory(cat.id),
            }, cat.label)),
          ),
        ),

        React.createElement('div', { className: 'dsh-powertoys-modules' },
          ...(visibleCats.length === 0 && hasSearchQuery
            ? [React.createElement('div', {
                key: 'search-empty',
                className: 'dsh-powertoys-search-empty',
                'data-settings-search-empty': 'true',
              },
                React.createElement('span', null, `未找到与「${trimmedFilter}」匹配的功能模块`),
                React.createElement('button', {
                  type: 'button',
                  className: 'dsh-powertoys-updater-btn',
                  onClick: () => setModuleFilter(''),
                }, '清空搜索'),
              )]
            : visibleCats.map(cat => {
                const catModules = MODULES.filter(mod => cat.ids.has(mod.id) && moduleMatches.get(mod.id)?.matched)
                const catEnabled = catModules.filter(mod => features[mod.id] !== false).length
                // Auto-expand groups while searching so matched modules are never hidden.
                const catCollapsed = !hasSearchQuery && collapsedCats[cat.id] === true
                return React.createElement('section', {
                  key: `cat-${cat.id}`,
                  className: 'dsh-powertoys-cat-group',
                  'data-settings-cat-group': cat.id,
                  'data-collapsed': catCollapsed ? 'true' : 'false',
                },
                  React.createElement('button', {
                    type: 'button',
                    className: 'dsh-powertoys-cat-head',
                    'data-settings-cat-toggle': cat.id,
                    'aria-expanded': catCollapsed ? 'false' : 'true',
                    onClick: () => setCollapsedCats(prev => ({ ...prev, [cat.id]: !(prev[cat.id] === true) })),
                  },
                    React.createElement('span', { className: 'dsh-powertoys-cat-caret' }, catCollapsed ? '▸' : '▾'),
                    React.createElement('b', null, cat.label),
                    React.createElement('small', null, `${catEnabled}/${catModules.length} 项已启用`),
                  ),
                  catCollapsed ? null : React.createElement('div', { className: 'dsh-powertoys-cat-body' },
                    ...catModules.map(mod => {
                      const enabled = features[mod.id] !== false
                      const detailOpen = compactModules !== true && collapsedModules[mod.id] !== true
                      const hasDetail = MODULE_DETAIL_IDS.has(mod.id)
                      const matchInfo = moduleMatches.get(mod.id)
                      const showMatchTag = hasSearchQuery && matchInfo?.via === 'keyword' && matchInfo.matchedKeyword
                      return React.createElement('section', {
                        key: mod.id,
                        className: 'dsh-powertoys-module',
                        'data-module': mod.id,
                        'data-enabled': enabled ? 'true' : 'false',
                        'data-detail-open': detailOpen ? 'true' : 'false',
                      },
                        React.createElement('div', { className: 'dsh-powertoys-module-head' },
                          React.createElement('div', { className: 'dsh-powertoys-module-meta' },
                            React.createElement('div', { className: 'dsh-powertoys-module-title-row' },
                              React.createElement('b', null, mod.title),
                              showMatchTag
                                ? React.createElement('span', {
                                    className: 'dsh-powertoys-match-tag',
                                    'data-settings-match-tag': 'true',
                                  }, `含：${matchInfo.matchedKeyword}`)
                                : null,
                            ),
                            React.createElement('small', null, mod.description),
                          ),
                          React.createElement('label', { className: 'dsh-powertoys-switch' },
                            React.createElement('input', {
                              id: `dsh-powertoys-toggle-${mod.id}`,
                              type: 'checkbox',
                              'data-module': mod.id,
                              'aria-label': `启用${mod.title}`,
                              checked: enabled,
                              onChange: event => featureStore.setEnabled(mod.id, event.target.checked),
                            }),
                            React.createElement('span', {
                              className: 'dsh-powertoys-switch-track',
                              'aria-hidden': 'true',
                            }),
                            React.createElement('span', { className: 'dsh-powertoys-switch-state' },
                              enabled ? '已开启' : '已关闭'),
                          ),
                          hasDetail
                            ? React.createElement('button', {
                                type: 'button',
                                className: 'dsh-powertoys-module-expand',
                                'data-settings-module-toggle': mod.id,
                                'aria-expanded': detailOpen ? 'true' : 'false',
                                title: detailOpen ? '收起该项设置' : '展开该项设置',
                                onClick: () => setCollapsedModules(prev => ({ ...prev, [mod.id]: !(prev[mod.id] === true) })),
                              }, detailOpen ? '▾' : '▸')
                            : null,
                        ),
                        detailOpen ? renderModuleDetail(mod) : null,
                      )
                    }),
                  ),
                )
              })),
        ),

        React.createElement('section', {
          className: 'dsh-powertoys-config-card',
          'data-powertoys-diagnostics': 'true',
        },
          React.createElement('div', { className: 'dsh-powertoys-updater-head' },
            React.createElement('div', { className: 'dsh-powertoys-updater-meta' },
              React.createElement('b', null, '一键健康自检'),
              React.createElement('small', null, '检测全部 Host 路由连通性、系统通知权限与 CSS 高亮运行时能力'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-updater-actions' },
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-updater-btn',
                'data-diag-action': 'run',
                disabled: diagBusy,
                onClick: () => { void onRunDiagnostics() },
              }, diagBusy ? '自检中…' : '开始自检'),
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-updater-btn',
                'data-diagnostics-action': 'env',
                disabled: envDiagBusy,
                title: '实测本机脚本宿主、.NET 编译器、PowerShell 与关机命令是否可用，结果复制到剪贴板',
                onClick: () => { void onCopyEnvDiagnostics() },
              }, envDiagBusy ? '探测中…' : '环境诊断'),
              diagReport
                ? React.createElement('button', {
                    type: 'button',
                    className: 'dsh-powertoys-updater-btn',
                    onClick: async () => {
                      const lines = [
                        `DSH PowerToys 诊断报告 (${diagReport.checkedAt})`,
                        `启用模块: ${diagReport.enabledCount}/${diagReport.totalCount} | 高亮 API: ${diagReport.highlightReady ? 'OK' : 'N/A'} | 通知权限: ${diagReport.notifyPerm}`,
                        ...diagReport.routes.map(r => `- ${r.ok ? 'OK' : 'FAIL'} ${r.label} (HTTP ${r.status}, ${r.ms}ms)`),
                      ].join('\n')
                      try {
                        await navigator.clipboard.writeText(lines)
                        setDiagCopyMsg('已复制诊断报告到剪贴板')
                      } catch {
                        setDiagCopyMsg('当前环境不支持自动复制')
                      }
                    },
                  }, '复制报告')
                : null,
            ),
          ),
          diagReport
            ? React.createElement('div', {
                className: 'dsh-powertoys-updater-status',
                'data-tone': diagReport.routes.every(r => r.ok) ? 'ok' : 'warn',
              },
                `${diagReport.routes.filter(r => r.ok).length}/${diagReport.routes.length} 条 Host 路由连通 · 高亮 API ${diagReport.highlightReady ? '正常' : '不可用'} · 通知权限 ${diagReport.notifyPerm}${diagCopyMsg ? ` · ${diagCopyMsg}` : ''}`,
              )
            : null,
          envDiagMsg.text
            ? React.createElement('div', {
                className: 'dsh-powertoys-updater-status',
                'data-tone': envDiagMsg.tone || '',
                style: { whiteSpace: 'pre-wrap' },
              }, envDiagMsg.text)
            : null,
        ),

        React.createElement('section', {
          className: 'dsh-powertoys-config-card',
          'data-powertoys-config-backup': 'true',
        },
          React.createElement('div', { className: 'dsh-powertoys-updater-head' },
            React.createElement('div', { className: 'dsh-powertoys-updater-meta' },
              React.createElement('b', null, '配置预设与导入导出'),
              React.createElement('small', null, '一键切换场景预设，或备份/恢复全部开关、看门狗、提醒与提示词配置（Schema v2 · 默认脱敏推送凭据）'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-updater-actions' },
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-updater-btn',
                'data-config-action': 'export',
                onClick: onExportConfigFile,
              }, '导出 JSON'),
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-updater-btn',
                'data-config-action': 'import',
                onClick: () => configFileRef.current?.click(),
              }, '导入 JSON'),
              React.createElement('input', {
                ref: configFileRef,
                type: 'file',
                accept: 'application/json,.json',
                style: { display: 'none' },
                onChange: event => { void onImportConfigFile(event) },
              }),
            ),
          ),
          React.createElement('div', { className: 'dsh-powertoys-preset-grid' },
            ...CONFIG_PRESETS.map(preset => React.createElement('button', {
              key: preset.id,
              type: 'button',
              className: 'dsh-powertoys-preset-btn',
              'data-preset': preset.id,
              onClick: () => {
                applyConfigPreset(preset.id)
                setConfigMsg({ tone: 'ok', text: `已应用预设「${preset.title}」` })
              },
            },
              React.createElement('b', null, preset.title),
              React.createElement('small', null, preset.description),
            )),
          ),
          configMsg.text
            ? React.createElement('div', {
                className: 'dsh-powertoys-updater-status',
                'data-tone': configMsg.tone || '',
              }, configMsg.text)
            : null,
        ),

        React.createElement('div', { className: 'dsh-powertoys-settings-footer' },
          React.createElement('small', null, '将所有模块开关与提醒参数恢复为默认配置'),
          React.createElement('button', {
            type: 'button',
            onClick: resetAllConfig,
          }, '恢复默认'),
        ),

        // Anchor: plugin self-updater ALWAYS sits below all feature modules and
        // directly above the two author link badges. Future features go above this card.
        React.createElement('section', {
          className: 'dsh-powertoys-updater',
          'data-powertoys-updater': 'true',
        },
          React.createElement('div', { className: 'dsh-powertoys-updater-head' },
            React.createElement('div', { className: 'dsh-powertoys-updater-meta' },
              React.createElement('div', { className: 'dsh-powertoys-updater-title-row' },
                React.createElement('b', null, '插件更新'),
                updateInfo?.currentVersion
                  ? React.createElement('span', { className: 'dsh-powertoys-updater-ver' }, `v${updateInfo.currentVersion}`)
                  : null,
                updateInfo?.isDevLink
                  ? React.createElement('span', { className: 'dsh-powertoys-updater-tag' }, '本地开发链接')
                  : null,
              ),
              React.createElement('small', null, '单独检查并下载更新 dsh-powertoys，不影响其他已装插件'),
            ),
            React.createElement('div', { className: 'dsh-powertoys-updater-actions' },
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-updater-btn',
                'data-updater-action': 'check',
                disabled: updateBusy !== '',
                onClick: () => { void onCheckPluginUpdate() },
              }, updateBusy === 'check' ? '检查中…' : '检查更新'),
              React.createElement('button', {
                type: 'button',
                className: 'dsh-powertoys-updater-btn is-primary',
                'data-updater-action': 'install',
                disabled: updateBusy !== '' || updateInfo?.isDevLink === true,
                title: updateInfo?.isDevLink
                  ? '当前为本地开发链接目录，已禁止原地覆盖更新'
                  : '单独下载并安装最新版本的 dsh-powertoys',
                onClick: () => { void onInstallPluginUpdate() },
              }, updateBusy === 'install'
                ? '更新中…'
                : (updateInfo?.updateAvailable && updateInfo?.latestVersion
                    ? `更新到 v${updateInfo.latestVersion}`
                    : '下载更新')),
            ),
          ),
          updateMsg.text
            ? React.createElement('div', {
                className: 'dsh-powertoys-updater-status',
                'data-tone': updateMsg.tone || '',
              }, updateMsg.text)
            : null,
        ),

        React.createElement('div', {
          className: 'dsh-powertoys-about',
          'data-powertoys-about': 'true',
        },
          React.createElement('div', { className: 'dsh-powertoys-about-row' },
            React.createElement('a', {
              className: 'dsh-powertoys-gh-badge',
              'data-brand': 'github',
              href: 'https://github.com/SparkforDream',
              target: '_blank',
              rel: 'noopener noreferrer',
              title: '访问作者 GitHub 主页',
            },
              React.createElement('span', { className: 'dsh-powertoys-gh-badge-k' },
                React.createElement(GitHubIcon),
                'GitHub',
              ),
              React.createElement('span', { className: 'dsh-powertoys-gh-badge-v' }, 'SparkforDream'),
            ),
            React.createElement('span', { className: 'dsh-powertoys-about-note' }, '作者 GitHub 主页 · 开源项目与反馈'),
          ),
          React.createElement('div', { className: 'dsh-powertoys-about-row' },
            React.createElement('a', {
              className: 'dsh-powertoys-gh-badge',
              'data-brand': 'bilibili',
              href: 'https://space.bilibili.com/178820690',
              target: '_blank',
              rel: 'noopener noreferrer',
              title: '访问作者 B 站个人主页',
            },
              React.createElement('span', { className: 'dsh-powertoys-gh-badge-k' },
                React.createElement(BilibiliIcon),
                'Bilibili',
              ),
              React.createElement('span', { className: 'dsh-powertoys-gh-badge-v' }, 'B站主页 · 视频演示'),
            ),
            React.createElement('span', { className: 'dsh-powertoys-about-note' }, '版本实机演示 · 欢迎留言投稿新功能'),
          ),
        ),
      )
    }

    // ==== src/client/index.js ====
    // SPDX-License-Identifier: AGPL-3.0-only
    /**
     * Client plugin assembly: registers slots, overlays, settings, and shortcuts.
     */
    /**
     * Timer of the currently visible notice, so a new message can retire the old
     * one instead of stacking a second fixed-position div on top of it.
     */
    let noticeTimer = null

    /**
     * Show a short visible notice so a failed action is never silent.
     * Pure DOM, no dependency on any host service (which may be the thing that
     * failed). Falls back to the console when there is no document.
     *
     * Only one notice is ever on screen: the previous element (if any) is removed
     * before the new one is inserted, together with its dismissal timer. Without
     * that, two failures in quick succession leave two identical fixed divs at
     * `bottom:32px`, overlapping into an unreadable smear.
     *
     * @param message - text to show.
     */
    function showPowertoysNotice(message) {
      try {
        if (typeof document === 'undefined' || !document.body) return
        // Retire the previous notice and its timer first, so a rapid second
        // failure replaces the message rather than doubling the banner.
        try {
          if (noticeTimer !== null) {
            clearTimeout(noticeTimer)
            noticeTimer = null
          }
          const previous = typeof document.querySelectorAll === 'function'
            ? document.querySelectorAll('[data-powertoys-notice]')
            : null
          if (previous) {
            for (const stale of Array.from(previous)) {
              try { stale.remove() } catch { /* already gone */ }
            }
          }
        } catch { /* a hostile DOM must not block the new notice */ }
        const el = document.createElement('div')
        el.setAttribute('data-powertoys-notice', 'true')
        el.setAttribute('role', 'alert')
        el.textContent = `PowerToys：${String(message).slice(0, 300)}`
        el.style.cssText = 'position:fixed;left:50%;bottom:32px;transform:translateX(-50%);z-index:2147483000;max-width:min(560px,86vw);padding:10px 16px;border-radius:10px;background:#3b1d1d;color:#ffd9d9;border:1px solid #a94442;font:13px/1.5 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35)'
        document.body.appendChild(el)
        noticeTimer = setTimeout(() => {
          noticeTimer = null
          try { el.remove() } catch { /* gone */ }
        }, 6000)
      } catch { /* never let the notice itself throw */ }
    }
    /**
     * @param ctx - client root context.
     */
    function apply(ctx) {
      ensureStyle()
      // Optional child injection captures the live Cordis `sessions` service when
      // available (matching `dsh-conversation-navigator`) without blocking plugin
      // activation when running in minimal or mocked environments.
      let injectedSessions = null
      if (typeof ctx.inject === 'function') {
        try {
          ctx.inject(['sessions'], scope => {
            injectedSessions = scope.sessions ?? scope.get?.('sessions') ?? null
            if (typeof scope.effect === 'function') {
              scope.effect(() => () => { injectedSessions = null })
            }
          })
        } catch { /* ignore */ }
      }
      const getSessionsService = () => injectedSessions ?? ctx.get?.('sessions') ?? null
      /**
       * Read a Cordis service without ever touching the context proxy's direct
       * property access.
       *
       * `ctx.<service>` is a proxy trap that THROWS `cannot get property "x"
       * without inject` when the fiber did not declare it in `inject`. Inside a
       * React event handler that throw is swallowed by React and the button simply
       * does nothing — the exact "跳转会话没有反应" symptom. `ctx.get()` reads the
       * same store without that requirement and returns undefined instead.
       *
       * @param name - service name.
       * @returns the service, or null when absent.
       */
      const getService = name => {
        try {
          const viaGet = ctx.get?.(name)
          if (viaGet !== undefined && viaGet !== null) return viaGet
        } catch {
          // `ctx.get` itself is absent or refused; fall through to the guarded read.
        }
        // Last resort for hosts/stubs that expose the service as a plain property.
        // The direct read is wrapped because on a real Cordis context it throws
        // when the fiber did not declare `inject`.
        try {
          return ctx[name] ?? null
        } catch {
          return null
        }
      }
      /**
       * Inject a slot, isolating its failure.
       *
       * `engines.dsh` already blocks hosts older than 0.2.2 before this code runs,
       * so this is not old-host tolerance. Slot names are UI contracts with no
       * version bound: a *newer* host may rename or drop one, and an unrelated
       * plugin bug can throw here too. Without isolation that aborts `apply` and
       * the entire plugin UI disappears — including the settings page, which is
       * exactly where the user would go to find out why. Losing one slot's buttons
       * is acceptable; losing all of them is not.
       *
       * @param name - slot name.
       * @param factory - generator/function yielding registrations.
       */
      const injectSlot = (name, factory) => {
        try {
          ctx.slots.inject(name, factory)
        } catch (error) {
          console.warn(`[powertoys] 插槽 ${name} 注入失败，该处按钮将不显示，其余功能继续：${String(error?.message ?? error)}`)
        }
      }
      const registerIsolatedSlot = (spec, component, opts) => ctx.slots.register(
        spec,
        withSlotErrorBoundary(spec.id, component, opts),
      )
      injectSlot('conversation.session.header.utilities', function* () {
        // A fresh id per entry adds a cell beside the shipped utilities rather
        // than replacing one. Ascending order puts explorer left of the badge.
        yield registerIsolatedSlot(
          { name: 'conversation.session.header.utilities', id: HEADER_BRIDGE_ID, order: 45 },
          SessionHeaderBridge,
        )
        yield registerIsolatedSlot(
          { name: 'conversation.session.header.utilities', id: EXPLORER_ID, order: 50 },
          ExplorerButton,
        )
        yield registerIsolatedSlot(
          { name: 'conversation.session.header.utilities', id: BADGE_ID, order: 60 },
          PowerToysBadge,
        )
        yield registerIsolatedSlot(
          { name: 'conversation.session.header.utilities', id: FIND_ID, order: 70 },
          FindButton,
        )
        yield registerIsolatedSlot(
          { name: 'conversation.session.header.utilities', id: EXPORT_MD_ID, order: 75 },
          ExportMdButton,
        )
        // Last in the row, so it reads as "and one more thing" rather than
        // competing with the feature buttons.
        yield registerIsolatedSlot(
          { name: 'conversation.session.header.utilities', id: RELOAD_ID, order: 80 },
          ReloadButton,
        )
      })
      // Two overlay entries in ONE activation: `slots.inject` is a one-shot
      // activation per slot, so two separate calls would race for the same slot
      // instead of adding a second cell to it.
      injectSlot('shell.overlay', function* () {
        /**
         * Jump to a workspace session through whatever `uiWorkspace` exposes.
         *
         * Every failure path is made visible (notice + console warning); there is
         * deliberately no return value. It used to return `{ ok, reason }`, but no
         * caller — the watchdog button, the native-notification click, and the
         * completion/approval reminders — ever read it, and the reminder paths
         * `await` this function, so a resolved object only ever looked like a
         * result nobody consumed.
         *
         * @param sessionId - target session id.
         */
        const openWorkspaceSession = sessionId => {
          if (!sessionId) return
          const ws = getService('uiWorkspace')
          const opener = typeof ws?.openSession === 'function'
            ? 'openSession'
            : (typeof ws?.open === 'function' ? 'open' : null)
          if (!opener) {
            const reason = ws ? 'uiWorkspace 服务存在，但没有 openSession 方法（可能被其他插件替换或宿主版本变更）' : '未找到 uiWorkspace 服务（宿主未提供或尚未就绪）'
            console.warn(`[powertoys] 跳转会话失败：${reason}`)
            showPowertoysNotice(`无法跳转到该会话：${reason}`)
            return
          }
          try {
            ws[opener](sessionId)
          } catch (error) {
            const reason = String(error?.message ?? error)
            console.warn(`[powertoys] 跳转会话抛出异常：${reason}`)
            showPowertoysNotice(`跳转会话失败：${reason}`)
          }
        }
        const resolveSessionTitle = sessionId => {
          if (!sessionId) return ''
          const sessionsSvc = getSessionsService()
          const row = sessionsSvc?.list?.getSnapshot?.()?.byId?.[sessionId]
          const title = typeof row?.title === 'string' ? row.title.trim() : ''
          return title
        }
        const resolveSessionMeta = sessionId => {
          if (!sessionId) return null
          const sessionsSvc = getSessionsService()
          const byId = sessionsSvc?.list?.getSnapshot?.()?.byId ?? null
          const row = byId?.[sessionId] ?? null
          const wsSvc = getService('workspaces')
          const archivedList = wsSvc?.list?.getSnapshot?.()?.archivedSessionIds
          const archived = Array.isArray(archivedList) && archivedList.includes(sessionId)
          return {
            exists: byId === null ? true : row !== null,
            title: typeof row?.title === 'string' ? row.title.trim() : '',
            archived,
          }
        }
        const unarchiveAndOpenSession = async (sessionId, isArchived) => {
          if (!sessionId) return
          if (isArchived) {
            const wsSvc = getService('workspaces')
            if (typeof wsSvc?.unarchiveSession === 'function') {
              try {
                await wsSvc.unarchiveSession(sessionId)
              } catch { /* ignore */ }
            }
          }
          openWorkspaceSession(sessionId)
        }

        const loadSessionHistory = async (sessionId, opts = {}) => {
          if (!sessionId) return { ok: false, hasMore: false, reason: 'no-session-id' }
          const mode = typeof opts === 'number' ? 'through' : (opts?.mode || 'older')
          const targetSeq = typeof opts === 'number' ? opts : opts?.seq
          const sessionsSvc = getSessionsService()
          if (typeof sessionsSvc?.binding !== 'function') {
            return { ok: false, hasMore: false, reason: 'no-sessions' }
          }
          let liveSession = null
          for (let i = 0; i < 32; i += 1) {
            const binding = sessionsSvc.binding(sessionId)
            if (binding?.session) {
              liveSession = binding.session
              break
            }
            await new Promise(r => setTimeout(r, 90))
          }
          if (!liveSession) return { ok: false, hasMore: false, reason: 'binding-timeout' }

          // Wait briefly if initial session snapshot is still loading
          for (let w = 0; w < 22; w += 1) {
            const snap = liveSession.getSnapshot?.()
            if (!snap || snap.loading !== true) break
            await new Promise(r => setTimeout(r, 100))
          }

          if (mode === 'through' && Number.isFinite(targetSeq) && typeof liveSession.loadThrough === 'function') {
            try {
              await liveSession.loadThrough(targetSeq)
              const snap = liveSession.getSnapshot?.()
              return { ok: true, method: 'loadThrough', hasMore: snap ? snap.hasMore !== false : true }
            } catch {
              // Fall through to loadOlder below
            }
          }
          if (typeof liveSession.loadOlder === 'function') {
            const beforeSnap = liveSession.getSnapshot?.()
            if (beforeSnap && beforeSnap.hasMore === false) {
              return { ok: true, method: 'loadOlder', hasMore: false }
            }
            await liveSession.loadOlder()
            const afterSnap = liveSession.getSnapshot?.()
            return { ok: true, method: 'loadOlder', hasMore: afterSnap ? afterSnap.hasMore !== false : true }
          }
          return { ok: false, hasMore: false, reason: 'no-loader' }
        }

        const FindBarBound = () => FindBar({
          openSession: unarchiveAndOpenSession,
          getSessionMeta: resolveSessionMeta,
          loadSessionHistory,
        })
        yield registerIsolatedSlot(
          { name: 'shell.overlay', id: FIND_BAR_ID },
          FindBarBound,
        )
        // Renders nothing; its job is to keep the alert timer alive frame-wide
        // rather than inside one session view.
        yield registerIsolatedSlot(
          { name: 'shell.overlay', id: ALERT_ID },
          AlertRuntime,
        )
        // Same reason, different trigger: this one watches every Session's
        // running flag so a turn ending anywhere rings the reminder.
        yield registerIsolatedSlot(
          { name: 'shell.overlay', id: TURNEND_ID },
          TurnEndRuntime,
        )

        // Read-only Watchdog alert stack for reasoning loops and tool stalls.
        const WatchdogBound = () => WatchdogOverlay({
          openSession: openWorkspaceSession,
        })
        yield registerIsolatedSlot(
          { name: 'shell.overlay', id: WATCHDOG_ID },
          WatchdogBound,
        )
        // Unified Command Hub palette (always reachable via shortcut or Hub button).
        yield registerIsolatedSlot(
          { name: 'shell.overlay', id: HUB_OVERLAY_ID },
          CommandHubModal,
        )
        // Full-screen FLIP paper-box Pack / Burst flight overlay across real UI slots.
        yield registerIsolatedSlot(
          { name: 'shell.overlay', id: FLIGHT_OVERLAY_ID },
          LayoutFlightOverlay,
        )
        // Background completion native toast + customizable taskbar / favicon badge runtime.
        const RemindersBound = slotProps => RemindersRuntime({
          ...slotProps,
          openSession: openWorkspaceSession,
          getSessionTitle: resolveSessionTitle,
        })
        yield registerIsolatedSlot(
          { name: 'shell.overlay', id: REMINDERS_ID },
          RemindersBound,
        )
        // Multi-channel mobile remote push subscriber wired onto `notifyBus`.
        yield registerIsolatedSlot(
          { name: 'shell.overlay', id: REMOTE_NOTIFY_ID },
          RemoteNotifyRuntime,
        )
      })

      // One activation yielding all composer-bar cells (order keeps TurnEnd, Snippets,
      // and the Hub Box button neatly aligned; in Hub Mode only HubComposerButton renders).
      injectSlot('conversation.input.right', function* () {
        yield registerIsolatedSlot(
          { name: 'conversation.input.right', id: COMPOSER_TURNEND_ID, order: 50 },
          TurnEndComposerControls,
        )
        yield registerIsolatedSlot(
          { name: 'conversation.input.right', id: COMPOSER_SNIPPETS_ID, order: 55 },
          SnippetsComposerButton,
        )
        yield registerIsolatedSlot(
          { name: 'conversation.input.right', id: COMPOSER_HUB_ID, order: 60 },
          HubComposerButton,
        )
      })

      injectSlot('settings.section', () => registerIsolatedSlot(
        { name: 'settings.section', id: 'powertoys', order: 88, label: () => 'DSH PowerToys' },
        PowerToysSettings,
        { showFallback: true },
      ))

      // A rebindable command instead of a raw DOM listener, so the combination
      // shows up in Settings → Shortcuts and is the user's to change.
      //
      // The binding MUST avoid everything already claimed, and it must avoid it
      // on EVERY runtime/platform profile, not just this one: `register()`
      // walks all six combinations and THROWS on an overlapping default. Taken
      // already: `deja.search-session` (desktop primary+KeyF),
      // `session.fork` (web primary+shift+KeyF), `session.new` (web primary+alt+
      // KeyN). Three modifiers is the one shape that is both web-admissible
      // (>=3 modifiers on macOS/Windows) and unclaimed.
      //
      // `web:linux` is omitted on purpose: the Web allowlist there admits only
      // three exact combinations, so any other default would throw.
      //
      // Even so, the call is guarded: a throw here used to take down
      // `dsh-client-ui-workspace` and blank the whole UI, because registration
      // runs inside that plugin's fiber. A refused shortcut must cost the
      // shortcut, nothing more.
      ctx.inject(['shortcuts'], scope => {
        try {
          scope.effect(() => scope.shortcuts.register({
            id: 'powertoys.find',
            label: () => '在会话中查找',
            aliases: ['find in conversation', 'search conversation'],
            defaults: {
              'desktop:windows': { code: 'KeyF', modifiers: ['primary', 'alt', 'shift'] },
              'desktop:macos': { code: 'KeyF', modifiers: ['primary', 'alt', 'shift'] },
              'desktop:linux': { code: 'KeyF', modifiers: ['primary', 'alt', 'shift'] },
              'web:windows': { code: 'KeyF', modifiers: ['primary', 'alt', 'shift'] },
              'web:macos': { code: 'KeyF', modifiers: ['primary', 'alt', 'shift'] },
            },
            regions: ['page', 'editable'],
            modals: [],
            resolve: () => (isFeatureEnabled('find')
              ? { status: 'handled', run() { openFindBar() } }
              : { status: 'unhandled' }),
          }), 'powertoys: find shortcut')
        } catch (error) {
          console.warn('[powertoys] find shortcut refused; the header button and Ctrl+Shift+F still work:', error)
        }

        try {
          scope.effect(() => scope.shortcuts.register({
            id: 'powertoys.hub',
            label: () => '打开 PowerToys 命令总控台',
            aliases: ['powertoys hub', 'command palette', 'powertoys palette'],
            defaults: {
              'desktop:windows': { code: 'KeyP', modifiers: ['primary', 'alt', 'shift'] },
              'desktop:macos': { code: 'KeyP', modifiers: ['primary', 'alt', 'shift'] },
              'desktop:linux': { code: 'KeyP', modifiers: ['primary', 'alt', 'shift'] },
              'web:windows': { code: 'KeyP', modifiers: ['primary', 'alt', 'shift'] },
              'web:macos': { code: 'KeyP', modifiers: ['primary', 'alt', 'shift'] },
            },
            regions: ['page', 'editable'],
            modals: [],
            resolve: () => ((isFeatureEnabled('commandPalette') || layoutPrefsStore.getSnapshot().value.hubMode === true)
              ? { status: 'handled', run() { openCommandHub({ source: 'shortcut' }) } }
              : { status: 'unhandled' }),
          }), 'powertoys: hub shortcut')
        } catch (error) {
          console.warn('[powertoys] hub shortcut refused; fallback keybinding still works:', error)
        }
      })

      // Belt and braces: document-level listeners for Find, Workspace Search Sync, and Command Hub.
      scope_onKeydown(ctx)
      scope_onWorkspaceSearchSync(ctx)
      scope_onHubKeydown(ctx)
    }

    // `useSessionStatus` arrives through the slot's standardProps, so the alert
    // needs no service of its own — `slots` is the whole dependency.
    return { apply, inject: ['slots'] }
  },
})
