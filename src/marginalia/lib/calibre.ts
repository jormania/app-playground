/**
 * Calibre's own library, read from the file it keeps everything in: `metadata.db`, at the top of the library's folder.
 * Your tags, series and dates as you last set them, for the books that are on the Kobo.
 *
 * It is not a longer list of books of yours. Whatever is to be read goes on the Kobo at once (the owner, 2026-12-29), so
 * a book that is only in Calibre is a leftover, or somebody else's: it can be looked at (screens/Calibre.tsx) and is in
 * nothing else, not in the shelves, the counts or *Next*. Reading only, like everything here.
 */
import { normalizeIsbn } from '../../shared/bookCover'
import { koboDay, openDatabase, rowsOf, tableColumns } from '../../shared/kobo/sqlite'
import type { Book, Library } from '../domain'
import { fileOf, plainText, yearIn } from './kobo'
import { letters, nameKey, nobody } from './names'
import { bareOf, bareTitle } from './openLibrary'
import { englishFirst } from './tongue'

export interface CalibreBook {
  id: number; uuid: string; title: string; author: string; tags: string[]; series?: string; seriesNo?: number; year?: number
  language?: string; isbn?: string; publisher?: string; about?: string
  /** The day it came into Calibre. */ added?: string
}
export class NotCalibre extends Error { constructor() { super('That isn’t a Calibre library this app can read. Nothing was changed.'); this.name = 'NotCalibre' } }

const str = (x: unknown) => String(x ?? '').trim()
/**
 * Calibre keeps a comma inside one name as a bar, because its own comma parts two authors: "McEwan| Ian", "King| Jr.".
 * The first is a name the wrong way round; what comes after the second belongs to it. (Dropping the bar made "McEwan Ian"
 * of the first, which is nobody on the Kobo, and nine books were said to have no copy: 2026-12-30.)
 */
export function oneName(a: string): string {
  const m = /^([^|]+)\|\s*([^|]+)$/.exec(a)
  return m && !/^(jr|sr|ii|iii|iv|ph\.? ?d|m\.? ?d|esq|inc|ltd|llc|co|dr|sir)\b\.?/i.test(m[2]) ? `${m[2].trim()} ${m[1].trim()}` : a.replace(/\|/g, '')
}
export async function readLibrary(bytes: Uint8Array, wal?: Uint8Array | null): Promise<CalibreBook[]> {
  const db = await openDatabase(bytes, wal)
  try {
    const has = tableColumns(db, 'books')
    if (!['id', 'title', 'uuid'].every((c) => has.has(c))) throw new NotCalibre()
    const col = (n: string) => (has.has(n) ? `"${n}"` : `NULL AS "${n}"`)
    /** What each book is linked to, in the order it was linked. */
    const linked = (table: string, link: string, name: string, other: string) => {
      const out = new Map<number, string[]>()
      if (!tableColumns(db, table).has(name) || !tableColumns(db, link).has(other)) return out
      for (const r of rowsOf(db, `SELECT l.book AS book, t."${name}" AS name FROM "${link}" l JOIN "${table}" t ON t.id = l."${other}" ORDER BY l.id`)) { const v = str(r.name); if (v) out.set(Number(r.book), [...(out.get(Number(r.book)) ?? []), v]) }
      return out
    }
    const [authors, tags, series, publishers, languages] = [
      linked('authors', 'books_authors_link', 'name', 'author'), linked('tags', 'books_tags_link', 'name', 'tag'), linked('series', 'books_series_link', 'name', 'series'),
      linked('publishers', 'books_publishers_link', 'name', 'publisher'), linked('languages', 'books_languages_link', 'lang_code', 'lang_code'),
    ]
    const said = tableColumns(db, 'comments').has('text') ? new Map(rowsOf(db, 'SELECT book, text FROM comments').map((r) => [Number(r.book), str(r.text)])) : new Map<number, string>()
    const isbns = tableColumns(db, 'identifiers').has('val') ? new Map(rowsOf(db, "SELECT book, val FROM identifiers WHERE type = 'isbn'").map((r) => [Number(r.book), str(r.val)])) : new Map<number, string>()
    return rowsOf(db, `SELECT id, title, uuid, ${['pubdate', 'timestamp', 'series_index'].map(col).join(', ')} FROM books`).map((r): CalibreBook => {
      const id = Number(r.id)
      const no = Number(r.series_index)
      const author = (authors.get(id) ?? []).map(oneName).join(', ')
      const b: CalibreBook = {
        id, uuid: str(r.uuid), title: str(r.title), author: nobody(author) ? '' : author, tags: tags.get(id) ?? [], series: series.get(id)?.[0], seriesNo: series.has(id) && r.series_index !== null && Number.isFinite(no) ? no : undefined,
        year: yearIn(str(r.pubdate)), language: languages.get(id)?.[0], isbn: normalizeIsbn(isbns.get(id) ?? '') ?? undefined, publisher: publishers.get(id)?.[0], about: plainText(said.get(id) ?? '') || undefined, added: koboDay(r.timestamp) ?? undefined,
      }
      return Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)) as unknown as CalibreBook
    })
  } finally { db.close() }
}

