import { foldText } from '../../shared/text'
import { CATEGORIES, TROUBLES, type Album, type Category, type Todo, type Trouble } from '../domain'
import { openTroubles } from './checks'
import { albumFor, folderKey } from './merge'
import { albumTier, formatOf, lowestKbps, TIER_LABEL, TIERS, type Tier } from './quality'

export const SORTS = { artist: 'By artist', new: 'Newest on the player', low: 'Lowest bitrate first', large: 'Largest first', year: 'By year' } as const
export type Sort = keyof typeof SORTS
export interface Filter { query: string; category: Category | ''; tier: Tier | ''; trouble: Trouble | 'any' | ''; sort: Sort }
export const NO_FILTER: Filter = { query: '', category: '', tier: '', trouble: '', sort: 'artist' }

const artistKey = (a: Album) => foldText(a.artist || a.title).replace(/^the /, '')
export const byArtist = (a: Album, b: Album) => a.category.localeCompare(b.category) || artistKey(a).localeCompare(artistKey(b)) || a.year.localeCompare(b.year) || a.title.localeCompare(b.title)
/**
 * When it came to the player, as well as can be told. What a later reading found new came since the one before it.
 * What was there at the very first has only the dates of its files to go by.
 */
export const since = (a: Album, firstDay: string) => (a.filesFrom && a.filesFrom < a.firstSeen && a.firstSeen === firstDay ? a.filesFrom : a.firstSeen)
/** The day of the first reading: the earliest that any album was seen. */
export const firstDayOf = (albums: Album[]) => albums.reduce((m, a) => (a.firstSeen && (!m || a.firstSeen < m) ? a.firstSeen : m), '')
const ORDER: Record<Exclude<Sort, 'new'>, (a: Album, b: Album) => number> = {
  artist: byArtist,
  low: (a, b) => lowestKbps(a.tracks) - lowestKbps(b.tracks) || byArtist(a, b),
  large: (a, b) => b.bytes - a.bytes,
  year: (a, b) => a.year.localeCompare(b.year) || byArtist(a, b),
}

/** The words an album can be found by. Folding 1,500 track lists for every letter typed is what made typing lag. */
const HAY = new WeakMap<Album, { own: string; all: string }>()
function hayOf(a: Album) {
  let h = HAY.get(a)
  if (!h) { const own = foldText([a.artist, a.title, a.year, a.genre, a.category, a.note, formatOf(a.tracks), TIER_LABEL[albumTier(a)]].join(' ')); h = { own, all: `${own} ${foldText(a.tracks.map((t) => t.title).join(' '))}` }; HAY.set(a, h) }
  return h
}
/** Every word has to be somewhere: in the names, the year, the genre, the format, a song, or your note. */
export function find(albums: Album[], f: Filter, twice: Set<string>): Album[] {
  const words = foldText(f.query).split(/\s+/).filter(Boolean)
  const first = f.sort === 'new' ? firstDayOf(albums) : ''
  return albums.filter((a) => {
    if ((f.category && a.category !== f.category) || (f.tier && albumTier(a) !== f.tier)) return false
    if (f.trouble) { const open = openTroubles(a, twice); if (f.trouble === 'any' ? !open.length : !open.some((c) => c.id === f.trouble)) return false }
    if (!words.length) return true
    return words.every((w) => hayOf(a).all.includes(w))
  }).sort(f.sort === 'new' ? (a, b) => since(b, first).localeCompare(since(a, first)) || byArtist(a, b) : ORDER[f.sort])
}
/** The song that a search found, when nothing in the album's own name did. */
export function songFound(a: Album, query: string): string | null {
  const words = foldText(query).split(/\s+/).filter(Boolean)
  if (!words.length) return null
  const { own } = hayOf(a)
  const rest = words.filter((w) => !own.includes(w))
  return rest.length ? a.tracks.find((t) => rest.every((w) => foldText(t.title).includes(w)))?.title ?? null : null
}

/** A filter read back from what was kept, or none where that makes no sense. */
export function asFilter(x: unknown): Filter {
  const f = (x ?? {}) as Partial<Filter>
  const among = <T extends string>(v: unknown, of: readonly T[]): T | '' => (of as readonly unknown[]).includes(v) ? (v as T) : ''
  return { query: typeof f.query === 'string' ? f.query : '', category: among(f.category, CATEGORIES), tier: among(f.tier, TIERS), trouble: among(f.trouble, [...TROUBLES, 'any'] as const), sort: (Object.keys(SORTS) as Sort[]).find((s) => s === f.sort) ?? 'artist' }
}

/** What is already on the list for an album. A job that names a folder is about the copy in it, and not about another copy elsewhere. */
export const askedFor = (a: Album, todos: Todo[]) => todos.filter((t) => t.state !== 'done' && (t.folder && t.kind !== 'add' ? folderKey(t.folder) === folderKey(a.folder) : albumFor(t, [a])))
