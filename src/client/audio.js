// SPDX-License-Identifier: AGPL-3.0-only
/**
 * IndexedDB custom audio clip storage (with legacy migration) and Web Audio playback.
 */
import { AUDIO_DB, AUDIO_STORE, CUSTOM_CLIP, LEGACY_AUDIO_DB } from './constants.js'

/* --- IndexedDB: the chosen clip is a data URL, too big for localStorage --- */

let audioDbPromise = null
let legacyClipPromise = null

function openAudioDb(dbName = AUDIO_DB) {
  if (typeof window.indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise(resolve => {
    let request
    try {
      request = window.indexedDB.open(dbName, 1)
    } catch (error) {
      resolve(null)
      return
    }
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(AUDIO_STORE)) db.createObjectStore(AUDIO_STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
  })
}

function audioDb() {
  if (audioDbPromise === null) audioDbPromise = openAudioDb(AUDIO_DB)
  return audioDbPromise
}

function readClipFromDb(db) {
  if (db === null) return Promise.resolve(null)
  return new Promise(resolve => {
    try {
      if (!db.objectStoreNames.contains(AUDIO_STORE)) {
        resolve(null)
        return
      }
      const tx = db.transaction(AUDIO_STORE, 'readonly')
      const request = tx.objectStore(AUDIO_STORE).get(CUSTOM_CLIP)
      request.onsuccess = () => resolve(typeof request.result === 'string' ? request.result : null)
      request.onerror = () => resolve(null)
    } catch (error) {
      resolve(null)
    }
  })
}

async function legacyAudioDbExists() {
  if (typeof window.indexedDB === 'undefined') return false
  if (typeof window.indexedDB.databases !== 'function') return true
  try {
    const list = await window.indexedDB.databases()
    return Array.isArray(list) && list.some(entry => entry?.name === LEGACY_AUDIO_DB)
  } catch (error) {
    return true
  }
}

async function writeClipToDb(dataUrl) {
  const db = await audioDb()
  if (db === null) return false
  return new Promise(resolve => {
    try {
      const tx = db.transaction(AUDIO_STORE, 'readwrite')
      tx.objectStore(AUDIO_STORE).put(dataUrl, CUSTOM_CLIP)
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => resolve(false)
    } catch (error) {
      resolve(false)
    }
  })
}

export async function clipPut(dataUrl) {
  legacyClipPromise = Promise.resolve(null)
  return writeClipToDb(dataUrl)
}

async function migrateLegacyClip() {
  if (!(await legacyAudioDbExists())) return null
  const legacyDb = await openAudioDb(LEGACY_AUDIO_DB)
  if (legacyDb === null) return null
  try {
    const legacyDataUrl = await readClipFromDb(legacyDb)
    if (legacyDataUrl !== null) {
      await writeClipToDb(legacyDataUrl)
      return legacyDataUrl
    }
    return null
  } finally {
    try { legacyDb.close?.() } catch {}
  }
}

export async function clipGet() {
  const db = await audioDb()
  const current = await readClipFromDb(db)
  if (current !== null) return current

  // One-time fallback to legacy `dsh-workbench-audio`, ONLY when a custom
  // clip is configured/migrated, so fresh installs never create an empty
  // legacy database. Memoizing the in-flight promise ensures concurrent
  // callers (e.g. React StrictMode double-mount or AlertRuntime + Settings)
  // await the same migration and all receive the migrated clip.
  const notify = notifyStore.getSnapshot().value
  if (notify.fileName === '' && notify.sound !== 'file') return null
  if (legacyClipPromise === null) {
    legacyClipPromise = migrateLegacyClip()
  }
  const migrated = await legacyClipPromise
  if (migrated !== null) {
    const afterNotify = notifyStore.getSnapshot().value
    if (afterNotify.fileName === '' && afterNotify.sound !== 'file') return null
  }
  return migrated
}

export async function clipDel() {
  legacyClipPromise = Promise.resolve(null)
  const db = await audioDb()
  if (db === null) return
  try {
    const tx = db.transaction(AUDIO_STORE, 'readwrite')
    tx.objectStore(AUDIO_STORE).delete(CUSTOM_CLIP)
  } catch (error) {
    // Nothing to remove.
  }
}

/* --- playback --- */

let audioContext = null

/**
 * An AudioContext starts suspended until a user gesture unlocks it, and a
 * prompt can appear before the user has ever clicked. So the first gesture
 * anywhere unlocks it once, and every later chime reuses the same context.
 */
function ensureAudio() {
  if (audioContext === null) {
    const Ctor = window.AudioContext ?? window.webkitAudioContext
    if (Ctor === undefined) return null
    try {
      audioContext = new Ctor()
    } catch (error) {
      return null
    }
    const detach = () => {
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('keydown', unlock, true)
    }
    const unlock = () => {
      if (audioContext === null || audioContext.state === 'running') {
        detach()
        return
      }
      if (audioContext.state === 'suspended') {
        audioContext.resume().then(detach, () => {})
      }
    }
    window.addEventListener('pointerdown', unlock, true)
    window.addEventListener('keydown', unlock, true)
  }
  if (audioContext.state === 'suspended') audioContext.resume().catch(() => {})
  return audioContext
}

/** One shaped tone: envelope in, silence out. */
function tone(ctx, { freq, at, dur, type, peak, filter }) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  let tail = gain
  if (filter && typeof ctx.createBiquadFilter === 'function') {
    try {
      const biquad = ctx.createBiquadFilter()
      biquad.type = filter.type
      biquad.frequency?.setValueAtTime?.(filter.frequency, at)
      gain.connect(biquad)
      tail = biquad
    } catch {
      tail = gain
    }
  }
  osc.connect(gain)
  tail.connect(ctx.destination)
  osc.start(at)
  osc.stop(at + dur + 0.02)
}

