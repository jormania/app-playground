/** Questions the screens ask of the library. */
import { foldText } from '../../shared/text'
import { GENRES, PERIODS, TROUBLES, TYPES, type Book, type Genre, type Library, type Note, type Period, type Status, type Trouble, type Type } from '../domain'
import { openIn } from './checks'
import { isSure, kindOf, whenOf } from './kinds'

/** What a book is to you: your word before the Kobo's. */
export const statusOf = (b: Book): Status => (b.mine.status === 'finished' ? 'finished' : b.mine.status === 'dropped' && b.status !== 'finished' ? 'dropped' : b.status)
/** Read to the end at least once, also while you read it again. */
export const everRead = (b: Book) => statusOf(b) === 'finished' || !!b.finished
/**
 * The Kobo's own "started" is the last time you sat down with a book, so it is mostly the day you finished it. A day that
 * can't have held all that reading isn't when it began.
 */
export const beganOn = (started: string | undefined, lastRead: string | undefined, secs: number) => (started && (!lastRead || started < lastRead || (secs >= 60 && secs <= 3 * 3600)) ? started : undefined)
/**
 * Books somebody ticked off as finished, two or more on one day, and the Kobo never saw them read: that day says nothing
 * about when they were. Only where the Kobo counts time at all.
 */
export function tickedOff(books: Book[]): Set<string> {
  const by = new Map<string, Book[]>()
  if (books.some((b) => b.secsRead >= 60)) for (const b of books) if (b.finished && b.secsRead < 60) by.set(b.finished, [...(by.get(b.finished) ?? []), b])
  return new Set([...by.values()].filter((x) => x.length > 1).flat().map((b) => b.id))
}
/** Picked to read next: not started, or begun and left. Reading it takes it off (merge.ts). */
export const onPile = (b: Book) => !b.gone && !!b.mine.next && (statusOf(b) === 'unread' || statusOf(b) === 'reading')
/** The volume after this one, where it waits on the Kobo. With a gap between them it isn't what comes next. */
export const nextVolume = (books: Book[], b: Book): Book | undefined => (b.series && b.seriesNo ? books.filter((x) => !x.gone && x.series === b.series && x.seriesNo! > b.seriesNo! && x.seriesNo! <= b.seriesNo! + 1 && statusOf(x) === 'unread').sort((x, y) => x.seriesNo! - y.seriesNo!)[0] : undefined)
export const STATUS_NAME: Record<Status, string> = { reading: 'Reading', unread: 'Not started', finished: 'Finished', dropped: 'Gave up' }

/** A page of print holds about this many words. */
const A_PAGE = 280
/** The words in it, unless it is a comic: what little text its file has says nothing of how long that is. */
const wordsOf = (b: Book) => (b.words && b.words < 12_000 && kindOf(b).type === 'Manga & comics' ? undefined : b.words)
export const pagesOf = (b: Book): number | undefined => b.pages ?? (wordsOf(b) ? Math.max(1, Math.round(b.words! / A_PAGE)) : b.asked?.pages)
const AVERAGE = 230
/** Your own pace, in words a minute, from the books the Kobo timed; an ordinary reader's until there are enough. */
export function paceOf(books: Book[]): { wpm: number; yours: boolean } {
  let [words, secs, n] = [0, 0, 0]
  for (const b of books) {
    if (!b.words || b.secsRead < 1800 || b.percent < 15) continue
    const w = b.words * (b.percent / 100)
    const wpm = w / (b.secsRead / 60)
    // Read partly elsewhere, or left open on the table.
    if (wpm < 80 || wpm > 600) continue
    words += w; secs += b.secsRead; n += 1
  }
  return n >= 3 ? { wpm: Math.round(words / (secs / 60)), yours: true } : { wpm: AVERAGE, yours: false }
}
/**
 * Your pace in this very book: yours in general, drawn towards how this one has gone the longer you are in it. An hour
 * of it weighs as much as all the others. A clock that can't be right (left open, read elsewhere) changes nothing.
 */
