import { ABOUT_DAYS, ticksOf } from './caught'
import { dayOf, daysApart } from './days'
import { epKey } from './names'
import type { Item } from './view'

/** Ticked at Stremio, and neither in the diary nor settled by you. */
export function unnoted(i: Item): string[] {
  const k = ticksOf(i.t.stremio?.ticks)
  if (!k) return []
  const had = new Set(i.seasons.flatMap((s) => s.cells.filter((c) => c.state !== 'missing').map((c) => c.key)))
  return k.eps.map((e) => epKey(k.season, e)).filter((e) => !had.has(e))
}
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
const has = (i: Item, key: string) => i.seasons.some((x) => x.cells.some((c) => c.key === key && c.state !== 'missing'))
/** The episode you would go on with, by Stremio's place if the diary isn't past it, or else the next one. */
export const upNext = (i: Item): string | undefined => {
  const at = i.t.stremio?.at
  return i.t.kind === 'film' ? undefined : continuing(i) && at && !has(i, at) ? at : i.state !== 'seen' ? i.next : undefined
}
/** How far into it you stopped, in hundredths, where you haven't finished that since. */
export const partWay = (i: Item): number | undefined => (continuing(i) && (i.t.kind === 'film' || (i.t.stremio!.at && !has(i, i.t.stremio!.at))) ? i.t.stremio!.percent : undefined)
/** The last day it was on, by the diary or by Stremio. */
export const lastOn = (i: Item) => [i.last ?? '', i.t.stremio?.last ? dayOf(i.t.stremio.last) : ''].sort().at(-1) || undefined

/** What is at Stremio in the sections it has itself, each title in one: what you're in the middle of, have watched, or haven't. */
export function shelves(items: Item[]) {
  const there = items.filter((i) => i.t.stremio)
  const played = ({ viewings, t: { stremio: s } }: Item) => viewings.length > 0 || !!s!.watched || !!s!.ticked
  const byDay = (of: (i: Item) => string | undefined) => (a: Item, b: Item) => (of(b) ?? '').localeCompare(of(a) ?? '') || a.t.title.localeCompare(b.t.title)
  const going = there.filter(continuing).sort(byDay((i) => i.t.stremio!.last))
  const rest = there.filter((i) => !going.includes(i))
  return {
    there, library: there.filter((i) => i.t.stremio!.library), going,
    // Whether it is in the library or not: what you looked up and watched is watched too.
    watched: rest.filter(played).sort(byDay(lastOn)),
    unwatched: rest.filter((i) => i.t.stremio!.library && !played(i)).sort((a, b) => Number(a.state === 'dropped') - Number(b.state === 'dropped') || byDay((i) => i.t.stremio!.added)(a, b)),
  }
}
