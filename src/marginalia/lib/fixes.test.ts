import { describe, expect, it } from 'vitest'
import { parseAnswers } from '../../collection/checks'
import { EMPTY, type Book, type Fix, type Library } from '../domain'
import { askedAt, brief, factsFrom, makeFix, newsWords, refOf, settle, stageOf, takeAnswers } from './fixes'

const SINCE = '2026-12-30T10:05:00.000Z'
const fix = (what: Fix['what'], more: Partial<Fix> = {}): Fix => ({ what, since: SINCE, ...more })
const b = (x: Partial<Book>): Book => ({ id: 'b1', kobo: 'k', title: 'Owls', author: 'Ann Lee', tags: ['Essays', 'Nature'], shelves: [], format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', gone: null, hasCover: true, bytes: 1, language: 'en', about: 'About it.', asked: { on: '2026-01-01', key: '/w', year: 1990 }, mine: {}, ...x })
const lib = (...books: Book[]): Library => ({ ...EMPTY, books, reading: { at: SINCE } as Library['reading'] })
const tell = { library: 'Books', record: (x: Book) => (x.id === 'b1' ? 7 : undefined), notes: (x: Book) => (x.id === 'b1' ? 2 : 0) }

describe('a job for the skill', () => {
  it('reads the same however it was put together, to the minute that Notion keeps', () => {
    expect(JSON.stringify(makeFix({ since: '2026-12-30T10:05:42.123Z', note: ' x ', what: ['about', 'title', 'about'] }))).toBe(JSON.stringify({ what: ['title', 'about'], note: 'x', since: SINCE }))
    expect(makeFix(fix([], { said: { how: 'aside', at: '2026-12-30T10:06:07.5Z', text: ' no ' } })).said).toEqual({ how: 'aside', at: '2026-12-30T10:06:07.000Z', text: 'no' })
  })
  it('is never asked twice in one minute, so that an old answer isn’t taken for the new one', () => {
    expect(askedAt(new Date('2026-12-30T10:05:59Z'), fix([]))).toBe('2026-12-30T10:06:00.000Z')
    expect(askedAt(new Date('2026-12-30T10:09:59Z'), fix([]))).toBe('2026-12-30T10:09:00.000Z')
  })
  it('stands somewhere', () => {
    const said = (how: 'done' | 'aside') => ({ said: { how, at: SINCE, text: '' } })
    expect([fix([]), fix([], said('aside')), fix([], said('done')), fix([], { ...said('done'), done: '2026-12-31' })].map(stageOf)).toEqual(['ready', 'refused', 'unseen', 'done'])
  })
})

describe('the message', () => {
  it('says everything the skill needs, and only what is ready', () => {
    const one = b({ title: 'my_owls.epub', author: '', uuid: 'u-1', isbn: '978', percent: 40, mine: { fix: fix(['title', 'author', 'cover'], { note: 'It’s by Ann Lee.\nThe green cover' }) } })
    const text = brief(lib(one, b({ id: 'b2', title: 'Done already', mine: { fix: fix(['title'], { done: '2026-12-31' }) } })), tell)
    expect(text).toContain('My books are in Calibre, in the library “Books”.')
    // The cover has come right since it was asked.
    expect(text).toContain(['1. my_owls.epub', 'isbn: 978', 'calibre: 7', 'uuid: u-1', 'format: EPUB', 'fix: title, author', 'title: It says “my_owls.epub”', 'author: There’s none in the file', 'note: It’s by Ann Lee. The green cover', 'on the Kobo: 40% read, 2 notes', `ref: ${refOf(one, one.mine.fix!)}`].join('\n   '))
    expect(text).not.toMatch(/Done already|Forms:/)
  })
  it('gives the words to choose from where it asks for a form or a year', () => {
    const text = brief(lib(b({ tags: [], about: 'x', mine: { fix: fix(['sort']) } })), tell)
    expect(text).toMatch(/Forms: Fiction \| Short stories/)
    expect(text).toMatch(/Genres, up to three: Literary \|/)
  })
  it('tells the two copies apart', () => {
    const text = brief(lib(b({ percent: 12, mine: { fix: fix(['twice']) } }), b({ id: 'b2', format: 'PDF' })), tell)
    expect(text).toContain('copy: PDF, 0% read, 0 notes')
  })
})

describe('the answer', () => {
  const job = b({ tags: [], about: 'x', mine: { fix: fix(['sort']), note: 'mine' } })
  const say = (x: object) => parseAnswers(JSON.stringify({ answers: [{ ref: refOf(job, job.mine.fix!), at: '2026-12-30T11:00:00Z', text: 'From the publisher.', ...x }] }), Date.parse('2026-12-30T12:00:00Z'))!.answers
  it('fills in what was asked, says so once, and is ticked off where the Kobo is read', () => {
    const { library, news } = takeAnswers(lib(job), say({ how: 'done', set: { type: 'Essays', genres: ['Nature', 'Owls'], year: 1988 } }))
    expect(library.books[0].mine).toMatchObject({ note: 'mine', type: 'Essays', genres: ['Nature'], year: 1988, fix: { said: { how: 'done', text: 'From the publisher.' } } })
    expect(library.books[0].unsent).toMatchObject({ mine: true })
    expect(newsWords(news)).toBe('The skill did Owls.')
    expect(takeAnswers(library, say({ how: 'done' })).news).toEqual([])
    expect(settle(library, '2026-12-31').library.books[0].mine.fix!.done).toBe('2026-12-31')
  })
  it('takes it all back when the skill undoes it, but not what you changed since', () => {
    const set = { type: 'Essays', genres: ['Nature'], year: 1988 }
    const done = settle(takeAnswers(lib(job), say({ how: 'done', set })).library, '2026-12-31').library
    const touched = { ...done, books: done.books.map((x) => ({ ...x, mine: { ...x.mine, year: 1987 } })) }
    const back = takeAnswers(touched, say({ how: 'open', at: '2026-12-30T11:30:00Z', set })).library.books[0].mine
    expect(back).toEqual({ note: 'mine', year: 1987, fix: fix(['sort']) })
  })
  it('keeps the reason where it couldn’t be done, and waits for you', () => {
    const { library, news } = takeAnswers(lib(job), say({ how: 'aside', text: 'Two books go by this name.' }))
    expect(stageOf(library.books[0].mine.fix!)).toBe('refused')
    expect(newsWords(news)).toBe('The skill couldn’t do Owls. Your to-do list says why.')
  })
  it('doesn’t take an answer to an earlier asking for this one', () => {
    const later = { ...job, mine: { fix: fix(['sort'], { since: '2026-12-30T10:06:00.000Z' }) } }
    expect(takeAnswers(lib(later), say({ how: 'done' })).news).toEqual([])
  })
  it('takes only what fits its own words', () => {
    expect(factsFrom({ type: 'Thriller', genres: 'Nature', year: 'old' })).toEqual({})
    expect(factsFrom(undefined)).toEqual({})
  })
})

describe('ticking off', () => {
  const at = (x: Partial<Book>, from = lib) => settle(from(b(x)), '2026-12-31').done.length
  it('is by what the Kobo shows, whoever put it right', () => {
    expect(at({ mine: { fix: fix(['title']) } })).toBe(1)
    expect(at({ title: 'x_y', mine: { fix: fix(['title'], { said: { how: 'done', at: SINCE, text: '' } }) } })).toBe(0)
  })
  it('waits for the skill’s word where you wrote something as well', () => {
    expect(at({ mine: { fix: fix(['title'], { note: 'and the green cover' }) } })).toBe(0)
    expect(at({ mine: { fix: fix([], { note: 'the green cover', said: { how: 'done', at: SINCE, text: '' } }) } })).toBe(1)
  })
  it('doesn’t call a cover there before the file was opened', () => expect(at({ bytes: undefined, hasCover: false, mine: { fix: fix(['cover']) } })).toBe(0))
  it('settles on a phone only what every device can see', () => {
    const phone = (x: Book) => ({ ...lib(x), reading: null }) as Library
    expect(at({ mine: { fix: fix(['title']) } }, phone)).toBe(0)
    expect(at({ mine: { fix: fix(['year']) } }, phone)).toBe(1)
  })
})
