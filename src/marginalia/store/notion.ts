/**
 * Notion holds a full copy: a row a book, a row a mark. This device's own copy is the one the app works from, so
 * everything here is "bring in what changed there, then send what changed here", and can stop anywhere and be run
 * again.
 *
 * What the Kobo says of a book belongs to the device that read it last. What you say of it (a verdict, a note, its
 * type, genres and year, your next pile) can be said on any device, or typed in Notion, and goes everywhere.
 */
import { hash } from '../../shared/notionFiles'
import { describe, discard, findTables, itsOwnFault, late, linkTo, rows, setUpTables, trashRow, writeRow, type Page, type Refused, type TableLink } from '../../shared/notionTables'
import { beganOn } from '../lib/shelf'
import type { Book, Library, Mine, Note, Want } from '../domain'
import { around, fineOf, openIn, openTroubles } from '../lib/checks'
import { clean, KEEP } from '../lib/merge'
import { nameKey, nobody } from '../lib/names'
import { answered } from '../lib/openLibrary'
import { englishFirst } from '../lib/tongue'
import { heldNow, newsBetween, sinceOf } from '../lib/recap'
import { bookFromPage, factProps, mineProps, noteFromPage, noteProps, TABLES, toldOf, wantFromPage, wantProps, type BookRow, type Which } from './schema'

export type Link = TableLink
export { discard, linkTo, type Refused }
export type Ids = Record<Which, string>
export const look = (link: Link): Promise<Partial<Ids>> => findTables(link, TABLES)
export const setUp = async (link: Link): Promise<{ ids: Ids; said: string }> => { const { ids, said } = await setUpTables(link, TABLES); return { ids, said: said.books ?? '' } }
export const tell = (link: Link, ids: Ids, said: string) => describe(link, ids.books, said)
/** Said under the name of the books, for a person there and for this app on another device. */
export const sayRead = (at: string, books: number) => `Kobo last read ${at.slice(0, 16)}Z: ${books} books.`
export const readSaid = (s: string): { at: string } | null => { const m = /last read (\d{4}-\d\d-\d\dT\d\d:\d\d)Z/.exec(s); return m ? { at: `${m[1]}:00.000Z` } : null }

export interface Pulled {
  books: BookRow[]; notes: Note[]; wants: Want[]
  /** Rows a query left out that are too many to ask about one by one, while some of them turned out to be there: Notion's index is behind, and nothing is concluded from it. */
  unsure?: Set<string>
  /** Databases that were emptied: that is no word on any one book, so what is kept here stays, and goes back. */
  cleared?: Set<Which>
  /** Books, by id, whose row was joined with a second one; and notes whose row doesn't point at their book's. Both have something to send. */
  joined?: Set<string>
  astray?: Set<string>
  /** Second rows of one thing, to be thrown away once what they say is kept. */
  twins?: string[]
  /** When the Kobo was last read, by the word of whichever device did it. */ at: string }