export function paceIn(b: Book, wpm: number): number {
  const [mins, words] = [b.secsRead / 60, ((b.words ?? 0) * b.percent) / 100]
  if (mins < 20 || b.percent < 3 || words / mins < 80 || words / mins > 600) return wpm
  return Math.min(wpm * 1.6, Math.max(wpm * 0.6, (words + wpm * 60) / (mins + 60)))
}
/** Seconds to read the whole of it, or what is left at the pace it has gone so far. */
export function secsFor(b: Book, usual: number, left = false): number | undefined {
  const part = left ? 1 - b.percent / 100 : 1
  const wpm = left ? paceIn(b, usual) : usual
  const words = wordsOf(b)
  if (words) return (words * part * 60) / wpm
  // A page of comics takes about a quarter of a minute.
  if (b.pages) return b.pages * part * (kindOf(b).type === 'Manga & comics' ? 15 : (A_PAGE * 60) / wpm)
  return undefined
}

/* ── finding ─────────────────────────────────────────────────────────────── */
export const SORTS = { recent: 'Last read', added: 'Recently added', title: 'Title', author: 'Author', year: 'Year written', length: 'Length' } as const
export type Sort = keyof typeof SORTS
export interface Filter { query: string; status: Status | ''; type: Type | ''; genre: Genre | ''; period: Period | ''; shelf: string; only: '' | 'marked' | 'loved' | 'next' | 'unsorted' | 'undated'; /** What is wrong with it, or `any` of it. */ trouble: Trouble | 'any' | ''; left: boolean; sort: Sort }
export const NO_FILTER: Filter = { query: '', status: '', type: '', genre: '', period: '', shelf: '', only: '', trouble: '', left: false, sort: 'recent' }
export function asFilter(x: unknown): Filter {
  const f = (x && typeof x === 'object' ? x : {}) as Partial<Filter>
  const one = <T extends string>(v: unknown, of: readonly T[]): T | '' => (of.includes(v as T) ? (v as T) : '')
  return {
    query: typeof f.query === 'string' ? f.query : '', status: one(f.status, ['unread', 'reading', 'finished', 'dropped']), type: one(f.type, TYPES), genre: one(f.genre, GENRES), period: one(f.period, PERIODS.map((p) => p.name)),
    shelf: typeof f.shelf === 'string' ? f.shelf : '', only: one(f.only, ['marked', 'loved', 'next', 'unsorted', 'undated']), trouble: one(f.trouble, ['any', ...TROUBLES] as const), left: !!f.left, sort: f.sort && f.sort in SORTS ? f.sort : 'recent',
  }
}
export const lastTouched = (b: Book) => b.lastRead ?? b.added
/** The one you had open last comes first; on the same day, by the hour. */
const latest = (a: Book, b: Book) => lastTouched(b).localeCompare(lastTouched(a)) || (b.lastAt ?? '').localeCompare(a.lastAt ?? '')
const surname = (b: Book) => { const a = b.author.split(', ')[0]; return foldText(a.includes(' ') ? `${a.split(' ').at(-1)} ${a}` : a) || '\uffff' }
const bySort: Record<Sort, (a: Book, b: Book) => number> = {
  recent: latest,
  added: (a, b) => b.added.localeCompare(a.added),
  title: (a, b) => sortTitle(a.title).localeCompare(sortTitle(b.title)),
  author: (a, b) => surname(a).localeCompare(surname(b)) || (a.series ?? '').localeCompare(b.series ?? '') || (a.seriesNo ?? 0) - (b.seriesNo ?? 0),
  year: (a, b) => atYear(a) - atYear(b),
  length: (a, b) => (pagesOf(a) ?? 1e9) - (pagesOf(b) ?? 1e9),
}
const sortTitle = (t: string) => foldText(t).replace(/^(the|an?|le|la|les|un|une|der|die|das|o)\s+/, '')
/** A year to stand a book at in a row of them: its own, or the middle of its period. */
export function atYear(b: Book): number {
  const w = whenOf(b)
  if (!w) return 9999
  if (w.year !== undefined) return w.year
  const p = PERIODS.find((x) => x.name === w.period)!
  return p.from === -Infinity ? 0 : p.to === Infinity ? 2010 : (p.from + p.to) / 2
}
/** `covers`: whether a missing one counts. In the example they're all drawn. */
export function find(lib: Library, f: Filter, covers = true): Book[] {
  const words = foldText(f.query).split(/\s+/).filter(Boolean)
  const marked = f.only === 'marked' ? new Set(lib.notes.map((n) => n.book)) : null
  const open = f.trouble ? openIn(lib.books, covers) : null
  return lib.books.filter((b) => {
    if (!!b.gone !== f.left) return false
    if (f.status && statusOf(b) !== f.status) return false
    if (f.shelf && !b.shelves.includes(f.shelf)) return false
    if (marked && !marked.has(b.id)) return false
    if (open && !(f.trouble === 'any' ? open.get(b.id)!.length : open.get(b.id)!.includes(f.trouble as Trouble))) return false
    if (f.only === 'loved' && b.mine.verdict !== 'loved') return false
    if (f.only === 'next' && !onPile(b)) return false
    if ((f.only === 'unsorted' && kindOf(b).type) || (f.only === 'undated' && isSure(whenOf(b)))) return false
    if (f.type || f.genre) {
      const k = kindOf(b)
      if ((f.type && k.type !== f.type) || (f.genre && !k.genres.includes(f.genre))) return false
    }
    if (f.period) { const w = whenOf(b); if (w?.period !== f.period || !isSure(w)) return false }
    if (!words.length) return true
    const hay = foldText([b.title, b.author, b.series, b.mine.note, ...b.tags, ...b.shelves].filter(Boolean).join(' '))
    return words.every((w) => hay.includes(w))
  }).sort((a, b) => bySort[f.sort](a, b) || a.title.localeCompare(b.title))
}
/** Where a search found a book, when it isn't in the title or the author you can see. */
export function foundIn(b: Book, query: string): string | undefined {
  const words = foldText(query).split(/\s+/).filter((w) => w && !foldText(`${b.title} ${b.author}`).includes(w))
  if (!words.length) return undefined
  const has = (t: string) => { const f = foldText(t); return words.some((w) => f.includes(w)) }
  const series = b.series && has(b.series) ? `Series: ${b.series}` : undefined
  const shelf = b.shelves.find(has)
  const tag = b.tags.find(has)
  if (series) return series
  if (shelf) return `Collection: ${shelf}`
  if (tag) return `Tag: ${tag}`
  const line = b.mine.note?.split(/(?<=[.!?…])\s+|\n/).find(has)
  return line && `You wrote: ${line.length > 90 ? around(line, words) : line}`
}
/** A long sentence from a little before the first of the words. */
const around = (t: string, words: string[]) => { const at = Math.min(...words.map((w) => foldText(t).indexOf(w)).filter((i) => i >= 0)); const from = at > 40 ? t.lastIndexOf(' ', at - 24) + 1 : 0; return `${from ? '… ' : ''}${t.slice(from, from + 84).replace(/\s+\S*$/, '')} …` }
export const isFiltered = (f: Filter) => !!(f.query || f.status || f.type || f.genre || f.period || f.shelf || f.only || f.trouble || f.left)

