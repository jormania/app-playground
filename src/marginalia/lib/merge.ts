/**
 * One reading of the Kobo brought into the library, and what came of it. Pure: the same reading twice says
 * nothing the second time.
 *
 * What a Kobo forgets, the library keeps. Sending a book again from Calibre gives it a clean slate there: unread,
 * no time, no marks. So a book once finished stays finished, time read only ever adds up, and a mark that is gone
 * from the Kobo is kept here and says so.
 */
import { openingIn } from './openings'
import { hash } from '../../shared/notionFiles'
import type { Book, Chapter, Library, News, Note, PastReading } from '../domain'
import type { FromFile } from './epub'
import { chapterName, fileIn, isComic, pathOf, type FromCalibre, type KoboBook, type KoboLibrary, type KoboNote } from './kobo'
import { plural } from '../../shared/words'
import { enrich, matcher, type CalibreBook } from './calibre'
import { facing, nameKey, nobody } from './names'
import { leftAlone } from './insights'
import { sinceOf } from './recap'
import { beganOn, statusOf } from './shelf'
import { sameWork } from './openLibrary'
import { settle } from './wants'
import { englishFirst } from './tongue'

/** Where each file of a book begins (0 to 1): how a place on the Kobo becomes a place in the book. */
export type Starts = Record<string, [string, number][]>
/** `calibre` is the list Calibre left on the device, `library` Calibre's own, where the app may read it. */
export interface Found { device: string; kobo: KoboLibrary; calibre: FromCalibre[]; library?: CalibreBook[]; starts: Starts }
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** How many readings are remembered: a year and more of them, read every day. It was 60, two months' worth. */
export const KEEP = 400

const pathKey = (p: string) => p.normalize('NFC').replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase()

/** Where in the book a file is, and so what chapter. */
export function placeIn(file: string, progress: number | undefined, starts: [string, number][] | undefined, chapters: Chapter[] | undefined): { at?: number; chapter?: string } {
  if (!file) return {}
  const same = (a: string) => a === file || a.endsWith(`/${file}`) || file.endsWith(`/${a}`)
  const i = starts?.findIndex(([f]) => same(f)) ?? -1
  const list = chapters ?? []
  const by = (at: number) => { let c: string | undefined; for (const x of list) { if (x.at > at + 1e-6) break; c = x.title } return c }
  if (i >= 0) {
    const [from, to] = [starts![i][1], starts![i + 1]?.[1] ?? 1]
    const at = from + (progress ?? 0) * (to - from)
    return { ...(progress !== undefined || from > 0 ? { at } : {}), chapter: list.find((c) => c.file && same(c.file))?.title ?? by(from) }
  }
  const own = list.find((c) => c.file && same(c.file))
  return own ? { at: own.at, chapter: own.title } : {}
}
/** The chapters as the Kobo has them, until the book's own file has been opened. */
const fromKobo = (k: KoboBook): { chapters: Chapter[]; starts: [string, number][] } => {
  const placed = k.chapters.filter((c) => c.at !== undefined)
  return { chapters: placed.filter((c) => c.title).map((c) => ({ title: c.title, at: c.at!, file: c.file })), starts: placed.map((c) => [c.file, c.at!]) }
}

/** So much is missing that it is more likely another Kobo, or half of one. All of it always is, however little there was. */
export const looksWrong = (missing: number, had: number) => missing > 0 && (missing === had || (missing > 5 && missing > had * 0.4))

/** The part of a book that a reading of the Kobo decides, to tell whether anything has to be sent. */
const facts = (b: Book) => hash(Object.entries({ ...b, uuid: 0, unread: 0, fine: 0, mine: 0, unsent: 0, notionId: 0, said: 0, told: 0, dropped: 0 }).filter(([, v]) => v !== undefined).sort(([x], [y]) => (x < y ? -1 : 1)))
/** What the Kobo's clock adds to what is known. Its count starts from nothing when a book is sent again. */
function moreSecs(k: { id: string; percent: number; secsRead: number }, was: Book | undefined): number {
  if (!was) return k.secsRead
  // What the Kobo last said isn't known where the book came from Notion: no more than what goes beyond the total is new.
  if (was.secsKobo === undefined) return Math.max(0, k.secsRead - was.secsRead)
  // A file under a new name that is less far along was sent again, and its count began from nothing. Of anything else only a
  // lower count tells that: in doubt too little is counted, never the same hours twice.
  const again = k.id !== was.kobo && k.percent < was.percent
  return !again && k.secsRead >= was.secsKobo ? k.secsRead - was.secsKobo : k.secsRead
}
/** A book that was read to the end once, whatever the Kobo says since. */
const readBefore = (b: Book | undefined) => !!b && (b.status === 'finished' || !!b.finished)
const noteFacts = (n: Note) => hash([n.text, n.said, n.chapter ?? 0, n.at === undefined ? 0 : Math.round(n.at * 1000), n.gone ?? 0, n.book])