export async function pull(link: Link, ids: Ids, held: Library, said = '', today = new Date().toISOString().slice(0, 10)): Promise<Pulled> {
  const [b, n, w] = [await rows(link, ids.books), await rows(link, ids.notes), await rows(link, ids.wants)]
  const known = (xs: { notionId?: string }[]) => xs.flatMap((x) => (x.notionId ? [x.notionId] : []))
  const unsure = new Set<string>()
  const cleared = new Set<Which>()
  for (const [which, there, ids_] of [['books', b, known(held.books)], ['notes', n, known(held.notes)], ['wants', w, known(held.wants)]] as [Which, Page[], string[]][]) {
    const seen = new Set(there.map((p) => p.id))
    const lost = ids_.filter((id) => !seen.has(id))
    // Many at once were cleared out on purpose, or were all written just now. A few of them tell which.
    const some = lost.length > FEW ? Array.from({ length: 5 }, (_, i) => lost[Math.floor((i * (lost.length - 1)) / 4)]) : lost
    const found = await late(link, there, some)
    there.push(...found)
    if (some !== lost && found.length) lost.forEach((id) => unsure.add(id))
    // All the books, or a great many of anything. A last note or want that you delete there is only that, unless the books went too.
    else if (some !== lost || (lost.length && !found.length && lost.length === ids_.length && (which === 'books' ? lost.length > 1 : cleared.has('books')))) cleared.add(which)
  }
  const books = oneRowEach(b.flatMap((p) => bookFromPage(p) ?? []), (x) => x.book.id, (x) => x.book.notionId!, (x) => !!x.coverUrl, (x, y) => { const mine = oneMine(x.book.mine, y.book.mine); return mine && { ...x, book: { ...x.book, mine } } })
  const notes = oneRowEach(n.flatMap((p) => noteFromPage(p) ?? []), (x) => x.id, (x) => x.notionId!, () => false, (x, y) => { const own = together({ star: x.star, later: x.later }, { star: y.star, later: y.later }, 'later'); return own && { ...x, ...own } })
  const wants = oneRowEach(w.flatMap((p) => wantFromPage(p, today) ?? []), (x) => x.id, (x) => x.notionId!, () => false, (x, y) => ({ ...y, ...x }))
  const row = new Map(books.stay.map((x) => [x.book.id, x.book.notionId!]))
  const points = new Map(n.map((p): [string, string] => [p.id, p.properties.Book?.relation?.[0]?.id ?? '']))
  const astray = new Set(notes.stay.filter((x) => row.has(x.book) && points.get(x.notionId!) !== row.get(x.book)).map((x) => x.id))
  return { wants: wants.stay, books: books.stay, notes: notes.stay, at: readSaid(said)?.at ?? '', unsure, cleared, joined: books.joined, astray: new Set([...astray, ...notes.joined]), twins: [...books.twins, ...notes.twins, ...wants.twins] }
}
/** More than this missing at once isn't asked about one by one (`late`, src/shared/notionTables.ts). */
const FEW = 20
/** What two rows say of one thing, as one. Null where they say different things: then a person decides, and both stay. */
function together<T extends object>(a: T, b: T, prose: keyof T): T | null {
  const out = { ...clean(b), ...clean(a) } as T
  for (const k of Object.keys(out) as (keyof T)[]) {
    if (a[k] === undefined || b[k] === undefined || JSON.stringify(a[k]) === JSON.stringify(b[k])) continue
    if (k !== prose) return null
    out[k] = `${a[k]}\n${b[k]}` as T[keyof T]
  }
  return out
}
/** What is asked of the skill is no word of yours to keep twice: the later asking stands, or the one that was answered. */
const oneMine = (a: Mine, b: Mine): Mine | null => {
  const at = ({ fix: f }: Mine) => (f ? `${f.since} ${f.said?.at ?? ''} ${f.done ?? ''}` : '')
  const fix = at(b) > at(a) ? b.fix : a.fix
  return together({ ...a, fix }, { ...b, fix }, 'note')
}
/** One thing in two rows: two devices sent it at the same moment, or an answer got lost and it was sent again. Every device keeps the same one, and what was said in the other. */
function oneRowEach<T>(all: T[], id: (x: T) => string, row: (x: T) => string, covered: (x: T) => boolean, join: (a: T, b: T) => T | null): { stay: T[]; twins: string[]; joined: Set<string> } {
  const by = new Map<string, T[]>()
  for (const x of all) by.set(id(x), [...(by.get(id(x)) ?? []), x])
  const weight = (x: T) => `${covered(x) ? 0 : 1}${row(x)}`
  const twins: string[] = []
  const joined = new Set<string>()
  const stay = [...by.values()].flatMap((xs) => {
    const [first, ...rest] = xs.length > 1 ? [...xs].sort((a, b) => weight(a).localeCompare(weight(b))) : xs
    let one = first
    const apart = rest.filter((x) => { const both = join(one, x); if (!both) return true; if (JSON.stringify(both) !== JSON.stringify(one)) joined.add(id(x)); one = both; twins.push(row(x)); return false })
    return [one, ...apart]
  })
  return { stay, twins, joined }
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
  // What you said is fine was kept on this device alone before it had a column.
  const legacy = (b: Book) => !!b.fine?.length && !b.mine.fine && !b.dropped
  if (lib.books.some(legacy)) return behind({ ...lib, books: lib.books.map((b) => (legacy(b) ? clean({ ...b, mine: clean({ ...b.mine, fine: fineOf(b).length ? fineOf(b) : undefined }), fine: undefined, unsent: { ...b.unsent, mine: true as const } }) : b)) })
  const open = openIn(lib.books)
  const late_ = (b: Book) => { if (!b.told || b.said || b.unsent?.facts || b.dropped) return false; const now = toldOf(b, open.get(b.id)); return hash({ ...b.told, looks: b.told.looks ?? '' }) !== hash(now) }
  return lib.books.some(late_) ? { ...lib, books: lib.books.map((b) => (late_(b) ? { ...b, unsent: { ...b.unsent, facts: true as const } } : b)) } : lib
}