/* ── counting ────────────────────────────────────────────────────────────── */
export interface Tally<T extends string> { name: T; n: number; read: number }
export interface Counts { types: Tally<Type>[]; genres: Tally<Genre>[]; periods: Tally<Period>[]; unsorted: number; undated: number }
export function countUp(books: Book[]): Counts {
  const [types, genres, periods] = [new Map<Type, Tally<Type>>(), new Map<Genre, Tally<Genre>>(), new Map<Period, Tally<Period>>()]
  const add = <T extends string>(m: Map<T, Tally<T>>, name: T, read: boolean) => { const t = m.get(name) ?? { name, n: 0, read: 0 }; t.n += 1; if (read) t.read += 1; m.set(name, t) }
  let [unsorted, undated] = [0, 0]
  for (const b of books) {
    const [k, w, read] = [kindOf(b), whenOf(b), statusOf(b) === 'finished']
    if (k.type) add(types, k.type, read); else unsorted += 1
    k.genres.forEach((g) => add(genres, g, read))
    if (isSure(w)) add(periods, w!.period, read); else undated += 1
  }
  const most = <T extends string>(m: Map<T, Tally<T>>) => [...m.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
  return { types: most(types), genres: most(genres), periods: PERIODS.flatMap((p) => periods.get(p.name) ?? []), unsorted, undated }
}

/* ── notes ───────────────────────────────────────────────────────────────── */
export const inBookOrder = (notes: Note[]) => [...notes].sort((a, b) => (a.at ?? 2) - (b.at ?? 2) || a.on.localeCompare(b.on))
export interface NoteFilter { query: string; only: '' | 'said' | 'star' | 'gone'; book: string; author: string; genre: string; type: string; /** Days back, or a year. */ when: string }
export const NO_NOTE_FILTER: NoteFilter = { query: '', only: '', book: '', author: '', genre: '', type: '', when: '' }
/** What the menus over the notes sort them by. */
export type NoteBy = 'book' | 'author' | 'genre' | 'type' | 'when'
const authorsOf = (b: Book | undefined) => (b?.author ? b.author.split(', ') : [])
const within = (on: string, when: string, today: string) => (when.length === 4 ? on.startsWith(when) : Date.parse(today) - Date.parse(on) <= Number(when) * 86_400_000)
/** The answers each menu offers, with how many notes each has once the other menus are taken into account. */
export function noteChoices(lib: Library, f: NoteFilter, by: NoteBy, today: string): { value: string; label: string; count: number }[] {
  const books = new Map(lib.books.map((b) => [b.id, b]))
  const n = new Map<string, number>()
  for (const x of findNotes(lib, { ...f, [by]: '' }, today)) {
    const b = books.get(x.book)
    const of = by === 'book' ? (b ? [b.id] : []) : by === 'author' ? authorsOf(b) : by === 'genre' ? (b ? kindOf(b).genres : []) : by === 'type' ? (b && kindOf(b).type ? [kindOf(b).type!] : []) : [...['30', '180'].filter((w) => within(x.on, w, today)), x.on.slice(0, 4)]
    for (const v of of) n.set(v, (n.get(v) ?? 0) + 1)
  }
  if (f[by] && !n.has(f[by])) n.set(f[by], 0)
  const label = (v: string) => (by === 'book' ? books.get(v)?.title ?? 'A book you’ve removed' : v === '30' ? 'The last month' : v === '180' ? 'The last six months' : v)
  const all = [...n].map(([value, count]) => ({ value, label: label(value), count }))
  return by === 'when' ? all.sort((a, b) => a.value.length - b.value.length || (a.value.length === 4 ? b.value.localeCompare(a.value) : Number(a.value) - Number(b.value))) : all.sort((a, b) => a.label.localeCompare(b.label))
}
export function findNotes(lib: Library, some: Partial<NoteFilter>, today = '9999-12-31'): Note[] {
  const f = { ...NO_NOTE_FILTER, ...some }
  const words = foldText(f.query).split(/\s+/).filter(Boolean)
  const books = new Map(lib.books.map((b) => [b.id, b]))
  return lib.notes.filter((n) => {
    if (f.book && n.book !== f.book) return false
    if ((f.only === 'said' && !n.said && !n.later) || (f.only === 'star' && !n.star) || (f.only === 'gone' && !n.gone)) return false
    if (f.when && !within(n.on, f.when, today)) return false
    const b = books.get(n.book)
    if (f.author && !authorsOf(b).includes(f.author)) return false
    if (f.genre && !(b && (kindOf(b).genres as string[]).includes(f.genre))) return false
    if (f.type && !(b && kindOf(b).type === f.type)) return false
    if (!words.length) return true
    const hay = foldText([n.text, n.said, n.later, n.chapter, b?.title, b?.author].filter(Boolean).join(' '))
    return words.every((w) => hay.includes(w))
  }).sort((a, b) => b.on.localeCompare(a.on) || (a.at ?? 0) - (b.at ?? 0))
}
/** One a day, the same all day, from what you marked: a line to come across again. */
export function passageOf(notes: Note[], day: string): Note | null {
  const good = notes.filter((n) => n.text.length >= 40 && n.text.length <= 420)
  if (!good.length) return null
  // What you starred or wrote beside comes round more often.
  const pool = good.flatMap((n) => (n.star || n.said ? [n, n, n] : [n])).sort((a, b) => a.id.localeCompare(b.id))
  let h = 7
  for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return pool[h % pool.length]
}

/** A guess at a time shouldn’t look like a measurement. */
export const roundTime = (secs: number) => { const step = secs >= 3600 ? 1800 : 600; return Math.max(600, Math.round(secs / step) * step) }

/** What you are in the middle of, the one you last had in hand first. */
export const underWay = (books: Book[]) => books.filter((b) => !b.gone && statusOf(b) === 'reading').sort(latest)
