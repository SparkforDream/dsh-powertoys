// SPDX-License-Identifier: AGPL-3.0-only
/**
 * React runtime bridge for modular client sources.
 *
 * In the emitted single-file bundle (`lib/client.js`), `scripts/build-client.mjs`
 * satisfies these bindings directly from DSH's host `require('react')`.
 */
const React = globalThis.__DSH_POWERTOYS_REACT__ ?? {}
export { React }
export const { useCallback, useEffect, useMemo, useRef, useState } = React
