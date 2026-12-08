import { loadPreferences } from './storage'

// Shared between every screen that can open Settings (the home screen and the
// Player) so they read/write the exact same shape and stay in sync via the
// underlying localStorage key.
//
// Keys added over time stay readable: `prepare` (on/off count-in) became
// `countIn` (seconds), and the global `tickWindow` / `intervalChime` /
// `chimeInterval` became per-practice `cues`. The old keys are still read to
// seed the new ones and are left in storage untouched; nothing written by an
// older build is reinterpreted.
export const DEFAULT_PREFERENCES = {
  sound: true,
  silent: false, // legacy master mute; Settings now shows one Sound switch over both
  wakeLock: true,
  haptics: true,
  prepare: true, // legacy: kept in step with countIn > 0
  countIn: 3, // seconds of "Get ready" before the first step: 0 | 3 | 5 | 10
  voice: 'off', // spoken cues: 'off' | 'steps' | 'count'
  volume: 'normal', // cue volume: 'soft' | 'normal' | 'loud'
  intervalChime: false, // legacy, seeds cues[*].chime
  chimeInterval: 5, // legacy, seeds cues[*].chime
  tickWindow: 5, // legacy, seeds cues[*].tick
  cues: {}, // per practice: { tick: 0|3|5|8 } and/or { chime: 0|3|5|10 }
}

export const COUNT_IN_OPTIONS = [0, 3, 5, 10]
export const TICK_OPTIONS = [0, 3, 5, 8]
export const CHIME_OPTIONS = [0, 3, 5, 10]
export const VOICE_OPTIONS = ['off', 'steps', 'count']

// Which practices each cue applies to. The heads-up tick is for the timers
// where a change arriving cold is jarring; the interval chime for the two
// long-session ones. The breathing practices keep their bells uninterrupted.
export const TICK_MODES = new Set(['rounds', 'cycles', 'custom'])
export const CHIME_MODES = new Set(['sitwalk', 'custom'])

// The audio actually in effect right now — Silent mode overrides the Sound
// cues preference without changing its stored value.
export function soundIsOn(preferences) {
  return preferences.sound && !preferences.silent
}

function pick(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback
}

// Stored preferences, with defaults filled and newer keys derived from older
// ones where the newer key was never saved.
export function normalizePreferences(stored) {
  const s = stored && typeof stored === 'object' ? stored : {}
  const p = { ...DEFAULT_PREFERENCES, ...s }
  p.countIn = pick(s.countIn, COUNT_IN_OPTIONS, s.prepare === false ? 0 : 3)
  p.voice = pick(s.voice, VOICE_OPTIONS, 'off')
  const legacyTick = pick(s.tickWindow, TICK_OPTIONS, 5)
  const legacyChime = s.intervalChime ? pick(s.chimeInterval, CHIME_OPTIONS, 5) : 0
  const storedCues = s.cues && typeof s.cues === 'object' ? s.cues : {}
  const cues = {}
  for (const id of new Set([...TICK_MODES, ...CHIME_MODES])) {
    const own = storedCues[id] && typeof storedCues[id] === 'object' ? storedCues[id] : {}
    cues[id] = {}
    if (TICK_MODES.has(id)) cues[id].tick = pick(own.tick, TICK_OPTIONS, legacyTick)
    if (CHIME_MODES.has(id)) cues[id].chime = pick(own.chime, CHIME_OPTIONS, legacyChime)
  }
  p.cues = cues
  return p
}

// The cue settings for one practice: { tick, chime } in seconds / minutes,
// 0 where off or not applicable.
export function cuesFor(preferences, modeId) {
  const own = preferences.cues?.[modeId] ?? {}
  return { tick: own.tick ?? 0, chime: own.chime ?? 0 }
}

// A patch that changes one practice's cue without touching the others.
export function cuePatch(preferences, modeId, patch) {
  return { cues: { ...preferences.cues, [modeId]: { ...preferences.cues?.[modeId], ...patch } } }
}

export function loadPlayerPreferences() {
  return normalizePreferences(loadPreferences({}))
}
