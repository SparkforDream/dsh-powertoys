// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Module ⑤: Repeating audible alert while any session awaits human input (`alert`).
 */
import { useEffect, useRef } from '../react.js'
import { playAlert, playSemanticEarcon } from '../audio.js'
import {
  isFeatureEnabled,
  readExplicitSemanticEarcons,
  useFeatureEnabled,
  useNotifyConfig,
} from '../stores/config.js'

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
export function AlertRuntime({ useSessionStatus }) {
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
