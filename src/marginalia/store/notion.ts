/**
 * Notion holds a full copy: a row a book, a row a mark. This device's own copy is the one the app works from, so
 * everything here is "bring in what changed there, then send what changed here", and can stop anywhere and be run
 * again.
 *
 * What the Kobo says of a book belongs to the device that read it last. What you say of it (a verdict, a note, its
 * type, genres and year, your next pile) can be said on any device, or typed in Notion, and goes everywhere.
 */
import { hash } from '../../shared/notionFiles'
import { describe, findTables, itsOwnFault, late, linkTo, rows, setUpTables, trashRow, writeRow, type Refused, type TableLink } from '../../shared/notionTables'
import type { Book, Library, Mine, Note, Want } from '../domain'
import { clean } from '../lib/merge'
import { bookFromPage, factProps, mineProps, noteFromPage, noteProps, TABLES, toldOf, wantFromPage, wantProps, type BookRow, type Which } from './schema'

export type Link = TableLink
export { linkTo, type Refused }
export type Ids = Record<Which, string>
export const look = (link: Link): Promise<Partial<Ids>> => findTables(link, TABLES)
export const setUp = async (link: Link): Promise<{ ids: Ids; said: string }> => { const { ids, said } = await setUpTables(link, TABLES); return { ids, said: said.books ?? '' } }
export const tell = (link: Link, ids: Ids, said: string) => describe(link, ids.books, said)
/** Said under the name of the books, for a person there and for this app on another device. */
export const sayRead = (at: string, books: number) => `Kobo last read ${at.slice(0, 16)}Z: ${books} books.`
export const readSaid = (s: string): { at: string } | null => { const m = /last read (\d{4}-\d\d-\d\dT\d\d:\d\d)Z/.exec(s); return m ? { at: `${m[1]}:00.000Z` } : null }

export interface Pulled { books: BookRow[]; notes: Note[]; wants: Want[]; /** When the Kobo was last read, by the word of whichever device did it. */ at: string }
export async function pull(link: Link, ids: Ids, held: Library, said = '', today = new Date().toISOString().slice(0, 10)): Promise<Pulled> {
  const [b, n, w] = [await rows(link, ids.books), await rows(link, ids.notes), await rows(link, ids.wants)]
  const known = (xs: { notionId?: string }[]) => xs.flatMap((x) => (x.notionId ? [x.notionId] : []))
  b.push(...await late(link, b, known(held.books)))
  n.push(...await late(link, n, known(held.notes)))
  w.push(...await late(link, w, known(held.wants)))
  return { wants: w.flatMap((p) => wantFromPage(p, today) ?? []), books: b.flatMap((p) => bookFromPage(p) ?? []), notes: n.flatMap((p) => noteFromPage(p) ?? []), at: readSaid(said)?.at ?? '' }
}

/** What stands in the row now, against what it was last given: the difference is yours, typed in Notion. */
function mineFrom(b: Book, { book: r, shown }: BookRow): Mine {
  const mine: Mine = { ...r.mine }
  if (!b.told) return mine
  if (shown.type && shown.type !== b.told.type) mine.type = shown.type
  if (shown.genres.length && [...shown.genres].sort().join('; ') !== b.told.genres) mine.genres = shown.genres
  if (shown.year !== undefined && String(shown.year) !== b.told.year) mine.year = shown.year
  return clean(mine)
}
const same = (a: Mine, b: Mine) => { const of = (m: Mine) => hash(Object.entries(clean(m)).sort(([x], [y]) => (x < y ? -1 : 1))); return of(a) === of(b) }
/** Sorted differently since they were sent (a rule got better, Open Library answered): their rows are behind. */
export const behind = (lib: Library): Library => {
  const late_ = (b: Book) => !!b.told && !b.said && !b.unsent?.facts && !b.dropped && hash(b.told) !== hash(toldOf(b))
  return lib.books.some(late_) ? { ...lib, books: lib.books.map((b) => (late_(b) ? { ...b, unsent: { ...b.unsent, facts: true as const } } : b)) } : lib
}

