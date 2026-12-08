import {
  buildRoundsSegments,
  buildCycleSegments,
  buildSitWalkSegments,
  build478Segments,
  buildBoxSegments,
} from './segments'
import { formatLength } from './duration'
import {
  IconMove,
  IconPause,
  IconFocus,
  IconBreak,
  IconCustom,
  IconSit,
  IconWalk,
  IconBreath,
  IconBox,
} from '../components/icons'

// Single source of truth for the six panels. A "mode" bundles its identity, its
// calm copy, its practice family (which drives the background gradient + the
// sound cue), its numeric setup fields, and a pure `build()` that turns a config
// into the flat segment list the engine plays. Adding a practice = adding an
// entry here; no screen or engine change.
//
// family → gradient key + sound cue:
//   movement/focus/custom use a neutral "ding"; the three mindfulness
//   practices use a soft "bell".

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function ordinal(n) {
  const rem100 = n % 100
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`
}

// Each preset has two read-outs of its config:
//   summarize(c) — the compact line on its home card (the card adds the total);
//   describe(c)  — one plain sentence on the setup screen saying what Begin will
//                  run, including the parts the numbers alone don't show (no rest
//                  after the last round; no long break in a short Cycles run).

export const MODES = {
  rounds: {
    id: 'rounds',
    name: 'Rounds',
    tagline: 'Move and rest, on repeat',
    blurb: 'Alternating movement and rest — for interval sessions, flows, or a Tabata set. Move when it says move, ease off when it says rest.',
    family: 'movement',
    grad: 'rounds',
    cue: 'ding',
    Icon: IconMove,
    Icon2: IconPause,
    defaults: { work: 20, rest: 10, rounds: 8, sets: 1, setRest: 60, warmup: 0 },
    fields: [
      { key: 'work', label: 'Move (sec)', min: 1, max: 600 },
      { key: 'rest', label: 'Rest (sec)', min: 1, max: 600 },
      { key: 'rounds', label: 'Rounds', min: 1, max: 50 },
      { key: 'sets', label: 'Sets', min: 1, max: 10 },
      { key: 'setRest', label: 'Between sets (sec)', min: 0, max: 600, showIf: (c) => c.sets > 1 },
      { key: 'warmup', label: 'Warm-up (sec)', min: 0, max: 600 },
    ],
    build: (c) => buildRoundsSegments(c),
    summarize: (c) =>
      `${formatLength(c.work)} move · ${formatLength(c.rest)} rest · ${c.sets > 1 ? `${c.sets}×` : ''}${plural(c.rounds, 'round')}`,
    describe: (c) => {
      const warm = c.warmup > 0 ? `A ${formatLength(c.warmup)} warm-up, then ` : ''
      let body =
        c.rounds === 1
          ? `one ${formatLength(c.work)} round of movement`
          : `${c.rounds} rounds of ${formatLength(c.work)} moving, with ${formatLength(c.rest)} rest between`
      if (c.sets > 1) {
        const between = c.setRest > 0 ? `${formatLength(c.setRest)} between sets` : 'the usual rest between sets'
        body = `${c.sets} sets of ${body}; ${between}`
      }
      const text = `${warm}${body}.`
      return text.charAt(0).toUpperCase() + text.slice(1)
    },
  },

  cycles: {
    id: 'cycles',
    name: 'Cycles',
    tagline: 'Focus, then a real break',
    blurb: 'Focused stretches with breaks between them, and a longer breather every few rounds. The Pomodoro rhythm, if you want it — or your own.',
    family: 'focus',
    grad: 'cycles',
    cue: 'ding',
    Icon: IconFocus,
    Icon2: IconBreak,
    defaults: { focus: 25, shortBreak: 5, longBreak: 15, cyclesBeforeLongBreak: 4, totalCycles: 8 },
    fields: [
      { key: 'focus', label: 'Focus (min)', min: 1, max: 180 },
      { key: 'shortBreak', label: 'Short break (min)', min: 1, max: 60 },
      { key: 'longBreak', label: 'Long break (min)', min: 1, max: 60 },
      { key: 'cyclesBeforeLongBreak', label: 'Long break every (cycles)', min: 1, max: 20 },
      { key: 'totalCycles', label: 'Total cycles', min: 1, max: 40 },
    ],
    build: (c) =>
      buildCycleSegments({
        focus: c.focus * 60,
        shortBreak: c.shortBreak * 60,
        longBreak: c.longBreak * 60,
        cyclesBeforeLongBreak: c.cyclesBeforeLongBreak,
        totalCycles: c.totalCycles,
      }),
    summarize: (c) => `${c.focus}m focus · ${c.shortBreak}m break · ${c.totalCycles}×`,
    describe: (c) => {
      if (c.totalCycles === 1) return `One ${c.focus} min focus block.`
      const lead = `${c.totalCycles} focus blocks of ${c.focus} min`
      if (c.cyclesBeforeLongBreak === 1) return `${lead}, with a ${c.longBreak} min break between each.`
      if (c.cyclesBeforeLongBreak < c.totalCycles) {
        return `${lead}, with ${c.shortBreak} min breaks between and a ${c.longBreak} min break after every ${ordinal(c.cyclesBeforeLongBreak)}.`
      }
      return `${lead}, with ${c.shortBreak} min breaks between. Too few blocks for a long break.`
    },
  },

  sitwalk: {
    id: 'sitwalk',
    name: 'Sit–Walk',
    tagline: 'Seated practice, walking between',
    blurb: 'Longer sitting broken by mindful walking — the traditional Vipassana rhythm. Sit, rise and walk slowly, then settle back down.',
    family: 'mindfulness',
    grad: 'sitwalk',
    cue: 'bell',
    Icon: IconSit,
    Icon2: IconWalk,
    defaults: { sit: 20, walk: 5, sits: 2 },
    fields: [
      { key: 'sit', label: 'Sit (min)', min: 1, max: 90 },
      { key: 'walk', label: 'Walk (min)', min: 1, max: 60 },
      { key: 'sits', label: 'Seated blocks', min: 1, max: 8 },
    ],
    build: (c) => buildSitWalkSegments({ sit: c.sit * 60, walk: c.walk * 60, sits: c.sits }),
    summarize: (c) => `${c.sit}m sit · ${c.walk}m walk · ${c.sits}×`,
    describe: (c) =>
      c.sits === 1
        ? `One ${c.sit} min sit.`
        : `${c.sits} sits of ${c.sit} min, with ${c.walk} min of slow walking between.`,
  },

  breath478: {
    id: 'breath478',
    name: '4-7-8 Breathing',
    tagline: 'Inhale 4 · hold 7 · exhale 8',
    blurb: 'A calming pranayama pattern: breathe in for four, hold for seven, and let a long eight-count exhale carry the tension out. A few rounds is plenty.',
    family: 'mindfulness',
    grad: 'breath478',
    cue: 'bell',
    Icon: IconBreath,
    guide: 'breath',
    defaults: { cycles: 4, pace: 1 },
    fields: [
      { key: 'cycles', label: 'Breaths', min: 1, max: 20 },
      {
        key: 'pace',
        label: 'Pace of the count',
        options: [
          { value: 0.75, label: 'Quick' },
          { value: 1, label: 'Steady' },
          { value: 1.25, label: 'Slow' },
        ],
      },
    ],
    build: (c) => build478Segments({ cycles: c.cycles, pace: c.pace }),
    summarize: (c) => `${plural(c.cycles, 'breath')}${c.pace === 1 ? '' : c.pace < 1 ? ' · quick' : ' · slow'}`,
    describe: (c) => {
      const pace = c.pace === 1 ? '' : ` Each count is ${c.pace}s, so one breath takes ${Math.round(19 * c.pace * 10) / 10}s.`
      return `${c.cycles === 1 ? 'One breath' : `${c.cycles} breaths`}: in for 4, hold for 7, out for 8.${pace}`
    },
  },

  box: {
    id: 'box',
    name: 'Box Breathing',
    tagline: 'Four even counts, all the way round',
    blurb: 'In, hold, out, hold — every side the same length. A steadying, evenly-paced breath used to settle the nervous system before or after effort.',
    family: 'mindfulness',
    grad: 'box',
    cue: 'bell',
    Icon: IconBox,
    guide: 'breath',
    defaults: { side: 4, cycles: 8 },
    fields: [
      { key: 'side', label: 'Each count (sec)', min: 3, max: 10 },
      { key: 'cycles', label: 'Rounds', min: 1, max: 40 },
    ],
    build: (c) => buildBoxSegments({ side: c.side, cycles: c.cycles }),
    summarize: (c) => `${c.side}s a side · ${plural(c.cycles, 'round')}`,
    describe: (c) => `${c.cycles === 1 ? 'One round' : `${c.cycles} rounds`} of in, hold, out, hold, ${c.side}s each.`,
  },

  custom: {
    id: 'custom',
    name: 'Custom',
    tagline: 'Build your own sequence',
    blurb: 'Your own steps, in your own order — for anything the presets don’t cover: a stretch routine, a study ritual, a bedtime wind-down.',
    family: 'custom',
    grad: 'custom',
    cue: 'ding',
    Icon: IconCustom,
    isCustom: true,
    // Custom stores its saved config as the step list itself, so summarize
    // reads that directly to show "what the last sequence is about". Unnamed
    // steps are skipped rather than leaving an empty slot between dots.
    summarize: (steps) => {
      const names = [...new Set(steps.map((s) => s.label.trim()).filter(Boolean))]
      const shown = names.slice(0, 2).join(' · ')
      const more = names.length > 2 ? ' …' : ''
      return `${plural(steps.length, 'step')}${shown ? ` · ${shown}${more}` : ''}`
    },
  },
}

// Default panel order (movement → focus → custom → the three mindfulness practices).
export const DEFAULT_ORDER = ['rounds', 'cycles', 'custom', 'sitwalk', 'breath478', 'box']

// Reconcile a saved order with the current mode set: keep the saved order, drop
// unknown ids, and append any modes added since the order was saved.
export function reconcileOrder(saved) {
  const known = new Set(DEFAULT_ORDER)
  const kept = (saved || []).filter((id) => known.has(id))
  const missing = DEFAULT_ORDER.filter((id) => !kept.includes(id))
  return [...kept, ...missing]
}

// A preset's config made safe to use: defaults fill any field an older save
// lacks, and every value is clamped to its field's bounds. Fields the mode
// doesn't declare are dropped. Used for both loading and saving, so a stale or
// hand-edited value can't reach a builder.
export function cleanPresetConfig(mode, config) {
  const clean = {}
  for (const f of mode.fields) {
    const raw = Number(config?.[f.key])
    if (f.options) {
      clean[f.key] = f.options.some((o) => o.value === raw) ? raw : mode.defaults[f.key]
      continue
    }
    const v = Number.isFinite(raw) ? Math.round(raw) : mode.defaults[f.key]
    clean[f.key] = Math.min(f.max, Math.max(f.min, v))
  }
  return clean
}

export function isDefaultConfig(mode, config) {
  return mode.fields.every((f) => config[f.key] === mode.defaults[f.key])
}
