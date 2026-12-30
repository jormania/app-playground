import { describe, expect, it } from 'vitest'
import type { Book } from '../domain'
import { barOf, inARow, lastOf, opensAt } from './row'

const book = (id: string, more: Partial<Book> = {}): Book => ({ id, kobo: id, title: id, author: 'A', format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', tags: [], shelves: [], mine: {}, gone: null, hasCover: false, ...more } as Book)
const names = (xs: Book[]) => inARow(xs).map((x) => `${x.of}:${x.book.id}`)

describe('the row on the shelf', () => {
  it('goes from what is behind you to what is to come', () => {
    expect(names([
      book('old', { added: '2025-02-01' }), book('new', { added: '2026-11-01' }), book('piled', { mine: { next: true } }),
      book('now', { status: 'reading', percent: 40, lastRead: '2026-12-20' }), book('also', { status: 'reading', percent: 10, lastRead: '2026-12-01' }),
      book('first', { status: 'finished', percent: 100, finished: '2025-05-01' }), book('last', { status: 'finished', percent: 100, finished: '2026-10-01' }),
      book('left', { status: 'finished', percent: 100, gone: '2026-12-01' }),
    ])).toEqual(['finished:first', 'finished:last', 'reading:now', 'reading:also', 'pile:piled', 'unread:new', 'unread:old'])
  })
  it('has the one opened last in the middle, and the others you are reading on both sides', () => {
    const at = (id: string, lastRead: string, lastAt?: string) => book(id, { status: 'reading', percent: 20, lastRead, lastAt })
    const row = inARow([at('fourth', '2026-10-01'), at('second', '2026-12-20', '2026-12-20T07:00:00.000Z'), at('last', '2026-12-20', '2026-12-20T19:30:00.000Z'), at('fifth', '2026-03-01'), at('third', '2026-12-02'), book('new'), book('done', { status: 'finished', percent: 100, finished: '2026-12-21' })])
    expect(row.map((x) => x.book.id)).toEqual(['done', 'fifth', 'third', 'last', 'second', 'fourth', 'new'])
    expect(row[opensAt(row)].book.id).toBe('last')
  })
  it('opens at the book read last, or between books at the one finished last', () => {
    const [done, more] = [book('done', { status: 'finished', percent: 100, finished: '2026-10-01' }), book('to come')]
    expect(opensAt(inARow([more, done, book('now', { status: 'reading', percent: 5, lastRead: '2026-12-20' })]))).toBe(1)
    expect(opensAt(inARow([more, done]))).toBe(0)
    expect(opensAt(inARow([more]))).toBe(0)
    expect(opensAt([])).toBe(0)
    expect(lastOf(inARow([more, done]), 'reading')).toBe(-1)
  })
  it('draws a longer book taller, within what fits', () => {
    const tall = [80, 260, 700, 4000].map((pages) => barOf(book('x', { pages })))
    expect(tall).toEqual([...tall].sort((a, b) => a - b))
    expect(tall[0]).toBeGreaterThanOrEqual(0.3)
    expect(tall[3]).toBe(1)
  })
})
