import { describe, expect, it } from 'vitest'
import type { Book } from '../domain'
import { bookFromPage, factProps } from './schema'

const book = (more: Partial<Book>): Book => ({ id: 'b1', kobo: 'k1', title: 'One', author: 'A', format: 'EPUB', status: 'reading', percent: 30, secsRead: 0, added: '2026-01-01', tags: [], shelves: [], mine: {}, gone: null, hasCover: false, ...more })
/** As Notion gives back what it was sent: a moment in its own way of writing it, to the minute. */
const back = (b: Book, start?: string) => {
  const sent = factProps(b, 0) as any
  const plain = (v: any) => (v?.title ?? v?.rich_text ? Object.fromEntries(Object.entries(v).map(([k, xs]) => [k, (xs as any[]).map((x) => ({ ...x, plain_text: x.text?.content ?? '' }))])) : v)
  const properties = Object.fromEntries(Object.entries(sent).map(([k, v]) => [k, plain(v)])) as any
  if (start) properties['Last read'] = { date: { start } }
  return bookFromPage({ id: 'p1', properties })!.book
}

describe('when a book was last open, in Notion', () => {
  it('keeps the hour, so that the phone knows which came last', () => {
    // Half past midnight here is still the day before in Notion's own clock.
    const b = book({ lastRead: '2026-12-21', lastAt: '2026-12-20T22:30:00.000Z' })
    expect(factProps(b, 0)['Last read']).toEqual({ date: { start: '2026-12-20T22:30:00.000Z' } })
    expect(back(b, '2026-12-20T22:30:00.000+00:00')).toMatchObject({ lastRead: '2026-12-21', lastAt: '2026-12-20T22:30:00.000Z' })
  })
  it('is a day where only the day is known, or the hour is of another day', () => {
    expect(factProps(book({ lastRead: '2026-12-20' }), 0)['Last read']).toEqual({ date: { start: '2026-12-20' } })
    expect(factProps(book({ lastRead: '2026-12-22', lastAt: '2026-12-20T10:00:00.000Z' }), 0)['Last read']).toEqual({ date: { start: '2026-12-22' } })
    const b = back(book({ lastRead: '2026-12-20' }))
    expect(b.lastRead).toBe('2026-12-20')
    expect(b.lastAt).toBeUndefined()
    expect(back(book({})).lastRead).toBeUndefined()
  })
})
