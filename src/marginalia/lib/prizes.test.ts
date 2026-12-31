import { describe, expect, it } from 'vitest'
import { PRIZES } from '../data/prizes'
import type { Book } from '../domain'
import { awards, entriesOf, knownBy, NO_PRIZE_LOOK, sift, standings, tally, winsLine, wonBy, wonWords, type PrizeLook } from './prizes'

const b = (x: Partial<Book>): Book => ({ id: x.title, tags: [], shelves: [], format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', mine: {}, ...x }) as unknown as Book
const booker = (...books: Book[]) => standings({ books })[0]

describe('prizes', () => {
  it('has every winner with a name, a hand and a year, and none twice', () => {
    for (const p of PRIZES) {
      expect(p.of.length).toBeGreaterThan(5)
      expect(p.of.filter((w) => !w.title.trim() || !w.author.trim() || w.year < 1900 || w.year > new Date().getFullYear())).toEqual([])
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
    expect(wonBy(standings({ books }), 'Amsterdam')).toEqual([{ prize: 'booker', says: 'Booker Prize, 1998' }])
  })
  it('knows one under a longer name, inside a volume, or translated', () => {
    const have = (of: Book[]) => entriesOf(standings({ books: of })).filter((e) => e.book).map((e) => `${e.won.title} < ${e.book!.title}`).sort()
    expect(have([b({ title: 'Wolf Hall', author: 'Hilary Mantel' }), b({ title: 'Wolf Hall: Bring Up the Bodies', author: 'Hilary Mantel' })])).toEqual(['Bring Up the Bodies < Wolf Hall: Bring Up the Bodies', 'Wolf Hall < Wolf Hall'])
    expect(have([b({ title: 'Wolf Hall: Bring Up the Bodies', author: 'Hilary Mantel' })])).toEqual(['Bring Up the Bodies < Wolf Hall: Bring Up the Bodies'])
    expect(have([b({ title: 'The Bascombe Novels', author: 'Richard Ford' })])).toEqual(['Independence Day < The Bascombe Novels'])
    expect(have([b({ title: 'Rămășițele zilei', author: 'Kazuo Ishiguro', asked: { on: '2026-12-31', key: '/works/1', title: 'The Remains of the Day' } })])).toEqual(['The Remains of the Day < Rămășițele zilei'])
    // By somebody else, or only half of it, it is another book.
    expect(have([b({ title: 'My Life: Trust', author: 'Some One' }), b({ title: 'Trust Exercise', author: 'Hernan Diaz' })])).toEqual([])
  })
  it('says what a book has won, and which other book of theirs you know', () => {
    const lib = { books: [b({ title: 'Cloud Atlas', author: 'David Mitchell' }), b({ title: 'The Secret History', author: 'Donna Tartt', status: 'finished', percent: 100, finished: '2026-01-01', mine: { verdict: 'loved' } }), b({ title: 'The Sea', author: 'John Banville' })] }
    expect([...awards(lib).values()]).toEqual([{ ids: ['booker'], says: 'Won the Booker Prize, 2005' }])
    const known = knownBy(lib)
    const all = entriesOf(standings(lib))
    expect(known(all.find((e) => e.won.title === 'The Goldfinch')!)?.says).toBe('You loved The Secret History')
    expect(known(all.find((e) => e.won.title === 'The Sea')!)).toBeUndefined()
    expect(sift(all, { ...NO_PRIZE_LOOK, order: 'known' }, known)[0].won.title).toBe('The Goldfinch')
  })
  it('has a book once, with every prize it won', () => {
    const lib = { books: [b({ title: 'Dune', author: 'Frank Herbert' })] }
    const all = entriesOf(standings(lib))
    const dune = all.filter((e) => e.won.title === 'Dune')
    expect(dune).toHaveLength(1)
    expect([winsLine(dune[0].wins), wonWords(dune[0].wins), awards(lib).get('Dune')!.ids]).toEqual(['Hugo, 1966 · Nebula, 1965', 'Won the Hugo (1966) and the Nebula (1965)', ['hugo', 'nebula']])
    expect(tally(all).here).toBe(1)
    // Among one prize's books it stands at the year it won that one.
    expect(sift(all, { ...NO_PRIZE_LOOK, prize: 'nebula', order: 'old' })[0].won.title).toBe('Dune')
    expect(sift(all, { ...NO_PRIZE_LOOK, prize: 'womens' })).toHaveLength(PRIZES.find((p) => p.id === 'womens')!.of.length)
    // A prize and a decade have to be of one and the same win.
    const both = sift(all, { ...NO_PRIZE_LOOK, prize: 'hugo', decade: '2010' })
    expect(both.every((e) => e.wins.some((w) => w.prize.id === 'hugo' && w.year >= 2010 && w.year < 2020))).toBe(true)
  })
  it('sifts them by whether you have them, by prize, by decade and by words', () => {
    const all = entriesOf(standings({ books: [b({ title: 'Amsterdam', author: 'Ian McEwan', status: 'finished', percent: 100, finished: '2026-01-01' }), b({ title: 'The Sea', author: 'John Banville' })] }))
    const titles = (f: Partial<PrizeLook>) => sift(all, { ...NO_PRIZE_LOOK, ...f }).map((e) => e.won.title)
    expect(all.reduce((n, e) => n + e.wins.length, 0)).toBe(PRIZES.reduce((n, p) => n + p.of.length, 0))
    expect(new Set(all.map((e) => e.key)).size).toBe(all.length)
    expect(tally(all)).toEqual({ read: 1, here: 1, lacking: all.length - 2 })
    expect(titles({ have: 'read' })).toEqual(['Amsterdam'])
    expect(titles({ have: 'here' })).toEqual(['The Sea'])
    expect(titles({ prize: 'international', decade: '2010', order: 'old' })).toEqual(['The Vegetarian', 'A Horse Walks into a Bar', 'Flights', 'Celestial Bodies'])
    expect(titles({ query: 'schindler list' })).toEqual(['Schindler’s Ark'])
  })
})
