import { describe, expect, it } from 'vitest'
import { buildDemo } from '../data/demo'
import { EMPTY, type Book, type Library } from '../domain'
import { inCalibre } from './calibre'
import { knowingOf, worthKnowing } from './choose'
import { toSilva } from './copy'
import { beginningIn, sentenceEnds } from './epub'
import { atAGlance, doneBy, finishedOf, fullest, habitsOf, howYouRead, interestsOf, lasting, latelyOf, monthsOf, oneByOne, putDown, rateOf, standsOut, yearSoFar } from './insights'
import { beganOn, tickedOff } from './shelf'
import { haveIt, settle, sharedWant } from './wants'

const today = '2026-12-29'
let n = 0
const b = (p: Partial<Book>): Book => ({ id: `b${n++}`, title: `Book ${n}`, author: 'A. Writer', tags: [], format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', shelves: [], mine: {}, ...p }) as Book
const done = (finished: string, p: Partial<Book> = {}) => b({ status: 'finished', percent: 100, finished, lastRead: finished, words: 90_000, ...p })
const lib = (...books: Book[]): Library => ({ ...EMPTY, books })

describe('what you read, and when', () => {
  it('has twelve months, over a new year, and leaves out what has no date', () => {
    const m = monthsOf(lib(done('2026-01-31'), done('2025-02-01'), done('2025-01-31'), done('2026-01-02'), b({ status: 'finished' })), '2026-01-31')
    expect([m.length, m[0].key, m[11].key]).toEqual([12, '2025-02', '2026-01'])
    expect(m.map((x) => x.books.length)).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2])
  })
  it('sets this year beside last year up to the same day, and only with a last year to go by', () => {
    expect(yearSoFar(lib(done('2026-03-01'), done('2025-02-01'), done('2025-11-01')), '2026-06-01')).toEqual({ year: '2026', n: 1, before: 1 })
    expect(yearSoFar(lib(done('2026-03-01')), '2026-06-01').before).toBeNull()
  })
})
describe('how fast you go', () => {
  it('says nothing on too little, and spreads a book over its own days', () => {
    expect(rateOf(lib(done('2026-12-20', { started: '2026-12-15', secsRead: 20_000 })), today)).toBeNull()
    // 100 days of one book, 50 hours: half an hour a day, less the days since.
    const r = rateOf(lib(done('2026-12-29', { started: '2026-09-21', secsRead: 180_000 })), today)!
    expect(r / 60).toBeCloseTo(30, 0)
    expect(rateOf(lib(done('2025-12-29', { started: '2025-09-21', secsRead: 180_000 })), today)).toBeNull()
  })
  it('gives a day only when it is near enough to mean something', () => {
    expect(doneBy(36_000, 3600, today)).toBe('2027-01-08')
    expect(doneBy(3_600_000, 3600, today)).toBeUndefined()
    expect([lasting(3600, 3600), lasting(36_000, 3600), lasting(3600 * 30, 3600), lasting(3600 * 100, 3600), lasting(3600 * 900, 3600)]).toEqual(['a day or so', '10 days', '4 weeks', '3 months', '2 years'])
  })
  it('has books read one after the other wait for each other, so the last day fits the whole', () => {
    // 200 words a minute, an hour a day: ten hours left in the first, five in the second.
    const [one, two] = [b({ status: 'reading', percent: 50, words: 240_000 }), b({ status: 'reading', percent: 0, words: 60_000 })]
    const { days, whole } = oneByOne([one, two], 200, 3600, today)
    expect([days.get(one.id), days.get(two.id)]).toEqual([doneBy(36_000, 3600, today), doneBy(54_000, 3600, today)])
    expect(whole).toBe(54_000)
    // One whose length isn't known has no day, and nothing is said of all of them.
    const odd = oneByOne([b({ status: 'reading' }), two], 200, 3600, today)
    expect([odd.days.size, odd.whole]).toEqual([1, undefined])
  })
})
describe('what the Kobo’s days don’t say', () => {
  const off = (day: string, p: Partial<Book> = {}) => done(day, { secsRead: 0, ...p })
  it('doesn’t count books ticked off together as read that month', () => {
    const l = lib(off('2026-03-04'), off('2026-03-04'), done('2026-03-04', { secsRead: 40_000 }), off('2026-05-03'))
    expect(tickedOff(l.books).size).toBe(2)
    expect(yearSoFar(l, today).n).toBe(2)
    expect(monthsOf(l, today).map((m) => m.books.length).filter(Boolean)).toEqual([1, 1])
    expect(finishedOf(l)).toHaveLength(4)
    // A Kobo that keeps no time can't tell.
    expect(tickedOff([off('2026-03-04'), off('2026-03-04')]).size).toBe(0)
  })
  it('knows that nobody reads sixteen hours in a day', () => {
    expect(beganOn('2026-12-30', '2026-12-30', 57_000)).toBeUndefined()
    expect(beganOn('2026-12-30', '2026-12-30', 4_500)).toBe('2026-12-30')
    expect(beganOn('2026-12-10', '2026-12-30', 57_000)).toBe('2026-12-10')
  })
  it('still counts the hours where it doesn’t know when you began', () => {
    const r = latelyOf(lib(done('2026-12-01', { secsRead: 60 * 3600 })), today)!
    expect(Math.round((r.rate * r.over) / 3600)).toBe(60)
  })
})
describe('what interests you', () => {
  const books = [done('2026-01-01', { tags: ['History'], mine: { verdict: 'loved' } }), done('2026-02-01', { tags: ['History'] }), b({ tags: ['History'] }), b({ tags: ['Poetry', 'Nature'] }), b({ tags: ['History'], gone: '2026-01-01' })]
  it('counts what you finished, the last first, and never what is still to be read', () => {
    const xs = interestsOf(lib(...books, done('2026-03-01', { tags: ['History'], gone: '2026-04-01' })), 'genre')
    expect(xs.map((x) => [x.name, x.books.map((y) => y.finished), x.loved])).toEqual([['History', ['2026-03-01', '2026-02-01', '2026-01-01'], 1]])
  })
  it('keeps quiet on a handful of books', () => { expect(standsOut(lib(...books))).toEqual([]) })
  it('has something to say of the example, all of it whole sentences', () => {
    const demo = buildDemo(new Date('2026-12-29T12:00:00'))
    const how = howYouRead(demo, today)
    const all = [...standsOut(demo), how.ends!, fullest(monthsOf(demo, today))!]
    expect(all.length).toBeGreaterThanOrEqual(3)
    for (const x of all) expect(x).toMatch(/^[A-Z].*\.$/)
    const figures = [...atAGlance(demo, today), ...how.figures]
    expect(figures.length).toBeGreaterThan(4)
    expect([...all, ...figures.flatMap((f) => [f.n, f.of, f.more])].join(' ')).not.toMatch(/NaN|undefined|Infinity/)
  })
})
describe('whether you finish what you start', () => {
  const [short, long] = [{ words: 30_000 }, { words: 180_000 }]
  const many = (k: number, make: () => Book) => Array.from({ length: k }, make)
  const put = (p: Partial<Book>) => b({ ...p, status: 'reading', percent: 20, lastRead: '2026-05-01' })
  const ends = (...books: Book[]) => howYouRead(lib(...books), today).ends
  it('says it in one breath when you always do', () => {
    expect(ends(...many(4, () => done('2026-01-01', short)), ...many(3, () => done('2026-01-01', long)))).toBe('You finish what you start: all 7 books so far, short and long alike.')
  })
  it('speaks of lengths only where they differ', () => {
    expect(ends(...many(4, () => done('2026-01-01', short)), done('2026-01-01', long), ...many(3, () => put(long)))).toBe('You’re more likely to finish short books than long books: 4 of 4, against 1 of 4.')
    expect(ends(...many(9, () => done('2026-01-01', short)), put(short))).toBe('You finish most of what you start: 9 of 10 finished so far.')
  })
  it('keeps quiet on a handful', () => { expect(ends(...many(4, () => done('2026-01-01', short)))).toBeUndefined() })
})
describe('what you love', () => {
  const read = (k: number, tag: string) => Array.from({ length: k }, () => done('2026-01-01', { author: `Nobody ${n}`, tags: [tag] }))
  it('says where you highlight most in words anybody knows, and only when one genre leads', () => {
    const books = [...read(4, 'History'), ...read(3, 'Philosophy')]
    const noted = (...of: Book[]) => ({ ...lib(...books), notes: of.map((x, i) => ({ id: `n${i}`, book: x.id, text: 'x', said: '', on: today })) })
    const [h, p] = [books[0], books[5]]
    expect(standsOut(noted(h, h, h, h, h, p))).toEqual(['You highlight most when you read history: 5 passages so far.'])
    expect(standsOut(noted(h, h, h, h, h, p, p, p, p, p))).toEqual([])
  })
  it('is said on its own, and what you read most is left to the bars', () => {
    expect(standsOut(lib(...read(4, 'History'), ...read(3, 'Poetry')))).toEqual([])
    const fond = read(4, 'History').map((x, n) => (n < 2 ? { ...x, mine: { ...x.mine, verdict: 'loved' as const } } : x))
    expect(standsOut(lib(...fond, ...read(3, 'Poetry')))).toEqual(['Your favourites are most often history: you loved 2 of the 4 you read.'])
  })
})
describe('what is worth knowing before you start', () => {
  const long = { words: 180_000 }
  it('minds the lengths you put down, the books before it, and new ground', () => {
    const put = () => b({ ...long, status: 'reading', percent: 20, lastRead: '2026-05-01' })
    const wish = b({ ...long, title: 'Third', series: 'Saga', seriesNo: 3, tags: ['Poetry', 'Nature'] })
    const l = lib(put(), put(), put(), done('2026-01-01', { ...long, tags: ['History'] }), b({ title: 'First', series: 'Saga', seriesNo: 1 }), wish)
    const said = worthKnowing(wish, l, knowingOf(l, today)).map((x) => x.words).join('. ')
    expect(said).toContain('you put down 3 of 4')
    expect(said).toContain('you haven’t finished book 1, First')
    expect(said).toContain('New ground')
    expect(habitsOf(l, today).lengths.get('long')).toEqual({ done: 1, left: 3 })
  })
  it('gives a rating only when enough people gave one', () => {
    const say = (raters: number) => { const x = b({ asked: { on: today, rating: 4.3, raters } }); const l = lib(x); return worthKnowing(x, l, knowingOf(l, today)).map((x) => x.words).join() }
    expect(say(80)).toContain('4.3 out of 5')
    expect(say(2)).not.toContain('4.3')
  })
  it('counts one nearly done as read on, not put down', () => {
    expect(putDown(b({ status: 'reading', percent: 95, lastRead: '2026-01-01' }), today)).toBe(false)
    expect(putDown(b({ status: 'reading', percent: 40, lastRead: '2026-12-01' }), today)).toBe(false)
  })
})
describe('how a book begins', () => {
  const p = (...xs: string[]) => `<html><head><title>x</title></head><body>${xs.join('')}</body></html>`
  const words = 'It was a long road and nobody had walked it since the rains, so we went slowly.'
  it('passes over headings, numbers and dates', () => {
    expect(beginningIn(p('<h1>One</h1>', '<p>I</p>', '<p>CHAPTER THE FIRST.</p>', `<p>${words}</p>`))).toBe(words)
    expect(beginningIn(p('<p>Contents</p>'))).toBe('')
  })
  it('stops at the end of a sentence, and Mrs. is not one', () => {
    const long = beginningIn(p(`<p>${`${words} `.repeat(20)}</p>`))
    expect(long.length).toBeLessThanOrEqual(760)
    expect(long).toMatch(/slowly\.$/)
    const t = '“Yes,” said Mrs. Ramsay to J. Smith. Then she left.'
    expect(sentenceEnds(t).map((i) => t.slice(0, i))).toEqual(['“Yes,” said Mrs. Ramsay to J. Smith.', t])
  })
})
describe('books to find', () => {
  it('knows the same work under a longer title', () => {
    expect(haveIt(lib(b({ title: 'Walden: Or, Life in the Woods', author: 'Henry David Thoreau' })), { title: 'Walden', author: 'Thoreau' })).toBeTruthy()
    expect(haveIt(lib(b({ title: 'Essays', author: 'Montaigne' })), { title: 'Essays', author: 'Francis Bacon' })).toBeUndefined()
  })
  it('is ticked off by what is on the Kobo, not by what left it', () => {
    const w = [{ id: 'w', title: 'Fiasco', author: 'Stanisław Lem', on: today }]
    expect(settle(w, [b({ title: 'Fiasco', author: 'Stanislaw Lem' })], today)[0]).toMatchObject({ found: today, unsent: true })
    expect(settle(w, [b({ title: 'Fiasco', author: 'Stanislaw Lem', gone: today })], today)[0]).toBe(w[0])
  })
  it.each([
    ['?text=Check out this book on Goodreads: Piranesi https://www.goodreads.com/book/1', { title: 'Piranesi', author: '', link: 'https://www.goodreads.com/book/1' }],
    ['?title=Piranesi by Susanna Clarke | Goodreads&url=https://x.org/1', { title: 'Piranesi', author: 'Susanna Clarke', link: 'https://x.org/1' }],
    ['?text=Stand by Me', { title: 'Stand by Me', author: '' }],
    ['?text=stand by the river', { title: 'stand by the river', author: '' }],
    ['?utm=1', null],
  ])('reads %s', (q, want) => { expect(sharedWant(q)).toEqual(want) })
})
describe('ways out to other apps', () => {
  it('opens Calibre at the book, only with a library to name', () => {
    expect(inCalibre('', b({}))).toBeNull()
    expect(decodeURIComponent(inCalibre('D:\\Books\\Calibre Library', b({ title: 'Walden: Or', author: 'Henry David Thoreau, X' }))!)).toBe('calibre://search/Calibre_Library?q=title:"Walden" author:"Thoreau"')
  })
  it('hands Silva the passage and its source, unless it is too long for an address', () => {
    const note = { id: 'n', book: 'b', text: 'A & B', said: '', on: today }
    const u = new URL(toSilva(note, b({ title: 'T', author: 'W' }))!, 'https://x.org')
    expect([u.pathname, u.searchParams.get('text'), u.searchParams.get('title')]).toEqual(['/silva-react.html', 'A & B', 'T, W'])
    expect(toSilva({ ...note, text: 'word '.repeat(2000) }, undefined)).toBeNull()
  })
})
