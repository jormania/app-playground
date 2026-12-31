import { describe, expect, it } from 'vitest'
import type { Book } from '../domain'
import { bookFromPage, factProps, mineProps } from './schema'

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

describe('what is asked of the skill, in Notion', () => {
  it('comes back as it was sent, answer and all', () => {
    const mine: Book['mine'] = { fine: ['about'], fix: { what: ['title', 'sort'], note: 'the green one', since: '2026-12-30T10:05:00.000Z', said: { how: 'aside', at: '2026-12-30T11:00:07.000Z', text: 'Two go by this name.' }, done: '2026-12-31' } }
    const row = { ...factProps(book({ mine }), 0, ['title']), ...mineProps(book({ mine }), ['title']) } as any
    const got = bookFromPage({ id: 'p1', properties: Object.fromEntries(Object.entries(row).map(([k, v]: [string, any]) => [k, v?.title ?? v?.rich_text ? Object.fromEntries(Object.entries(v).map(([n, xs]) => [n, (xs as any[]).map((x) => ({ ...x, plain_text: x.text?.content ?? '' }))])) : v])) as any })!.book
    expect(got.mine).toMatchObject(mine)
    expect(got.said?.looks).toEqual(['title'])
  })
  it('asks again about what an earlier version took for unknown, and leaves what this one did', () => {
    const line = (s: string) => bookFromPage({ id: 'p1', properties: { 'App ID': { rich_text: [{ plain_text: 'b1' }] }, Name: { title: [{ plain_text: 'One' }] }, 'Open Library': { rich_text: [{ plain_text: s }] } } as any })!.book.asked
    expect(line('2026-12-01 not known')?.unknown).toBeUndefined()
    expect(line('2026-12-30 not listed')).toEqual({ on: '2026-12-30', unknown: true })
    expect(back(book({ asked: { on: '2026-12-30', unknown: true } })).asked).toEqual({ on: '2026-12-30', unknown: true })
    expect(back(book({ asked: { on: '2026-12-30', key: '/works/1', year: 1989, title: 'The Remains of the Day' } })).asked).toEqual({ on: '2026-12-30', key: '/works/1', year: 1989, title: 'The Remains of the Day' })
  })
})
