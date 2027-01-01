import { ABOUT_DAYS, ticksOf } from './caught'
import { dayOf, daysApart } from './days'
import { epKey } from './names'
import { A_LOOK, type Item } from './view'

/** Ticked at Stremio, and neither in the diary nor settled by you. */
export function unnoted(i: Item): string[] {
  const k = ticksOf(i.t.stremio?.ticks)
  if (!k) return []
  const had = new Set(i.seasons.flatMap((s) => s.cells.filter((c) => c.state !== 'missing').map((c) => c.key)))
  return k.eps.map((e) => epKey(k.season, e)).filter((e) => !had.has(e))
}
/**
 * Stopped part way at Stremio, and that still says something. Stremio never hears what you drop or finish elsewhere, and
 * keeps the place of all you ever opened: so not what you dropped, not what the diary says you finished since, and not
 * what you only looked at.
 */
export function halfway(i: Item): boolean {
  const s = i.t.stremio
  if (!s?.percent || s.percent < A_LOOK || i.state === 'dropped') return false
  const had = i.t.kind === 'film' ? i.viewings.length > 0 : i.seasons.some((x) => x.cells.some((c) => c.key === s.at && c.state !== 'missing'))
  // Begun again well after the last time is part way once more.
  return !had || (!!i.last && !!s.last && daysApart(i.last, dayOf(s.last)) > ABOUT_DAYS)
}
/** What is at Stremio, each title in one place. */
export function shelves(items: Item[]) {
  const there = items.filter((i) => i.t.stremio)
  const by = (k: 'last' | 'added') => (a: Item, b: Item) => (b.t.stremio![k] ?? '').localeCompare(a.t.stremio![k] ?? '') || a.t.title.localeCompare(b.t.title)
  const half = there.filter(halfway).sort(by('last'))
  const waits = there.filter((i) => !half.includes(i) && i.t.stremio!.library && i.state === 'waiting' && !i.t.stremio!.watched && !i.t.stremio!.ticked).sort(by('added'))
  const unsaid = there.filter((i) => i.state !== 'dropped' && (!i.viewings.length ? !half.includes(i) && (i.t.stremio!.watched || i.t.stremio!.ticked) : unnoted(i).length)).sort(by('last'))
  const shelf = there.filter((i) => i.t.stremio!.library)
  return { there, shelf, half, waits, unsaid, rest: shelf.filter((i) => ![half, waits, unsaid].some((l) => l.includes(i))).sort(by('added')) }
}