function synth(kind, volume) {
  const ctx = ensureAudio()
  if (ctx === null) return
  const v = Math.min(1, Math.max(0, volume))
  const now = ctx.currentTime + 0.01
  if (kind === 'pulse') {
    tone(ctx, { freq: 1180, at: now, dur: 0.09, type: 'square', peak: 0.16 * v })
    tone(ctx, { freq: 1180, at: now + 0.16, dur: 0.09, type: 'square', peak: 0.16 * v })
    return
  }
  if (kind === 'bell') {
    tone(ctx, { freq: 660, at: now, dur: 0.9, type: 'triangle', peak: 0.3 * v })
    tone(ctx, { freq: 1320, at: now, dur: 0.6, type: 'sine', peak: 0.12 * v })
    return
  }
  // chime: a rising two-note figure, bright but not shrill
  tone(ctx, { freq: 880, at: now, dur: 0.3, type: 'sine', peak: 0.28 * v })
  tone(ctx, { freq: 1320, at: now + 0.17, dur: 0.42, type: 'sine', peak: 0.22 * v })
}

const SEMANTIC_EVENT_KINDS = new Set(['turn-completed', 'approval-needed', 'watchdog-alert'])
const SEMANTIC_DRIFT_RATIO = 0.015
const REDUCED_MOTION_VOLUME_SCALE = 0.85

/** Deterministic `[-1, 1]` mapping for a numeric drift seed. */
function seedToDrift(seed) {
  const s = Number(seed)
  if (!Number.isFinite(s) || s === 0) return 0
  // Deterministic pseudo-random mix → [0, 1) → centred [-1, 1).
  const mixed = Math.sin(Math.abs(s) * 12.9898) * 43758.5453
  const frac = mixed - Math.floor(mixed)
  const centered = frac * 2 - 1
  return s < 0 ? -centered : centered
}

/**
 * Pure, deterministic **semantic earcon matrix** with anti-robot micro drift.
 *
 * Three distinct event vocabularies — each recognisable without looking at the
 * screen:
 *   - `turn-completed`  : bright rising two-note sine chord (`523.25` → `659.25` Hz)
 *   - `approval-needed` : gentle two-beat triangle pulse (`440` Hz × 2, +0.10 s)
 *   - `watchdog-alert`  : low descending pulse (`150` → `80` Hz) through a
 *                         `300 Hz` low-pass filter
 *
 * Anti-habituation ("anti-robot") micro drift: every note's frequency and
 * peak gain is shifted by ±1.5 % deterministically from `driftSeed` (or a fresh
 * random value when the seed is not numeric) so repeated alerts never sound
 * like an identical machine loop. When `reducedMotion` is true the drift is
 * zeroed and volume is scaled by 0.85 for ear protection.
 *
 * @param {'turn-completed'|'approval-needed'|'watchdog-alert'} eventKind
 * @param {{ volume?: number, driftSeed?: number|null, reducedMotion?: boolean }} [options]
 */
