// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Per-slot React ErrorBoundary isolation so a runtime render failure in one
 * PowerToys button/overlay degrades only that slot and never crashes DSH's
 * host layout or Settings screen.
 *
 * Works in both real React (class component with `getDerivedStateFromError` +
 * `componentDidCatch`) and lightweight function-only test stubs.
 */
import { React } from '../react.js'

const slotCrashLog = new Map() // slotId -> { count, lastError, lastAt }

export function recordSlotCrash(slotId, error) {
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

export function getSlotCrashSnapshot() {
  const out = {}
  for (const [id, info] of slotCrashLog.entries()) {
    out[id] = { ...info }
  }
  return out
}

export function resetSlotCrashLog() {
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
export function withSlotErrorBoundary(slotId, InnerComponent, options = {}) {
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
