// The tutor's own model of a piece: what every door plays and judges. Built
// from an imported MIDI file (parts.ts) or, later, the starter pack.

export type Hand = 'right' | 'left'
/** Pianists' finger numbers: 1 is the thumb on both hands, 5 the little finger. */
export type Finger = 1 | 2 | 3 | 4 | 5

/** Counts up when the readers read a file differently from before. 2: octave lines, both hands of a MIDI file, repeats after a D.C. (2026-12-24). */
export const READER = 2

export interface SongNote {
  /** Stable within the song; the judge reports against it. */
  id: number
  pitch: number
  startMs: number
  durationMs: number
  hand: Hand
  /** 0-based bar number, from the time signature. */
  bar: number
  /** Which finger plays it, where the song says (the starter pack does; imported files don't). */
  finger?: Finger
}

export interface Song {
  id: string
  title: string
  notes: SongNote[]
  /** Tempo at the start, for display. The notes' ms already include every tempo change. */
  bpm: number
  beatsPerBar: number
  durationMs: number
  /** Where each phrase starts (0-based bars), when the song says; songs in parts split there. */
  phrases?: number[]
  /**
   * A phrase that begins with its own pickup starts this many ms before its
   * bar in `phrases` (the same index), at the end of the bar before: a part is
   * cut there, so it starts with its pickup and the part before ends without
   * it. 0, or unset, where a phrase starts on its bar line.
   */
  phraseLeadMs?: number[]
  /** How hard it is, 1 (easy) to 3, when the song says; otherwise worked out from the notes. */
  level?: 1 | 2 | 3
  /**
   * An added song that reaches past the keyboard keeps its notes as written
   * here, and `fit` says how `notes` were made to fit (engine/range.ts), so the
   * choice can be changed later without adding the song again.
   */
  source?: SongNote[]
  /** The file an added song came from (`fileIdOf`), so the same file picked again is known. */
  fileId?: string
  /**
   * The version of the readers (READER) an added song was read by; unset is 1.
   * An older one may have got it wrong, so its file picked again corrects it.
   */
  reader?: number
  fit?: 'moveSong' | 'moveHands' | 'moveNotes' | 'dropNotes'
  /**
   * An added song played as its easy version (engine/easy.ts): the tune
   * alone in the right hand, a bass note a bar in the left. Made from
   * `source`, the notes as written, before the fit; unset on a song added
   * before there was one, which gets it when it is rated Harder.
   */
  easy?: boolean
  /** An added song moved up or down by this many semitones, by choice (its ⋯ menu), after the easy version's own key. */
  transpose?: number
  /** The finger numbers on `notes` were worked out (engine/fingering.ts), not written by the score: shown as suggestions. */
  fingersSuggested?: boolean
  /** The printed number of each bar, when the song came from a score; bar 0 is labelled `barLabels[0]`. */
  barLabels?: string[]
  /**
   * For drawing the music only (app/songs/notation): when each bar starts and
   * ends, in the same ms as the notes, and how many quarter notes it holds.
   * Nothing judges, scores or numbers bars from it. Unset on a song saved
   * before it existed: the drawing then works it out from the tempo.
   */
  barTimes?: BarTime[]
}

export interface BarTime {
  startMs: number
  endMs: number
  /** Its length in quarter notes: 4 in 4/4, 1.5 in 3/8, less for a pickup. */
  quarters: number
}

/**
 * A bar as she'd find it on the page: its printed number for a song from a
 * score or with a pickup (the pickup is bar 0, as printed), else counted from 1.
 */
export const barName = (song: Pick<Song, 'barLabels'>, bar: number): string => song.barLabels?.[bar] || String(bar + 1)

/**
 * Bars [from, to) as she'd find them on the page: "5–8", or, where a repeat
 * goes back, each run on its own ("7–8, 5–6").
 */
export function barSpan(song: Pick<Song, 'barLabels'>, from: number, to: number): string {
  const runs: [string, string][] = []
  // A pickup goes with the bars after it, as a phrase is named on the page: "1–2", not "0–2".
  const start = to - from > 1 && barName(song, from) === '0' ? from + 1 : from
  for (let b = start; b < to; b++) {
    const label = barName(song, b)
    const run = runs[runs.length - 1]
    if (run && Number(label) === Number(run[1]) + 1) run[1] = label
    else runs.push([label, label])
  }
  return runs.map(([a, z]) => (a === z ? a : `${a}–${z}`)).join(', ')
}

/** Notes meant to be played together: a chord, or a single note. */
export interface Step {
  index: number
  startMs: number
  notes: SongNote[]
}

/**
 * Notes that start within `togetherMs` of each other form one step. In a
 * score they usually start at exactly the same tick; the tolerance absorbs
 * files recorded from a live performance.
 */
export function stepsOf(notes: readonly SongNote[], togetherMs = 30): Step[] {
  const sorted = [...notes].sort((a, b) => a.startMs - b.startMs || a.pitch - b.pitch)
  const steps: Step[] = []
  for (const n of sorted) {
    const last = steps[steps.length - 1]
    if (last && n.startMs - last.startMs <= togetherMs) last.notes.push(n)
    else steps.push({ index: steps.length, startMs: n.startMs, notes: [n] })
  }
  return steps
}

export type Practice = 'right' | 'left' | 'both'

export function notesFor(song: Song, practice: Practice): SongNote[] {
  return practice === 'both' ? song.notes : song.notes.filter((n) => n.hand === practice)
}
