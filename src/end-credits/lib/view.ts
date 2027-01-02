import { foldText } from '../../shared/text'
import type { Left, Library, Title, Viewing } from '../domain'
import { tickedUpTo, ticksOf } from './caught'
import { dayOf, daysApart } from './days'
import { anyOrder } from './infer'
import { epKey, epOf, epWords } from './names'

/** Not touched for this long, a series has been left, until you say otherwise. */
export const QUIET_DAYS = 60
/** Stopped this early, a film was only looked at. */
export const A_LOOK = 10

export type State = 'watching' | 'seen' | 'left' | 'dropped' | 'waiting'
export interface Cell { season: number; episode: number; key: string; /** `before`: you were further on in that season when the diary began. `missing`: of a season you had begun, and not filled in. `unseen`: of one you said nothing of. `ticked`: marked as watched in Stremio, on a day nobody knows. */ state: 'seen' | 'filled' | 'told' | 'ticked' | 'skipped' | 'before' | 'missing' | 'unseen'; viewings: Viewing[] }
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
  /** Those the app filled in. */ filled: Cell[]
  /** How many come before the first one in the diary, in its season, and are taken as watched. */ before: number
  /** Where you stopped, if that still says something. */ stopped?: Left
  /** The next one to watch, if it is out. */ next?: string
  /** The last episode you watched. */ at?: Viewing
  /** Days since. */ quiet?: number
}
const counts = (v: Viewing) => !v.out && !v.gone
const byTime = (a: Viewing, b: Viewing) => a.at.localeCompare(b.at) || (a.season ?? 0) - (b.season ?? 0) || (a.episode ?? 0) - (b.episode ?? 0)

/**
 * The seasons as far as you got. What lies between two you watched in one season is filled in by then (`lib/infer.ts`), and what
 * came before the first, in that season, is taken as watched before the diary began. Of a series made to be picked from, neither.
 * Of an earlier season only what you marked, or Stremio has: somebody may well begin with the eleventh.
 */
