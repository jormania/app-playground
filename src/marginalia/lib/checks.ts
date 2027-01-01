/**
 * The checklist every book goes through, as Liner Notes has one for every album. It is about the copy and what is known of
 * it, never about the book. What is wrong is put right in Calibre or here, by you or by the skill (lib/fixes.ts), and is
 * off the list by itself once it is. "It's fine" silences one finding of one book.
 *
 * Found by rule, and a false alarm costs more than a miss: what isn't known yet, because the file wasn't opened, isn't wrong.
 */
import type { Check, Trouble as Wrong } from '../../collection/checks'
import { TROUBLES, type Book, type Library, type Trouble } from '../domain'
import { isSure, kindOf, whenOf, whenWords, WHOLE } from './kinds'
import { nameKey, nobody } from './names'
import { foreign, languageName, tongueOf } from './tongue'

/** `filter` is its name in Notion too: don't reword it. */
export const TROUBLE: Record<Trouble, Wrong> = {
  file: { label: 'The file opens', wrong: 'The file won’t open', state: 'bad', filter: 'Won’t open', what: 'The app can’t open the file, so the Kobo may not either' },
  cover: { label: 'It has a cover', wrong: 'No cover', state: 'look', filter: 'No cover', what: 'There’s no picture in the file' },
  title: { label: 'The title is in order', wrong: 'The title is a file name', state: 'look', filter: 'Title', what: 'It’s still named like a file' },
  author: { label: 'It has an author', wrong: 'The author isn’t clear', state: 'look', filter: 'Author', what: 'It’s missing, or isn’t a person’s name' },
  series: { label: 'The series is in order', wrong: 'The series number is off', state: 'look', filter: 'Series number', what: 'It’s missing, or two books share it' },
  twice: { label: 'Only there once', wrong: 'It’s there twice', state: 'look', filter: 'Duplicates', what: 'The same book, in two files' },
  sort: { label: 'Form and genre are known', wrong: 'Form or genre unknown', state: 'look', filter: 'Form or genre', what: 'Nothing says what kind of book it is' },
  year: { label: 'The year is known', wrong: 'The year isn’t known', state: 'look', filter: 'Year', what: 'Nothing says when it was written' },
  language: { label: 'The language is known', wrong: 'No language', state: 'look', filter: 'Language', what: 'The file doesn’t say which one it’s in' },
  about: { label: 'It has a description', wrong: 'No description in English', state: 'look', filter: 'Description', what: 'It has none, or only one in another language' },
  shelf: { label: 'It’s in a collection', wrong: 'Not in a collection', state: 'look', filter: 'Collection', what: 'It’s in none of the ones you made' },
}
/** Only you can do it, on the Kobo itself: neither the app nor the skill writes there. */
export const YOURS = new Set<Trouble>(['shelf'])
export const forSkill = (of: Trouble[]) => of.filter((t) => !YOURS.has(t))
/** What the app keeps itself, and can be settled here without touching the file. */
export const HERE = new Set<Trouble>(['sort', 'year'])
const FILE_NAME = /_|\.(epub|kepub|pdf|mobi|azw3?|cbz|cbr|docx?|txt)$/i

/** On the Kobo more than once, by title and author. */
export function twiceOver(books: Book[]): Set<string> {
  const by = new Map<string, Book[]>()
  for (const b of books) if (!b.gone) { const k = nameKey(b); by.set(k, [...(by.get(k) ?? []), b]) }
  return new Set([...by.values()].filter((x) => x.length > 1).flat().map((b) => b.id))
}
/** What is there besides the book itself: two of the checks compare. */
export interface Around { twice: Set<string>; series: Map<string, Book[]>; /** False for the example, whose covers are all drawn. */ covers: boolean; /** You keep your books in collections: at least half of them are in one. With fewer, it's a list of favourites. */ shelves: boolean }
const place = (b: Pick<Book, 'series' | 'seriesNo'>) => `${b.series!.toLowerCase()} ${b.seriesNo}`
export function around(books: Book[], covers = true): Around {
  const here = books.filter((b) => !b.gone && !b.dropped)
  const series = new Map<string, Book[]>()
  for (const b of here) if (b.series && b.seriesNo !== undefined) series.set(place(b), [...(series.get(place(b)) ?? []), b])
  return { twice: twiceOver(here), series, covers, shelves: here.length > 0 && here.filter((b) => b.shelves.length).length * 2 >= here.length }
}

