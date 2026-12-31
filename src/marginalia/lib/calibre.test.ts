import { describe, expect, it } from 'vitest'
import { EMPTY, type Book, type Library } from '../domain'
import { apart, inCalibre, matcher, oneName, NotCalibre, readLibrary, type CalibreBook, newThere } from './calibre'
import { CALIBRE } from './fixtures/calibreDb'
import { koboDb } from './fixtures/koboDb'
import { applyCalibre } from './merge'

const b = (x: Partial<Book>): Book => ({ id: x.title ?? 'b', kobo: `file:///mnt/onboard/${x.title}.epub`, title: 'T', author: 'A', tags: [], shelves: [], format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', gone: null, hasCover: false, mine: {}, ...x })
const c = (x: Partial<CalibreBook>): CalibreBook => ({ id: 1, uuid: x.title ?? 'u', title: 'T', author: 'A', tags: [], ...x })
const lib = (...books: Book[]): Library => ({ ...EMPTY, books })

describe('Calibre’s own file', () => {
  it('is read with its tags, series, dates and authors', async () => {
    const [walden, odyssey, zero, king] = await readLibrary(await koboDb(CALIBRE()))
    expect(walden).toMatchObject({ id: 1, uuid: 'u-walden', author: 'Henry David Thoreau', tags: ['Nature', 'Essays'], year: 1854, publisher: 'Ticknor', language: 'eng', isbn: '9780691096124', about: 'A pond, a hut & two years.', added: '2026-01-05' })
    // Every book has a series_index; without a series it means nothing. The year 101 is Calibre's "no date".
    expect(walden.seriesNo).toBeUndefined()
    expect(odyssey.year).toBeUndefined()
    expect(zero).toMatchObject({ series: 'The Set', seriesNo: 0, author: '' })
    expect(king.author).toBe('Martin Luther King Jr.')
  })
  it('does without the tables an older one lacks, and refuses another program’s file', async () => {
    const t = CALIBRE()
    expect((await readLibrary(await koboDb({ books: t.books, authors: t.authors, books_authors_link: t.books_authors_link })))[0]).toMatchObject({ title: 'Walden', tags: [] })
    await expect(readLibrary(await koboDb({ albums: [{ id: 1 }] }))).rejects.toThrow(NotCalibre)
  })
})

describe('which is which', () => {
  it('goes by Calibre’s id, then by name, ISBN and the title without its subtitle', () => {
    const find = matcher([c({ id: 1, uuid: 'u1', title: 'Renamed since', author: 'Homer' }), c({ id: 2, title: 'Walden', author: 'Henry David Thoreau' }), c({ id: 3, title: 'Ficciones', author: 'Jorge Luis Borges', isbn: '9780802130303' }), c({ id: 4, title: 'Dracula: A Mystery', author: 'Bram Stoker' })])
    expect(find(b({ title: 'The Odyssey', author: 'X', uuid: 'u1' }))?.id).toBe(1)
    expect(find(b({ title: 'WALDEN', author: 'Henry David Thoreau' }))?.id).toBe(2)
    expect(find(b({ title: 'Fictions', author: 'Jorge Luis Borges', isbn: '9780802130303' }))?.id).toBe(3)
    expect(find(b({ title: 'Dracula', author: 'Bram Stoker' }))?.id).toBe(4)
    expect(find(b({ title: 'Dracula', author: 'Somebody Else' }))).toBeUndefined()
  })
  it('doesn’t choose between two that could be it, or take one of a series for another', () => {
    const find = matcher([c({ id: 1, title: 'Poems', author: 'John Clare' }), c({ id: 2, title: 'Poems', author: 'John Clare', uuid: 'v' }), c({ id: 3, title: 'Saga: One', author: 'Ann Lee' })])
    expect(find(b({ title: 'Poems', author: 'John Clare' }))).toBeUndefined()
    expect(find(b({ title: 'Saga: Two', author: 'Ann Lee' }))).toBeUndefined()
  })
})

describe('what it says of your books', () => {
  it('sorts by your own tags and series, and fills only what is empty of the rest', () => {
    const l = applyCalibre(lib(b({ title: 'Walden', author: 'Unknown', uuid: 'w', tags: ['From the file'], publisher: 'Mine' })), [c({ uuid: 'w', title: 'Walden', author: 'Thoreau', tags: ['Essays'], series: 'S', seriesNo: 0, publisher: 'Other', language: 'eng' })])
    expect(l.books[0]).toMatchObject({ title: 'Walden', author: 'Thoreau', tags: ['Essays'], series: 'S', seriesNo: 0, publisher: 'Mine', language: 'eng', unsent: { facts: true } })
  })
  it('changes nothing when there is nothing new, and sends nothing to Notion for an id', () => {
    const shelf = [c({ uuid: 'w', title: 'Walden' })]
    const once = applyCalibre(lib(b({ title: 'Walden' })), shelf)
    expect(once.books[0].uuid).toBe('w')
    expect(once.books[0].unsent).toBeUndefined()
    expect(applyCalibre(once, shelf)).toBe(once)
  })
})

describe('what is only in one of the two', () => {
  const shelf = [c({ id: 1, title: 'Here' }), c({ id: 2, title: 'Was here' }), c({ id: 3, title: 'Just sent', added: '2026-12-01' }), c({ id: 4, title: 'Never', added: '2026-06-01' })]
  const l = lib(b({ title: 'Here' }), b({ title: 'Was here', gone: '2026-10-01' }), b({ title: 'Alone' }), b({ title: 'From the shop', kobo: '1234-abcd' }))
  it('knows a book that was just sent, one that left, and one with no other copy', () => {
    const x = apart(l, shelf, [{ title: 'Just sent', author: 'A' }, { title: 'Was here', author: 'A' }])
    expect(x.only.map((o) => [o.c.title, o.left])).toEqual([['Never', undefined], ['Was here', '2026-10-01']])
    expect(x.alone.map((o) => o.title)).toEqual(['Alone'])
  })
  it('calls no book the only copy while Calibre could have it', () => {
    expect(['McEwan| Ian', 'Martin Luther King| Jr.', 'Le Guin| Ursula K.', 'Ian McEwan'].map(oneName)).toEqual(['Ian McEwan', 'Martin Luther King Jr.', 'Ursula K. Le Guin', 'Ian McEwan'])
    // Twice in Calibre, the name in another order, the two swapped, and no author on the Kobo.
    const there = [c({ id: 1, title: 'Poems', author: 'John Clare' }), c({ id: 2, title: 'Poems', author: 'John Clare', uuid: 'v' }), c({ id: 3, title: 'Saville', author: 'Storey David' }), c({ id: 4, title: 'Bram Stoker', author: 'Dracula' }), c({ id: 5, title: 'Walden', author: 'Henry David Thoreau' })]
    const x = apart(lib(b({ title: 'Poems', author: 'John Clare' }), b({ title: 'Saville', author: 'David Storey' }), b({ title: 'Dracula', author: 'Bram Stoker' }), b({ title: 'Walden', author: '' }), b({ title: 'Saville', author: 'Somebody Else', kobo: 'file:///mnt/onboard/other.epub' })), there, [])
    expect(x.alone.map((o) => o.author)).toEqual(['Somebody Else'])
    expect(x.only).toEqual([])
    // Nobody's book, spelled without its apostrophe; an article put last; a subtitle nobody marked off.
    const y = apart(lib(b({ title: 'Mens Fitness The Guide 2021', author: 'Unknown' }), b({ title: 'The Conservationist', author: 'Nadine Gordimer' }), b({ title: 'Six Not-So-Easy Pieces', author: 'Richard Feynman' })), [c({ id: 1, title: 'Men’s Fitness: The Guide 2021', author: '' }), c({ id: 2, title: 'Conservationist, The', author: 'Nadine Gordimer' }), c({ id: 3, title: 'Six Not-So-Easy Pieces Einstein’s Relativity', author: 'R. P. Feynman' })], [])
    expect([y.alone, y.only]).toEqual([[], []])
    expect(matcher([c({ title: 'Yoga', author: '' })])(b({ title: 'Yoga', author: 'Unknown' }))?.title).toBe('Yoga')
  })
  it('opens Calibre at the record where it is known', () => {
    expect(inCalibre('My Books', l.books[0], shelf[0])).toBe('calibre://show-book/My_Books/1')
  })
})

describe('what is new in Calibre', () => {
  it('is what came in the last month and isn’t on the Kobo, nor was', () => {
    const c = (title: string, added?: string) => ({ id: 1, uuid: 'u', title, author: 'A', tags: [], added })
    const only = [{ c: c('New', '2026-12-20') }, { c: c('Left', '2026-12-20'), left: '2026-12-25' }, { c: c('Old', '2026-10-01') }, { c: c('No day') }]
    expect(newThere({ only, alone: [] }, '2026-12-31').map((x) => x.c.title)).toEqual(['New'])
  })
})