export function absorb(lib: Library, { books, notes, wants, at }: Pulled): Library {
  const here = lib.reading?.at ?? ''
  // A minute's grace: the word in Notion has no seconds.
  const theirs = !!at && at > (here ? `${here.slice(0, 16)}:59.999Z` : '')
  const byRow = new Map(books.map((x) => [x.book.notionId!, x]))
  const byId = new Map([...books].reverse().map((x) => [x.book.id, x]))
  const used = new Set<string>()
  const mine = lib.books.flatMap((b): Book[] => {
    const r = (b.notionId && byRow.get(b.notionId)) || byId.get(b.id)
    if (b.dropped) return r ? [{ ...b, notionId: r.book.notionId }] : []
    if (!r) {
      if (!b.notionId) return [b]
      // Its row was deleted in Notion. What has left the Kobo goes with it; what is there gets a new one.
      return b.gone ? [] : [{ ...b, notionId: undefined, unsent: { facts: true, mine: true, ...(b.hasCover ? { cover: true as const } : {}) } }]
    }
    used.add(r.book.id)
    const own = b.unsent?.mine ? b.mine : theirs ? r.book.mine : mineFrom(b, r)
    // The other device read the Kobo later: its word on the facts, but what only the files can say is kept.
    if (theirs && !b.unsent?.facts) return [clean({ ...b, ...clean({ ...r.book, chapters: undefined, tags: undefined }), tags: b.tags.length ? b.tags : r.book.tags, chapters: b.chapters?.length ? b.chapters : r.book.chapters, asked: b.asked ?? r.book.asked, gone: r.book.gone, chapter: r.book.chapter, hasCover: b.hasCover || r.book.hasCover, secsKobo: undefined, mine: own, unsent: b.unsent })]
    const typed = !b.unsent?.mine && !same(own, r.book.mine)
    return [clean({ ...b, mine: own, ...(typed ? { unsent: { ...b.unsent, mine: true as const } } : {}), asked: b.asked ?? r.book.asked, hasCover: b.hasCover || r.book.hasCover, notionId: r.book.notionId })]
  })
  const have = new Set(mine.map((b) => b.id))
  const fresh = [...byId.values()].filter((x) => !used.has(x.book.id) && !have.has(x.book.id)).map((x) => x.book).reverse()

  const nRow = new Map(notes.map((n) => [n.notionId!, n]))
  const nId = new Map([...notes].reverse().map((n) => [n.id, n]))
  const books_ = [...mine, ...fresh]
  const known = new Set(books_.map((b) => b.id))
  const kept = lib.notes.flatMap((n): Note[] => {
    const r = (n.notionId && nRow.get(n.notionId)) || nId.get(n.id)
    if (n.dropped) return r ? [{ ...n, notionId: r.notionId }] : []
    if (!r) return !n.notionId ? [n] : n.gone ? [] : [{ ...n, notionId: undefined, unsent: true }]
    if (n.unsent) return [{ ...n, notionId: r.notionId }]
    return [theirs ? clean({ ...r, id: n.id }) : clean({ ...n, star: r.star, later: r.later, notionId: r.notionId })]
  })
  const ids = new Set(kept.map((n) => n.id))
  const more = [...nId.values()].filter((n) => !ids.has(n.id) && known.has(n.book)).reverse()
  // Wants belong to no device: what changed here and wasn't sent wins, otherwise the row does.
  const [wRow, wId] = [new Map(wants.map((w) => [w.notionId!, w])), new Map([...wants].reverse().map((w) => [w.id, w]))]
  const list = lib.wants.flatMap((w): Want[] => {
    const r = (w.notionId && wRow.get(w.notionId)) || wId.get(w.id)
    if (w.dropped) return r ? [{ ...w, notionId: r.notionId }] : []
    if (!r) return w.notionId ? [] : [w]
    return [w.unsent ? { ...w, notionId: r.notionId } : { ...r, id: w.id }]
  })
  const got = new Set(list.map((w) => w.id))
  const wanted = [...list, ...[...wId.values()].filter((w) => !got.has(w.id)).reverse()]
  return { ...lib, wants: wanted, books: books_, notes: [...kept, ...more], ...(theirs ? { elsewhere: { at } } : {}) }
}

/** Another Notion page than the one these were sent to: nothing is known of it yet, so everything is sent. */
export const elsewhere = (lib: Library): Library => ({
  ...lib,
  books: lib.books.filter((b) => !b.dropped).map((b) => ({ ...b, notionId: undefined, unsent: { facts: true, mine: true, ...(b.hasCover ? { cover: true as const } : {}) } })),
  notes: lib.notes.filter((n) => !n.dropped).map((n) => ({ ...n, notionId: undefined, unsent: true })),
  wants: lib.wants.filter((w) => !w.dropped).map((w) => ({ ...w, notionId: undefined, unsent: true })),
})
export const unsentIn = (lib: Library) => ({ books: lib.books.filter((b) => b.dropped || (b.unsent && Object.keys(b.unsent).length)), notes: lib.notes.filter((n) => n.unsent || n.dropped), wants: lib.wants.filter((w) => w.unsent || w.dropped) })
export const countUnsent = (lib: Library) => { const u = unsentIn(lib); return u.books.length + u.notes.length + u.wants.length }

