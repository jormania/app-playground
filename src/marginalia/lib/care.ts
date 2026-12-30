/**
 * What is wrong with the copies on the Kobo, as Liner Notes looks at the albums on the player: found by rule, put right
 * by you in Calibre, and off the list by itself once it is. A finding is about the copy and never about the book, and
 * says what to do. "It's fine" silences one finding of one book (`Book.fine`, on this device and in its backup).
 */
import type { Book, Library } from '../domain'
import { nameKey, nobody } from './names'
import { kindOf } from './kinds'
import { twiceOver } from './shelf'

export const TROUBLES = ['file', 'cover', 'title', 'author', 'series', 'twice', 'sort'] as const
export type Trouble = (typeof TROUBLES)[number]
/** What it is called, and how it is put right. The first ones come right when the book is sent again, the others when Calibre is read. */
export const TROUBLE: Record<Trouble, { name: string; what: string }> = {
  file: { name: 'Won’t open', what: 'The app can’t open the file. If the Kobo can’t either, convert the book again in Calibre and send it over.' },
  cover: { name: 'No cover', what: 'Add one in Calibre, then send the book to the Kobo again.' },
  title: { name: 'Title is a file name', what: 'Give it a proper title in Calibre, then send the book to the Kobo again.' },
  author: { name: 'Author', what: 'It’s missing, or it isn’t a person’s name. Fix it in Calibre.' },
  series: { name: 'Series number', what: 'It’s missing, or two books share it. Fix it in Calibre.' },
  twice: { name: 'Duplicates', what: 'The same title and author, in two files. Keep the one with your notes in it.' },
  sort: { name: 'Not sorted yet', what: 'The app can’t tell what kind of book it is. Add a tag in Calibre, or press Edit details on its page.' },
}
const FILE_NAME = /_|\.(epub|kepub|pdf|mobi|azw3?|cbz|cbr|docx?|txt)$/i

export interface Finding { trouble: Trouble; books: { book: Book; why?: string }[] }
/** `covers` is false for the example, whose covers are all drawn. */
export function needsALook(lib: Library, covers = true): Finding[] {
  const here = lib.books.filter((b) => !b.gone && !b.dropped)
  const twice = twiceOver(here)
  const inSeries = new Map<string, Book[]>()
  for (const b of here) if (b.series && b.seriesNo !== undefined) { const k = `${b.series.toLowerCase()} ${b.seriesNo}`; inSeries.set(k, [...(inSeries.get(k) ?? []), b]) }
  const why = (b: Book, t: Trouble): string | false => {
    switch (t) {
      case 'file': return b.unread ? b.format : false
      // Only where the book has been looked into: the database alone has no pictures.
      case 'cover': return covers && b.bytes !== undefined && !b.hasCover && !b.unread ? ' ' : false
      case 'title': return FILE_NAME.test(b.title) ? ' ' : false
      case 'author': return nobody(b.author) ? 'No author yet' : /\d{4}/.test(b.author) ? `It says “${b.author.length > 60 ? `${b.author.slice(0, 58).trim()}…` : b.author}”` : false
      case 'series': {
        if (!b.series) return false
        if (b.seriesNo === undefined) return `${b.series}, no number yet`
        const other = inSeries.get(`${b.series.toLowerCase()} ${b.seriesNo}`)!.find((x) => nameKey(x) !== nameKey(b))
        return other ? `Book ${b.seriesNo} of ${b.series}, and so is ${other.title}` : false
      }
      case 'twice': return twice.has(b.id) ? ' ' : false
      case 'sort': return kindOf(b).type ? false : ' '
    }
  }
  return TROUBLES.flatMap((trouble): Finding[] => {
    const books = here.flatMap((book) => { const w = book.fine?.includes(trouble) ? false : why(book, trouble); return w ? [{ book, ...(w.trim() ? { why: w } : {}) }] : [] }).sort((a, b) => a.book.title.localeCompare(b.book.title))
    return books.length ? [{ trouble, books }] : []
  })
}
/** How many books, whatever is wrong with each. */
export const howMany = (found: Finding[]) => new Set(found.flatMap((f) => f.books.map((x) => x.book.id))).size
