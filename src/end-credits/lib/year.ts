import type { Title } from '../domain'
import { addDays, addMonths, daysApart, longDay, monthName, timeOf } from './days'
import { epKey } from './names'
import { byDay, ENOUGH, inEvenings, timeOfAll, type Seen } from './view'
import { hours, list, plural } from '../../shared/words'

/** Every year together. */
export const ALL = 'all'
export interface Figure { n: string; of: string; more?: string }
export interface Count { id: string; n: number; secs: number }
export interface Review {
  year: string
  /** The days it covers: a diary that began in October says so. */ from: string; to: string; whole: boolean
  seen: Seen[]
  films: Seen[]
  episodes: number
  figures: Figure[]
  /** By episodes, the most first. */ series: { t: Title; n: number; secs: number }[]
  /** What stands out, each a sentence. */ says: string[]
  places: { where: string; n: number }[]
}
export const yearsOf = (seen: Seen[]): string[] => [...new Set(seen.map((s) => s.day.slice(0, 4)))].sort().reverse()
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const weekday = (day: string) => (new Date(`${day}T12:00:00`).getDay() + 6) % 7
const short = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
const dated = (day: string, all: boolean) => (all ? `${short(day)} ${day.slice(0, 4)}` : short(day))

/** The longest run of days with something in each. */
export function longestRun(days: string[]): { n: number; from: string; to: string } | null {
  let [best, now]: [string[], string[]] = [[], []]
  for (const d of [...days].sort()) { now = now.length && addDays(now.at(-1)!, 1) === d ? [...now, d] : [d]; if (now.length > best.length) best = now }
  return best.length ? { n: best.length, from: best[0], to: best.at(-1)! } : null
}

/* ── when, what kind, by whom ────────────────────────────────────────────── */
const tally = (ids: string[], seen: Seen[], of: (s: Seen) => string | null): Count[] => {
  const by = new Map(ids.map((id) => [id, { id, n: 0, secs: 0 }]))
  for (const s of seen) { const c = by.get(of(s) ?? ''); if (c) { c.n += 1; c.secs += (s.t.minutes ?? 0) * 60 } }
  return [...by.values()]
}
/** A month each; for a diary of more than two years, a year each. */
export function byMonth(seen: Seen[], year: string, from: string, to: string): (Count & { name: string; long: string })[] {
  const span = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1
  if (year === ALL && span > 24) {
    const ys = Array.from({ length: Number(to.slice(0, 4)) - Number(from.slice(0, 4)) + 1 }, (_, i) => String(Number(from.slice(0, 4)) + i))
    return tally(ys, seen, (s) => s.day.slice(0, 4)).map((c) => ({ ...c, name: c.id, long: c.id }))
  }
  const ms = year === ALL ? Array.from({ length: span }, (_, i) => addMonths(from.slice(0, 7), i)) : Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
  return tally(ms, seen, (s) => s.day.slice(0, 7)).map((c) => ({ ...c, name: monthName(c.id, 'short').slice(0, 3), long: monthName(c.id) }))
}
export const byWeekday = (seen: Seen[]) => tally(WEEKDAYS, seen, (s) => (s.v.by === 'app' || s.v.about ? null : WEEKDAYS[weekday(s.day)])).map((c) => ({ ...c, name: c.id.slice(0, 3), long: c.id }))
/** The day begins at four, as an evening does not end at midnight. Only what has a time of its own. */
export const byHour = (seen: Seen[]) => tally(Array.from({ length: 24 }, (_, i) => String((i + 4) % 24)), seen, (s) => (timeOf(s.v.at) && !s.v.about ? String(Number(timeOf(s.v.at).slice(0, 2))) : null)).map((c) => ({ ...c, name: c.id, long: `${c.id.padStart(2, '0')}:00 to ${c.id.padStart(2, '0')}:59` }))

const titlesOf = (seen: Seen[]) => [...new Map(seen.map((s) => [s.t.id, s.t])).values()]
/** How many titles have each: a series of forty episodes counts once, or it would drown the films. */
function share(seen: Seen[], of: (t: Title) => string[] | undefined): { id: string; n: number; titles: string[] }[] {
  const by = new Map<string, string[]>()
  for (const t of titlesOf(seen)) for (const x of new Set(of(t) ?? [])) by.set(x, [...(by.get(x) ?? []), t.title])
  return [...by].map(([id, titles]) => ({ id, n: titles.length, titles })).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id))
}
export const genresOf = (seen: Seen[]) => share(seen, (t) => t.details?.genres)
export const countriesOf = (seen: Seen[]) => share(seen, (t) => t.details?.countries)
/** Only those you met more than once. */
export const peopleOf = (seen: Seen[]) => ({ cast: share(seen, (t) => t.details?.cast).filter((p) => p.n > 1), by: share(seen, (t) => t.details?.by).filter((p) => p.n > 1) })
/** How many of these titles were looked up. Below most of them, shares would mislead. */
export const lookedUp = (seen: Seen[]) => { const ts = titlesOf(seen); return ts.length ? ts.filter((t) => t.details?.genres).length / ts.length : 0 }