export function mergeReading(lib: Library, found: Found, now: Date): { library: Library; reading: PastReading; missing: Book[] } {
  const day = dayOf(now)
  const first = !lib.reading
  const news: News[] = []
  const calibre = new Map(found.calibre.map((c) => [pathKey(c.path), c]))
  const calibreByName = new Map(found.calibre.map((c) => [nameKey(c), c]))
  const inLibrary = found.library && matcher(found.library)
  const here = new Set(found.kobo.books.map((k) => k.id))
  const byKobo = new Map(lib.books.map((b) => [b.kobo, b]))
  // A file that Calibre renamed is still the same book: one that has gone and one that has come, with the same record in
  // Calibre or the same name. Of several, the one that was there last. Without an author a title says too little.
  const lost = lib.books.filter((b) => !here.has(b.kobo)).sort((a, b) => (a.gone ?? '9').localeCompare(b.gone ?? '9'))
  const [byUuid, loose] = [new Map(lost.flatMap((b) => (b.uuid ? [[b.uuid, b] as const] : []))), new Map(lost.filter((b) => !nobody(b.author)).map((b) => [nameKey(b), b]))]
  const used = new Set<string>()
  const idOf = new Map<string, string>()

  const marked = new Map<string, KoboNote[]>()
  for (const n of found.kobo.notes) marked.set(n.book, [...(marked.get(n.book) ?? []), n])
  const had = new Map(lib.notes.map((n) => [n.id, n]))

  const books = found.kobo.books.map((k): Book => {
    const c = calibre.get(pathKey(pathOf(k.id))) ?? calibreByName.get(nameKey(k))
    let was = byKobo.get(k.id)
    if (!was) {
      const uuid = c?.uuid ?? inLibrary?.({ title: k.title, author: k.author || c?.author || '', isbn: k.isbn })?.uuid
      was = [uuid && byUuid.get(uuid), loose.get(nameKey({ title: k.title, author: k.author || c?.author || '' }))].find((l): l is Book => !!l && !used.has(l.id))
    }
    if (was) used.add(was.id)
    const listed = fromKobo(k)
    const opened = !!was?.bytes && was.chapters?.length
    const chapters = opened ? was!.chapters : listed.chapters.length ? listed.chapters : was?.chapters
    const starts = found.starts[k.id] ?? listed.starts
    const place = k.status === 'unread' || !k.bookmark ? {} : placeIn(fileIn(k.bookmark, k.id), undefined, starts, chapters)
    // Kobo's own name for the chapter, should the file have none.
    const named = place.chapter ?? (k.bookmark ? chapterName(k.chapters.find((x) => x.file === fileIn(k.bookmark!, k.id))?.title ?? '') : '')
    const wasRead = readBefore(was) && k.status === 'unread'
    const secs = moreSecs(k, was)
    let b: Book = {
      ...(was ?? { id: `b${hash(k.id)}${(k.id.length % 36).toString(36)}`, mine: {}, tags: [], hasCover: false, shelves: [] }),
      kobo: k.id, uuid: c?.uuid ?? was?.uuid, title: k.title, author: facing(k.author || c?.author || ''), series: k.series ?? c?.series ?? was?.series, seriesNo: k.seriesNo ?? (k.series ? undefined : c?.seriesNo) ?? was?.seriesNo,
      publisher: k.publisher ?? c?.publisher, language: k.language ?? c?.language ?? was?.language, isbn: k.isbn ?? c?.isbn ?? was?.isbn, about: englishFirst(k.about, c?.about),
      format: k.format, status: wasRead ? 'finished' : k.status, percent: wasRead ? 100 : k.percent, chapter: (k.status === 'reading' && named) || undefined, chapters,
      secsRead: (was?.secsRead ?? 0) + secs, secsKobo: k.secsRead,
      added: was?.added ?? k.added ?? day, started: beganOn(was?.started ?? (!was || was.status === 'unread' ? k.started : undefined), k.lastRead ?? was?.lastRead, (was?.secsRead ?? 0) + secs),
      finished: k.finished ?? was?.finished, lastRead: [k.lastRead, was?.lastRead].filter(Boolean).sort().at(-1), lastAt: k.status === 'reading' ? [k.lastAt, was?.lastAt].filter(Boolean).sort().at(-1) : undefined, tags: c?.tags.length ? c.tags : was?.tags ?? [], editionYear: c?.year ?? was?.editionYear, shelves: k.shelves, gone: null, said: undefined, dropped: undefined,
    }
    const own = inLibrary?.(b)
    if (own) b = enrich(b, own)
    // One in English that was found for it stays, whatever the Kobo's own copy says.
    b.about = englishFirst(b.about, was?.about)
    // Opened again after you gave it up: you haven't, then.
    if (was && b.mine.status === 'dropped' && (k.percent > was.percent || secs > 300)) b.mine = { ...b.mine, status: undefined }
    // On your pile until you read it.
    if (b.mine.next && (statusOf(b) === 'finished' || (statusOf(b) === 'reading' && !leftAlone(b, day)))) b.mine = clean({ ...b.mine, next: undefined })
    idOf.set(k.id, b.id)

    const say = (what: News['what'], said = '', n?: number) => {
      const read = what === 'moved' || what === 'finished' || what === 'started' || what === 'again'
      news.push({ what, book: b.id, title: b.title, author: b.author, said, ...(secs >= 60 && read ? { secs } : {}), ...(read ? { from: what === 'moved' || what === 'finished' ? was?.percent ?? 0 : 0, to: b.percent, ...(b.chapter ? { in: b.chapter } : {}) } : {}), ...(n ? { n } : {}) })
    }
    const at = b.chapter ? `${b.chapter}, ${b.percent}%` : `${b.percent}%`
    if (!was) { if (!first) { say('added'); if (b.status === 'finished') say('finished'); else if (b.status === 'reading') say('started', `Now at ${at}`) } } else {
      if (was.gone) say('back')
      if (b.status === 'finished' && was.status !== 'finished') say('finished')
      else if (b.status === 'reading' && was.status === 'finished') say('again', `Now at ${at}`)
      else if (b.status === 'reading' && was.status === 'unread') say('started', `Now at ${at}`)
      else if (b.status === 'reading' && b.percent !== was.percent) say('moved', was.chapter && b.chapter && was.chapter !== b.chapter ? `From ${was.chapter}, ${was.percent}%, to ${at}` : b.chapter ? `In ${b.chapter}, from ${was.percent}% to ${b.percent}%` : `From ${was.percent}% to ${b.percent}%`)
      else if (secs >= 60) say('moved', b.status === 'reading' ? `Still at ${at}` : '')
    }
    const fresh = (marked.get(k.id) ?? []).filter((n) => !had.has(n.id)).length
    if (fresh && !first) say('noted', plural(fresh, 'new note'), fresh)
    const next = { ...b, unsent: b.unsent }
    if (!was || facts(was) !== facts(next)) next.unsent = { ...next.unsent, facts: true }
    if (was && hash(was.mine) !== hash(next.mine)) next.unsent = { ...next.unsent, mine: true }
    return clean(next)
  })

  const missing: Book[] = []
  const left = lib.books.filter((b) => !used.has(b.id)).map((b): Book => {
    if (b.gone) return b
    missing.push(b)
    news.push({ what: 'removed', book: b.id, title: b.title, author: b.author, said: '' })
    return { ...b, gone: day, unsent: { ...b.unsent, facts: true } }
  })

  const all = [...books, ...left]
  const byId = new Map(all.map((b) => [b.id, b]))
  const notes = found.kobo.notes.flatMap((n): Note[] => {
    const book = idOf.get(n.book)
    if (!book) return []
    const was = had.get(n.id)
    const b = byId.get(book)!
    const own = found.kobo.books.find((k) => k.id === n.book)!
    const place = placeIn(fileIn(n.chapterId, n.book), n.progress, found.starts[n.book] ?? fromKobo(own).starts, b.chapters)
    const next: Note = clean({
      ...(was ?? { id: n.id }), book, text: n.text, said: n.said, chapter: place.chapter ?? (chapterName(own.chapters.find((c) => c.file === fileIn(n.chapterId, n.book))?.title ?? '') || was?.chapter), at: place.at ?? was?.at, on: n.on ?? was?.on ?? day, gone: undefined, dropped: undefined,
    })
    return [!was || noteFacts(was) !== noteFacts(next) ? { ...next, unsent: true } : next]
  })
  const kept = new Set(notes.map((n) => n.id))
  // Marks that couldn't be read aren't marks that have gone.
  const lostNotes = lib.notes.filter((n) => !kept.has(n.id)).map((n): Note => (n.gone || found.kobo.unmarked ? n : { ...n, gone: day, unsent: true }))

  const wants = settle(lib.wants, all, day)
  const arrived = new Set(wants.filter((w, i) => w.found && !lib.wants[i].found).map((w) => all.find((b) => !b.gone && sameWork(b, w))?.id))
  for (const n of news) if (n.what === 'added' && arrived.has(n.book)) n.said = 'It was on your books to find'

  const at = now.toISOString()
  const known = [lib.reading, lib.elsewhere].filter((x) => !!x).sort((a, b) => b.at.localeCompare(a.at))[0]
  const since = sinceOf(known, at)
  const reading: PastReading = { at, ...(since ? { since } : {}), ...(first ? { first: true as const } : {}), books: books.length, notes: notes.length, news: inOrder(news) }
  return {
    library: { ...lib, books: all, notes: [...notes, ...lostNotes], wants, reading: { at, device: found.device, ...(since ? { since } : {}) }, held: undefined, past: first || news.length ? [reading, ...lib.past].slice(0, KEEP) : lib.past },
    reading, missing,
  }
}
const ORDER: News['what'][] = ['finished', 'started', 'again', 'moved', 'noted', 'added', 'back', 'removed']
const inOrder = (news: News[]) => [...news].sort((a, b) => ORDER.indexOf(a.what) - ORDER.indexOf(b.what))
/** Fields that say nothing are left out, so that two equal books look equal. */
export function clean<T extends object>(x: T): T { return Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as T }