export interface Pushing {
  library: () => Library
  /** The row was written with `sent`; whatever changed here meanwhile is still to be sent. Null when it was thrown away. */
  bookSent: (id: string, notionId: string | null, sent: Book) => void
  noteSent: (id: string, notionId: string | null, sent: Note) => void
  wantSent: (id: string, notionId: string | null, sent: Want) => void
  cover: (id: string) => Promise<Blob | null>
  onProgress?: (done: number, total: number) => void
}
export async function push(link: Link, ids: Ids, p: Pushing): Promise<Refused[]> {
  const refused: Refused[] = []
  const first = unsentIn(p.library())
  const pictures = first.books.filter((b) => b.unsent?.cover && !b.dropped)
  const total = first.books.length + first.notes.length + first.wants.length + pictures.length
  let done = 0
  const careful = async (id: string, name: string, fn: () => Promise<void>) => {
    try { await fn() } catch (e) { if (!itsOwnFault(e)) throw e; refused.push({ id, name, why: (e as Error).message }) }
    p.onProgress?.(++done, total)
  }
  const bookOf = (id: string) => p.library().books.find((b) => b.id === id)
  // Books before the notes that point at them, and the pictures last, so that the list in Notion is whole early.
  for (const { id, title } of first.books) await careful(id, title, async () => {
    const b = bookOf(id)
    if (!b) return
    if (b.dropped) { if (b.notionId) await trashRow(link, b.notionId).catch((e) => { if (!itsOwnFault(e)) throw e }); p.bookSent(id, null, b); return }
    if (!b.unsent || !(b.unsent.facts || b.unsent.mine || !b.notionId)) return
    const marked = p.library().notes.filter((n) => n.book === id && !n.dropped).length
    const properties = { ...(b.unsent.facts || !b.notionId ? factProps(b, marked) : {}), ...(b.unsent.mine || !b.notionId ? mineProps(b) : {}) }
    p.bookSent(id, await writeRow(link, ids.books, b.notionId, properties), { ...b, unsent: { facts: true, mine: true } })
  })
  for (const { id, text, said } of first.notes) await careful(id, (text || said).slice(0, 60), async () => {
    const n = p.library().notes.find((x) => x.id === id)
    if (!n) return
    if (n.dropped) { if (n.notionId) await trashRow(link, n.notionId).catch((e) => { if (!itsOwnFault(e)) throw e }); p.noteSent(id, null, n); return }
    p.noteSent(id, await writeRow(link, ids.notes, n.notionId, noteProps(n, bookOf(n.book)?.notionId)), n)
  })
  for (const { id, title } of first.wants) await careful(id, title, async () => {
    const w = p.library().wants.find((x) => x.id === id)
    if (!w) return
    if (w.dropped) { if (w.notionId) await trashRow(link, w.notionId).catch((e) => { if (!itsOwnFault(e)) throw e }); p.wantSent(id, null, w); return }
    p.wantSent(id, await writeRow(link, ids.wants, w.notionId, wantProps(w)), w)
  })
  for (const { id, title } of pictures) await careful(id, `${title}, its cover`, async () => {
    const b = bookOf(id)
    if (!b?.unsent?.cover || !b.notionId) return
    const blob = await p.cover(id)
    if (blob) await link.attach(b.notionId, blob)
    p.bookSent(id, b.notionId, { ...b, unsent: { cover: true } })
  })
  return refused
}

const bare = (x: Book | Note | Want, more: object) => hash(Object.entries({ ...x, unsent: 0, notionId: 0, told: 0, ...more }).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)))
/** Clear what was sent and still is as it was sent. */
export function markBook(now: Book, notionId: string, sent: Book): Book {
  const left = { ...now.unsent }
  if (sent.unsent?.facts && bare(now, { mine: 0 }) === bare(sent, { mine: 0 })) delete left.facts
  if (sent.unsent?.mine && hash(clean(now.mine)) === hash(clean(sent.mine))) delete left.mine
  if (sent.unsent?.cover) delete left.cover
  return clean({ ...now, notionId, ...(sent.unsent?.facts || sent.unsent?.mine ? { told: toldOf(sent) } : {}), unsent: Object.keys(left).length ? left : undefined })
}
export const markNote = (now: Note, notionId: string, sent: Note): Note => clean({ ...now, notionId, unsent: bare(now, {}) === bare(sent, {}) ? undefined : true })
export const markWant = (now: Want, notionId: string, sent: Want): Want => clean({ ...now, notionId, unsent: bare(now, {}) === bare(sent, {}) ? undefined : true })
