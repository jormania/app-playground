import type { Sitting, SittingMinutes, SittingShape } from './types'

/**
 * A sitting for tonight's length, shape and clock (December 2026). The lengths and shapes are offered
 * on the card; the clock is the programme's, worked out on the device from the recordings' lengths.
 */

export const SITTING_LENGTHS: { minutes: SittingMinutes; label: string }[] = [
  { minutes: 45, label: 'about 45 minutes' },
  { minutes: 60, label: 'about an hour' },
  { minutes: 120, label: 'about two hours' },
]

export const SITTING_SHAPES: { shape: SittingShape; label: string; line: string }[] = [
  { shape: 'free', label: 'free', line: 'The shape follows your words.' },
  { shape: 'concert', label: 'a concert', line: 'An opening piece, a concerto, an interval, a symphony.' },
  { shape: 'one-work', label: 'one great work', line: 'One large work, with a short way in.' },
  { shape: 'young-old', label: 'one composer, young and old', line: 'Early and late works by one composer.' },
  { shape: 'two-ways', label: 'one work, two ways', line: 'Two recordings of one work, back to back.' },
]

/**
 * The shapes a room offers. The side room has no concert to plan (an opening piece, a concerto, a
 * symphony) and no second recording of a work, so it keeps the free shape, one work whole (an album
 * or a score) and one composer young and old.
 */
export function sittingShapesFor(side: boolean, back = false): typeof SITTING_SHAPES {
  if (!side) return SITTING_SHAPES
  return SITTING_SHAPES.filter((x) => x.shape !== 'concert' && x.shape !== 'two-ways')
    .map((x) => (x.shape === 'one-work' ? { ...x, label: back ? 'one record whole' : 'one work whole', line: back ? 'One album, whole, with a short way in.' : 'One album or score, whole, with a short way in.' }
      : x.shape === 'young-old' && back ? { ...x, label: 'one band, early and late', line: 'An early record and a late one by the same band or artist.' } : x))
}

/** How long a sitting runs, in minutes: an older one said only its hours. */
export function sittingMinutes(s: Pick<Sitting, 'hours' | 'minutes'>): SittingMinutes {
  return s.minutes ?? (s.hours === 1 ? 60 : 120)
}

/** "about 45 minutes", "about an hour", "about two hours". */
export function sittingLengthWords(s: Pick<Sitting, 'hours' | 'minutes'>): string {
  const m = sittingMinutes(s)
  return SITTING_LENGTHS.find((l) => l.minutes === m)?.label ?? 'about an hour'
}

/** The hours kept beside the minutes, for the records and prompts that read them. */
export const hoursOf = (m: SittingMinutes): 1 | 2 => (m <= 60 ? 1 : 2)

/** How many works an evening of this length holds at most. */
export function sittingMaxWorks(m: SittingMinutes): number {
  return m <= 45 ? 3 : m <= 60 ? 4 : 6
}

/** The interval in a concert-shaped evening, as a hall gives it. */
export const INTERVAL_MINUTES = 20

/** A clock time typed as "20:00" or "8:05", read as minutes after midnight; anything else, null. */
export function parseClock(text: string): number | null {
  const m = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(text)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  return h < 24 && min < 60 ? h * 60 + min : null
}

/** Minutes after midnight as a 24-hour clock time, past midnight wrapping round: "20:40", "00:15". */
export function clockWords(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/**
 * When each work begins, given the evening's start and each work's length in milliseconds, with the
 * interval (when there is one) before the work at `intervalBefore`. A work whose start depends on a
 * length not yet known has no time: null, and so does every work after it. With `anchor`, the work
 * sounding now began when the music says it did (11 December 2026): it and everything after it are
 * timed from there, as the evening actually runs; the works before it keep the times planned.
 */
export function startTimes(start: number, lengthsMs: (number | undefined)[], intervalBefore = -1, anchor?: { index: number; at: number }): { starts: (number | null)[]; interval: number | null; ends: number | null } {
  const starts: (number | null)[] = []
  let at: number | null = start
  let interval: number | null = null
  lengthsMs.forEach((ms, i) => {
    if (i === intervalBefore && at !== null && !(anchor && anchor.index >= i)) {
      interval = at
      at += INTERVAL_MINUTES
    }
    if (anchor && i === anchor.index) at = anchor.at
    starts.push(at)
    at = at !== null && ms ? at + ms / 60000 : null
  })
  return { starts, interval, ends: at }
}

/**
 * Where a concert-shaped evening takes its interval, as the index of the work after it: before its
 * last part, when it has two parts or more. Otherwise -1, none.
 */
export function intervalBefore(shape: SittingShape | undefined, partSizes: number[]): number {
  if (shape !== 'concert' || partSizes.length < 2) return -1
  const before = partSizes.slice(0, -1).reduce((n, x) => n + x, 0)
  return before > 0 ? before : -1
}
