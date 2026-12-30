import { describe, expect, it } from 'vitest'
import { EMPTY, TROUBLES, type Book } from '../domain'
import { around, checklist, findings, howMany, onceEach, openIn, TROUBLE } from './checks'

const b = (x: Partial<Book>): Book => ({ id: x.title ?? 'b', kobo: `file:///mnt/onboard/${x.title}.epub`, title: 'T', author: 'Ann Lee', tags: ['Essays', 'Nature'], shelves: [], format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', gone: null, hasCover: true, bytes: 1, language: 'en', about: 'About it.', asked: { on: '2026-01-01', key: '/w', year: 1990 }, mine: {}, ...x })
const look = (...books: Book[]) => Object.fromEntries(findings({ ...EMPTY, books }).map((f) => [f.trouble, f.books.map((x) => `${x.book.title}: ${x.why}`)]))

describe('what needs a look', () => {
  it('finds nothing in a book that has everything', () => expect(look(b({ title: 'Walden', series: 'S', seriesNo: 0 }))).toEqual({}))
  it('says what is wrong with each', () => {
    expect(look(
      b({ title: 'Shut', unread: true, hasCover: false }), b({ title: 'Bare', hasCover: false }), b({ title: 'my_scan' }), b({ title: 'Whose', author: 'Unknown' }), b({ title: 'Loose', tags: [], about: 'Read it.' }),
      b({ title: 'When', asked: undefined, editionYear: 2004 }), b({ title: 'Tongue', language: undefined }), b({ title: 'Mute', about: ' ' }),
    )).toEqual({
      file: ['Shut: The app couldn’t open this EPUB'], cover: ['Bare: There’s no picture in the file'], title: ['my_scan: It says “my_scan”'], author: ['Whose: There’s none in the file'],
      sort: ['Loose: Its tags don’t say, and neither does its description'], year: ['When: Only this edition’s is known: 2004'], language: ['Tongue: Not in the file'], about: ['Mute: Not in the file'],
    })
  })
  it('sees a title standing where the author should be', () => expect(look(b({ title: 'Ann Lee', author: 'Collected Stories, 1933-1969 (1970)' })).author).toEqual(['Ann Lee: It says “Collected Stories, 1933-1969 (1970)”']))
  it('doesn’t miss a cover in a book it hasn’t opened yet', () => expect(look(b({ title: 'New', hasCover: false, bytes: undefined }))).toEqual({}))
  it('wants no genre of a poem, a play or a comic, and no language of a comic', () => {
    expect(look(b({ title: 'P', tags: ['Poetry'] }), b({ title: 'D', tags: ['Plays'] }), b({ title: 'C', tags: [], format: 'Comic', language: undefined }))).toEqual({})
    expect(look(b({ title: 'M', tags: ['Memoir'] })).sort).toEqual(['M: Memoir & letters, but no genre'])
  })
  it('finds a gap and a clash in a series, but calls the same book twice only that', () => {
    const f = look(b({ title: 'A', series: 'S', seriesNo: 1 }), b({ title: 'B', series: 's', seriesNo: 1 }), b({ title: 'C', series: 'S' }), b({ id: 'd1', title: 'D', series: 'S', seriesNo: 4 }), b({ id: 'd2', title: 'D', series: 'S', seriesNo: 4 }))
    expect(f.series).toEqual(['A: Book 1 of S, and so is B', 'B: Book 1 of s, and so is A', 'C: S, with no number'])
    expect(f.twice).toHaveLength(2)
  })
  it('leaves alone what you said is fine, and what isn’t on the Kobo', () => {
    const books = [b({ title: 'x_y', author: '', mine: { fine: ['title'] } }), b({ title: 'Gone', author: '', gone: '2026-01-01' }), b({ title: 'Old', author: '', fine: ['author'] })]
    const found = findings({ ...EMPTY, books })
    expect(found.map((f) => [f.trouble, f.books.length])).toEqual([['author', 1]])
    expect(howMany(found)).toBe(1)
    const row = checklist(books[0], around(books)).find((c) => c.id === 'title')!
    expect([row.state, row.fine]).toEqual(['look', true])
  })
  it('leaves off what is on the list already, but not what else is wrong with the book', () => {
    const books = [b({ title: 'x_y', author: '', mine: { fix: { what: ['title'], since: '2026-01-01T10:00:00.000Z' } } })]
    expect(findings({ books }, true, false).map((f) => f.trouble)).toEqual(['author'])
    expect([...openIn(books).values()]).toEqual([['title', 'author']])
  })
  it('names each book once, under the gravest of what is wrong with it', () => {
    const books = [b({ title: 'x_y', author: '', about: '' }), b({ title: 'Mute', about: '' })]
    expect(onceEach(findings({ books })).map((f) => [f.trouble, f.books.map((x) => [x.book.title, x.of])])).toEqual([['title', [['x_y', ['title', 'author', 'about']]]], ['about', [['Mute', ['about']]]]])
  })
  it('knows on a phone what only the file could say, from the row in Notion', () => {
    const phone = b({ title: 'Bare', hasCover: false, bytes: undefined, said: { type: 'Essays', genres: ['Nature'], period: '1946–1999', year: 1990, looks: ['cover'] } })
    expect(look(phone).cover).toHaveLength(1)
    expect(look({ ...phone, hasCover: true })).toEqual({})
  })
  it('misses a book in no collection only where you keep your books in them', () => {
    const [in_, out] = [(title: string) => b({ title, shelves: ['Best'] }), (title: string) => b({ title })]
    expect(look(in_('A'), in_('B'), out('C')).shelf).toEqual(['C: It’s in none of your collections'])
    expect(look(in_('A'), out('B'), out('C'))).toEqual({})
    // Only you can do that, so the skill isn't asked, and it doesn't hide behind what else is wrong.
    const books = [in_('A'), in_('B'), b({ title: 'C', about: '' })]
    expect(onceEach(findings({ books })).map((f) => [f.trouble, f.books.map((x) => x.of)])).toEqual([['about', [['about']]], ['shelf', [['shelf']]]])
  })
  it('has a name of its own for every one, as Notion tells them apart by it', () => {
    expect(new Set(TROUBLES.map((t) => TROUBLE[t].filter)).size).toBe(TROUBLES.length)
    expect(TROUBLES.filter((t) => TROUBLE[t].filter.includes(','))).toEqual([])
  })
})
