// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → DSH PowerToys modular control panel.
 */
import { React, useEffect, useRef, useState } from './react.js'
import { MODULES, hostRouteUrl } from './constants.js'
import { BilibiliIcon, GitHubIcon } from './icons.js'
import { clipDel, clipGet, clipPut, playAlert } from './audio.js'
import {
  BADGE_COLOR_PRESETS,
  BADGE_SIZE_OPTIONS,
  BUILTIN_SOUNDS,
  CONFIG_PRESETS,
  EXPORT_FORMAT_OPTIONS,
  WATCHDOG_SENSITIVITY_OPTIONS,
  applyConfigPreset,
  exportAllConfig,
  exportPrefsStore,
  featureStore,
  findPrefsStore,
  importAllConfig,
  notifyStore,
  remindersPrefsStore,
  resetAllConfig,
  snippetsStore,
  useExportPrefs,
  useFeatures,
  useFindPrefs,
  useNotifyConfig,
  useRemindersPrefs,
  useSnippets,
  useWatchdogPrefs,
  watchdogPrefsStore,
} from './stores/config.js'
import { POWER_ACTION_LABELS, turnEndStore, useTurnEnd } from './stores/turn-end.js'
import { triggerMarkdownDownload } from './modules/export-md.js'
import { clearReminderBadge, sendNativeNotification, testReminderBadge } from './modules/reminders.js'
import { cancelShutdownOnHost, rehydrateShutdownFromHost } from './modules/turn-end.js'
import { LayoutModeStage } from './components/layout-stage.js'

/**
 * Settings → DSH PowerToys.
 *
 * PowerToys-style modular control surface inside DSH's `settings.section`
 * slot: every module declared in `MODULES` gets its own instant toggle, and
 * module-specific parameters (currently `alert`) sit cleanly inside that
 * module's card.
 */