/** What a book's own file added: its words, its chapters, its subjects. Its notes find their place by it. */
export function applyFile(lib: Library, id: string, f: FromFile | null, bytes: number, starts: [string, number][], from: KoboNote[] = [], bookmark = ''): Library {
  const book = lib.books.find((b) => b.id === id)
  if (!book) return lib
  const chapters = f?.chapters.length ? f.chapters : book.chapters
  const at = book.status === 'reading' && bookmark ? placeIn(fileIn(bookmark, book.kobo), undefined, starts, chapters).chapter : undefined
  const next: Book = clean({
    ...book, bytes, chapters, chapter: at ?? book.chapter, words: f?.words ?? (isComic(book.format) ? undefined : book.words), pages: f?.pages ?? book.pages, tags: book.tags.length ? book.tags : f?.subjects ?? [], editionYear: book.editionYear ?? f?.year,
    series: book.series ?? f?.series, seriesNo: book.seriesNo ?? (book.series ? undefined : f?.seriesNo), language: book.language ?? f?.language, isbn: book.isbn ?? f?.isbn, begins: openingIn(f?.begins, book.author),
  })
  if (facts(next) !== facts(book)) next.unsent = { ...next.unsent, facts: true }
  const by = new Map(from.map((n) => [n.id, n]))
  return {
    ...lib, books: lib.books.map((b) => (b.id === id ? next : b)),
    notes: lib.notes.map((n) => {
      const k = n.book === id ? by.get(n.id) : undefined
      if (!k) return n
      const p = placeIn(fileIn(k.chapterId, book.kobo), k.progress, starts, chapters)
      const m = clean({ ...n, chapter: p.chapter ?? n.chapter, at: p.at ?? n.at })
      return noteFacts(m) === noteFacts(n) ? n : { ...m, unsent: true as const }
    }),
  }
}

/** What Calibre's own library says of the books you have. The same library when it says nothing new. */
export function applyCalibre(lib: Library, library: CalibreBook[]): Library {
  const find = matcher(library)
  let news = false
  const books = lib.books.map((b): Book => {
    const own = find(b)
    if (!own) return b
    const next = clean(enrich(b, own))
    if (facts(next) !== facts(b)) next.unsent = { ...next.unsent, facts: true }
    else if (next.uuid === b.uuid) return b
    news = true
    return next
  })
  return news ? { ...lib, books } : lib
}
