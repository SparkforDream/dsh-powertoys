// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Module ⑥: Non-persistent turn-end alarm and delayed Windows power actions (`turnEnd`).
 * Includes the frame-wide `TurnEndRuntime` overlay AND the `TurnEndComposerControls`
 * quick switches (with Liquid Glass popovers) mounted inside the chat composer bar.
 */
import { React, useCallback, useEffect, useRef, useState } from '../react.js'
import { hostRouteUrl } from '../constants.js'
import { BellIcon, KeepAwakeIcon, PowerIcon } from '../icons.js'
import { playAlert, playSemanticEarcon } from '../audio.js'
import {
  BUILTIN_SOUNDS,
  layoutPrefsStore,
  notifyStore,
  useFeatureEnabled,
  useHubMode,
  useLayoutPrefs,
  useNotifyConfig,
} from '../stores/config.js'
import { POWER_ACTION_LABELS, turnEndStore, useTurnEnd } from '../stores/turn-end.js'
import { useSlotConcealed } from '../stores/hub-bridge.js'
import { tabSync } from '../utils/tab-sync.js'

/**
 * Sync the in-memory host keep-awake lock (`/powertoys/keep-awake`).
 * Non-fatal when the host lacks the route or runs in headless/test mode.
 */
export async function syncKeepAwakeOnHost(action, { keepDisplay = false, reason = 'running-session' } = {}) {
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

export async function rehydrateShutdownFromHost() {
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

export async function cancelShutdownOnHost() {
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

export function TurnEndRuntime({ useSessionStatus }) {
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
export function TurnEndComposerControls() {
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
