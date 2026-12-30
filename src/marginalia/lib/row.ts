/** Every book on the Kobo in one row, as you meet them: what is behind you at the left, what you are in, what is to come. */
import type { Book } from '../domain'
import { lastTouched, pagesOf, statusOf, underWay } from './shelf'

export type Stretch = 'dropped' | 'finished' | 'reading' | 'pile' | 'unread'
export interface OnShelf { book: Book; of: Stretch }
/** The one you opened last is in the middle, and the others you are reading stand on both sides of it, the nearest the latest. */
const around = (xs: Book[]) => [...xs.filter((_, i) => i % 2 === 0).reverse(), ...xs.filter((_, i) => i % 2 === 1)]
/** Where a jump goes, in the app's own words. What you gave up on is there too, at the far end, and nobody needs a button to it. */
export const JUMPS = [{ of: 'finished', name: 'Finished' }, { of: 'reading', name: 'Reading' }, { of: 'pile', name: 'Your pile' }, { of: 'unread', name: 'Not started' }] as const satisfies readonly { of: Stretch; name: string }[]

export function inARow(books: Book[]): OnShelf[] {
  const here = books.filter((b) => !b.gone)
  const by = (of: Stretch, xs: Book[]) => xs.map((book) => ({ book, of }))
  // The last one you finished stands next to what you are reading, and its neighbour is the one before it.
  const then = (day: (b: Book) => string | undefined) => (a: Book, b: Book) => (day(a) ?? '').localeCompare(day(b) ?? '') || a.title.localeCompare(b.title)
  const unread = here.filter((b) => statusOf(b) === 'unread').sort((a, b) => b.added.localeCompare(a.added) || a.title.localeCompare(b.title))
  return [
    ...by('dropped', here.filter((b) => statusOf(b) === 'dropped').sort(then(lastTouched))),
    ...by('finished', here.filter((b) => statusOf(b) === 'finished').sort(then((b) => b.finished ?? b.lastRead))),
    ...by('reading', around(underWay(here))),
    ...by('pile', unread.filter((b) => b.mine.next)),
    ...by('unread', unread.filter((b) => !b.mine.next)),
  ]
}
export const lastOf = (row: OnShelf[], of: Stretch) => row.reduce((last, x, i) => (x.of === of ? i : last), -1)
/** Where it opens: at the book you opened last, or between books at the one you finished last, or at the first there is to read. */
export function opensAt(row: OnShelf[]): number {
  const latest = underWay(row.map((x) => x.book))[0]
  if (latest) return row.findIndex((x) => x.book === latest)
  const done = lastOf(row, 'finished')
  return done >= 0 ? done : Math.max(0, row.findIndex((x) => x.of !== 'dropped'))
}
/** How tall its bar is: a short book a third, a very long one all of it. */
export const barOf = (b: Book) => Math.max(0.3, Math.min(1, 0.22 + 0.78 * Math.sqrt((pagesOf(b) ?? 260) / 1000)))