const earliest = (...ds: (string | undefined)[]) => ds.filter((d): d is string => !!d && d !== '2000-01-01').sort()[0]
/** The same book known from two sides. What was read stays read, and time only adds up; the rest is as the first says. */
const keepPast = (b: Book, r: Book): Book => ({
  ...b, ...((r.status === 'finished' || r.finished) && b.status === 'unread' ? { status: 'finished' as const, percent: 100 } : {}), finished: b.finished ?? r.finished,
  // Notion has whole minutes, so a little more there is only the rounding. Where it truly has more, another computer counted, and what the Kobo's own clock said then isn't known here.
  ...(r.secsRead > b.secsRead + 60 ? { secsRead: r.secsRead, secsKobo: undefined } : {}),
  added: earliest(b.added, r.added) ?? b.added, started: beganOn(earliest(b.started, r.started), [b.lastRead, r.lastRead].filter(Boolean).sort().at(-1), Math.max(b.secsRead, r.secsRead)), lastRead: [b.lastRead, r.lastRead].filter(Boolean).sort().at(-1),
  ...(b.status === 'reading' ? { lastAt: [b.lastAt, r.lastAt].filter(Boolean).sort().at(-1) } : {}),
})
/**
 * Books this device met on the Kobo before it met them in Notion, under an id of its own. By the file they are the same
 * ones, or by the name, where the file in Notion isn't on the Kobo any more. Old id to new.
 */
export function adopted(lib: Library, books: BookRow[]): Map<string, string> {
  const held = new Set(lib.books.map((b) => b.id))
  const files = new Set(lib.books.map((b) => b.kobo))
  const free = new Map([...books].filter((x) => x.book.kobo && !held.has(x.book.id)).sort((x, y) => Number(!x.book.gone) - Number(!y.book.gone)).map((x) => [x.book.kobo, x.book.id]))
  const byName = new Map([...books].filter((x) => !held.has(x.book.id) && !files.has(x.book.kobo) && !nobody(x.book.author)).sort((x, y) => Number(!x.book.gone) - Number(!y.book.gone)).map((x) => [nameKey(x.book), x.book.id]))
  const there = new Set(books.map((x) => x.book.id))
  const taken = new Set<string>()
  return new Map(lib.books.flatMap((b) => {
    if (b.notionId || b.dropped || there.has(b.id)) return []
    const id = [free.get(b.kobo), byName.get(nameKey(b))].find((x) => x && !taken.has(x))
    if (id) taken.add(id)
    return id ? [[b.id, id] as const] : []
  }))
}

