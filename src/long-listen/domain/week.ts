import type { ISODate, WeekKey } from './types'

/**
 * The listening week: Monday to Sunday, ISO-numbered, in the listener's own
 * time zone. Never the device's — the phone may be abroad, or set to another
 * zone; a Sunday-night listen in Bucharest belongs to the Bucharest week
 * either way. The zone is a setting, defaulting to Bucharest.
 *
 * Everything here works on a civil date (year, month, day) taken out of an
 * instant with Intl, then does plain calendar arithmetic in UTC, where there
 * are no daylight-saving gaps to trip over.
 */
export const DEFAULT_TIME_ZONE = 'Europe/Bucharest'

export interface CivilDate {
  year: number
  month: number // 1-12
  day: number
}

/** The calendar date `instant` falls on in `timeZone`. */
export function civilDateIn(instant: Date, timeZone: string): CivilDate {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  return { year: get('year'), month: get('month'), day: get('day') }
}

/** Today's date in `timeZone`, as YYYY-MM-DD. */
export function isoDateIn(instant: Date, timeZone: string): ISODate {
  const { year, month, day } = civilDateIn(instant, timeZone)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` as ISODate
}

function toUtc({ year, month, day }: CivilDate): number {
  return Date.UTC(year, month - 1, day)
}

function fromUtc(ms: number): CivilDate {
  const d = new Date(ms)
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }
}

export function isoDate(c: CivilDate): ISODate {
  return `${c.year}-${String(c.month).padStart(2, '0')}-${String(c.day).padStart(2, '0')}`
}

const DAY = 86_400_000

/** ISO weekday, Monday = 1 … Sunday = 7. */
function isoWeekday(c: CivilDate): number {
  const dow = new Date(toUtc(c)).getUTCDay()
  return dow === 0 ? 7 : dow
}

export interface ListeningWeek {
  key: WeekKey
  startsOn: ISODate
  endsOn: ISODate
  /** "5–11 October 2026" */
  label: string
  number: number
  isoYear: number
}

/** The ISO week a civil date belongs to. */
export function weekOfDate(c: CivilDate): ListeningWeek {
  const monday = toUtc(c) - (isoWeekday(c) - 1) * DAY
  const thursday = monday + 3 * DAY
  const isoYear = new Date(thursday).getUTCFullYear()
  const jan4 = Date.UTC(isoYear, 0, 4)
  const jan4Monday = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY
  const number = Math.round((monday - jan4Monday) / (7 * DAY)) + 1
  const start = fromUtc(monday)
  const end = fromUtc(monday + 6 * DAY)
  return {
    key: `${isoYear}-W${String(number).padStart(2, '0')}`,
    startsOn: isoDate(start),
    endsOn: isoDate(end),
    label: weekLabel(start, end),
    number,
    isoYear,
  }
}

/** The listening week `instant` falls in, in `timeZone`. */
export function weekOf(instant: Date, timeZone: string = DEFAULT_TIME_ZONE): ListeningWeek {
  return weekOfDate(civilDateIn(instant, timeZone))
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function weekLabel(start: CivilDate, end: CivilDate): string {
  if (start.year !== end.year) {
    return `${start.day} ${MONTHS[start.month - 1]} ${start.year} – ${end.day} ${MONTHS[end.month - 1]} ${end.year}`
  }
  if (start.month !== end.month) {
    return `${start.day} ${MONTHS[start.month - 1]} – ${end.day} ${MONTHS[end.month - 1]} ${end.year}`
  }
  return `${start.day}–${end.day} ${MONTHS[start.month - 1]} ${end.year}`
}

/**
 * The week in a few letters, for the masthead (26 December 2026): "21–27 Dec", "29 Dec – 4 Jan". The year is the
 * week's own, so it is left out; the full label stays everywhere else.
 */
export function weekShortLabel(week: Pick<ListeningWeek, 'startsOn' | 'endsOn'>): string {
  const [, sm, sd] = week.startsOn.split('-').map(Number)
  const [, em, ed] = week.endsOn.split('-').map(Number)
  const mon = (m: number) => MONTHS[m - 1].slice(0, 3)
  return sm === em ? `${sd}–${ed} ${mon(sm)}` : `${sd} ${mon(sm)} – ${ed} ${mon(em)}`
}

/** Parse `2026-W41` back into its week. */
export function weekFromKey(key: WeekKey): ListeningWeek {
  const m = /^(\d{4})-W(\d{2})$/.exec(key)
  if (!m) throw new Error(`Not a week key: ${key}`)
  const isoYear = Number(m[1])
  const n = Number(m[2])
  const jan4 = Date.UTC(isoYear, 0, 4)
  const jan4Monday = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY
  return weekOfDate(fromUtc(jan4Monday + (n - 1) * 7 * DAY))
}

/** The listening week after `week`: the one a week's "next week" means. */
export function weekAfter(week: ListeningWeek): ListeningWeek {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(week.endsOn)
  if (!m) throw new Error(`Not a date: ${week.endsOn}`)
  return weekOfDate(fromUtc(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + DAY))
}

/** Whole weeks from `a` to `b` (positive when b is later). */
export function weeksBetween(a: WeekKey, b: WeekKey): number {
  const sa = Date.parse(`${weekFromKey(a).startsOn}T00:00:00Z`)
  const sb = Date.parse(`${weekFromKey(b).startsOn}T00:00:00Z`)
  return Math.round((sb - sa) / (7 * DAY))
}

/**
 * The journey's first week: the earliest of the weeks kept (and of `also`, the
 * week now, so a listener with none yet is in week one). Week keys sort as text.
 */
export function firstWeekKey(weekKeys: WeekKey[], also: WeekKey): WeekKey {
  return [...weekKeys, also].reduce((a, b) => (b < a ? b : a))
}

/**
 * A week counted from the journey's start, the first being 1: "Week 3", not
 * the calendar's week 46. Undefined for a week before the journey began (a
 * concert entered from earlier, say), which has a date and no number.
 */
export function journeyWeekNumber(first: WeekKey, key: WeekKey): number | undefined {
  const n = weeksBetween(first, key) + 1
  return n >= 1 ? n : undefined
}

/** "six weeks ago", "last week", "in March" — how the curator speaks about time. */
export function sinceWords(then: WeekKey, now: WeekKey): string {
  const n = weeksBetween(then, now)
  if (n <= 0) return 'this week'
  if (n === 1) return 'last week'
  if (n < 9) return `${['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][n]} weeks ago`
  // A week belongs to the month and year of its Thursday (ISO's own rule): week 1 can start in December.
  const thursday = (key: WeekKey) => { const [y, m, d] = weekFromKey(key).startsOn.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + 3)) }
  const t = thursday(then)
  const y = t.getUTCFullYear()
  const mo = t.getUTCMonth() + 1
  const nowYear = thursday(now).getUTCFullYear()
  return y === nowYear ? `in ${MONTHS[mo - 1]}` : `in ${MONTHS[mo - 1]} ${y}`
}

/**
 * Is `zone` a place's time zone this runtime understands — "Europe/Bucharest",
 * or UTC? A fixed offset ("+02:00", "Etc/GMT-2", "EET") is refused: it knows
 * nothing of summer time, and half the year every day would turn an hour late.
 */
export function isValidTimeZone(zone: string): boolean {
  const z = zone.trim()
  if (!/^utc$/i.test(z) && (!/^[A-Za-z]+\/[A-Za-z0-9_+\-/]+$/.test(z) || /^Etc\//i.test(z))) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: z })
    return true
  } catch {
    return false
  }
}

/**
 * The runtime's own name for a zone that passes `isValidTimeZone`, or null.
 * What is stored is this, never what was typed: "Europe/London " passes the
 * check trimmed, and kept untrimmed it would throw in every date on every page.
 */
export function canonicalTimeZone(zone: string): string | null {
  if (!isValidTimeZone(zone)) return null
  return new Intl.DateTimeFormat('en', { timeZone: zone.trim() }).resolvedOptions().timeZone
}
