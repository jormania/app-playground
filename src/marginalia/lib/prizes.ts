/** Where you stand with a prize: which of its books you have read, which wait on the Kobo, and which you haven't got. */
import type { Book, Library } from '../domain'
import { PRIZES, type Prize, type Winner } from '../data/prizes'
import { bareOf, bareTitle, letters, sameWork } from './openLibrary'
import { everRead, statusOf } from './shelf'

export interface Held { won: Winner; book: Book }
export interface Standing { prize: Prize; /** Not read to the end, the ones you're in first. */ waiting: Held[]; read: Held[]; lacking: Winner[] }

const keyOf = (title: string) => bareOf(letters(bareTitle(title)))
/** Every prize against the library. A title alone proves nothing (*Holiday*, *Trust*): the author has to agree. */
export function standings(lib: Pick<Library, 'books'>): Standing[] {
  const by = new Map<string, Book[]>()
  const put = (k: string, b: Book) => { if (k) by.set(k, [...(by.get(k) ?? []), b]) }
  for (const b of lib.books) {
    // One you read and took off the Kobo since is still read.
    if (b.dropped || !b.author || (b.gone && !everRead(b))) continue
    put(keyOf(b.title), b)
    // Files come with the two mixed up: "Paddy Clarke" by "Paddy Clarke Ha Ha Ha".
    put(`by ${letters(b.author)}`, b)
  }
  const find = (w: Winner): Book | undefined => {
    const found = [w.title, ...(w.also ? [w.also] : [])].flatMap((title) => [...(by.get(keyOf(title)) ?? []).filter((b) => sameWork(b, { title, author: w.author })), ...(letters(title).includes(' ') ? by.get(`by ${letters(title)}`) ?? [] : [])])
    return found.find(everRead) ?? found[0]
  }
  return PRIZES.map((prize) => {
    const s: Standing = { prize, waiting: [], read: [], lacking: [] }
    for (const won of [...prize.of].reverse()) { const book = find(won); if (!book) s.lacking.push(won); else (everRead(book) ? s.read : s.waiting).push({ won, book }) }
    s.waiting.sort((a, b) => Number(statusOf(b.book) === 'reading') - Number(statusOf(a.book) === 'reading'))
    return s
  })
}
/** What a book has won, to say on its own page. */
export const wonBy = (all: Standing[], id: string): string[] => all.flatMap((s) => [...s.read, ...s.waiting].filter((h) => h.book.id === id).map((h) => `${s.prize.name}, ${h.won.year}`))