/* ── which is which ──────────────────────────────────────────────────────── */
type Named = Pick<Book, 'title' | 'author' | 'uuid' | 'isbn'>
/** By a key that only one of them has. Where two do, it says nothing: a wrong match gives a book another one's tags. */
const single = <T>(xs: T[], key: (x: T) => string) => { const m = new Map<string, T | null>(); for (const x of xs) { const k = key(x); if (k) m.set(k, m.has(k) ? null : x) } return m }
/** "Unknown" there and nothing here are the same nobody. */
const wholeKey = (b: { title: string; author: string }) => nameKey(nobody(b.author) ? { title: b.title, author: '' } : b)
const surname = (a: string) => (nobody(a) ? '' : letters(a.split(', ')[0]).split(' ').at(-1) ?? '')
const bareKey = (b: { title: string; author: string }) => { const s = surname(b.author); return s && `${letters(bareTitle(b.title))}|${s}` }
/**
 * A book's own record in the library: by Calibre's id, then the same title and author, then the same ISBN, then the title
 * without its subtitle (one of the two has to have none: two books of one series can share what is before the colon).
 */
export function matcher(library: CalibreBook[]): (b: Named) => CalibreBook | undefined {
  const byUuid = new Map(library.map((c) => [c.uuid, c]))
  const [byName, byIsbn, byBare] = [single(library, wholeKey), single(library, (c) => c.isbn ?? ''), single(library, bareKey)]
  return (b) => {
    const exact = (b.uuid && byUuid.get(b.uuid)) || byName.get(wholeKey(b))
    if (exact) return exact
    const isbn = b.isbn ? byIsbn.get(b.isbn) : null
    if (isbn && (nobody(b.author) || !isbn.author || surname(b.author) === surname(isbn.author))) return isbn
    const k = bareKey(b)
    const near = k ? byBare.get(k) : null
    const whole = (t: string) => letters(bareTitle(t)) === letters(t)
    return near && (whole(near.title) || whole(b.title)) ? near : undefined
  }
}
/**
 * Could one of these be the same book? Saying a book has no other copy is an alarm, so it takes less to call it off than
 * it takes to match: two copies in Calibre, a name in another order, title and author swapped, or no author at all.
 */
