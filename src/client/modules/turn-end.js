/**
 * Module ⑥: Non-persistent turn-end alarm and delayed Windows auto-shutdown (`turnEnd`).
 */
import { React, useCallback, useEffect, useRef, useState } from '../react.js'
import { playAlert } from '../audio.js'
import { useFeatureEnabled, useNotifyConfig } from '../stores/config.js'
import { turnEndStore, useTurnEnd } from '../stores/turn-end.js'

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
export async function rehydrateShutdownFromHost() {
  try {
    const res = await fetch('powertoys/shutdown')
    if (!res.ok) return null
    const body = await res.json().catch(() => null)
    if (body === null) return null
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
  turnEndStore.setStatus('cancel', { tone: '', text: '正在取消自动关机…' })
  try {
    const response = await fetch('powertoys/shutdown', {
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
          ? `取消关机失败（HTTP ${response.status}）`
          : `取消关机失败：${body.message}`,
      })
      return
    }
    turnEndStore.setShutdown(null)
    turnEndStore.setStatus('', { tone: '', text: '已取消自动关机。' })
  } catch (error) {
    turnEndStore.setStatus('', { tone: 'warn', text: `取消关机失败：${String(error?.message ?? error)}` })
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

  const requestShutdown = useCallback(async delaySeconds => {
    turnEndStore.setStatus('shutdown', { tone: '', text: `正在请求关机（延迟 ${delaySeconds} 秒）…` })
    try {
      const response = await fetch('powertoys/shutdown', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ delaySeconds }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        turnEndStore.setStatus('', {
          tone: 'warn',
          text: body.message === undefined
            ? `关机请求失败（HTTP ${response.status}）`
            : `关机请求失败：${body.message}`,
        })
        return
      }
      if (body.dryRun === true || body.disabled === true) {
        const previewArgv = Array.isArray(body.argv) ? body.argv : []
        const previewDelay = Number.isFinite(body.delaySeconds) ? body.delaySeconds : delaySeconds
        turnEndStore.setShutdown({
          at: null,
          delaySeconds: previewDelay,
          dryRun: true,
          argv: previewArgv,
          message: typeof body.message === 'string' ? body.message : '',
        })
        turnEndStore.setStatus('', {
          tone: '',
          text: `演练模式：未执行真实关机（模拟命令：shutdown ${previewArgv.join(' ')}）。`,
        })
        return
      }
      const scheduled = body.scheduled && typeof body.scheduled.at === 'number'
        ? body.scheduled
        : { at: Date.now() + delaySeconds * 1000, delaySeconds }
      turnEndStore.setShutdown(scheduled)
      setNowMs(Date.now())
      turnEndStore.setStatus('', {
        tone: '',
        text: `已安排在 ${scheduled.delaySeconds ?? delaySeconds} 秒后关机，可点击弹窗或运行 shutdown /a 取消。`,
      })
    } catch (error) {
      turnEndStore.setStatus('', { tone: 'warn', text: `关机请求失败：${String(error?.message ?? error)}` })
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
      playAlert(configRef.current)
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
          playAlert(configRef.current)
          turnEndStore.bumpAlarmCount()
        }, intervalSec * 1000)
        repeatRef.current = { timer }
      }
    }

    if (state.shutdownArmed) {
      turnEndStore.disarm('shutdown')
      void requestShutdown(state.shutdownDelaySec)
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
    armedParts.push(`完成后 ${turnEnd.shutdownDelaySec}s 关机`)
  }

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
            React.createElement('span', { className: 'dsh-powertoys-alarm-title' }, '关机演练已触发（未真实关机）'),
            React.createElement('span', { className: 'dsh-powertoys-alarm-badge' }, 'DRY RUN'),
          ),
          React.createElement('div', { className: 'dsh-powertoys-alarm-desc' },
            `已拦截真实关机，模拟命令：shutdown ${(shutdown.argv ?? []).join(' ')}`),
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
          'aria-label': '自动关机倒计时',
          'data-kind': 'shutdown',
          'data-role': 'turnend-shutdown-dialog',
        },
          React.createElement('div', { className: 'dsh-powertoys-alarm-head' },
            React.createElement('span', { className: 'dsh-powertoys-alarm-title' }, '即将自动关机'),
            React.createElement('span', { className: 'dsh-powertoys-alarm-badge' }, `${remainingSec} 秒`),
          ),
          React.createElement('div', { className: 'dsh-powertoys-alarm-desc' },
            `本轮输出已完成，系统将在 ${remainingSec} 秒后关机。点击下方按钮或运行 shutdown /a 可立即取消。`),
          React.createElement('div', { className: 'dsh-powertoys-alarm-actions' },
            React.createElement('button', {
              type: 'button',
              className: 'dsh-powertoys-alarm-btn',
              'data-danger': 'true',
              'data-role': 'turnend-shutdown-cancel',
              disabled: busy === 'cancel',
              onClick: () => { void cancelShutdownOnHost() },
            }, busy === 'cancel' ? '正在取消…' : '立即取消关机'),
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
