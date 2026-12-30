import { describe, expect, it } from 'vitest'
import { EMPTY, type Book } from '../domain'
import { howMany, needsALook } from './care'

const b = (x: Partial<Book>): Book => ({ id: x.title ?? 'b', kobo: `file:///mnt/onboard/${x.title}.epub`, title: 'T', author: 'Ann Lee', tags: ['Essays'], shelves: [], format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', gone: null, hasCover: true, bytes: 1, mine: {}, ...x })
const look = (...books: Book[]) => Object.fromEntries(needsALook({ ...EMPTY, books }).map((f) => [f.trouble, f.books.map((x) => x.why ?? x.book.title)]))

describe('what needs a look', () => {
  it('finds nothing in a book that has everything', () => expect(look(b({ title: 'Walden', series: 'S', seriesNo: 0 }))).toEqual({}))
  it('says what is wrong with each', () => {
    expect(look(b({ title: 'Shut', unread: true, hasCover: false }), b({ title: 'Bare', hasCover: false }), b({ title: 'my_scan' }), b({ title: 'Whose', author: 'Unknown' }), b({ title: 'Loose', tags: [] })))
      .toEqual({ file: ['EPUB'], cover: ['Bare'], title: ['my_scan'], author: ['No author yet'], sort: ['Loose'] })
  })
  it('sees a title standing where the author should be', () => expect(look(b({ title: 'Ann Lee', author: 'Collected Stories, 1933-1969 (1970)' })).author).toEqual(['It says “Collected Stories, 1933-1969 (1970)”']))
  it('doesn’t miss a cover in a book it hasn’t opened yet', () => expect(look(b({ title: 'New', hasCover: false, bytes: undefined }))).toEqual({}))
  it('finds a gap and a clash in a series, but calls the same book twice only that', () => {
    const f = look(b({ title: 'A', series: 'S', seriesNo: 1 }), b({ title: 'B', series: 'S', seriesNo: 1 }), b({ title: 'C', series: 'S' }), b({ id: 'd1', title: 'D', series: 'S', seriesNo: 4 }), b({ id: 'd2', title: 'D', series: 'S', seriesNo: 4 }))
    expect(f.series).toEqual(['Book 1 of S, and so is B', 'Book 1 of S, and so is A', 'S, no number yet'])
    expect(f.twice).toEqual(['D', 'D'])
  })
  it('leaves alone what you said is fine, and what isn’t on the Kobo', () => {
    const found = needsALook({ ...EMPTY, books: [b({ title: 'x_y', author: '', fine: ['title'] }), b({ title: 'Gone', author: '', gone: '2026-01-01' })] })
    expect(found.map((f) => f.trouble)).toEqual(['author'])
    expect(howMany(found)).toBe(1)
  })
})
