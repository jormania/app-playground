import { foldText } from '../../shared/text'
import type { Library, Mark, Title, Viewing } from '../domain'
import { dayOf, daysApart } from './days'
import { epKey, epWords } from './names'

/** Not touched for this long, a series has been left, until you say otherwise. */
export const QUIET_DAYS = 60
/** Stopped this early, a film was only looked at. */
export const A_LOOK = 5

export type State = 'watching' | 'seen' | 'left' | 'dropped' | 'waiting'
export interface Cell { season: number; episode: number; key: string; state: 'seen' | 'told' | 'skipped' | 'missing'; viewings: Viewing[] }
export interface Season { n: number; cells: Cell[] }
/** A title with everything that follows from its viewings. */
export interface Item {
  t: Title
  viewings: Viewing[]
  state: State
  /** The day of the last viewing. */ last?: string
  /** How much of it you've seen, 0 to 1. Unknown where Trakt never said how many episodes there are. */ part?: number
  seasons: Season[]
  /** Different episodes seen, specials left out. */ seen: number
  missing: Cell[]
  /** The last episode you watched. */ at?: Viewing
  /** Days since. */ quiet?: number
}
const counts = (v: Viewing) => !v.out && !v.gone
const byTime = (a: Viewing, b: Viewing) => a.at.localeCompare(b.at) || (a.season ?? 0) - (b.season ?? 0) || (a.episode ?? 0) - (b.episode ?? 0)

/**
 * The seasons as far as you got. Between the first episode you watched and the last, one that isn't in the diary is missing:
 * you skipped it, or it wasn't noted. What came before the first says nothing, since the diary has a beginning too.
 */
function seasonsOf(vs: Viewing[], marks: Record<string, Mark>): Season[] {
  const by = new Map<number, Map<number, Viewing[]>>()
  const at = (s: number) => { if (!by.has(s)) by.set(s, new Map()); return by.get(s)! }
  for (const v of vs) if (v.season !== undefined && v.episode !== undefined) at(v.season).set(v.episode, [...(at(v.season).get(v.episode) ?? []), v])
  const told = Object.keys(marks).map((k) => k.split('x').map(Number))
  for (const [s, e] of told) if (!at(s).has(e)) at(s).set(e, [])
  const numbers = [...by.keys()].sort((a, b) => a - b)
  const first = numbers.find((n) => n > 0)
  return numbers.map((n) => {
    const eps = at(n)
    const seen = [...eps.keys()].sort((a, b) => a - b)
    const from = n === 0 || n === first ? seen[0] : Math.min(1, seen[0])
    // Specials have no order to be watched in.
    const list = n === 0 ? seen : Array.from({ length: seen.at(-1)! - from + 1 }, (_, i) => from + i)
    return { n, cells: list.map((e): Cell => { const [key, v] = [epKey(n, e), eps.get(e) ?? []]; return { season: n, episode: e, key, viewings: v, state: v.length ? 'seen' : marks[key] === 'seen' ? 'told' : marks[key] === 'skipped' ? 'skipped' : 'missing' } }) }
  })
}
export function itemOf(t: Title, all: Viewing[], today: string): Item {
  const viewings = all.filter(counts).sort(byTime)
  const at = viewings.at(-1)
  const last = at && dayOf(at.at)
  const quiet = last ? Math.max(0, daysApart(last, today)) : undefined
  const base = { t, viewings, last, quiet }
  if (t.kind === 'film') {
    const state: State = viewings.length ? 'seen' : t.mine.says === 'dropped' ? 'dropped' : t.left && t.left.percent >= A_LOOK ? 'left' : 'waiting'
    return { ...base, state, seasons: [], seen: 0, missing: [], part: viewings.length ? 1 : t.left ? t.left.percent / 100 : undefined }
  }
  const seasons = seasonsOf(viewings, t.mine.marks ?? {})
  const cells = seasons.filter((s) => s.n > 0).flatMap((s) => s.cells)
  const seen = cells.filter((c) => c.state === 'seen' || c.state === 'told').length
  const missing = cells.filter((c) => c.state === 'missing')
  const through = cells.length
  const all_ = !!t.aired && through >= t.aired
  const state: State = t.mine.says === 'dropped' ? 'dropped' : !viewings.length ? (t.left ? 'left' : 'waiting') : all_ ? 'seen' : t.mine.says === 'watching' || quiet! < QUIET_DAYS ? 'watching' : 'left'
  return { ...base, at, state, seasons, seen, missing, part: t.aired ? Math.min(1, seen / t.aired) : undefined }
}
export function itemsOf(lib: Library, today: string): Item[] {
  const by = new Map<string, Viewing[]>()
  for (const v of lib.viewings) { const l = by.get(v.title); if (l) l.push(v); else by.set(v.title, [v]) }
  return lib.titles.filter((t) => !t.gone).map((t) => itemOf(t, by.get(t.id) ?? [], today))
}
export const latestFirst = (a: Item, b: Item) => (b.last ?? '').localeCompare(a.last ?? '') || (b.at?.at ?? '').localeCompare(a.at?.at ?? '') || a.t.title.localeCompare(b.t.title)
export const STATE_NAME: Record<State, string> = { watching: 'Watching', seen: 'Seen', left: 'Left open', dropped: 'Dropped', waiting: 'Not started' }
/** How far you are, in words. */
export function standing(i: Item): string {
  const { t, state, seen } = i
  if (t.kind === 'film') return state === 'seen' ? (i.viewings.length > 1 ? `Seen ${i.viewings.length} times` : 'Seen') : state === 'waiting' ? 'Not seen yet' : `${state === 'dropped' ? 'Dropped' : 'Stopped'}${t.left ? ` at ${t.left.percent}%` : ''}`
  if (!i.viewings.length) return state === 'dropped' ? 'Dropped' : t.left?.season !== undefined ? `Stopped ${t.left.percent}% into ${epWords(t.left.season, t.left.episode!)}` : 'Not started'
  const of = t.aired ? `${seen} of ${t.aired} episodes` : `${seen} ${seen === 1 ? 'episode' : 'episodes'}`
  return state === 'seen' && !i.missing.length && seen >= (t.aired ?? Infinity) ? `All ${t.aired} episodes` : of
}

