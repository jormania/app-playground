import { indexedDbStore } from '../shared/kvStore'
import { foldText } from '../shared/text'
import type { AppId } from './apps'

/**
 * What the sisters know of one another: the book of the film, the film of the book, the music of either. Each reads the
 * others' own library on this device, by name alone, and only to show a link. Nothing is ever written there, no model is
 * asked, and a shared name is said to be just that: two things can be called the same and have nothing to do with each other.
 */
export interface Kin { app: AppId; id: string; href: string; title: string; by: string; what: string }

const PLAIN = /\s*[([](?:the\s+)?(?:original|complete|expanded|music|soundtrack|ost|score|bande|deluxe|remaster)[^)\]]*[)\]]/gi
const SOUND = /[\s:,–—-]*\b(?:(?:the\s+)?original\s+(?:motion\s+picture\s+|film\s+|television\s+|tv\s+|series\s+)?(?:soundtrack|score)|(?:motion\s+picture\s+)?soundtrack|ost|music\s+from\s+the\s+.*)\s*$/i
/** A name as it is compared: without "(Original Soundtrack)", a subtitle the other may not have, accents, signs, or a leading article. */
export const kinKey = (title: string): string => foldText(title.replace(PLAIN, '').replace(SOUND, '')).replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(the|a|an) (?=.)/, '')

type Raw = Record<string, any>
const day = (at: unknown) => { const d = new Date(String(at)); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) }
/** How each keeps its things: only what is read here, and nothing relied on that isn't checked. */
const HOW: Record<AppId, { db: string; page: string; of: (lib: Raw) => { id: string; title: string; by: string; what: string }[] }> = {
  music: { db: 'liner-notes', page: '/liner-notes-react.html#/album/', of: (l) => (l.albums ?? []).filter((a: Raw) => !a.gone && !a.dropped).map((a: Raw) => ({ id: a.id, title: a.title, by: a.artist ?? '', what: 'on your player' })) },
  books: { db: 'marginalia', page: '/marginalia-react.html#/book/', of: (l) => (l.books ?? []).filter((b: Raw) => !b.gone).map((b: Raw) => ({ id: b.id, title: b.title, by: String(b.author ?? '').split(', ')[0], what: 'on your Kobo' })) },
  films: { db: 'end-credits', page: '/end-credits-react.html#/title/', of: (l) => {
    const last = new Map<string, string>()
    for (const v of (l.viewings ?? []) as Raw[]) if (!v.out && !v.gone && String(v.at) > (last.get(v.title) ?? '')) last.set(v.title, v.at)
    return (l.titles ?? []).filter((t: Raw) => !t.gone).map((t: Raw) => ({ id: t.id, title: t.title, by: t.kind === 'series' ? 'series' : 'film', what: last.has(t.id) ? `watched on ${day(last.get(t.id))}` : 'not watched yet' }))
  } },
}
export const kinIn = (app: AppId, lib: unknown, title: string): Kin[] => {
  const key = kinKey(title)
  if (!key || !lib || typeof lib !== 'object') return []
  return HOW[app].of(lib as Raw).filter((x) => typeof x.id === 'string' && typeof x.title === 'string' && kinKey(x.title) === key).slice(0, 3).map((x) => ({ app, href: HOW[app].page + encodeURIComponent(x.id), ...x }))
}
export type ReadSister = (db: string) => Promise<unknown>
const fromDevice: ReadSister = (db) => indexedDbStore(db).get('library')
/** Everything by this name in the other two. A sister that isn't used here, or can't be opened, has nothing to say. */
export async function kinOf(title: string, me: AppId, read: ReadSister = fromDevice): Promise<Kin[]> {
  const found = await Promise.all((Object.keys(HOW) as AppId[]).filter((a) => a !== me).map(async (a) => kinIn(a, await read(HOW[a].db).catch(() => null), title)))
  return found.flat()
}
