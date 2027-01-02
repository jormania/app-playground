import { ABOUT_DAYS } from './caught'
import { dayOf, daysApart } from './days'
import { keyWords } from './names'
import { again, begunAt, find, genresIn, placesOf, standing, timesOn, type Filter, type Item, type Sort } from './view'

/** Marked as watched in Stremio, on a day nobody knows. */
export const undated = (i: Item): string[] => i.seasons.flatMap((s) => s.cells.filter((c) => c.state === 'ticked').map((c) => c.key))
/**
 * In Stremio's *Continue watching*, and that still says something. Stremio never hears what you drop or finish elsewhere:
 * so not what you dropped, nor what the diary says you've come to the end of since.
 */
export function continuing(i: Item): boolean {
  const s = i.t.stremio
  if (!s?.resume || i.state === 'dropped') return false
  const done = i.t.kind === 'film' ? i.viewings.length > 0 || (!!s.watched && !s.percent) : i.state === 'seen' && (!s.at || has(i, s.at))
  // Begun again well after the last time is on the go once more.
  return !done || (!!i.last && !!s.last && daysApart(i.last, dayOf(s.last)) > ABOUT_DAYS)
}
const has = (i: Item, key: string) => i.seasons.some((x) => x.cells.some((c) => c.key === key && c.state !== 'missing' && c.state !== 'unseen'))
/** The episode you would go on with, by Stremio's place if the diary isn't past it, or else the next one. */
export const upNext = (i: Item): string | undefined => {
  const at = i.t.stremio?.at
  return i.t.kind === 'film' ? undefined : continuing(i) && at && !has(i, at) ? at : i.state !== 'seen' ? i.next : undefined
}
/** How far into it you stopped, in hundredths, where you haven't finished that since. */
export const partWay = (i: Item): number | undefined => (continuing(i) && (i.t.kind === 'film' || (i.t.stremio!.at && !has(i, i.t.stremio!.at))) ? i.t.stremio!.percent : undefined)
/** The last day it was on, by the diary, by Stremio or by where Trakt saw you stop. */
export const lastOn = (i: Item) => [i.last, i.t.stremio?.last && dayOf(i.t.stremio.last), i.stopped && dayOf(i.stopped.at)].filter((d): d is string => !!d).sort().at(-1)

/** Its standing, and for a movie you're in the middle of, how far that is. */
export const saying = (i: Item): string => { const far = partWay(i); return continuing(i) && !i.seen ? (i.t.kind === 'film' && far ? `${far}% watched` : 'Just started') : standing(i) }
/** Where you go on: "S2 E4, 24% watched", "Next: S5 E1", "66% watched". */
export const goingWords = (i: Item): string => { const [ep, far] = [upNext(i), partWay(i)]; return ep ? (far ? `${keyWords(ep)}, ${far}% watched` : `Next: ${keyWords(ep)}`) : i.seen ? standing(i) : saying(i) }
/** Marked there by hand and never played to the end: the day is when you marked it, not when you watched it. */
export const onlyMarked = (i: Item) => !i.viewings.length && i.state === 'seen' && !i.t.stremio?.through

/** The library's sections, in names short enough for two rows of a phone at the size the sister apps have. First the library as Stremio has it: all that was kept there, watched or not. Then Stremio's own, by its own names (the owner: "inherit from Stremio, don't try to be very inventive"), and what you dropped, which it doesn't know. */
export const PARTS = [{ id: 'all', name: 'In library' }, { id: 'going', name: 'Continue' }, { id: 'watched', name: 'Watched' }, { id: 'unwatched', name: 'Not watched' }, { id: 'dropped', name: 'Dropped' }] as const
export type Part = (typeof PARTS)[number]['id']
export const asPart = (x: unknown): Part | null => PARTS.find((p) => p.id === x)?.id ?? null
/**
 * Where it stands. Stremio's word goes for what you're in the middle of. Of a series you watched lately, or said you still watch, yours does;
 * and the diary's alone for what Stremio never heard of. None, for what you once looked at and have in no library.
 */