/* ── the diary, day by day ───────────────────────────────────────────────── */
export interface Seen { v: Viewing; t: Title; day: string }
/** Everything that counts, the oldest first. */
export function diaryOf(lib: Library): Seen[] {
  const titles = new Map(lib.titles.map((t) => [t.id, t]))
  return lib.viewings.filter(counts).flatMap((v) => { const t = titles.get(v.title); return t ? [{ v, t, day: dayOf(v.at) }] : [] }).sort((a, b) => a.day.localeCompare(b.day) || byTime(a.v, b.v))
}
export function byDay(seen: Seen[]): Map<string, Seen[]> {
  const out = new Map<string, Seen[]>()
  for (const s of seen) { const l = out.get(s.day); if (l) l.push(s); else out.set(s.day, [s]) }
  return out
}
/** A day's viewings by title, so that five episodes in a row are one line. */
export function inEvenings(seen: Seen[]): { t: Title; of: Seen[] }[] {
  const out: { t: Title; of: Seen[] }[] = []
  for (const s of seen) { const was = out.find((x) => x.t.id === s.t.id); if (was) was.of.push(s); else out.push({ t: s.t, of: [s] }) }
  return out
}
/** "S1 E3 to E5", or each by itself where they don't follow one another. */
export function runOf(vs: Viewing[]): string {
  const eps = vs.filter((v) => v.season !== undefined).sort(byEpisode)
  const runs: Viewing[][] = []
  for (const v of eps) { const r = runs.at(-1); const p = r?.at(-1); if (p && p.season === v.season && v.episode! - p.episode! <= 1 && v.season !== 0) r!.push(v); else runs.push([v]) }
  return runs.map((r) => { const [a, z] = [r[0], r.at(-1)!]; return a.episode === z.episode ? epWords(a.season!, a.episode!) : `${epWords(a.season!, a.episode!)} to E${z.episode}` }).join(', ')
}
const byEpisode = (a: Viewing, b: Viewing) => a.season! - b.season! || a.episode! - b.episode!

/** How long these took, as far as running times are known. */
export function timeOfAll(seen: Seen[]): { secs: number; known: number } {
  let [secs, known] = [0, 0]
  for (const { t } of seen) if (t.minutes) { secs += t.minutes * 60; known += 1 }
  return { secs, known }
}
/** Below this share of known running times, a sum of hours would only mislead. */
export const ENOUGH = 0.6

/* ── finding ─────────────────────────────────────────────────────────────── */
export type Sort = 'recent' | 'title' | 'most' | 'year'
export interface Filter { query: string; kind: '' | 'film' | 'series'; state: '' | State; where: string; only: '' | 'gaps' | 'stremio' | 'again'; sort: Sort }
export const NO_FILTER: Filter = { query: '', kind: '', state: '', where: '', only: '', sort: 'recent' }
export const asFilter = (x: unknown): Filter => (x && typeof x === 'object' ? { ...NO_FILTER, ...(x as Partial<Filter>) } : NO_FILTER)
/** The same thing on two evenings or more. */
export const again = (i: Item) => (i.t.kind === 'film' ? i.viewings.length > 1 : i.seasons.some((s) => s.cells.some((c) => c.viewings.length > 1)))
export function find(items: Item[], f: Filter): Item[] {
  const words = foldText(f.query).split(/\s+/).filter(Boolean)
  const hit = items.filter((i) => {
    if (f.kind && i.t.kind !== f.kind) return false
    if (f.state && i.state !== f.state) return false
    if (f.where && !i.viewings.some((v) => v.where === f.where)) return false
    if (f.only === 'gaps' && !i.missing.length) return false
    if (f.only === 'stremio' && !i.t.stremio?.library) return false
    if (f.only === 'again' && !again(i)) return false
    if (!words.length) return true
    const hay = foldText([i.t.title, i.t.year, i.t.mine.note, ...i.viewings.flatMap((v) => [v.name, v.where])].filter(Boolean).join(' '))
    return words.every((w) => hay.includes(w))
  })
  const order: Record<Sort, (a: Item, b: Item) => number> = {
    recent: latestFirst, title: (a, b) => a.t.title.localeCompare(b.t.title, 'en', { ignorePunctuation: true }),
    most: (a, b) => b.viewings.length - a.viewings.length || latestFirst(a, b), year: (a, b) => (b.t.year ?? 0) - (a.t.year ?? 0) || latestFirst(a, b),
  }
  return hit.sort(order[f.sort])
}
/** Places you went to, the most visited first. */
export function placesOf(lib: Library): string[] {
  const n = new Map<string, number>()
  for (const v of lib.viewings) if (counts(v) && v.where) n.set(v.where, (n.get(v.where) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([w]) => w)
}
