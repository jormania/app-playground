import { describe, expect, it } from 'vitest'
import { EMPTY, type Book, type Library, type News, type PastReading } from '../domain'
import { heldNow, lastCopies, latest, newsBetween, recapOf, sinceOf, spanWords } from './recap'

const at = (day: number, hour = 12, month = 12) => new Date(2026, month - 1, day, hour).toISOString()
const n = (what: News['what'], book: string, more: Partial<News> = {}): News => ({ what, book, title: book.toUpperCase(), author: 'A. Writer', said: '', ...more })
const past = (when: string, news: News[], more: Partial<PastReading> = {}): PastReading => ({ at: when, books: 3, notes: 0, news, ...more })
const lib = (...of: PastReading[]): Library => ({ ...EMPTY, past: of, reading: of[0] && { at: of[0].at, device: 'Kobo' } })

describe('what is new since last time', () => {
  it('has each book once, from where it was at first to where it is now', () => {
    const r = recapOf([
      past(at(28, 18), [n('finished', 'a', { from: 40, to: 100, secs: 600 }), n('noted', 'a', { n: 2 })]),
      past(at(28, 9), [n('moved', 'a', { from: 20, to: 40, secs: 1200, in: 'Two' }), n('noted', 'b', { n: 1 })], { since: at(24) }),
    ])
    expect(r.read).toMatchObject([{ book: 'a', what: 'finished', from: 20, to: 100, secs: 1800, marks: 2 }, { book: 'b', what: 'noted', marks: 1 }])
    expect(r).toMatchObject({ finished: 1, secs: 1800, marks: 3, since: at(24) })
  })
  it('counts a book that came and was begun as new, and shows it once', () => {
    const r = recapOf([past(at(28), [n('added', 'a'), n('started', 'a', { from: 0, to: 12 }), n('added', 'b')])])
    expect([r.came, r.added.map((x) => x.book), r.read.map((x) => [x.book, x.added])]).toEqual([2, ['b'], [['a', true]]])
  })
  it('tells a second copy that was taken off from a book that is gone', () => {
    const b = (id: string, title: string, gone: string | null = null) => ({ id, title, author: 'A. Writer', gone }) as Book
    const books = [b('a', 'Twice', '2026-12-28'), b('a2', 'Twice'), b('c', 'Once', '2026-12-28')]
    const { left, extra } = lastCopies(books, [n('removed', 'a', { title: 'Twice' }), n('removed', 'c', { title: 'Once' })])
    expect([left.map((x) => x.book), extra.map((x) => x.book)]).toEqual([['c'], ['a2']])
  })
  it('says nothing of a book that went and came back in between', () => {
    expect(recapOf([past(at(28, 18), [n('back', 'a')]), past(at(28, 9), [n('removed', 'a')])])).toMatchObject({ back: [], removed: [] })
  })
  it('reads how far you were out of the words of older readings', () => {
    const r = recapOf([past(at(2), [n('moved', 'a', { said: 'From One, 20%, to Two, 35%' }), n('moved', 'b', { said: 'Now at 12%' }), n('noted', 'b', { said: '3 new notes' })])])
    expect(r.read).toMatchObject([{ from: 20, to: 35 }, { from: 12, to: 12, marks: 3 }])
  })
  it('takes all readings of a day as one, and leaves the first ever out', () => {
    const l = lib(past(at(28, 18), [n('noted', 'a', { n: 1 })]), past(at(28, 9), [n('moved', 'a', { from: 1, to: 2 })]), past(at(20), [], { first: true }))
    expect(latest(l)).toMatchObject({ recap: { since: at(20), read: [{ from: 1, to: 2, marks: 1 }] }, quiet: undefined })
    expect(latest(lib(past(at(20), [], { first: true })))).toBeNull()
  })
  it('knows when a later reading found nothing', () => {
    expect(latest({ ...lib(past(at(20), [n('added', 'a')])), reading: { at: at(28), device: 'Kobo' } })?.quiet).toBe(at(28))
  })
  it('counts from another day, however often it was read today', () => {
    expect(sinceOf({ at: at(20) }, at(28))).toBe(at(20))
    expect(sinceOf({ at: at(28, 9), since: at(20) }, at(28))).toBe(at(20))
    expect(sinceOf(null, at(28))).toBeUndefined()
  })
  it('says how long it was', () => {
    const today = '2026-12-28'
    const now = (since: string) => spanWords({ at: at(28), since }, today)
    expect(now(at(27))).toBe('In the day since you last connected the Kobo.')
    expect(now(at(24))).toBe('In the 4 days since you last connected the Kobo.')
    expect(now(at(7))).toBe('In the 3 weeks since you last connected the Kobo.')
    expect(now(at(28, 12, 9))).toBe('In the 3 months since you last connected the Kobo.')
    expect(spanWords({ at: at(26), since: at(18) }, today)).toBe('From 18 to 26 December, when the Kobo was last read.')
    expect(spanWords({ at: at(26), since: at(18) }, '2027-01-02')).toBe('From 18 to 26 December 2026, when the Kobo was last read.')
    expect(spanWords({ at: at(26), since: at(18) }, today, true)).toBe('From 18 to 26 December.')
    expect(spanWords({ at: at(5), since: at(28, 12, 11) }, today, true)).toBe('From 28 November to 5 December.')
    expect(spanWords({ at: at(26) }, today)).toBe('When the Kobo was read on 26 December.')
  })
})

describe('on a phone, out of what changed in Notion', () => {
  const b = (id: string, p: Partial<Book> = {}): Book => ({ id, title: id, author: 'A', tags: [], format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', shelves: [], mine: {}, ...p }) as Book
  const was = { ...EMPTY, books: [b('on', { status: 'reading', percent: 20, secsRead: 100 }), b('new to it'), b('end', { status: 'reading', percent: 90 }), b('gone'), b('same', { status: 'reading', percent: 5 }), b('home', { gone: '2026-01-02' })] }
  it('says what each book did', () => {
    const now = { ...EMPTY, books: [b('on', { status: 'reading', percent: 40, secsRead: 700, chapter: 'Two' }), b('new to it', { status: 'reading', percent: 3 }), b('end', { status: 'finished', percent: 100 }), b('gone', { gone: '2026-01-03' }), b('same', { status: 'reading', percent: 5 }), b('home'), b('came')] }
    expect(newsBetween(heldNow(was), now).map((x) => [x.what, x.book, x.from, x.to, x.secs])).toEqual([
      ['moved', 'on', 20, 40, 600], ['started', 'new to it', 0, 3, undefined], ['finished', 'end', 90, 100, undefined], ['removed', 'gone', undefined, undefined, undefined], ['back', 'home', undefined, undefined, undefined], ['added', 'came', undefined, undefined, undefined],
    ])
    expect(newsBetween(heldNow(now), now)).toEqual([])
  })
})