/* ── what stands out: what no chart beside it shows ─────────────────────────────────────────────────────── */
/** New: watched within this many days of coming out. */
const NEW_DAYS = 30
function standsOut(seen: Seen[], all: Seen[], days: Map<string, Seen[]>, year: string): string[] {
  const says: string[] = []
  const ever = year === ALL
  if (seen.length >= 10) {
    // What the app filled in has the day of the next one, so it says nothing of how much you watched on that day.
    const noted = byDay(seen.filter((s) => s.v.by !== 'app'))
    const busiest = [...noted].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))[0]
    if (busiest?.[1].length >= 3) says.push(`Your busiest day was ${longDay(busiest[0])}${ever ? ` ${busiest[0].slice(0, 4)}` : ''}, with ${list(inEvenings(busiest[1]).map(({ t, of }) => (t.kind === 'film' ? t.title : `${plural(of.length, 'episode')} of ${t.title}`)))}.`)
    const run = longestRun([...days.keys()])
    if (run && run.n >= 4) says.push(`Your longest streak was ${run.n} days in a row, from ${dated(run.from, ever)} to ${dated(run.to, ever)}.`)
    const many = [...noted.values()].filter((d) => inEvenings(d).some((e) => e.t.kind === 'series' && e.of.length >= 3)).length
    if (many >= 2) says.push(`On ${many} days you watched three or more episodes of the same series.`)
    const known = seen.filter((s) => s.v.released)
    const fresh = known.filter((s) => { const d = daysApart(s.v.released!, s.day); return d >= -3 && d <= NEW_DAYS })
    if (known.length >= seen.length * ENOUGH && fresh.length) says.push(`${Math.round((fresh.length / known.length) * 100)}% of what you watched was new, out for less than a month.`)
  }
  const thing = (s: Seen) => `${s.t.id} ${s.v.season === undefined ? '' : epKey(s.v.season, s.v.episode!)}`
  const before = new Set<string>()
  const twice: Seen[] = []
  for (const s of all) { const k = thing(s); if ((ever || s.day.startsWith(year)) && before.has(k)) twice.push(s); before.add(k) }
  const films2 = [...new Set(twice.filter((s) => s.t.kind === 'film').map((s) => s.t.title))]
  if (films2.length) says.push(`You rewatched ${films2.length > 4 ? `${films2.length} movies` : list(films2)}.`)
  return says
}
export function reviewOf(all: Seen[], year: string, today: string): Review {
  const ever = year === ALL
  const seen = ever ? all : all.filter((s) => s.day.startsWith(year))
  const first = all[0]?.day ?? today
  const from = ever || first > `${year}-01-01` ? first : `${year}-01-01`
  const to = ever || today < `${year}-12-31` ? today : `${year}-12-31`
  const whole = !ever && from === `${year}-01-01` && to === `${year}-12-31`
  const days = byDay(seen)
  const films = seen.filter((s) => s.t.kind === 'film')
  const eps = seen.filter((s) => s.t.kind === 'series')
  const count = new Map<string, { t: Title; n: number; secs: number }>()
  for (const s of eps) { const c = count.get(s.t.id) ?? { t: s.t, n: 0, secs: 0 }; c.n += 1; c.secs += (s.t.minutes ?? 0) * 60; count.set(s.t.id, c) }
  const series = [...count.values()].sort((a, b) => b.n - a.n || a.t.title.localeCompare(b.t.title))
  const { secs, known } = timeOfAll(seen)
  const span = Math.max(1, daysApart(from, to) + 1)
  // Against the year before, if the diary has all of that one.
  const was = !ever && whole && first <= `${Number(year) - 1}-01-01` ? all.filter((s) => s.day.startsWith(String(Number(year) - 1))) : []
  const against = (now: number, then: number, of: string) => (was.length && now !== then ? `${Math.abs(now - then)}${of} ${now > then ? 'more' : 'fewer'} than in ${Number(year) - 1}` : undefined)
  const figures: Figure[] = !seen.length ? [] : [
    { n: String(films.length), of: films.length === 1 ? 'movie' : 'movies', more: against(films.length, was.filter((s) => s.t.kind === 'film').length, '') },
    { n: String(eps.length), of: eps.length === 1 ? 'episode' : 'episodes', more: series.length ? `of ${plural(series.length, 'series', 'series')}` : undefined },
    { n: String(days.size), of: days.size === 1 ? 'evening' : 'evenings', more: `of ${span} days` },
    ...(known >= seen.length * ENOUGH ? [{ n: String(Math.round(secs / 3600)), of: 'hours', more: known < seen.length * 0.95 ? `for ${known} of ${seen.length}, where the running time is known` : against(Math.round(secs / 3600), Math.round(timeOfAll(was).secs / 3600), ' h') ?? `${hours(secs / span)} a day` }] : []),
  ]
  const at = new Map<string, number>()
  for (const s of seen) if (s.v.where) at.set(s.v.where, (at.get(s.v.where) ?? 0) + 1)
  return {
    year, from, to, whole, seen, films, episodes: eps.length, figures, series, says: standsOut(seen, all, days, year),
    places: [...at].map(([where, n]) => ({ where, n })).sort((a, b) => b.n - a.n),
  }
}