function seasonsOf(t: Title, vs: Viewing[]): Season[] {
  const marks = t.mine.marks ?? {}
  const by = new Map<number, Map<number, Viewing[]>>()
  const at = (s: number) => { if (!by.has(s)) by.set(s, new Map()); return by.get(s)! }
  for (const v of vs) if (v.season !== undefined && v.episode !== undefined) at(v.season).set(v.episode, [...(at(v.season).get(v.episode) ?? []), v])
  for (const [s, e] of Object.keys(marks).map(epOf)) if (!at(s).has(e)) at(s).set(e, [])
  const ticks = ticksOf(t.stremio?.ticks)
  const ticked = new Set(ticks?.eps.map((e) => epKey(ticks.season, e)))
  for (const e of ticks?.eps ?? []) if (!at(ticks!.season).has(e)) at(ticks!.season).set(e, [])
  const loose = anyOrder(t, vs)
  const noted = [...new Set([...vs.map((v) => v.season ?? 0), ticks?.season ?? 0])].filter((n) => n > 0).sort((a, b) => a - b)
  const last = Math.max(0, ...by.keys())
  const first = noted[0]
  const upTo = tickedUpTo(t)
  // The seasons before are there too, where it is known how long they were.
  if (!loose && last && t.details?.seasons) for (let s = 1; s < last; s++) at(s)
  return [...by.keys()].sort((a, b) => a - b).map((n) => {
    const eps = at(n)
    const seen = [...eps.keys()].sort((a, b) => a - b)
    const end = Math.max(seen.at(-1) ?? 0, n < last ? t.details?.seasons?.[n - 1] ?? 0 : 0)
    // Specials have no order to be watched in.
    const list = n === 0 || loose ? seen : Array.from({ length: end }, (_, i) => i + 1)
    const begun = eps.size > 0 && seen.some((e) => eps.get(e)!.length)
    const from = n === first ? Math.min(...vs.filter((v) => v.season === n).map((v) => v.episode!), ...(ticks?.season === n ? ticks.eps : []), Infinity) : 0
    return { n, cells: list.map((e): Cell => {
      const [key, v] = [epKey(n, e), eps.get(e) ?? []]
      return { season: n, episode: e, key, viewings: v, state: v.length ? (v.every((x) => x.by === 'app') ? 'filled' : 'seen') : marks[key] === 'seen' ? 'told' : marks[key] === 'skipped' ? 'skipped' : ticked.has(key) || (n > 0 && n < upTo) ? 'ticked' : e < from ? 'before' : begun ? 'missing' : 'unseen' }
    }) }
  }).filter((s) => s.cells.length)
}
/** The one after this, if it has been broadcast. */
function after(t: Title, [s, e]: [number, number]): string | undefined {
  const by = t.details?.seasons
  if (!by) return undefined
  return e < (by[s - 1] ?? 0) ? epKey(s, e + 1) : by[s] ? epKey(s + 1, 1) : undefined
}
export function itemOf(t: Title, all: Viewing[], today: string): Item {
  const viewings = all.filter(counts).sort(byTime)
  const at = viewings.at(-1)
  const last = at && dayOf(at.at)
  const quiet = last ? Math.max(0, daysApart(last, today)) : undefined
  const look = !!t.left && t.left.percent < A_LOOK
  const base = { t, viewings, last, quiet }
  if (t.kind === 'film') {
    // Seen, if only Stremio knows of it.
    const state: State = viewings.length ? 'seen' : t.mine.says === 'dropped' ? 'dropped' : t.stremio?.watched ? 'seen' : t.left && !look ? 'left' : 'waiting'
    return { ...base, state, seasons: [], seen: 0, filled: [], before: 0, stopped: state === 'seen' || look ? undefined : t.left, part: state === 'seen' ? 1 : t.left ? t.left.percent / 100 : undefined }
  }
  const seasons = seasonsOf(t, viewings)
  const cells = seasons.filter((s) => s.n > 0).flatMap((s) => s.cells)
  const loose = anyOrder(t, viewings)
  const done = cells.filter((c) => c.state !== 'missing' && c.state !== 'unseen' && c.state !== 'skipped')
  // How far you are is the furthest one watched, not the latest.
  const far = done.at(-1)
  const next = loose ? undefined : far && after(t, [far.season, far.episode])
  const through = loose ? done.length : cells.filter((c) => c.state !== 'unseen').length
  // Of the seasons before its latest Stremio only says how many episodes were watched, and not which.
  const ticked = t.stremio?.ticked ?? 0
  const seen = Math.max(done.length, Math.min(ticked, t.aired ?? ticked))
  // Marked there as a whole: it has it under Watched, without a single episode.
  const whole = !viewings.length && !seen && !!t.stremio?.plays && !t.stremio.percent && !t.left
  const ended = whole || (ticked > 0 && !!t.aired && ticked >= t.aired) || !!far && !!t.aired && (t.details?.seasons && !loose ? !next : through >= t.aired)
  // A place you passed since, or only looked at, says nothing any more.
  const stopped = t.left && !look && !(far && t.left.season !== undefined && (t.left.season < far.season || (t.left.season === far.season && t.left.episode! <= far.episode))) ? t.left : undefined
  const state: State = t.mine.says === 'dropped' ? 'dropped' : !viewings.length && !seen && !whole ? (stopped ? 'left' : 'waiting') : ended ? 'seen' : t.mine.says === 'watching' || (quiet ?? QUIET_DAYS) < QUIET_DAYS ? 'watching' : 'left'
  return {
    ...base, at, state, seasons, seen, filled: cells.filter((c) => c.state === 'filled'), before: cells.filter((c) => c.state === 'before').length, stopped, next,
    part: t.aired ? Math.min(1, seen / t.aired) : undefined,
  }
}
export function itemsOf(lib: Library, today: string): Item[] {
  const by = new Map<string, Viewing[]>()
  for (const v of lib.viewings) { const l = by.get(v.title); if (l) l.push(v); else by.set(v.title, [v]) }
  return lib.titles.filter((t) => !t.gone).map((t) => itemOf(t, by.get(t.id) ?? [], today))
}
export const latestFirst = (a: Item, b: Item) => (b.last ?? '').localeCompare(a.last ?? '') || (b.at?.at ?? '').localeCompare(a.at?.at ?? '') || a.t.title.localeCompare(b.t.title)
/** How it stands with you, in words. The same everywhere it is said, and nothing on whether more will come: nobody knows, until an episode has a date. */
export function standing(i: Item): string {
  const { t, state, seen, stopped: p } = i
  const into = p?.season !== undefined ? ` of ${epWords(p.season, p.episode!)}` : ''
  if (t.kind === 'film' || !seen) {
    if (state === 'seen') return i.viewings.length > 1 ? `Watched ${i.viewings.length} times` : 'Watched'
    if (state === 'dropped') return p ? `Dropped at ${p.percent}%${into}` : 'Dropped'
    return p ? `${p.percent}%${into} watched` : 'Not watched'
  }
  const of = t.aired ? `${seen} of ${t.aired} episodes` : `${seen} ${seen === 1 ? 'episode' : 'episodes'}`
  if (state === 'dropped') return `Dropped after ${of}`
  if (state === 'seen' && seen >= (t.aired ?? Infinity)) return t.aired === 1 ? 'Watched' : `All ${t.aired} episodes watched`
  return `${of} watched`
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
export type Sort = 'recent' | 'title' | 'back' | 'most' | 'watched' | 'unwatched' | 'year'
export interface Filter { query: string; kind: '' | 'film' | 'series'; where: string; genre: string; only: '' | 'filled' | 'again'; sort: Sort; /** Asked from another page: of the whole library, and not of the section you are in. */ wide?: boolean }
export const NO_FILTER: Filter = { query: '', kind: '', where: '', genre: '', only: '', sort: 'recent' }
export const asFilter = (x: unknown): Filter => (x && typeof x === 'object' ? { ...NO_FILTER, ...(x as Partial<Filter>) } : NO_FILTER)
/** The same thing on two evenings or more. */
export const again = (i: Item) => (i.t.kind === 'film' ? i.viewings.length > 1 : i.seasons.some((s) => s.cells.some((c) => c.viewings.length > 1)))
/** How often it was on: by the diary, or by Stremio's own count where that is all there is. */
export const timesOn = (i: Item) => i.viewings.length || i.t.stremio?.plays || 0
/** Watched, or some of it, as Stremio has it. */
export const begunAt = (i: Item) => i.viewings.length > 0 || i.seen > 0 || i.state === 'seen'
export function find(items: Item[], f: Filter): Item[] {
  const words = foldText(f.query).split(/\s+/).filter(Boolean)
  const hit = items.filter((i) => {
    if (f.kind && i.t.kind !== f.kind) return false
    if (f.where && !i.viewings.some((v) => v.where === f.where)) return false
    if (f.genre && !i.t.details?.genres?.includes(f.genre)) return false
    if (f.only === 'filled' && !i.filled.length) return false
    if (f.only === 'again' && !again(i)) return false
    if (!words.length) return true
    const hay = foldText([i.t.title, i.t.year, i.t.mine.note, ...(i.t.details?.genres ?? []), ...(i.t.details?.countries ?? []), ...(i.t.details?.by ?? []), ...(i.t.details?.writers ?? []), ...(i.t.details?.cast ?? []), ...i.viewings.flatMap((v) => [v.name, v.where])].filter(Boolean).join(' '))
    return words.every((w) => hay.includes(w))
  })
  const byName = (a: Item, b: Item) => a.t.title.localeCompare(b.t.title, 'en', { ignorePunctuation: true })
  const lately = (a: Item, b: Item) => (b.t.stremio?.last ?? '').localeCompare(a.t.stremio?.last ?? '') || latestFirst(a, b)
  const order: Record<Sort, (a: Item, b: Item) => number> = {
    recent: latestFirst, title: byName, back: (a, b) => byName(b, a),
    watched: (a, b) => Number(begunAt(b)) - Number(begunAt(a)) || lately(a, b), unwatched: (a, b) => Number(begunAt(a)) - Number(begunAt(b)) || lately(a, b),
    most: (a, b) => timesOn(b) - timesOn(a) || latestFirst(a, b), year: (a, b) => (b.t.year ?? 0) - (a.t.year ?? 0) || latestFirst(a, b),
  }
  return hit.sort(order[f.sort])
}
/** The kinds there are, the most frequent first. */
export function genresIn(items: Item[]): string[] {
  const n = new Map<string, number>()
  for (const i of items) for (const g of i.t.details?.genres ?? []) n.set(g, (n.get(g) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([g]) => g)
}
/** Places you went to, the most visited first. */
export function placesOf(viewings: Viewing[]): string[] {
  const n = new Map<string, number>()
  for (const v of viewings) if (counts(v) && v.where) n.set(v.where, (n.get(v.where) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([w]) => w)
}