export function buildSemanticEarconPlan(eventKind, options = {}) {
  const volumeRaw = Number(options.volume)
  const volume = Number.isFinite(volumeRaw) ? Math.min(1, Math.max(0, volumeRaw)) : 0.6
  const reducedMotion = options.reducedMotion === true
  const seed = options.driftSeed
  let driftFactor = 0
  if (!reducedMotion) {
    driftFactor = seed !== null && seed !== undefined && Number.isFinite(Number(seed))
      ? seedToDrift(seed)
      : Math.random() * 2 - 1
  }
  const drift = 1 + driftFactor * SEMANTIC_DRIFT_RATIO
  const peakScale = reducedMotion ? volume * REDUCED_MOTION_VOLUME_SCALE : volume
  const freqOf = base => base * drift
  const peakOf = base => base * peakScale * drift

  let notes
  if (eventKind === 'approval-needed') {
    notes = [
      { freq: freqOf(440), atOffset: 0, dur: 0.12, type: 'triangle', peak: peakOf(0.34) },
      { freq: freqOf(440), atOffset: 0.10, dur: 0.12, type: 'triangle', peak: peakOf(0.34) },
    ]
  } else if (eventKind === 'watchdog-alert') {
    // Low, descending short pulse — soft and non-startling, low-pass filtered.
    notes = [
      { freq: freqOf(150), atOffset: 0, dur: 0.14, type: 'sawtooth', peak: peakOf(0.26), filter: { type: 'lowpass', frequency: 300 } },
      { freq: freqOf(80), atOffset: 0.15, dur: 0.2, type: 'sawtooth', peak: peakOf(0.24), filter: { type: 'lowpass', frequency: 300 } },
    ]
  } else {
    // turn-completed (and any unknown kind falls back to the positive chime)
    notes = [
      { freq: freqOf(523.25), atOffset: 0, dur: 0.23, type: 'sine', peak: peakOf(0.26) },
      { freq: freqOf(659.25), atOffset: 0.13, dur: 0.36, type: 'sine', peak: peakOf(0.22) },
    ]
  }

  return {
    eventKind: SEMANTIC_EVENT_KINDS.has(eventKind) ? eventKind : 'turn-completed',
    driftFactor,
    notes,
  }
}

function prefersReducedMotion() {
  try {
    return typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches === true
  } catch {
    return false
  }
}

function playPlan(plan) {
  const ctx = ensureAudio()
  if (ctx === null) return false
  const now = ctx.currentTime + 0.01
  for (const note of plan.notes) {
    tone(ctx, {
      freq: note.freq,
      at: now + note.atOffset,
      dur: note.dur,
      type: note.type,
      peak: note.peak,
      filter: note.filter,
    })
  }
  return true
}

/**
 * Play the semantic earcon for a specific event, respecting user configuration:
 *   - `sound === 'file'`   : custom uploaded clip (legacy users keep their audio)
 *   - `semanticEarcons !== false` : synthesized semantic matrix (Web Audio)
 *   - otherwise            : legacy `playAlert(config)` sound
 */
export async function playSemanticEarcon(eventKind, config = {}) {
  const cfg = config ?? {}
  if (cfg.sound === 'file') {
    return playAlert(cfg)
  }
  if (cfg.semanticEarcons === false) {
    return playAlert(cfg)
  }
  const plan = buildSemanticEarconPlan(eventKind, {
    volume: Number.isFinite(Number(cfg.volume)) ? Number(cfg.volume) : 0.6,
    reducedMotion: prefersReducedMotion(),
  })
  return playPlan(plan) ? undefined : playAlert(cfg)
}

export async function playAlert(config) {
  if (config.sound === 'file') {
    const dataUrl = await clipGet()
    if (dataUrl !== null) {
      try {
        const audio = new window.Audio(dataUrl)
        audio.volume = Math.min(1, Math.max(0, config.volume))
        await audio.play()
        return
      } catch (error) {
        // Fall through to the synthesised chime so a broken clip is still
        // audible rather than silently doing nothing.
      }
    }
  }
  synth(config.sound === 'file' ? 'chime' : config.sound, config.volume)
}
