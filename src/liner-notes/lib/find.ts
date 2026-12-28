import { foldText } from '../../shared/text'
import type { Album, Category, Todo, Trouble } from '../domain'
import { openTroubles } from './checks'
import { albumFor } from './merge'
import { albumTier, formatOf, lowestKbps, TIER_LABEL, type Tier } from './quality'

export const SORTS = { artist: 'By artist', new: 'Newest on the player', low: 'Lowest bitrate first', large: 'Largest first', year: 'By year' } as const
export type Sort = keyof typeof SORTS
export interface Filter { query: string; category: Category | ''; tier: Tier | ''; trouble: Trouble | 'any' | ''; left: boolean; sort: Sort }
export const NO_FILTER: Filter = { query: '', category: '', tier: '', trouble: '', left: false, sort: 'artist' }

const artistKey = (a: Album) => foldText(a.artist || a.title).replace(/^the /, '')
export const byArtist = (a: Album, b: Album) => a.category.localeCompare(b.category) || artistKey(a).localeCompare(artistKey(b)) || a.year.localeCompare(b.year) || a.title.localeCompare(b.title)
const ORDER: Record<Sort, (a: Album, b: Album) => number> = {
  artist: byArtist,
  new: (a, b) => b.firstSeen.localeCompare(a.firstSeen) || byArtist(a, b),
  low: (a, b) => lowestKbps(a.tracks) - lowestKbps(b.tracks) || byArtist(a, b),
  large: (a, b) => b.bytes - a.bytes,
  year: (a, b) => a.year.localeCompare(b.year) || byArtist(a, b),
}

/** Every word has to be somewhere: in the names, the year, the genre, the format, a song, or your note. */
export function find(albums: Album[], f: Filter, twice: Set<string>): Album[] {
  const words = foldText(f.query).split(/\s+/).filter(Boolean)
  return albums.filter((a) => {
    if (!!a.gone !== f.left || (f.category && a.category !== f.category) || (f.tier && albumTier(a) !== f.tier)) return false
    if (f.trouble) { const open = openTroubles(a, twice); if (f.trouble === 'any' ? !open.length : !open.some((c) => c.id === f.trouble)) return false }
    if (!words.length) return true
    const hay = foldText([a.artist, a.title, a.year, a.genre, a.category, a.note, formatOf(a.tracks), TIER_LABEL[albumTier(a)], ...a.tracks.map((t) => t.title)].join(' '))
    return words.every((w) => hay.includes(w))
  }).sort(ORDER[f.sort])
}
/** The song that a search found, when nothing in the album's own name did. */
export function songFound(a: Album, query: string): string | null {
  const words = foldText(query).split(/\s+/).filter(Boolean)
  if (!words.length) return null
  const own = foldText([a.artist, a.title, a.year, a.genre, a.category, a.note, formatOf(a.tracks), TIER_LABEL[albumTier(a)]].join(' '))
  const rest = words.filter((w) => !own.includes(w))
  return rest.length ? a.tracks.find((t) => rest.every((w) => foldText(t.title).includes(w)))?.title ?? null : null
}

/** What is already on the list for an album. */
export const askedFor = (a: Album, todos: Todo[]) => todos.filter((t) => t.state !== 'done' && albumFor(t, [a]))
