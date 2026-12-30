import { describe, expect, it } from 'vitest'
import { PRIZES } from '../data/prizes'
import type { Book } from '../domain'
import { standings, wonBy } from './prizes'

const b = (x: Partial<Book>): Book => ({ id: x.title, tags: [], shelves: [], format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', mine: {}, ...x }) as unknown as Book
const booker = (...books: Book[]) => standings({ books })[0]

describe('prizes', () => {
  it('has every winner with a name, a hand and a year, and none twice', () => {
    for (const p of PRIZES) {
      expect(p.of.length).toBeGreaterThan(5)
      expect(p.of.filter((w) => !w.title.trim() || !w.author.trim() || w.year < 1900 || w.year > 2026)).toEqual([])
      expect(new Set(p.of.map((w) => `${w.year}${w.title}`)).size).toBe(p.of.length)
    }
  })
  it('sorts them into read, waiting and to look for', () => {
    const s = booker(b({ title: 'Amsterdam', author: 'Ian McEwan', status: 'finished', percent: 100, finished: '2026-01-01' }), b({ title: 'The Sea', author: 'John Banville' }), b({ title: 'The Luminaries', author: 'Eleanor Catton', status: 'reading', percent: 20 }))
    expect(s.read.map((h) => h.won.title)).toEqual(['Amsterdam'])
    expect(s.waiting.map((h) => h.won.title)).toEqual(['The Luminaries', 'The Sea'])
    expect(s.read.length + s.waiting.length + s.lacking.length).toBe(s.prize.of.length)
  })
  it('takes no other book for one of them because the title agrees', () => expect(booker(b({ title: 'The Sea', author: 'Ann Lee' })).waiting).toEqual([]))
  it('says on a book what it won', () => {
    const books = [b({ title: 'Amsterdam', author: 'Ian McEwan' })]
    expect(wonBy(standings({ books }), 'Amsterdam')).toEqual(['Booker Prize, 1998'])
  })
})
