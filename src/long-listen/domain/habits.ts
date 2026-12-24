import type { ListeningEvent, Recording } from './types'
import { listeningState } from './listening'
import { isoDateIn } from './week'

/** The events that say music was playing: not "opened", not a reset. */
const PLAYING = new Set<ListeningEvent['kind']>(['play-started', 'listening', 'heard', 'partial'])
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** Long enough to need a sitting of its own. */
export const LONG_MS = 40 * 60_000

export interface Habits {
  /** Days with any listening, read. */
  days: number
  /** The weekdays most listening falls on, when a few clearly lead ("Saturday", "Sunday"). */
  usualDays: string[]
  /** When most listening happens, when one part of the day clearly leads. */
  usualTime?: 'morning' | 'afternoon' | 'evening' | 'late at night'
  /** Works begun and finished, under forty minutes and over. */
  shorter: { begun: number; finished: number }
  longer: { begun: number; finished: number }
  /** The same, said in words: for the Notebook and Stats. */
  lines: string[]
}

function partOfDay(hour: number): NonNullable<Habits['usualTime']> {
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 23) return 'evening'
  return 'late at night'
}

/** Before this hour, listening still belongs to the evening before. */
const DAY_TURNS = 5

/**
 * The listening day an instant belongs to, in the listener's zone: its date, weekday and hour, with
 * the small hours counted to the evening before — Friday 22:00 to 00:30 is one Friday, not a Friday
 * and a Saturday. `hour` runs past 24 then (00:30 is 24), so the evening reads as one stretch.
 */
export function localParts(at: string, timeZone: string): { hour: number; weekday: number; day: string } | undefined {
  const t = new Date(at)
  if (Number.isNaN(t.getTime())) return undefined
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: 'numeric', hourCycle: 'h23', weekday: 'long' }).formatToParts(t)
  const hour = Number(parts.find((p) => p.type === 'hour')?.value)
  const weekday = DAYS.indexOf(parts.find((p) => p.type === 'weekday')?.value ?? '')
  if (weekday < 0 || Number.isNaN(hour)) return undefined
  const date = isoDateIn(t, timeZone)
  if (hour >= DAY_TURNS) return { hour, weekday, day: date }
  const [y, m, d] = date.split('-').map(Number)
  const before = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
  return { hour: hour + 24, weekday: (weekday + 6) % 7, day: before }
}

/**
 * How the listener actually listens, read from the history kept on this
 * device (December 2026): which days, what time of day, and how often a work
 * begun is finished, short and long. Shown to the listener and kept here:
 * never given to the curator (it is Spotify's history) or written to Notion. Undefined until there are eight listening days to
 * read; each part is said only when it is clear.
 */
export function listeningHabits(events: ListeningEvent[], recordings: Recording[], timeZone: string): Habits | undefined {
  const playing = events.filter((e) => PLAYING.has(e.kind) && e.source !== 'manual')
  const byDay = new Map<string, { weekday: number; hours: number[] }>()
  for (const e of playing) {
    const p = localParts(e.at, timeZone)
    if (!p) continue
    const d = byDay.get(p.day) ?? { weekday: p.weekday, hours: [] }
    d.hours.push(p.hour)
    byDay.set(p.day, d)
  }
  const days = byDay.size
  if (days < 8) return undefined

  // Weekdays: those that together hold at least half the listening days, if three or fewer do.
  const perWeekday = DAYS.map((_, i) => [...byDay.values()].filter((d) => d.weekday === i).length)
  const ranked = perWeekday.map((n, i) => ({ n, i })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)
  const picked: { n: number; i: number }[] = []
  let covered = 0
  for (const x of ranked) {
    // A day as busy as the last one taken is taken too: two days level are both "usual", never one by chance.
    const level = picked.length > 0 && x.n === picked[picked.length - 1].n
    if (covered >= days / 2 && !level) break
    picked.push(x)
    covered += x.n
  }
  // Said in the week's order, Monday first: "Saturday and Sunday", never "Sunday and Saturday".
  const usualDays = picked.map((x) => x.i).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((i) => DAYS[i])
  const clearDays = covered >= days / 2 && usualDays.length <= 3

  // Time of day: each listening day counted once, by when it began.
  const starts = [...byDay.values()].map((d) => partOfDay(Math.min(...d.hours) % 24))
  const partCounts = new Map<string, number>()
  for (const part of starts) partCounts.set(part, (partCounts.get(part) ?? 0) + 1)
  const [topPart, topN] = [...partCounts.entries()].sort((a, b) => b[1] - a[1])[0]
  const usualTime = topN / days >= 0.5 ? (topPart as Habits['usualTime']) : undefined

  // Finishing, by length: a work begun (not skipped) and heard through.
  const shorter = { begun: 0, finished: 0 }
  const longer = { begun: 0, finished: 0 }
  for (const r of recordings) {
    const ms = r.spotify?.durationMs
    if (!ms) continue
    const st = listeningState(events, r.id)
    if (st === 'not-started' || st === 'skipped') continue
    const bucket = ms >= LONG_MS ? longer : shorter
    bucket.begun++
    if (st === 'heard') bucket.finished++
  }

  const lines: string[] = []
  if (usualTime) lines.push(`Most listening begins in the ${usualTime === 'late at night' ? 'late night' : usualTime}.`)
  if (clearDays) lines.push(`Listening days are mostly ${usualDays.length === 1 ? usualDays[0] : `${usualDays.slice(0, -1).join(', ')} and ${usualDays[usualDays.length - 1]}`}.`)
  else lines.push('Listening is spread across the week.')
  if (shorter.begun >= 5) lines.push(`Works under forty minutes, once begun, are finished ${share(shorter)}.`)
  if (longer.begun >= 3) lines.push(`Works of forty minutes or more, once begun, are finished ${share(longer)}.`)
  return { days, usualDays: clearDays ? usualDays : [], usualTime, shorter, longer, lines }
}

/** "almost always", "most times", "about half the time", "seldom": words, never a percentage. */
function share({ begun, finished }: { begun: number; finished: number }): string {
  const r = finished / begun
  return r >= 0.9 ? 'almost always' : r >= 0.65 ? 'most times' : r >= 0.4 ? 'about half the time' : 'seldom'
}