export function partOf(i: Item): Exclude<Part, 'all'> | null {
  const s = i.t.stremio
  if (i.state === 'dropped') return 'dropped'
  if (continuing(i) || i.state === 'watching' || (i.state === 'left' && !s)) return 'going'
  if (i.viewings.length || i.state === 'seen' || s?.ticked) return 'watched'
  return s?.library ? 'unwatched' : null
}
/** What is in the library has a place in one of the other sections too. */
const isIn = (i: Item, part: Part) => (part === 'all' ? !!i.t.stremio?.library : partOf(i) === part)
const byDay = (of: (i: Item) => string | undefined) => (a: Item, b: Item) => (of(b) ?? '').localeCompare(of(a) ?? '') || a.t.title.localeCompare(b.t.title)
/** Stremio's order: when it was last on, or came to the library. */
const lastInStremio = (a: Item, b: Item) => (lastOn(b) ?? '').localeCompare(lastOn(a) ?? '') || (b.t.stremio?.last ?? '').localeCompare(a.t.stremio?.last ?? '') || a.t.title.localeCompare(b.t.title)
export function shelves(items: Item[]): Record<Part, Item[]> {
  const of: Record<Part, Item[]> = { all: items.filter((i) => isIn(i, 'all')).sort(lastInStremio), going: [], watched: [], unwatched: [], dropped: [] }
  for (const i of items) { const p = partOf(i); if (p) of[p].push(i) }
  for (const p of ['going', 'watched', 'dropped'] as const) of[p].sort(byDay(lastOn))
  of.unwatched.sort(byDay((i) => i.t.stremio!.added))
  return of
}
/** A search goes through all there is, whatever section it stands in, and so does what another page asks for. */
export const everywhere = (f: Filter) => !!f.query.trim() || (!!f.wide && !!(f.only || f.genre || f.where))
/** What a list can be asked: only what some of it would answer to. Nothing in *Not watched* was watched twice, or has an order by how often. */
export interface Asks { genres: string[]; places: string[]; again: boolean; filled: boolean; sorts: Sort[] }
export function asksOf(of: Item[], part?: Part): Asks {
  const years = new Set(of.map((i) => i.t.year).filter(Boolean))
  const most = of.some((i) => timesOn(i) > 1) ? ['most'] as const : []
  // The library has the orders Stremio's has, and no others.
  const both = of.some(begunAt) && of.some((i) => !begunAt(i)) ? ['watched', 'unwatched'] as const : []
  return {
    genres: genresIn(of), places: placesOf(of.flatMap((i) => i.viewings)), again: of.some(again), filled: of.some((i) => i.filled.length > 0),
    sorts: part === 'all' ? (of.length > 1 ? ['recent', 'title', 'back', ...most, ...both] : []) : [...(of.length > 1 ? ['recent', 'title'] as const : []), ...most, ...(years.size > 1 ? ['year'] as const : [])],
  }
}
/** The section, or all there is, before anything but movies or series is asked of it. */
const within = (items: Item[], f: Filter, part: Part) => items.filter((i) => (everywhere(f) || isIn(i, part)) && (!f.kind || i.t.kind === f.kind))
/** What was asked in one section, without what means nothing in this one. It is still there when you go back. */
export function fitting(items: Item[], f: Filter, part: Part): { filter: Filter; asks: Asks } {
  const asks = asksOf(within(items, f, part), everywhere(f) ? undefined : part)
  return { asks, filter: { ...f, genre: asks.genres.includes(f.genre) ? f.genre : '', where: asks.places.includes(f.where) ? f.where : '', only: f.only && asks[f.only] ? f.only : '', sort: asks.sorts.includes(f.sort) ? f.sort : 'recent' } }
}
/** What the library shows, in its order; also what a title's page steps through. */
export function listOf(items: Item[], f: Filter, part: Part): Item[] {
  const { filter } = fitting(items, f, part)
  const hit = find(items, filter)
  if (everywhere(f)) return hit
  return filter.sort === 'recent' ? shelves(hit)[part] : hit.filter((i) => isIn(i, part))
}
