import { describe, expect, it } from 'vitest'
import { EMPTY, type Book, type Library, type PastReading } from '../domain'
import { goalOf, goalWords, isGoal, later, progress, readGoal, sayGoal, weekly, withGoal } from './goal'
import { readSaid, sayRead } from '../store/notion'

const past = (at: string, since: string | undefined, hours: number, first?: true): PastReading => ({ at: `${at}T10:00:00.000Z`, ...(since ? { since: `${since}T10:00:00.000Z` } : {}), books: 3, notes: 0, news: hours ? [{ what: 'moved', title: 'A', author: '', book: 'a', said: '', secs: hours * 3600 }] : [], ...(first ? { first } : {}) }) as PastReading
const read = (at: string, ...p: PastReading[]): Library => ({ ...EMPTY, reading: { at: `${at}T10:00:00.000Z`, device: 'Kobo' }, past: p })
const finished = (...days: string[]): Library => ({ ...EMPTY, books: days.map((d, i) => ({ id: `b${i}`, title: `B${i}`, author: 'A', tags: [], status: 'finished', percent: 100, finished: d, lastRead: d, started: d, secsRead: 9000, added: '2024-01-01', shelves: [], mine: {} }) as unknown as Book) })

describe('hours a week', () => {
  it('is an average over the last readings, up to when the Kobo was last read', () => {
    expect(weekly(read('2026-12-29', past('2026-12-29', '2026-12-22', 3), past('2026-12-22', '2026-12-15', 5)))).toEqual({ secs: 4 * 3600, days: 14 })
  })
  it('counts the days in which nothing was read, before and after', () => {
    // Read again on the 29th with nothing new: 14 days for the same three hours.
    expect(weekly(read('2026-12-29', past('2026-12-22', '2026-12-15', 3)))).toEqual({ secs: 1.5 * 3600, days: 14 })
    // Nothing for longer than it looks back.
    expect(weekly(read('2026-12-29', past('2026-10-01', '2026-09-20', 30)))).toEqual({ secs: 0, days: 28 })
  })
  it('says nothing before there is a week to go by, and never takes the first reading for a week’s', () => {
    expect(weekly(read('2026-12-29', past('2026-12-29', undefined, 0, true)))).toBeNull()
    expect(weekly(read('2026-12-29', past('2026-12-29', '2026-12-27', 3), past('2026-12-27', undefined, 0, true)))).toBeNull()
    expect(weekly(read('2026-12-29', past('2026-12-29', '2026-12-22', 3), past('2026-12-22', undefined, 0, true)))).toEqual({ secs: 3 * 3600, days: 7 })
    expect(weekly(EMPTY)).toBeNull()
  })
})
describe('books a year', () => {
  const say = (n: number, today: string, ...days: string[]) => { const g = { of: 'books' as const, n, on: '2026-01-01T00:00:00.000Z' }; return goalWords(g, progress(finished(...days), g, today), today) }
  it('says how many, and where an even pace would be', () => {
    expect(say(12, '2026-07-02', '2026-02-01', '2026-03-01', '2025-12-31')).toEqual({ lead: '2 of 12 books in 2026.', more: '10 books to go, and 4 books behind an even pace.' })
    expect(say(12, '2026-02-01', '2026-01-05')).toEqual({ lead: '1 of 12 books in 2026.', more: '11 books to go, right on pace.' })
    expect(say(12, '2026-01-02', '2026-01-01').more).toBe('11 books to go, and 1 book ahead of an even pace.')
  })
  it('starts over with the year, owing nothing, and says when it is done', () => {
    expect(say(12, '2027-01-01', '2026-12-31')).toEqual({ lead: '0 of 12 books in 2027.', more: '12 books to go, right on pace. You finished 1 in 2026.' })
    expect(say(1, '2026-12-31', '2026-05-05').more).toBe('You’ve reached your goal.')
    expect(say(1, '2026-12-31', '2026-05-05', '2026-06-05').more).toBe('That’s 1 book more than you aimed for.')
    expect(progress(finished(), { of: 'books', n: 12, on: '' }, '2026-12-31').even).toBe(12)
  })
})
describe('on every device', () => {
  const [a, b] = [{ of: 'hours' as const, n: 4, on: '2026-12-30T08:00:00.000Z' }, { of: 'books' as const, n: 0, on: '2026-12-31T08:00:00.000Z' }]
  it('stands in Notion beside when the Kobo was read, and leaves that readable', () => {
    const said = withGoal(sayRead('2026-12-29T10:00:00.000Z', 252), a)
    expect(readSaid(said)).toEqual(readSaid(sayRead('2026-12-29T10:00:00.000Z', 252)))
    expect(readGoal(said)).toEqual(a)
    expect(withGoal(said, a)).toBe(said)
    expect(withGoal(said)).toBe(sayRead('2026-12-29T10:00:00.000Z', 252))
    expect(readGoal(withGoal('', a))).toEqual(a)
    expect(readGoal('Kobo last read')).toBeUndefined()
  })
  it('goes by the last word, and taking it back is one', () => {
    expect([later(a, b), later(b, a), later(undefined, a), later(a, undefined)]).toEqual([b, b, a, a])
    expect(readGoal(sayGoal(b))).toEqual(b)
    expect(goalOf({ goal: b })).toBeUndefined()
    expect([isGoal(a), isGoal({ ...a, n: 1e9 }), isGoal({ ...a, n: 1.5 }), isGoal(null)]).toEqual([true, false, false, false])
  })
})
