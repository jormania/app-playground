import type { Title } from '../domain'
import { icsDays, icsHref } from '../../shared/ics'
import { epOf, epWords, keyWords } from './names'
import { inStremio } from './stremio'
import type { Item } from './view'

/** What comes out on one day of one series: an episode, or a whole season at once. */
export interface Coming { t: Title; day: string; /** "S3 E1", "S3 E1 to E8". */ ep: string; keys: string[] }
/** All that is announced of one title, day by day. */
export function aheadOf(t: Title, today: string): Coming[] {
  const d = t.details
  const days = new Map<string, string[]>()
  for (const n of d?.next ? [d.next, ...(d.later ?? [])] : []) if (n.day >= today) days.set(n.day, [...(days.get(n.day) ?? []), n.key])
  return [...days].map(([day, keys]) => {
    const [a, z] = [epOf(keys[0]), epOf(keys.at(-1)!)]
    return { t, day, keys, ep: keys.length === 1 ? epWords(...a) : a[0] === z[0] && z[1] - a[1] === keys.length - 1 ? `${epWords(...a)} to E${z[1]}` : keys.map(keyWords).join(', ') }
  })
}
const byDayAndName = (a: Coming, b: Coming) => a.day.localeCompare(b.day) || a.t.title.localeCompare(b.t.title)
/** Of what you dropped or left behind long before its end, a new season is no news. */
const following = (i: Item) => i.seen > 0 && (i.state === 'seen' || i.state === 'watching')
/** Every announced episode of the series you follow. */
export const announced = (items: Item[], today: string): Coming[] => items.filter(following).flatMap((i) => aheadOf(i.t, today)).sort(byDayAndName)
/** The next of each series. */
export const coming = (items: Item[], today: string): Coming[] => items.filter(following).flatMap((i) => aheadOf(i.t, today).slice(0, 1)).sort(byDayAndName)

export const howMany = (of: Coming[]) => of.reduce((n, c) => n + c.keys.length, 0)
/** A file the calendar opens, as the address of a plain link. An episode added twice is moved, not doubled, where the calendar goes by the event's own name for it. */
export const calendarHref = (of: Coming[], now = new Date()) => icsHref(icsDays('//End Credits//Upcoming episodes//EN', of.map((c) => ({
  uid: `end-credits-${c.t.id}-${c.keys[0]}`.replace(/[^\w.-]/g, '-') + '@end-credits', day: c.day, title: `${c.t.title} ${c.ep}`, url: inStremio(c.t, epOf(c.keys[0]), false) ?? undefined, alert: `${c.t.title} ${c.ep}, out today`,
})), now))
