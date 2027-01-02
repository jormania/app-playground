import { clean, type Library, type OnStremio, type Title, type Viewing } from '../domain'
import { dayOf, daysApart } from './days'
import { epKey, epOf } from './names'
import type { StremioItem } from './stremio'

/**
 * What was watched at Stremio since it was last asked. It keeps no diary: one date per title (the last moment it played),
 * a count of plays, and a tick per episode. Two readings side by side tell what is new, and how well its day is known.
 *
 * - A tick that playing set raises the count of plays; one pressed by hand doesn't. So only as many new ticks as new plays are believed.
 * - The newest one ends at the title's date, unless something else has been begun since.
 * - Any other lies between the two readings. The same day: then that day. Up to three days: about then. Longer: nobody knows, and it is left out.
 */
export const ABOUT_DAYS = 3
export const SPAN = /^(\d+)x([\d,-]+) at (\d+)$/
/** "2x1-5,7 at 57": what is ticked in the latest season, and how many videos there are up to the last of them. */
export function ticksOf(s: string | undefined): { season: number; eps: number[]; upTo: number } | null {
  const m = SPAN.exec(s ?? '')
  if (!m) return null
  const eps = m[2].split(',').flatMap((r) => { const [a, z = a] = r.split('-').map(Number); return z >= a && z - a < 2000 ? Array.from({ length: z - a + 1 }, (_, i) => a + i) : [] })
  return eps.length ? { season: Number(m[1]), eps, upTo: Number(m[3]) } : null
}
/**
 * The season before which every episode is ticked in Stremio, or 0. It names only those of the latest season, and counts all of
 * them: where the rest are as many as came before, those are they.
 */
export function tickedUpTo(t: Title): number {
  const ticks = ticksOf(t.stremio?.ticks)
  const earlier = ticks ? (t.details?.seasons ?? []).slice(0, ticks.season - 1).reduce((a, b) => a + b, 0) : 0
  return ticks && earlier > 0 && (t.stremio?.ticked ?? 0) - ticks.eps.length >= earlier ? ticks.season : 0
}
/** The episodes ticked now that weren't then, as far as they can be named. */
export function newTicks(was: OnStremio | undefined, is: OnStremio): string[] {
  const [a, b] = [ticksOf(was?.ticks), ticksOf(is.ticks)]
  const more = (is.ticked ?? 0) - (was?.ticked ?? 0)
  if (!b || more <= 0 || (was?.ticked && !a)) return []
  const named = b.eps.filter((e) => !(a?.season === b.season && a.eps.includes(e))).map((e) => epKey(b.season, e))
  // The season before was finished in between: its last episodes are those up to where this one starts.
  const rest = more - named.length
  const before = b.upTo - b.eps.at(-1)!
  if (a && rest > 0 && b.season === a.season + 1 && before - a.upTo === rest) named.unshift(...Array.from({ length: rest }, (_, i) => epKey(a.season, a.eps.at(-1)! + 1 + i)))
  return named
}
/** When these were watched: the moment, the day alone, or a day it lies near. */
type When = { at: string; about?: true }

/** `since`: when this device last asked. Of a first reading only films come: of a series it can't be told which day an episode was. */
export function caught(lib: Library, items: StremioItem[], find: (i: StremioItem) => Title | undefined, since?: string): Viewing[] {
  const days = lib.titles.flatMap((t) => t.stremio?.on ?? []).sort()
  const first = lib.viewings.filter((v) => !v.gone).map((v) => dayOf(v.at)).sort()[0]
  // Of a reading on another device only the day is known, so it may have been at its very beginning.
  const start = (day: string) => new Date(`${day}T00:00:00`).toISOString()
  const asked = [days.length ? start(days.at(-1)!) : '', since ?? ''].sort().at(-1)!
  const out: Viewing[] = []
  for (const i of items) {
    const [t, is] = [find(i), i.stremio]
    const was = t?.stremio
    const last = is.last
    if (!last) continue
    const title = t?.id ?? i.id
    const had = lib.viewings.filter((v) => v.title === title && v.by !== 'app')
    const put = (key: string | null, when: When) => {
      const [season, episode] = key ? epOf(key) : []
      // The same id on every device that notices it.
      out.push(clean({ id: `s-${title}-${key ?? dayOf(last)}`, title, at: when.at, season, episode, by: 'stremio' as const, about: when.about, unsent: true as const }))
    }
    // A film played to the end has its day, whenever that was. Once only, so that one you take out stays out, and not from before your diary.
    if (is.through && !was?.through && !had.length && first && dayOf(last) >= first && t?.mine.says !== 'dropped') { put(null, { at: last }); continue }
    if (!days.length) continue
    // Not known from there before: believed only where it came to the library since.
    if (!was && !(is.added && is.added >= dayOf(asked))) continue
    // Read before the app kept the count of plays: nothing to set this one against yet.
    if (was && was.plays === undefined && (was.watched || was.ticked)) continue
    const plays = (is.plays ?? 0) - (was?.plays ?? 0)
    if (plays <= 0 || last <= (was?.last ?? '')) continue
    if (i.kind === 'film') {
      if (is.through && !had.some((v) => Math.abs(daysApart(dayOf(v.at), dayOf(last))) <= ABOUT_DAYS)) put(null, { at: last })
      continue
    }
    const ticks = newTicks(was, is)
    if (!ticks.length || plays < ticks.length) continue
    const newest = is.at && ticks.includes(is.at) ? is.at : !i.going ? ticks.at(-1)! : null
    // A television that was offline tells of it later than it was asked: then only the title's own last date is a bound.
    const from = asked <= last ? [asked, was?.last ?? ''].sort().at(-1)! : was?.last
    const [a, z] = [from && dayOf(from), dayOf(last)]
    const near = !a ? null : a >= z ? { at: z } : daysApart(a, z) <= ABOUT_DAYS ? { at: z, about: true as const } : null
    for (const key of ticks) {
      const [s, e] = epOf(key)
      if (had.some((v) => v.season === s && v.episode === e)) continue
      const when = key === newest ? { at: last } : near
      if (when) put(key, when)
    }
  }
  return out
}
