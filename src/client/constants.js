/**
 * Shared constants, slot IDs, storage keys, and declarative module registry.
 */

export const BADGE_ID = 'powertoys:duration'
export const EXPLORER_ID = 'powertoys:explorer'
export const FIND_ID = 'powertoys:find'
export const FIND_BAR_ID = 'powertoys:find-bar'
export const RELOAD_ID = 'powertoys:reload'
export const ALERT_ID = 'powertoys:alert'
export const TURNEND_ID = 'powertoys:turnend'
export const STYLE_ID = 'dsh-powertoys-style'
export const PANEL_ID = 'dsh-powertoys-panel'
export const FIND_OPEN_EVENT = 'dsh-powertoys:find-open'
export const HIGHLIGHT_ALL = 'dsh-powertoys-find'
export const HIGHLIGHT_CURRENT = 'dsh-powertoys-find-current'

export const FEATURES_KEY = 'dsh-powertoys:features'
export const NOTIFY_KEY = 'dsh-powertoys:notify'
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
    description: '在当前会话中搜索、高亮并跳转匹配项，支持顶部按钮、快捷键与 Ctrl/Cmd+Shift+F。',
    defaultEnabled: true,
  },
  {
    id: 'reload',
    slotId: RELOAD_ID,
    title: '刷新页面按钮',
    description: '在会话顶部添加一键刷新按钮，用于重新拉取页面文档与最新插件清单。',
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
    title: '本轮结束提醒与自动关机',
    description: '本轮输出全部完成后响一次，并可设置隔几秒重复提醒；也可让机器在本轮结束后关机。每次触发后自动关闭，需手动再次开启。',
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
