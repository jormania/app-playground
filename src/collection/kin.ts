import { indexedDbStore } from '../shared/kvStore'
import { foldText } from '../shared/text'
import type { AppId } from './apps'

/**
 * What the sisters know of one another: the book of the film, the film of the book, the music of either. Each reads the
 * others' own library on this device, by name alone, and only to show a link. Nothing is ever written there, no model is
 * asked, and a shared name is said to be just that: two things can be called the same and have nothing to do with each other.
 */
export interface Kin { app: AppId; id: string; href: string; title: string; by: string; what: string }

/** "A novel" says what it is, not what it is called. Any other subtitle is part of the name: *Alien* isn't *Alien: Covenant*. */
const NOVEL = /(?:\s*[:,–—-]\s*|\s*\()(?:a|the)\s+novel\)?\s*$/i
const PLAIN = /\s*[([](?:the\s+)?(?:original|complete|expanded|music|soundtrack|ost|score|bande|deluxe|remaster)[^)\]]*[)\]]/gi
const SOUND = /[\s:,–—-]*\b(?:(?:the\s+)?original\s+(?:motion\s+picture\s+|film\s+|television\s+|tv\s+|series\s+)?(?:soundtrack|score)|(?:motion\s+picture\s+)?soundtrack|ost|music\s+from\s+the\s+.*)\s*$/i
/** A name as it is compared: without "(Original Soundtrack)" or "A Novel", accents, signs, or a leading article. */
export const kinKey = (title: string): string => foldText(title.replace(PLAIN, '').replace(SOUND, '').replace(NOVEL, '')).replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(the|a|an) (?=.)/, '')

type Raw = Record<string, any>
const day = (at: unknown) => { const d = new Date(String(at)); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) }
/** What End Credits would say of a title, no more than can be told from here: when you watched it is the diary's alone to know. */
function watched(t: Raw, v?: Raw): string {
  const on = v && day(v.at)
  if (on) return `${t.kind === 'series' ? 'last watched' : 'watched'} ${v!.about ? 'around' : 'on'} ${on}`
  if (v || t.stremio?.watched) return 'watched'
  if (t.mine?.says === 'dropped') return 'dropped'
  return t.left || t.stremio?.ticked || t.stremio?.percent || t.stremio?.resume || Object.values(t.mine?.marks ?? {}).includes('seen') ? 'begun' : 'not watched yet'
}
/** How each keeps its things: only what is read here, and nothing relied on that isn't checked. */
const HOW: Record<AppId, { db: string; page: string; of: (lib: Raw) => { id: string; title: string; by: string; what: string }[] }> = {
  music: { db: 'liner-notes', page: '/liner-notes-react.html#/album/', of: (l) => (l.albums ?? []).filter((a: Raw) => !a.gone && !a.dropped).map((a: Raw) => ({ id: a.id, title: a.title, by: a.artist ?? '', what: 'on your player' })) },
  books: { db: 'marginalia', page: '/marginalia-react.html#/book/', of: (l) => (l.books ?? []).filter((b: Raw) => !b.gone && !b.dropped).map((b: Raw) => ({ id: b.id, title: b.title, by: String(b.author ?? '').split(', ')[0], what: 'on your Kobo' })) },
  films: { db: 'end-credits', page: '/end-credits-react.html#/title/', of: (l) => {
    const last = new Map<string, Raw>()
    for (const v of (l.viewings ?? []) as Raw[]) if (!v.out && !v.gone && String(v.at) > String(last.get(v.title)?.at ?? '')) last.set(v.title, v)
    return (l.titles ?? []).filter((t: Raw) => !t.gone).map((t: Raw) => ({ id: t.id, title: t.title, by: t.kind === 'series' ? 'series' : 'film', what: watched(t, last.get(t.id)) }))
  } },
}
export const kinIn = (app: AppId, lib: unknown, title: string): Kin[] => {
  const key = kinKey(title)
  if (!key || !lib || typeof lib !== 'object') return []
  return HOW[app].of(lib as Raw).filter((x) => typeof x.id === 'string' && typeof x.title === 'string' && kinKey(x.title) === key).slice(0, 3).map((x) => ({ app, href: HOW[app].page + encodeURIComponent(x.id), ...x }))
}
export type ReadSister = (db: string) => Promise<unknown>
const fromDevice: ReadSister = async (db) => {
  // To open a database that isn't there is to make it: a sister that was never used here is left alone.
  if (typeof indexedDB.databases === 'function' && !(await indexedDB.databases()).some((d) => d.name === db)) return null
  return indexedDbStore(db).get('library')
}
export const sistersOf = (me: AppId): AppId[] => (Object.keys(HOW) as AppId[]).filter((a) => a !== me)
/** Everything by this name in one sister. One that isn't used here, can't be opened, or holds something else has nothing to say. */
export async function kinFrom(app: AppId, title: string, read: ReadSister = fromDevice): Promise<Kin[]> {
  try { return kinIn(app, await read(HOW[app].db), title) } catch { return [] }
}
