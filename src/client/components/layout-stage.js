// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Compact layout-mode selector card inside Settings → DSH PowerToys.
 *
 * Switches between Expanded layout (default) and unified Paper-Box Hub Mode.
 * The real full-screen FLIP paper-box Pack / Burst animation runs directly on
 * the live DSH conversation window via `LayoutFlightOverlay`.
 */
import { React } from '../react.js'
import { layoutPrefsStore, useFeatures, useLayoutPrefs } from '../stores/config.js'
import { ALL_FLIGHT_SLOTS, layoutFlightStore } from '../stores/hub-bridge.js'

export function LayoutModeStage() {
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