export function absorb(before: Library, { books, notes, wants, at, unsure = new Set(), cleared = new Set(), joined = new Set(), astray = new Set() }: Pulled): Library {
  const names = adopted(before, books)
  const lib: Library = names.size ? { ...before, books: before.books.map((b) => (names.has(b.id) ? { ...b, id: names.get(b.id)! } : b)), notes: before.notes.map((n) => (names.has(n.book) ? { ...n, book: names.get(n.book)!, unsent: true as const } : n)) } : before
  const here = lib.reading?.at ?? ''
  // A minute's grace: the word in Notion has no seconds.
  const theirs = !!at && at > (here ? `${here.slice(0, 16)}:59.999Z` : '')
  const byRow = new Map(books.map((x) => [x.book.notionId!, x]))
  const byId = new Map([...books].reverse().map((x) => [x.book.id, x]))
  const used = new Set<string>()
  /** Books that get another row, so their notes have to point there. */
  const moved = new Set<string>()
  const mine = lib.books.flatMap((held): Book[] => {
    let b = held
    const r = (b.notionId && byRow.get(b.notionId)) || byId.get(b.id)
    if (!r && b.notionId && unsure.has(b.notionId)) return [b]
    if (b.dropped) return r ? [{ ...b, notionId: r.book.notionId }] : []
    if (!r) {
      if (!b.notionId) return [b]
      // Its row was deleted in Notion. What has left the Kobo goes with it; what is there gets a new one.
      if (b.gone && !cleared.has('books')) return []
      moved.add(b.id)
      return [{ ...b, notionId: undefined, unsent: { facts: true, mine: true, ...(b.hasCover ? { cover: true as const } : {}) } }]
    }
    used.add(r.book.id)
    // What another device saw finished stays so, also where this one read the Kobo later and found it wiped.
    b = keepPast(b, r.book)
    if (!b.notionId) b = { ...b, unsent: { ...b.unsent, facts: true } }
    // Another row than the one this was sent to, which is gone: another device made it, and may not have known all you said here.
    const anew = !!b.notionId && b.notionId !== r.book.notionId
    const own = b.unsent?.mine ? b.mine : anew ? { ...b.mine, ...clean(r.book.mine) } : theirs || joined.has(b.id) ? r.book.mine : mineFrom(b, r)
    // What was told was told to the other row.
    if (anew) b = clean({ ...b, told: undefined, unsent: { ...b.unsent, mine: true as const } })
    if (joined.has(b.id)) b = { ...b, unsent: { ...b.unsent, mine: true } }
    // The other device read the Kobo later: its word on the facts, but what only the files can say is kept. What this one
    // still had to send (what Open Library said, a reading from before) goes along, never over it.
    if (theirs) { const next = clean({ ...b, ...clean({ ...r.book, chapters: undefined, tags: undefined }), about: englishFirst(r.book.about, b.about), tags: b.tags.length ? b.tags : r.book.tags, chapters: b.chapters?.length ? b.chapters : r.book.chapters, asked: answered(b.asked) ? b.asked : answered(r.book.asked) ? r.book.asked : b.asked ?? r.book.asked, gone: r.book.gone, chapter: r.book.chapter, hasCover: b.hasCover || r.book.hasCover, secsKobo: undefined, mine: own, unsent: b.unsent }); return [b.unsent?.facts ? clean(keepPast(next, b)) : next] }
    const typed = !b.unsent?.mine && !same(own, r.book.mine)
    return [clean({ ...b, about: englishFirst(b.about, r.book.about), mine: own, ...(typed ? { unsent: { ...b.unsent, mine: true as const } } : {}), asked: answered(b.asked) ? b.asked : answered(r.book.asked) ? r.book.asked : b.asked ?? r.book.asked, hasCover: b.hasCover || r.book.hasCover, ...(b.said ? { said: r.book.said } : {}), notionId: r.book.notionId })]
  })
  const have = new Set(mine.map((b) => b.id))
  const fresh = [...byId.values()].filter((x) => !used.has(x.book.id) && !have.has(x.book.id)).map((x) => (joined.has(x.book.id) ? { ...x.book, unsent: { mine: true as const } } : x.book)).reverse()

  const nRow = new Map(notes.map((n) => [n.notionId!, n]))
  const nId = new Map([...notes].reverse().map((n) => [n.id, n]))
  const books_ = [...mine, ...fresh]
  const known = new Set(books_.map((b) => b.id))
  const kept = lib.notes.flatMap((n): Note[] => {
    const r = (n.notionId && nRow.get(n.notionId)) || nId.get(n.id)
    if (!r && n.notionId && unsure.has(n.notionId)) return [n]
    if (n.dropped) return r ? [{ ...n, notionId: r.notionId }] : []
    if (!r) return !n.notionId ? [n] : n.gone && !cleared.has('notes') ? [] : [{ ...n, notionId: undefined, unsent: true }]
    const anew = n.notionId !== r.notionId
    const unsent = n.unsent || (anew && ((n.star && !r.star) || (n.later && !r.later))) || astray.has(n.id) || moved.has(n.book) ? true as const : undefined
    // The star and the later thought are yours, from whichever device you gave them; the rest is the Kobo's.
    const own = n.edited ? { star: n.star, later: n.later } : anew ? { star: n.star ?? r.star, later: n.later ?? r.later } : { star: r.star, later: r.later }
    return [clean({ ...(theirs && !n.unsent ? { ...r, id: n.id } : n), ...own, edited: n.edited, notionId: r.notionId, unsent })]
  })
  const ids = new Set(kept.map((n) => n.id))
  const more = [...nId.values()].filter((n) => !ids.has(n.id) && known.has(n.book)).map((n) => (astray.has(n.id) ? { ...n, unsent: true as const } : n)).reverse()
  // Wants belong to no device: what changed here and wasn't sent wins, otherwise the row does.
  const [wRow, wId] = [new Map(wants.map((w) => [w.notionId!, w])), new Map([...wants].reverse().map((w) => [w.id, w]))]
  const list = lib.wants.flatMap((w): Want[] => {
    const r = (w.notionId && wRow.get(w.notionId)) || wId.get(w.id)
    if (!r && w.notionId && unsure.has(w.notionId)) return [w]
    if (w.dropped) return r ? [{ ...w, notionId: r.notionId }] : []
    if (!r) return !w.notionId ? [w] : cleared.has('wants') ? [{ ...w, notionId: undefined, unsent: true }] : []
    return [w.unsent ? { ...w, notionId: r.notionId } : { ...r, id: w.id }]
  })
  const got = new Set(list.map((w) => w.id))
  const wanted = [...list, ...[...wId.values()].filter((w) => !got.has(w.id)).reverse()]
  const next = { ...lib, wants: wanted, books: books_, notes: [...kept, ...more] }
  return theirs ? toldOfReading(lib, next, at) : next
}
/** Another device read the Kobo: what is new since this one last heard of it. The same word a second time says nothing. */
function toldOfReading(before: Library, next: Library, at: string): Library {
  const last = before.elsewhere?.at ?? ''
  if (at <= last) return before.held ? next : { ...next, held: heldNow(next) }
  const since = sinceOf([before.elsewhere, before.reading].filter((x) => !!x).sort((a, b) => b.at.localeCompare(a.at))[0], at)
  const first = !before.held && !before.books.length
  const news = first ? [] : newsBetween(before.held ?? heldNow(before), next)
  const reading = { at, ...(since ? { since } : {}), ...(first ? { first: true as const } : {}), books: next.books.filter((b) => !b.gone).length, notes: next.notes.length, news }
  return { ...next, elsewhere: { at, ...(since ? { since } : {}) }, held: heldNow(next), past: first || news.length ? [reading, ...next.past].slice(0, KEEP) : next.past }
}

