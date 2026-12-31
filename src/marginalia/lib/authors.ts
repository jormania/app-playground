/**
 * The authors whose books you enjoyed, for finding more of them. Whose it is comes from what you said of a book, what
 * you marked in it, and how many of theirs you read to the end. A book you gave up on counts against its author.
 */
import { list, plural } from '../../shared/words'
import type { Book, Library } from '../domain'
import { worth } from './next'
import { bareTitle } from './openLibrary'
import { everRead, statusOf, tickedOff } from './shelf'

/** An author, and what you have or had of theirs. */
export interface Theirs { name: string; books: Book[] }
export interface Enjoyed extends Theirs { /** Why they are here, in a few words. */ why: string; /** Theirs on the Kobo that you haven't begun. */ waiting: Book[]; }
const NOBODY = /^(unknown|various|anonym|n\/?a$|necunoscut|autor)/i
/** "King, Stephen" is one person the wrong way round, and more than three are an anthology. */
export const people = (b: Book) => { const names = b.author.split(', ').map((n) => n.trim()).filter(Boolean); return names.length > 3 || (names.length === 2 && names.some((n) => !n.includes(' '))) ? [] : names.filter((n) => !NOBODY.test(n)) }
export const theirs = (lib: Library, name: string): Theirs => ({ name, books: lib.books.filter((b) => !b.dropped && people(b).includes(name)) })
/** Read, and not read though it is there. What you gave up on is there. */
export const apart = (books: Book[]) => { const read = books.filter((b) => everRead(b) && statusOf(b) !== 'dropped'); return { read, here: books.filter((b) => !b.gone && !read.includes(b)) } }
const titles = (bs: Book[]) => list([...bs.slice(0, 2).map((b) => bareTitle(b.title)), ...(bs.length > 2 ? [`${bs.length - 2} more`] : [])])

export function enjoyed(lib: Library): Enjoyed[] {
  const marks = new Map<string, number>()
  for (const n of lib.notes) marks.set(n.book, (marks.get(n.book) ?? 0) + 1)
  const by = new Map<string, Book[]>()
  for (const b of lib.books) if (!b.dropped) for (const n of people(b)) by.set(n, [...(by.get(n) ?? []), b])
  return [...by].flatMap(([name, books]) => {
    const read = books.filter((b) => everRead(b) && statusOf(b) !== 'dropped').sort((a, b) => (b.finished ?? '').localeCompare(a.finished ?? ''))
    const w = books.filter((b) => everRead(b) || statusOf(b) === 'dropped').reduce((n, b) => n + worth(b, marks.get(b.id) ?? 0), 0)
    if (!read.length || w <= 0) return []
    const [loved, liked] = [read.filter((b) => b.mine.verdict === 'loved'), read.filter((b) => b.mine.verdict === 'liked')]
    const most = Math.max(...read.map((b) => marks.get(b.id) ?? 0))
    const why = loved.length ? `You loved ${titles(loved)}` : liked.length ? `You liked ${titles(liked)}` : read.length > 2 ? `You’ve finished ${plural(read.length, 'book')} of theirs`
      : most >= 3 ? `You marked ${most} passages in ${bareTitle(read.find((b) => marks.get(b.id) === most)!.title)}` : `You finished ${titles(read)}`
    return [{ name, why, books, w, last: read[0].finished ?? '', waiting: books.filter((b) => !b.gone && statusOf(b) === 'unread') }]
  }).sort((a, b) => b.w - a.w || b.last.localeCompare(a.last) || a.name.localeCompare(b.name)).map(({ name, why, books, waiting }) => ({ name, why, books, waiting }))
}

/** How many of them the app keeps an eye on. */
const WATCHED = 20
/** Whose new books are looked for: those you enjoyed most, and everyone you finished a book by in the last twelve months, who may be too new to rank. */
export function watched(lib: Library, today: string): Enjoyed[] {
  const off = tickedOff(lib.books)
  const lately = (b: Book) => !!b.finished && !off.has(b.id) && (Date.parse(today) - Date.parse(b.finished)) / 86_400_000 <= 365
  return enjoyed(lib).filter((a, i) => i < WATCHED || a.books.some(lately))
}
