// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Shared constants, slot IDs, storage keys, and declarative module registry.
 */

export const BADGE_ID = 'powertoys:duration'
export const EXPLORER_ID = 'powertoys:explorer'
export const FIND_ID = 'powertoys:find'
export const FIND_BAR_ID = 'powertoys:find-bar'
export const EXPORT_MD_ID = 'powertoys:export-md'
export const RELOAD_ID = 'powertoys:reload'
export const ALERT_ID = 'powertoys:alert'
export const TURNEND_ID = 'powertoys:turnend'
export const COMPOSER_TURNEND_ID = 'powertoys:composer-turnend'
export const COMPOSER_SNIPPETS_ID = 'powertoys:composer-snippets'
export const COMPOSER_HUB_ID = 'powertoys:composer-hub'
export const HEADER_BRIDGE_ID = 'powertoys:header-bridge'
export const WATCHDOG_ID = 'powertoys:watchdog'
export const HUB_OVERLAY_ID = 'powertoys:hub'
export const FLIGHT_OVERLAY_ID = 'powertoys:flight'
export const REMINDERS_ID = 'powertoys:reminders'
export const STYLE_ID = 'dsh-powertoys-style'
export const PANEL_ID = 'dsh-powertoys-panel'
export const FIND_OPEN_EVENT = 'dsh-powertoys:find-open'
export const HUB_OPEN_EVENT = 'dsh-powertoys:hub-open'
export const HIGHLIGHT_ALL = 'dsh-powertoys-find'
export const HIGHLIGHT_CURRENT = 'dsh-powertoys-find-current'

export const FEATURES_KEY = 'dsh-powertoys:features'
export const NOTIFY_KEY = 'dsh-powertoys:notify'
export const EXPORT_PREFS_KEY = 'dsh-powertoys:export'
export const FIND_PREFS_KEY = 'dsh-powertoys:find'
export const WATCHDOG_PREFS_KEY = 'dsh-powertoys:watchdog'
export const LAYOUT_PREFS_KEY = 'dsh-powertoys:layout'
export const SNIPPETS_KEY = 'dsh-powertoys:snippets'
export const BOOKMARKS_KEY = 'dsh-powertoys:bookmarks'
export const REMINDERS_PREFS_KEY = 'dsh-powertoys:reminders'
export const CONFIG_SCHEMA_VERSION = 1
export const AUDIO_DB = 'dsh-powertoys-audio'
export const AUDIO_STORE = 'clips'
export const CUSTOM_CLIP = 'custom'

// Legacy storage keys from the pre-rename `dsh-workbench` package, used
// solely for one-time zero-loss migration on first load.
export const LEGACY_FEATURES_KEY = 'dsh-workbench:features'
export const LEGACY_NOTIFY_KEY = 'dsh-workbench:notify'
export const LEGACY_AUDIO_DB = 'dsh-workbench-audio'

/**
 * Declarative registry of PowerToys modules.
 * Each entry drives the Settings sidebar list, default enablement, and
 * persistence sanitisation.
 */
export const MODULES = [
  {
    id: 'duration',
    slotId: BADGE_ID,
    title: '会话耗时徽章',
    description: '在会话顶部显示 AI 实际工作时长（扣除等待你审批和回答的时间），点击可展开工具明细。',
    defaultEnabled: true,
  },
  {
    id: 'explorer',
    slotId: EXPLORER_ID,
    title: '工作区目录按钮',
    description: '在会话顶部添加文件夹按钮，一键在系统文件管理器中打开当前工作区目录。',
    defaultEnabled: true,
  },
  {
    id: 'find',
    slotId: FIND_ID,
    title: '会话内查找',
    description: '在当前会话中搜索、高亮并跳转匹配项，支持大纲导航（跳提问 / 跳报错 / 书签）、原生工作区搜索跳转联动高亮与 Ctrl/Cmd+Shift+F。',
    defaultEnabled: true,
  },
  {
    id: 'exportMd',
    slotId: EXPORT_MD_ID,
    title: '一键导出会话（MD / HTML / JSON）',
    description: '在会话顶部添加下载图标，支持导出纯净 Markdown、独立可打印网页 HTML 或结构化 JSON，并可按对话轮次范围切片导出。',
    defaultEnabled: true,
  },
  {
    id: 'reload',
    slotId: RELOAD_ID,
    title: '刷新与控制菜单',
    description: '在会话顶部添加快捷控制菜单，支持刷新页面、重启 DSH（桌面端）与关闭 DSH。',
    defaultEnabled: true,
  },
  {
    id: 'alert',
    slotId: ALERT_ID,
    title: '需要确认时重复提醒',
    description: '审批弹窗或提问弹窗出现后，按设定间隔循环播放提示音直到处理完成，避免错过确认。',
    defaultEnabled: true,
  },
  {
    id: 'turnEnd',
    slotId: TURNEND_ID,
    title: '本轮结束提醒与电源动作',
    description: '支持在输入框快捷开关或设置页开启：本轮输出完成后响铃提醒，或延迟执行关机、睡眠、休眠。每次触发后自动复位。',
    defaultEnabled: true,
  },
  {
    id: 'watchdog',
    slotId: WATCHDOG_ID,
    title: '思考看门狗（雷霆大思考报警）',
    description: '只读旁路监听思考流、回复正文与工具调用：实时揪出复读死循环、正文刷屏、工具交替乒乓、跨工具连续报错与整轮累计空转，弹卡展示命中原句并支持本轮静音与响铃（绝不擅自强停）。',
    defaultEnabled: true,
  },
  {
    id: 'snippets',
    slotId: COMPOSER_SNIPPETS_ID,
    title: '快捷提示词库',
    description: '在对话框右侧或命令总控台一键插入常用指令模板，支持分组检索、自定义增删与光标定位，纯本地存储。',
    defaultEnabled: true,
  },
  {
    id: 'commandPalette',
    slotId: HUB_OVERLAY_ID,
    title: '命令总控面板',
    description: '快捷键（Ctrl/Cmd+Alt+Shift+P）随时模糊检索并执行全部 PowerToys 功能；开启顶部「总控收纳」时作为全界面唯一纸盒入口。',
    defaultEnabled: true,
  },
  {
    id: 'reminders',
    slotId: REMINDERS_ID,
    title: '后台提醒与任务栏圆点',
    description: '后台会话完成或等待确认时，支持在 Windows 任务栏图标 / 网页标签页叠加可自定义颜色与大小的提醒圆点，并可选弹原生系统通知。',
    defaultEnabled: true,
  },
]

export const DEFAULT_FEATURES = Object.fromEntries(
  MODULES.map(mod => [mod.id, mod.defaultEnabled !== false]),
)

export function sanitizeFeatures(raw) {
  const out = { ...DEFAULT_FEATURES }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  for (const mod of MODULES) {
    if (typeof raw[mod.id] === 'boolean') out[mod.id] = raw[mod.id]
  }
  return out
}

export function readStorageJson(key) {
  try {
    const raw = window.localStorage.getItem(key)
    return raw === null ? null : JSON.parse(raw)
  } catch (error) {
    return null
  }
}

export function writeStorageJson(key, value) {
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
export function hostRouteUrl(routePath) {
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