const short = (s: string) => (s.length > 60 ? `${s.slice(0, 58).trim()}…` : s)
/** On a device that never had the Kobo, nothing was opened: what only the file can say comes from the row in Notion. */
const told = (b: Book, t: Trouble) => b.bytes === undefined && !!b.said && (b.said.looks?.includes(t) || fineOf(b).includes(t))
export function troubleOf(b: Book, t: Trouble, at: Around): string | null {
  switch (t) {
    case 'file': return b.unread || told(b, t) ? `The app couldn’t open this ${b.format === 'Comic' ? 'comic' : b.format}` : null
    // Only where the book has been looked into: the database alone has no pictures.
    case 'cover': return (at.covers && b.bytes !== undefined && !b.hasCover && !b.unread) || (told(b, t) && !b.hasCover) ? 'There’s no picture in the file' : null
    case 'title': return FILE_NAME.test(b.title) ? `It says “${short(b.title)}”` : null
    case 'author': return nobody(b.author) ? 'There’s none in the file' : /\d{4}/.test(b.author) ? `It says “${short(b.author)}”` : null
    case 'series': {
      if (!b.series) return null
      if (b.seriesNo === undefined) return `${b.series}, with no number`
      const other = at.series.get(place(b))?.find((x) => nameKey(x) !== nameKey(b))
      return other ? `Book ${b.seriesNo} of ${b.series}, and so is ${other.title}` : null
    }
    case 'twice': return at.twice.has(b.id) ? 'There’s another copy on the Kobo' : null
    case 'sort': { const k = kindOf(b); return !k.type ? 'Its tags don’t say, and neither does its description' : !k.genres.length && !WHOLE.has(k.type) ? `${k.type}, but no genre` : null }
    case 'year': { const w = whenOf(b); return isSure(w) ? null : w?.year ? `Only this edition’s is known: ${w.year}` : 'Not in the file' }
    case 'language': return b.language || b.format === 'Comic' ? null : 'Not in the file'
    case 'about': return !b.about?.trim() ? 'Not in the file' : foreign(b.about) ? `The one it has is in ${languageName(tongueOf(b.about))}` : null
    case 'shelf': return at.shelves && !b.shelves.length ? 'It’s in none of your collections' : null
  }
}
const PASSED: Record<Trouble, (b: Book) => string> = {
  file: (b) => b.format, cover: () => 'Yes', title: () => 'Yes', author: (b) => b.author, series: (b) => (b.series ? `Book ${b.seriesNo} of ${b.series}` : 'Not part of one'), twice: () => 'Yes',
  sort: (b) => { const k = kindOf(b); return [k.type, ...k.genres].join(', ') }, year: (b) => whenWords(whenOf(b)), language: (b) => (b.language ? 'Yes' : 'Comics don’t need one'), about: () => 'Yes', shelf: (b) => b.shelves.join(', ') || 'You don’t keep all your books in collections',
}

export const fineOf = (b: Pick<Book, 'mine' | 'fine'>): Trouble[] => (b.mine.fine ?? b.fine ?? []).filter((t): t is Trouble => (TROUBLES as readonly string[]).includes(t))
export type BookCheck = Check & { id: Trouble; fine: boolean }
export function checklist(b: Book, at: Around): BookCheck[] {
  const fine = fineOf(b)
  return TROUBLES.map((id) => {
    const w = troubleOf(b, id, at)
    return { id, label: w ? TROUBLE[id].wrong : TROUBLE[id].label, state: w ? TROUBLE[id].state : 'ok', detail: w ?? PASSED[id](b), fine: !!w && fine.includes(id) }
  })
}
/** What still asks for something: found, and not marked fine. */
export function openTroubles(b: Book, at: Around): Trouble[] {
  if (b.gone || b.dropped) return []
  const fine = fineOf(b)
  return TROUBLES.filter((t) => !fine.includes(t) && troubleOf(b, t, at) !== null)
}
export const openIn = (books: Book[], covers = true): Map<string, Trouble[]> => { const at = around(books, covers); return new Map(books.map((b) => [b.id, openTroubles(b, at)])) }

export interface Finding { trouble: Trouble; books: { book: Book; why: string }[] }
/** By what is wrong, each with its books. What the skill has been asked to do is on its list, and not here as well. */
export function findings(lib: Pick<Library, 'books'>, covers = true, listed = true): Finding[] {
  const at = around(lib.books, covers)
  const open = lib.books.map((book) => ({ book, of: openTroubles(book, at).filter((t) => listed || !asked(book, t)) }))
  return TROUBLES.flatMap((trouble) => {
    const books = open.filter((x) => x.of.includes(trouble)).map(({ book }) => ({ book, why: troubleOf(book, trouble, at)! })).sort((a, b) => a.book.title.localeCompare(b.book.title))
    return books.length ? [{ trouble, books }] : []
  })
}
/** The same with each book only once, under the first of what is wrong with it; `of` is all of it. What only you can do is a list of its own, whole. */
export function onceEach(found: Finding[]): { trouble: Trouble; books: { book: Book; why: string; of: Trouble[] }[] }[] {
  const all = new Map<string, Trouble[]>()
  for (const f of found) for (const { book } of f.books) all.set(book.id, [...(all.get(book.id) ?? []), f.trouble])
  return found.flatMap((f) => { const books = f.books.flatMap((x) => { const of = all.get(x.book.id)!; return of[0] === f.trouble || YOURS.has(f.trouble) ? [{ ...x, of: YOURS.has(f.trouble) ? [f.trouble] : forSkill(of) }] : [] }); return books.length ? [{ trouble: f.trouble, books }] : [] })
}
export const asked = (b: Book, t: Trouble) => !!b.mine.fix && !b.mine.fix.done && b.mine.fix.what.includes(t)
/** How many books, whatever is wrong with each. */
export const howMany = (found: Finding[]) => new Set(found.flatMap((f) => f.books.map((x) => x.book.id))).size
