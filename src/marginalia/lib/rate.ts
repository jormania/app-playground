/** What you thought of the books you finished: which still wait for a word, and in what order to ask. */
import type { Book, Library, Verdict } from '../domain'
import { statusOf, tickedOff } from './shelf'

const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000
/** Finished, and you never said. The latest first, while you still remember; those the Kobo has no real date for come last. */
export function unrated(lib: Library): Book[] {
  const off = tickedOff(lib.books)
  const when = (b: Book) => (off.has(b.id) ? '' : b.finished ?? '')
  return lib.books.filter((b) => !b.dropped && statusOf(b) === 'finished' && !b.mine.verdict).sort((a, b) => when(b).localeCompare(when(a)) || b.secsRead - a.secsRead || a.title.localeCompare(b.title))
}
/** The one to ask about now: finished in the last weeks. */
export const JUST = 45
export const justFinished = (lib: Library, today: string): Book[] => { const off = tickedOff(lib.books); return unrated(lib).filter((b) => b.finished && !off.has(b.id) && days(b.finished, today) <= JUST) }
export const tallyOf = (books: Book[]): Record<Verdict, number> => { const n = { loved: 0, liked: 0, 'so-so': 0 }; for (const b of books) if (b.mine.verdict) n[b.mine.verdict] += 1; return n }