export function PowerToysSettings() {
  const features = useFeatures()
  const config = useNotifyConfig()
  const findPrefs = useFindPrefs()
  const exportPrefs = useExportPrefs()
  const watchdogPrefs = useWatchdogPrefs()
  const remindersPrefs = useRemindersPrefs()
  const snippets = useSnippets()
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
  // Environment diagnostics: the report a user can paste into an issue, so a
  // machine you cannot reach can still explain which capability is missing.
  const [diagBusy, setDiagBusy] = useState('')
  const [diagMsg, setDiagMsg] = useState({ tone: '', text: '' })
  const [reminderMsg, setReminderMsg] = useState({ tone: '', text: '' })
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

  /**
   * Copy the host environment report to the clipboard.
   *
   * This exists because the failures that matter (script host disabled, no
   * .NET compiler, no PowerShell) are invisible from the UI and unreproducible
   * on the author's machine. One paste replaces a round of guesswork.
   */
  const onCopyDiagnostics = async () => {
    if (diagBusy !== '') return
    setDiagBusy('copy')
    setDiagMsg({ tone: '', text: '正在探测本机环境…' })
    try {
      const res = await fetch(hostRouteUrl('powertoys/diagnostics?refresh=1'))
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) {
        setDiagMsg({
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
        setDiagMsg({ tone: 'warn', text: `剪贴板不可用，请手动复制：\n${text}` })
        return
      }
      const wsh = data.wscript?.probe ?? {}
      setDiagMsg({
        tone: wsh.ok === true ? 'ok' : 'warn',
        text: wsh.ok === true
          ? '已复制环境诊断到剪贴板（脚本宿主可用）'
          : `已复制环境诊断到剪贴板。脚本宿主不可用：${wsh.detail || '原因未知'}`,
      })
    } catch (error) {
      setDiagMsg({ tone: 'warn', text: `环境诊断失败：${String(error?.message ?? error)}` })
    } finally {
      setDiagBusy('')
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
        placeholder: '提示词正文（可用 {{cursor}} 指定插入后的光标位置）',
        value: newSnipContent,
        disabled,
        onChange: event => setNewSnipContent(event.target.value),
      }),
      React.createElement('div', { className: 'dsh-powertoys-snippet-admin-list' },
        ...snippets.map(item => React.createElement('div', {
          key: item.id,
          className: 'dsh-powertoys-snippet-admin-row',
        },
          React.createElement('div', { className: 'dsh-powertoys-snippet-admin-meta' },
            React.createElement('b', null, `[${item.group}] ${item.title}`),
            React.createElement('small', null, item.content.replace('{{cursor}}', '').slice(0, 84)),
          ),
          React.createElement('button', {
            type: 'button',
            disabled,
            onClick: () => snippetsStore.remove(item.id),
          }, '删除'),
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

  return React.createElement('div', { className: 'dsh-powertoys-settings' },
    React.createElement('div', { className: 'dsh-powertoys-settings-head' },
      React.createElement('div', { className: 'dsh-powertoys-settings-title' }, 'DSH PowerToys'),
      React.createElement('span', { className: 'dsh-powertoys-settings-badge' },
        `已启用 ${enabledCount} / ${MODULES.length} 项`),
    ),
    React.createElement('div', { className: 'dsh-powertoys-settings-lead' },
      '按需开启或关闭每个小工具模块，所有切换即时生效，无需刷新页面。'),

    React.createElement(LayoutModeStage),

    React.createElement('div', { className: 'dsh-powertoys-modules' },
      MODULES.map(mod => {
        const enabled = features[mod.id] !== false
        return React.createElement('section', {
          key: mod.id,
          className: 'dsh-powertoys-module',
          'data-module': mod.id,
          'data-enabled': enabled ? 'true' : 'false',
        },
          React.createElement('div', { className: 'dsh-powertoys-module-head' },
            React.createElement('div', { className: 'dsh-powertoys-module-meta' },
              React.createElement('b', null, mod.title),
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
          ),
          mod.id === 'find' ? renderFindSubSettings() : null,
          mod.id === 'exportMd' ? renderExportMdSubSettings() : null,
          mod.id === 'alert' ? renderAlertSubSettings() : null,
          mod.id === 'turnEnd' ? renderTurnEndSubSettings() : null,
          mod.id === 'watchdog' ? renderWatchdogSubSettings() : null,
          mod.id === 'snippets' ? renderSnippetsSubSettings() : null,
          mod.id === 'reminders' ? renderRemindersSubSettings() : null,
        )
      }),
    ),

    // Environment diagnostics: probes what this machine can actually do
    // (script host, .NET compiler, PowerShell, shutdown, zstd) and copies the
    // report, so a bug on someone else's machine is one paste away.
    // Placed above the config card so the updater→author-badge adjacency
    // invariant at the bottom of the page stays untouched.
    React.createElement('section', {
      className: 'dsh-powertoys-config-card',
      'data-powertoys-diagnostics': 'true',
    },
      React.createElement('div', { className: 'dsh-powertoys-updater-head' },
        React.createElement('div', { className: 'dsh-powertoys-updater-meta' },
          React.createElement('div', { className: 'dsh-powertoys-updater-title-row' },
            React.createElement('b', null, '环境诊断'),
          ),
          React.createElement('small', null, '实测本机脚本宿主、.NET 编译器、PowerShell 与关机命令是否可用，结果可一键复制'),
        ),
        React.createElement('div', { className: 'dsh-powertoys-updater-actions' },
          React.createElement('button', {
            type: 'button',
            className: 'dsh-powertoys-updater-btn',
            'data-diagnostics-action': 'copy',
            disabled: diagBusy !== '',
            onClick: () => { void onCopyDiagnostics() },
          }, diagBusy === 'copy' ? '探测中…' : '复制环境诊断'),
        ),
      ),
      diagMsg.text
        ? React.createElement('div', {
            className: 'dsh-powertoys-updater-status',
            'data-tone': diagMsg.tone || '',
            style: { whiteSpace: 'pre-wrap' },
          }, diagMsg.text)
        : null,
    ),

    React.createElement('section', {
      className: 'dsh-powertoys-config-card',
      'data-powertoys-config-backup': 'true',
    },
      React.createElement('div', { className: 'dsh-powertoys-updater-head' },
        React.createElement('div', { className: 'dsh-powertoys-updater-meta' },
          React.createElement('b', null, '配置预设与导入导出'),
          React.createElement('small', null, '一键切换场景预设，或备份/恢复全部开关、看门狗、提醒与提示词配置（Schema v1）'),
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