/** Another Notion page than the one these were sent to, or other databases on it: nothing is known there yet, so everything is sent, and nothing here is taken for deleted. */
export const elsewhere = (lib: Library, which: readonly Which[] = ['books', 'notes', 'wants']): Library => ({
  ...lib,
  books: !which.includes('books') ? lib.books : lib.books.filter((b) => !b.dropped).map((b) => ({ ...b, notionId: undefined, unsent: { facts: true, mine: true, ...(b.hasCover ? { cover: true as const } : {}) } })),
  // A note points at a row among the books, so with new books it is written again.
  notes: which.includes('notes') ? lib.notes.filter((n) => !n.dropped).map((n) => ({ ...n, notionId: undefined, unsent: true })) : which.includes('books') ? lib.notes.map((n) => ({ ...n, unsent: true })) : lib.notes,
  wants: !which.includes('wants') ? lib.wants : lib.wants.filter((w) => !w.dropped).map((w) => ({ ...w, notionId: undefined, unsent: true })),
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
  signal?: AbortSignal
}
export async function push(link: Link, ids: Ids, p: Pushing): Promise<Refused[]> {
  const refused: Refused[] = []
  const first = unsentIn(p.library())
  const pictures = first.books.filter((b) => b.unsent?.cover && !b.dropped)
  const total = first.books.length + first.notes.length + first.wants.length + pictures.length
  const among = around(p.library().books)
  let done = 0
  const careful = async (id: string, name: string, fn: () => Promise<void>) => {
    p.signal?.throwIfAborted()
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
    const looks = openTroubles(b, among)
    const marked = p.library().notes.filter((n) => n.book === id && !n.dropped).length
    const properties = { ...(b.unsent.facts || !b.notionId ? factProps(b, marked, looks) : {}), ...(b.unsent.mine || !b.notionId ? mineProps(b, looks) : {}) }
    // Sending three hundred rows takes minutes. What the row was given before and is still so isn't written again, or it would
    // undo what you type there meanwhile (2026-12-30: four of the owner's corrections went that way).
    for (const p of asTold(b)) delete properties[p]
    p.bookSent(id, await writeRow(link, ids.books, b.notionId, properties), { ...b, told: toldOf(b, looks), unsent: { facts: true, mine: true } })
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

/** How it is sorted, as far as the row already has it from here. */
export function asTold(b: Book): string[] {
  if (!b.told || !b.notionId) return []
  const now = toldOf(b)
  return [...(now.type === b.told.type ? ['Type'] : []), ...(now.genres === b.told.genres ? ['Genres'] : []), ...(now.year === b.told.year ? (now.year ? ['Year', 'Period'] : ['Year']) : [])]
}

const bare = (x: Book | Note | Want, more: object) => hash(Object.entries({ ...x, unsent: 0, edited: 0, notionId: 0, told: 0, ...more }).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)))
/** Clear what was sent and still is as it was sent. */
export function markBook(now: Book, notionId: string, sent: Book): Book {
  const left = { ...now.unsent }
  if (sent.unsent?.facts && bare(now, { mine: 0 }) === bare(sent, { mine: 0 })) delete left.facts
  if (sent.unsent?.mine && hash(clean(now.mine)) === hash(clean(sent.mine))) delete left.mine
  if (sent.unsent?.cover) delete left.cover
  return clean({ ...now, notionId, ...(sent.unsent?.facts || sent.unsent?.mine ? { told: sent.told ?? toldOf(sent) } : {}), unsent: Object.keys(left).length ? left : undefined })
}
export const markNote = (now: Note, notionId: string, sent: Note): Note => { const asSent = bare(now, {}) === bare(sent, {}); return clean({ ...now, notionId, unsent: asSent ? undefined : true, edited: asSent ? undefined : now.edited }) }
export const markWant = (now: Want, notionId: string, sent: Want): Want => clean({ ...now, notionId, unsent: bare(now, {}) === bare(sent, {}) ? undefined : true })
