import type { Title } from '../domain'
import { epWords, epOf } from './names'
import type { Item } from './view'

/** An episode that is announced, of a series you follow. */
export interface Coming { t: Title; day: string; ep: string }
/** Of what you dropped or left behind long before its end, a new season is no news. */
export const coming = (items: Item[], today: string): Coming[] => items.flatMap((i) => {
  const n = i.t.details?.next
  return n && n.day >= today && i.viewings.length && (i.state === 'seen' || i.state === 'watching') ? [{ t: i.t, day: n.day, ep: epWords(...epOf(n.key)) }] : []
}).sort((a, b) => a.day.localeCompare(b.day) || a.t.title.localeCompare(b.t.title))
