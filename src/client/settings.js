/**
 * Settings → DSH PowerToys modular control panel.
 */
import { React, useEffect, useRef, useState } from './react.js'
import { MODULES } from './constants.js'
import { clipDel, clipGet, clipPut, playAlert } from './audio.js'
import {
  BUILTIN_SOUNDS,
  featureStore,
  notifyStore,
  resetAllConfig,
  useFeatures,
  useNotifyConfig,
} from './stores/config.js'
import { POWER_ACTION_LABELS, turnEndStore, useTurnEnd } from './stores/turn-end.js'
import { cancelShutdownOnHost, rehydrateShutdownFromHost } from './modules/turn-end.js'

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
  const turnEndState = useTurnEnd()
  const turnEnd = turnEndState.value
  const notice = turnEndState.notice
  const alertEnabled = features.alert !== false && config.enabled
  const [clipName, setClipName] = useState('')
  const [clipWarning, setClipWarning] = useState('')
  const inputRef = useRef(null)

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

  return React.createElement('div', { className: 'dsh-powertoys-settings' },
    React.createElement('div', { className: 'dsh-powertoys-settings-head' },
      React.createElement('div', { className: 'dsh-powertoys-settings-title' }, 'DSH PowerToys'),
      React.createElement('span', { className: 'dsh-powertoys-settings-badge' },
        `已启用 ${enabledCount} / ${MODULES.length} 项`),
    ),
    React.createElement('div', { className: 'dsh-powertoys-settings-lead' },
      '按需开启或关闭每个小工具模块，所有切换即时生效，无需刷新页面。'),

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
          mod.id === 'alert' ? renderAlertSubSettings() : null,
          mod.id === 'turnEnd' ? renderTurnEndSubSettings() : null,
        )
      }),
    ),

    React.createElement('div', { className: 'dsh-powertoys-settings-footer' },
      React.createElement('small', null, '将所有模块开关与提醒参数恢复为默认配置'),
      React.createElement('button', {
        type: 'button',
        onClick: resetAllConfig,
      }, '恢复默认'),
    ),
  )
}
