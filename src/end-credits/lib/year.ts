import type { Title } from '../domain'
import { addDays, daysApart, longDay, timeOf } from './days'
import { epKey } from './names'
import { byDay, ENOUGH, inEvenings, timeOfAll, type Item, type Seen } from './view'
import { hours, list, plural } from '../../shared/words'

export interface Figure { n: string; of: string; more?: string }
export interface Review {
  year: string
  /** The days it covers: a diary that began in October says so. */ from: string; to: string; whole: boolean
  films: Seen[]
  episodes: number
  figures: Figure[]
  /** By episodes, the most first. */ series: { t: Title; n: number }[]
  /** Series you came to the end of. */ ended: Item[]
  days: Map<string, Seen[]>
  /** What stands out, each a sentence. */ says: string[]
  places: { where: string; n: number }[]
}
export const yearsOf = (seen: Seen[]): string[] => [...new Set(seen.map((s) => s.day.slice(0, 4)))].sort().reverse()
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const short = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })

/** The longest run of days with something in each. */
export function longestRun(days: string[]): { n: number; from: string; to: string } | null {
  let [best, now]: [string[], string[]] = [[], []]
  for (const d of [...days].sort()) { now = now.length && addDays(now.at(-1)!, 1) === d ? [...now, d] : [d]; if (now.length > best.length) best = now }
  return best.length ? { n: best.length, from: best[0], to: best.at(-1)! } : null
}
export function reviewOf(all: Seen[], items: Item[], year: string, today: string): Review {
  const seen = all.filter((s) => s.day.startsWith(year))
  const first = all[0]?.day ?? today
  const from = first > `${year}-01-01` ? first : `${year}-01-01`
  const to = today < `${year}-12-31` ? today : `${year}-12-31`
  const whole = from === `${year}-01-01` && to === `${year}-12-31`
  const days = byDay(seen)
  const films = seen.filter((s) => s.t.kind === 'film')
  const eps = seen.filter((s) => s.t.kind === 'series')
  const count = new Map<string, { t: Title; n: number }>()
  for (const s of eps) { const c = count.get(s.t.id); if (c) c.n += 1; else count.set(s.t.id, { t: s.t, n: 1 }) }
  const series = [...count.values()].sort((a, b) => b.n - a.n || a.t.title.localeCompare(b.t.title))
  const ended = items.filter((i) => i.t.kind === 'series' && i.state === 'seen' && i.last?.startsWith(year)).sort((a, b) => a.last!.localeCompare(b.last!))
  const { secs, known } = timeOfAll(seen)
  const span = Math.max(1, daysApart(from, to) + 1)
  const figures: Figure[] = !seen.length ? [] : [
    { n: String(films.length), of: films.length === 1 ? 'film' : 'films' },
    { n: String(eps.length), of: eps.length === 1 ? 'episode' : 'episodes', more: series.length ? `of ${plural(series.length, 'series', 'series')}` : undefined },
    { n: String(days.size), of: days.size === 1 ? 'evening' : 'evenings', more: `of ${span} days` },
    ...(known >= seen.length * ENOUGH ? [{ n: String(Math.round(secs / 3600)), of: 'hours', more: known < seen.length ? `for the ${known} of ${seen.length} with a known running time` : `${hours(secs / span)} a day` }] : []),
  ]

  const says: string[] = []
  if (seen.length >= 10) {
    const top = series[0]
    if (top && top.n >= 5) says.push(`${top.t.title} took the most evenings with you: ${plural(top.n, 'episode')} on ${plural(new Set(eps.filter((s) => s.t.id === top.t.id).map((s) => s.day)).size, 'day')}.`)
    const busiest = [...days].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))[0]
    if (busiest[1].length >= 3) says.push(`The fullest day was ${longDay(busiest[0])}, with ${list(inEvenings(busiest[1]).map(({ t, of }) => (t.kind === 'film' ? t.title : `${plural(of.length, 'episode')} of ${t.title}`)))}.`)
    const run = longestRun([...days.keys()])
    if (run && run.n >= 4) says.push(`The longest run was ${run.n} days in a row, from ${short(run.from)} to ${short(run.to)}.`)
    const months = new Map<string, number>()
    for (const s of seen) months.set(s.day.slice(0, 7), (months.get(s.day.slice(0, 7)) ?? 0) + 1)
    if (months.size >= 3) {
      const m = [...months].sort((a, b) => b[1] - a[1])
      if (m[0][1] > m[1][1]) says.push(`You watched most in ${new Date(`${m[0][0]}-15T12:00:00`).toLocaleDateString('en-GB', { month: 'long' })}.`)
    }
    // A day of the week only says something once there are enough weeks.
    const week = Array<number>(7).fill(0)
    for (const d of days.keys()) week[new Date(`${d}T12:00:00`).getDay()] += 1
    const most = week.indexOf(Math.max(...week))
    if (span >= 60 && week[most] >= (days.size / 7) * 1.25) says.push(`${WEEKDAYS[most]} is your evening for it: ${week[most]} of the ${days.size}.`)
    const late = seen.filter((s) => { const h = timeOf(s.v.at); return h && (Number(h.slice(0, 2)) >= 23 || Number(h.slice(0, 2)) < 4) })
    const timed = seen.filter((s) => timeOf(s.v.at))
    if (timed.length >= 20 && late.length >= timed.length * 0.2) says.push(`One in ${Math.max(2, Math.round(timed.length / late.length))} ended after eleven at night.`)
  }
  const thing = (s: Seen) => `${s.t.id} ${s.v.season === undefined ? '' : epKey(s.v.season, s.v.episode!)}`
  const before = new Map<string, number>()
  const twice: Seen[] = []
  for (const s of all) { const k = thing(s); if (s.day.startsWith(year) && before.has(k)) twice.push(s); before.set(k, 1) }
  const films2 = [...new Set(twice.filter((s) => s.t.kind === 'film').map((s) => s.t.title))]
  if (films2.length) says.push(`You went back to ${films2.length > 4 ? `${films2.length} films` : list(films2)}.`)

  const at = new Map<string, number>()
  for (const s of seen) if (s.v.where) at.set(s.v.where, (at.get(s.v.where) ?? 0) + 1)
  return { year, from, to, whole, films, episodes: eps.length, figures, series, ended, days, says, places: [...at].map(([where, n]) => ({ where, n })).sort((a, b) => b.n - a.n) }
}
