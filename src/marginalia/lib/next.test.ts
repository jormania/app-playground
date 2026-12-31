import { describe, expect, it } from 'vitest'
import { buildDemo } from '../data/demo'
import { EMPTY, type Book, type Library } from '../domain'
import { deal, MOODS, NO_WISH, upNext, weighAll, type Mood, untried } from './next'
import { asFilter, countUp, find, findNotes, NO_FILTER, noteChoices, paceIn, paceOf, isFiltered, nextVolume, passageOf, secsFor, statusOf } from './shelf'
import { kindOf, whenOf } from './kinds'

const NOW = new Date(2026, 11, 29, 12)
const demo = buildDemo(NOW)
const TODAY = '2026-12-29'
const names = (xs: { book: Book }[]) => xs.map((x) => x.book.title)
const b = (title: string, more: Partial<Book> = {}): Book => ({ id: title, kobo: title, title, author: `${title} Author`, format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-06-01', tags: [], shelves: [], mine: {}, gone: null, hasCover: false, ...more })
const lib = (...books: Book[]): Library => ({ ...EMPTY, books })

describe('what to read next', () => {
  it('only offers what you haven’t read, or put down long ago', () => {
    for (const p of weighAll(demo, NO_WISH, TODAY)) expect(['unread', 'reading']).toContain(statusOf(p.book))
    expect(names(weighAll(demo, NO_WISH, TODAY))).not.toContain('Moby-Dick')
    expect(names(weighAll(demo, NO_WISH, TODAY))).not.toContain('Why We Sleep')
    expect(names(weighAll(demo, NO_WISH, TODAY))).toContain('The Brothers Karamazov')
  })
  it('has something for most moods, and says why', () => {
    for (const mood of Object.keys(MOODS) as Mood[]) {
      const picks = weighAll(demo, { ...NO_WISH, mood }, TODAY)
      expect(picks.length, mood).toBeGreaterThan(0)
      expect(picks.every((p) => p.why.length > 0), mood).toBe(true)
    }
    expect(names(weighAll(demo, { ...NO_WISH, mood: 'pictures' }, TODAY))).toEqual(['The Walking Man'])
  })
  it('says what is up next: your pile, then the volume after the one just finished', () => {
    const [one, two, four] = [1, 2, 4].map((n) => b(`Volume ${n}`, { series: 'S', seriesNo: n }))
    const done = { ...one, status: 'finished' as const, percent: 100, finished: '2026-12-10' }
    const pile = b('Picked', { mine: { next: true } })
    expect(upNext(lib(done, two, four, pile), TODAY).map((x) => [x.book.title, x.why])).toEqual([['Picked', 'On your pile'], ['Volume 2', 'Comes after Volume 1']])
    expect(upNext(lib({ ...done, finished: '2026-06-10' }, two), TODAY)).toEqual([])
    // The third isn't there, so the fourth isn't next.
    expect(nextVolume([done, two, four], two)).toBeUndefined()
  })
  it('counts a prize for something, and can be asked for one', () => {
    const books = [b('The Sea', { author: 'John Banville' }), b('Plain')]
    expect(weighAll(lib(...books), NO_WISH, TODAY)[0].why).toContain('Won the Booker Prize, 2005')
    expect(names(weighAll(lib(...books), { ...NO_WISH, prize: 'any' }, TODAY))).toEqual(['The Sea'])
    expect(weighAll(lib(...books), { ...NO_WISH, prize: 'hugo' }, TODAY)).toEqual([])
  })
  it('narrows by form, and counts what needs a look as a filter', () => {
    for (const p of weighAll(demo, { ...NO_WISH, type: 'Manga & comics' }, TODAY)) expect(kindOf(p.book).type).toBe('Manga & comics')
    expect(isFiltered(NO_FILTER)).toBe(false)
    expect(isFiltered({ ...NO_FILTER, trouble: 'year' as never })).toBe(true)
  })
  it('goes on with a series in its order', () => {
    const picks = names(weighAll(demo, { ...NO_WISH, mood: 'dark' }, TODAY))
    expect(picks.indexOf('The Sign of the Four')).toBeGreaterThanOrEqual(0)
    expect(picks.indexOf('The Sign of the Four')).toBeLessThan(picks.indexOf('The Adventures of Sherlock Holmes'))
    expect(weighAll(demo, NO_WISH, TODAY).find((p) => p.book.title === 'The Sign of the Four')!.why[0]).toBe('Next in Sherlock Holmes: you’ve finished A Study in Scarlet')
  })
  it('goes on with a series while you read the one before it again', () => {
    const one = b('One', { author: 'A', series: 'S', seriesNo: 1, status: 'reading', percent: 10, finished: '2025-01-01', lastRead: TODAY })
    const why = (...books: Book[]) => weighAll(lib(...books), NO_WISH, TODAY).find((p) => p.book.title === 'Two')!
    const two = b('Two', { author: 'A', series: 'S', seriesNo: 2 })
    expect(why(one, two).why[0]).toBe('Next in S: you’ve finished One')
    // A second copy of the first, never opened, changes nothing.
    expect(why(b('One again', { series: 'S', seriesNo: 1 }), one, two).why[0]).toBe('Next in S: you’ve finished One')
  })
  it('suggests what you left only after the two months Insights speaks of', () => {
    const left = (lastRead: string) => names(weighAll(lib(b('Left', { status: 'reading', percent: 30, lastRead })), NO_WISH, TODAY))
    expect([left('2026-10-31'), left('2026-10-30')]).toEqual([[], ['Left']])
    const l = lib(b('Left', { status: 'reading', percent: 30, lastRead: '2026-01-01', mine: { next: true } }), b('Read', { status: 'finished', mine: { next: true } }))
    expect(find(l, { ...NO_FILTER, only: 'next' }).map((x) => x.title)).toEqual(['Left'])
  })
  it('leans to an author you loved, and away from one you gave up on', () => {
    const l = lib(b('Good', { author: 'A', status: 'finished', mine: { verdict: 'loved' } }), b('Bad', { author: 'B', mine: { status: 'dropped' } }), b('More of B', { author: 'B' }), b('More of A', { author: 'A' }))
    const picks = weighAll(l, NO_WISH, TODAY)
    expect(names(picks)).toEqual(['More of A', 'More of B'])
    expect(picks[0].why).toContain('You loved Good')
  })
  it('keeps to the time you have', () => {
    const l = lib(b('Short', { words: 30_000 }), b('Middle', { words: 90_000 }), b('Long', { words: 300_000 }), b('Unknown'))
    const at = (time: 'evening' | 'week' | 'long') => names(weighAll(l, { ...NO_WISH, time }, TODAY))
    expect([at('evening'), at('week'), at('long')]).toEqual([['Short'], ['Middle'], ['Long']])
  })
  it('deals three, no author twice, and others the next time', () => {
    const picks = weighAll(demo, NO_WISH, TODAY)
    const one = deal(picks, new Set())
    expect(new Set(one.map((p) => p.book.author)).size).toBe(3)
    const two = deal(picks, new Set(one.map((p) => p.book.id)), 1)
    expect(names(two).filter((t) => names(one).includes(t))).toEqual([])
    expect(deal(picks.slice(0, 2), new Set())).toHaveLength(2)
    expect(deal([], new Set())).toEqual([])
  })
})
describe('the example', () => {
  it('is sorted without gaps, but for the one scan', () => {
    const odd = demo.books.filter((x) => !kindOf(x).type || !whenOf(x))
    expect(odd.map((x) => x.title)).toEqual(['scan_0417 final'])
    expect(demo.past.length).toBeGreaterThan(1)
    expect(demo.notes.every((n) => n.chapter)).toBe(true)
  })
  it('marks no passage past where its reader is', () => {
    for (const n of demo.notes) { const x = demo.books.find((y) => y.id === n.book)!; expect(n.at! * 100, `${x.title}: ${n.text}`).toBeLessThanOrEqual(x.percent) }
  })
})
describe('finding and counting', () => {
  it('finds by any word, without accents', () => {
    expect(find(demo, { ...NO_FILTER, query: 'shonagon' }).map((x) => x.title)).toEqual(['The Pillow Book'])
    expect(find(demo, { ...NO_FILTER, period: 'Antiquity', status: 'finished' }).map((x) => x.title).sort()).toEqual(['Meditations', 'The Odyssey'])
    expect(find(demo, { ...NO_FILTER, sort: 'title' })[0].title).toBe('The Adventures of Sherlock Holmes')
  })
  it('counts each book once by type and period', () => {
    const books = demo.books.filter((x) => !x.gone)
    const c = countUp(books)
    expect(c.types.reduce((n, t) => n + t.n, 0) + c.unsorted).toBe(books.length)
    expect(c.periods.reduce((n, t) => n + t.n, 0) + c.undated).toBe(books.length)
  })
  it('mends a filter it doesn’t know', () => { expect(asFilter({ status: 'x', sort: 'y', type: 'Essays' })).toEqual({ ...NO_FILTER, type: 'Essays' }) })
  it('knows your pace once there is enough to go by', () => {
    expect(paceOf([])).toEqual({ wpm: 230, yours: false })
    const p = paceOf(demo.books)
    expect(p.yours).toBe(true)
    expect(p.wpm).toBeGreaterThan(180)
    expect(p.wpm).toBeLessThan(300)
  })
  it('finds notes, one a day to come across, and writes them out by book', () => {
    expect(findNotes(demo, { query: 'melville map', book: '', only: '' })).toHaveLength(1)
    expect(passageOf(demo.notes, TODAY)).toBe(passageOf(demo.notes, TODAY))
    expect(passageOf([], TODAY)).toBeNull()
  })
  it('narrows notes by when, who and what, and each menu counts what the others leave', () => {
    const demo = buildDemo(new Date(`${TODAY}T12:00:00`))
    const all = demo.notes.length
    const by = noteChoices(demo, { query: '', only: '', book: '', author: '', genre: '', type: '', when: '' }, 'author', TODAY)
    expect(by.reduce((n, o) => n + o.count, 0)).toBe(all)
    const melville = by.find((o) => o.value === 'Herman Melville')!
    expect(findNotes(demo, { author: 'Herman Melville' }, TODAY)).toHaveLength(melville.count)
    const books = noteChoices(demo, { query: '', only: '', book: '', author: 'Herman Melville', genre: '', type: '', when: '' }, 'book', TODAY)
    expect(books.map((o) => [o.label, o.count])).toEqual([['Moby-Dick', melville.count]])
    const recent = findNotes(demo, { when: '30' }, TODAY)
    expect(recent.length).toBeGreaterThan(0)
    expect(recent.length).toBeLessThan(all)
    expect(recent.every((n) => n.on >= '2026-11-29')).toBe(true)
  })
  it('learns the pace of the book you are in, and not from a clock that can’t be right', () => {
    // 100,000 words, 30% in after five hours: 100 words a minute, where you usually read 200.
    const slow = b('Dense', { status: 'reading', words: 100_000, percent: 30, secsRead: 5 * 3600 })
    expect(Math.round(paceIn(slow, 200))).toBe(120)
    expect(secsFor(slow, 200, true)!).toBeGreaterThan(secsFor({ ...slow, secsRead: 0 }, 200, true)!)
    // The whole of a book, and one just begun, go by your usual pace.
    expect(secsFor(slow, 200)).toBe(30_000)
    expect(paceIn({ ...slow, secsRead: 600 }, 200)).toBe(200)
    expect(paceIn({ ...slow, secsRead: 100 * 3600 }, 200)).toBe(200)
  })
})

describe('genres you haven’t tried', () => {
  const read = Array.from({ length: 5 }, (_, i) => b(`R${i}`, { status: 'finished', tags: ['History'] }))
  it('are those with something unread and nothing begun', () => {
    const l = lib(...read, b('P', { tags: ['Philosophy'] }), b('H', { tags: ['History'] }), b('T', { tags: ['Travel'] }), b('T2', { tags: ['Travel'], status: 'reading', percent: 10 }), b('G', { tags: ['Humour'], gone: '2026-01-01' }))
    expect(untried(l).map((x) => [x.genre, x.books.map((y) => y.title)])).toEqual([['Philosophy', ['P']]])
  })
  it('say nothing before a few books are finished', () => { expect(untried(lib(...read.slice(1), b('P', { tags: ['Philosophy'] })))).toEqual([]) })
})
