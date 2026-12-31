import { describe, expect, it } from 'vitest'
import { EMPTY, type Book, type Library } from '../domain'
import { enjoyed, watched } from './authors'
import { crowned, newBooks, sinceThen } from './justOut'
import { askAgain, type Idea } from './openLibrary'
import { goalWords, progress } from './goal'

const b = (n: number, more: Partial<Book> = {}): Book => ({ id: `b${n}`, kobo: `b${n}`, title: `Title ${n}`, author: `Ana Writer${n}x`, format: 'EPUB', status: 'finished', percent: 100, secsRead: 0, added: '2024-01-01', finished: `2025-0${1 + (n % 9)}-1${n % 10}`, tags: [], shelves: [], mine: { verdict: 'loved' }, gone: null, hasCover: false, ...more }) as Book
const lib = (books: Book[], more: Partial<Library> = {}): Library => ({ ...EMPTY, books, ...more })
const idea = (title: string, year: number, author = 'Ana Weir'): Idea => ({ key: `/works/${title}`, title, author, year })

describe('watched', () => {
  it('has the twenty enjoyed most, and whoever you finished lately however they rank', () => {
    const l = lib([...Array.from({ length: 25 }, (_, i) => b(i)), b(99, { mine: {}, finished: '2027-02-03', author: 'New Name' }), b(98, { mine: { verdict: 'so-so' }, finished: '2027-02-04', author: 'Not Mine' })])
    expect(enjoyed(l).findIndex((a) => a.name === 'New Name')).toBe(25)
    const names = watched(l, '2027-02-10').map((a) => a.name)
    expect(names).toHaveLength(21)
    expect(names).toContain('New Name')
    expect(names).not.toContain('Not Mine')
    expect(watched(l, '2028-06-01').map((a) => a.name)).toHaveLength(20)
  })
})
describe('new books for the front page', () => {
  const l = lib([b(1, { author: 'Ana Weir' })])
  const of = (since?: string) => ({ 'Ana Weir': { on: '2027-05-01', of: [{ ...idea('Harbour Lights', 2027), ...(since ? { since } : {}) }] } })
  const titles = (x: Idea[]) => x.map((i) => i.title)
  it('keeps the day a book was first heard of, however often it is asked', () => {
    const first = sinceThen(undefined, [idea('A', 2027)], '2027-01-01')
    const next = sinceThen({ on: '2027-01-01', of: first }, [idea('A', 2027), idea('B', 2027)], '2027-02-01')
    expect(next.map((i) => i.since)).toEqual(['2027-01-01', '2027-02-01'])
    // From before the day was kept.
    expect(sinceThen({ on: '2026-12-30', of: [idea('A', 2026)] }, [idea('A', 2026)], '2027-02-01')[0].since).toBe('2026-12-30')
  })
  it('is news for a month, unless you have it, put it away or put it on your list before', () => {
    const at = (today: string, x = l, away?: Set<string>, since = '2027-05-01') => titles(newBooks(x, enjoyed(x), of(since), today, away))
    expect(at('2027-05-10')).toEqual(['Harbour Lights'])
    expect(at('2027-06-10')).toEqual([])
    expect(at('2027-05-10', l, new Set(['/works/Harbour Lights']))).toEqual([])
    expect(at('2027-05-10', lib([...l.books, b(2, { title: 'Harbour Lights', author: 'Ana Weir' })]))).toEqual([])
    const wanted = (on: string) => lib(l.books, { wants: [{ id: 'w', title: 'Harbour Lights', author: 'Ana Weir', on }] })
    expect(at('2027-05-10', wanted('2027-05-10'))).toEqual(['Harbour Lights'])
    expect(at('2027-05-10', wanted('2027-05-09'))).toEqual([])
  })
})
describe('new winners', () => {
  const w = (key: string) => ({ key, prize: 'Booker Prize', year: 2027, title: key, author: 'X' })
  it('takes what is there the first time for known, and says what comes later for a month', () => {
    const one = crowned(null, '2027-01-01', [w('old')])
    expect(one.news).toEqual([])
    const two = crowned(one.known, '2027-11-03', [w('old'), w('new')])
    expect(two.news.map((x) => x.key)).toEqual(['new'])
    expect(crowned(two.known, '2027-11-20', [w('old'), w('new')]).news).toHaveLength(1)
    expect(crowned(two.known, '2027-12-20', [w('old'), w('new')]).news).toHaveLength(0)
  })
})
describe('what goes stale', () => {
  it('asks again after half a year about a book it didn’t know, or not since when', () => {
    expect(askAgain({ on: '2027-01-01', unknown: true }, '2027-06-01')).toBe(false)
    expect(askAgain({ on: '2027-01-01', unknown: true }, '2027-08-01')).toBe(true)
    expect(askAgain({ on: '2027-01-01', key: 'k' }, '2027-08-01')).toBe(true)
    expect(askAgain({ on: '2027-01-01', key: 'k', year: 1999 }, '2028-08-01')).toBe(false)
    expect(askAgain(undefined, '2028-08-01')).toBe(false)
  })
  it('says in January how last year ended, and not after', () => {
    const l = lib([b(1, { finished: '2026-03-01' }), b(2, { finished: '2026-12-31' }), b(3, { finished: '2025-12-31' })])
    const says = (today: string) => { const g = { of: 'books' as const, n: 12, on: '2026-01-01T00:00:00Z' }; const s = goalWords(g, progress(l, g, today), today); return `${s.lead} ${s.more}` }
    expect(says('2027-01-01')).toBe('0 of 12 books in 2027. 12 books to go, right on pace. You finished 2 in 2026.')
    expect(says('2027-02-01')).not.toContain('2026')
  })
})