export function maybeIn(library: CalibreBook[]): (b: Named) => CalibreBook[] {
  // Without the spaces, so that "Men's Fitness" is "Mens Fitness"; and "Sellout, The" is the same as "The Sellout".
  const tight = (t: string) => bareOf(letters(bareTitle(t).replace(/^(.+), (the|an?)$/i, '$1'))).replace(/ /g, '')
  const words = (s: string) => letters(s).split(' ').filter((w) => w.length > 2)
  const all = (b: Named) => [...new Set(words(`${b.title} ${b.author}`))].sort().join(' ')
  const there = library.map((c) => ({ c, title: tight(c.title), whole: letters(c.title).replace(/ /g, ''), by: nobody(c.author) ? null : new Set(words(c.author)), all: all(c) }))
  return (b) => {
    const [title, whole, by, both] = [tight(b.title), letters(b.title).replace(/ /g, ''), nobody(b.author) ? null : words(b.author), all(b)]
    return there.filter((x) => {
      if ((both && x.all === both) || (b.isbn && x.c.isbn === b.isbn)) return true
      const hand = by && x.by ? by.some((w) => x.by!.has(w)) : undefined
      // By the same hand, a title may stop short of its subtitle. Without a hand to go by, it has to be the same.
      return hand === false || !title || !x.title ? false : title === x.title || whole === x.whole || (!!hand && Math.min(title.length, x.title.length) >= 8 && (title.startsWith(x.title) || x.title.startsWith(title)))
    }).map((x) => x.c)
  }
}
/** A book with what Calibre knows of it. What you sort by there, it says; the rest only fills what is empty. */
export const enrich = (b: Book, c: CalibreBook): Book => ({
  ...b, uuid: c.uuid, tags: c.tags.length ? c.tags : b.tags, author: nobody(b.author) ? c.author : b.author, ...(c.series ? { series: c.series, seriesNo: c.seriesNo } : {}),
  editionYear: c.year ?? b.editionYear, language: b.language ?? c.language, isbn: b.isbn ?? c.isbn, publisher: b.publisher ?? c.publisher, about: englishFirst(b.about, c.about),
})

/** What Calibre has put on the Kobo, by the list it leaves there. A book is on it before the Kobo itself has taken it in. */
export type Sent = Pick<CalibreBook, 'title' | 'author'> & { uuid?: string }
export interface Apart {
  /** In Calibre and not on the Kobo; `left`: it was, until that day. */
  only: { c: CalibreBook; left?: string }[]
  /** On the Kobo, put there by you, and in Calibre no more: the Kobo's is the only copy. */
  alone: Book[]
}
export function apart(lib: Library, library: CalibreBook[], sent: Sent[]): Apart {
  const [find, maybe] = [matcher(library), maybeIn(library)]
  const [here, left, alone] = [new Set<number>(), new Map<number, string>(), [] as Book[]]
  for (const b of lib.books) {
    if (b.dropped) continue
    const c = find(b)
    if (b.gone) { if (c) left.set(c.id, b.gone) } else if (c) here.add(c.id)
    else if (fileOf(b.kobo)) { const could = maybe(b); if (could.length) for (const x of could) here.add(x.id); else alone.push(b) }
  }
  // On the list, but found missing since: the Kobo is believed.
  for (const s of sent) { const c = find(s); if (c && !left.has(c.id)) here.add(c.id) }
  const only = library.filter((c) => !here.has(c.id)).map((c) => ({ c, ...(left.has(c.id) ? { left: left.get(c.id) } : {}) }))
  return { only: only.sort((a, b) => (b.c.added ?? '').localeCompare(a.c.added ?? '') || a.c.title.localeCompare(b.c.title)), alone: alone.sort((a, b) => a.title.localeCompare(b.title)) }
}

/* ── opening it there ────────────────────────────────────────────────────── */
/**
 * A link that opens Calibre at this book: at its own record where that is known (`calibre://show-book/Library_Name/12`),
 * or searched for. The library's name is its folder's, with underscores for spaces (Calibre's manual, "The calibre:// URL
 * scheme"). Null without a name.
 */
export function inCalibre(library: string, b: Pick<Book, 'title' | 'author'>, record?: Pick<CalibreBook, 'id'>): string | null {
  const name = library.trim().split(/[\\/]/).filter(Boolean).at(-1)?.replace(/\s+/g, '_')
  if (!name) return null
  if (record) return `calibre://show-book/${encodeURIComponent(name)}/${record.id}`
  const words = (s: string) => s.replace(/["\\]+/g, ' ').trim()
  return `calibre://search/${encodeURIComponent(name)}?q=${encodeURIComponent(`title:"${words(bareTitle(b.title))}"${b.author ? ` author:"${words(b.author.split(', ')[0].split(' ').at(-1)!)}"` : ''}`)}`
}

/** Put into Calibre in the last month, and not on the Kobo since. One that was there and left is no news of Calibre's. */
export const newThere = ({ only }: Apart, today: string, within = 30): Apart['only'] => only.filter(({ c, left }) => !left && !!c.added && c.added <= today && (Date.parse(today) - Date.parse(c.added)) / 86_400_000 <= within)
