import { describe, expect, it } from 'vitest'
import { EMPTY, type Library } from '../domain'
import { facing } from './names'
import { koboDb, SIDE, TABLES, type Row } from './fixtures/koboDb'
import { readKobo } from './kobo'
import { applyFile, looksWrong, mergeReading, placeIn, type Found } from './merge'

const DAY = (n: number) => new Date(2026, 11, n, 12)
type Change = (t: Record<string, Row[]>) => void
async function found(change: Change = () => {}, more: Partial<Found> = {}): Promise<Found> {
  const t = TABLES()
  change(t)
  return { device: 'Kobo Libra 2', kobo: await readKobo(await koboDb(t)), calibre: [], starts: {}, ...more }
}
const row = (t: Record<string, Row[]>, title: string) => t.content.find((r) => r.Title === title)!
const again = async (lib: Library, change?: Change, n = 22, more?: Partial<Found>) => mergeReading(lib, await found(change, more), DAY(n))
const first = async () => mergeReading(EMPTY, await found(), DAY(20)).library
const said = (r: { reading: { news: { what: string; title: string; said: string }[] } }) => r.reading.news.map((n) => `${n.what} ${n.title}${n.said && `: ${n.said}`}`)

describe('the first reading', () => {
  it('fills the library without calling everything news', async () => {
    const { library: l, reading } = mergeReading(EMPTY, await found(), DAY(20))
    expect(l.books).toHaveLength(3)
    expect(reading).toMatchObject({ first: true, books: 3, notes: 2, news: [] })
    expect(l.books[0]).toMatchObject({ title: 'Walden', chapter: 'Reading', percent: 40, unsent: { facts: true } })
    const n = l.notes.find((x) => x.id === 'n1')!
    expect(n.chapter).toBe('Reading')
    // Half of the way through a chapter that runs from 30% to 80%.
    expect(n.at).toBeCloseTo(0.55)
    expect(l.past).toHaveLength(1)
  })
  it('says nothing the second time, and has nothing new to send', async () => {
    let l = await first()
    l = { ...l, books: l.books.map((b) => ({ ...b, unsent: undefined })), notes: l.notes.map((n) => ({ ...n, unsent: undefined })) }
    const r = await again(l)
    expect(r.reading.news).toEqual([])
    expect(r.library.books.filter((b) => b.unsent)).toEqual([])
    expect(r.library.notes.filter((n) => n.unsent)).toEqual([])
    expect(r.library.past).toHaveLength(1)
  })
})
describe('what a book is about', () => {
  const FR = 'Un homme quitte la ville et construit une maison dans la forêt, où il vit seul et écrit ce qu’il voit sur les saisons et les animaux.'
  const EN = 'A man leaves the town, builds a house in the woods and writes down what he sees of the seasons.'
  const about = (l: Library) => l.books.find((b) => b.title === 'Walden')!.about
  const says = (text: string): Change => (t) => { row(t, 'Walden').Description = text }
  it('stays in English once it is, however often the Kobo says it in French', async () => {
    let l = mergeReading(EMPTY, await found(says(FR)), DAY(20)).library
    expect(about(l)).toBe(FR)
    l = { ...l, books: l.books.map((b) => (b.title === 'Walden' ? { ...b, about: EN } : b)) }
    l = (await again(l, says(FR))).library
    expect(about(l)).toBe(EN)
    // What the Kobo says in English is newer than what was kept.
    expect(about((await again(l, says(`${EN} And of the pond.`), 23)).library)).toBe(`${EN} And of the pond.`)
  })
})
describe('what happened since', () => {
  it('tells how far you got, from chapter to chapter, and how long it took', async () => {
    const r = await again(await first(), (t) => { const w = row(t, 'Walden'); Object.assign(w, { ___PercentRead: 83, TimeSpentReading: 9000, ChapterIDBookmarked: `${w.ContentID}!!OEBPS/c3.xhtml#kobo.1.1` }) })
    expect(said(r)).toEqual(['moved Walden: From Reading, 40%, to Spring, 83%'])
    expect(r.reading.news[0].secs).toBe(1800)
  })
  it('counts the hours in a book that came and was begun since', async () => {
    const r = await again(await first(), (t) => { t.content.push({ ContentID: `${SIDE}Lem/Solaris.epub`, ContentType: '6', Title: 'Solaris', Attribution: 'Stanisław Lem', ReadStatus: 1, ___PercentRead: 30, TimeSpentReading: 5400, IsDownloaded: 'true' }) })
    expect(r.reading.news.find((n) => n.what === 'started')).toMatchObject({ title: 'Solaris', secs: 5400, to: 30 })
  })
  it('tells what was finished, started, added, taken off and marked', async () => {
    const r = await again(await first(), (t) => {
      Object.assign(row(t, 'Walden'), { ReadStatus: 2, ___PercentRead: 100 })
      Object.assign(row(t, 'Vol 01'), { ReadStatus: 1, ___PercentRead: 12 })
      t.content = t.content.filter((x) => x.Title !== 'The Odyssey')
      t.content.push({ ContentID: `${SIDE}Lem/Solaris.epub`, ContentType: '6', Title: 'Solaris', Attribution: 'Stanisław Lem', ReadStatus: 0, IsDownloaded: 'true' })
      t.Bookmark.push({ ...t.Bookmark[0], BookmarkID: 'n9', Text: 'Another' })
    })
    expect(said(r)).toEqual(['finished Walden', 'started Vol 01: Now at 12%', 'noted Walden: 1 new note', 'added Solaris', 'removed The Odyssey'])
    expect(r.library.books.find((b) => b.title === 'The Odyssey')).toMatchObject({ gone: '2026-12-22', status: 'finished' })
    expect(r.missing).toHaveLength(1)
  })
})
describe('an author', () => {
  it('is one person whichever way round the name is, and two people stay two', () => {
    const f = (a: string) => facing(a)
    expect(['Ito, Junji', 'Guin, Ursula K. le', 'Feynman, Richard Phillips', 'Nagoski, Emily,', 'Woolf, Virginia'].map(f)).toEqual(['Junji Ito', 'Ursula K. le Guin', 'Richard Phillips Feynman', 'Emily Nagoski', 'Virginia Woolf'])
    for (const a of ['Homer, Emily Wilson', 'Plato, Aristotle', 'David Graeber, David Wengrow', 'Voltaire, John Butt', 'Junji Ito', '']) expect(f(a)).toBe(a)
  })
  it('keeps the book’s row, its notes and your words when the name is turned round', async () => {
    const l = await first()
    const old = { ...l, books: l.books.map((b) => (b.title === 'Walden' ? { ...b, author: 'Thoreau, Henry David', mine: { verdict: 'loved' as const } } : b)) }
    const r = (await again(old, (t) => { row(t, 'Walden').Attribution = 'Thoreau, Henry David' })).library.books.filter((b) => b.title === 'Walden')
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ author: 'Henry David Thoreau', mine: { verdict: 'loved' }, unsent: { facts: true } })
  })
})
describe('your pile', () => {
  const piled = async (title: string) => { const l = await first(); return { ...l, books: l.books.map((b) => (b.title === title ? { ...b, mine: { next: true as const } } : b)) } }
  const isOn = (l: Library, title: string) => l.books.find((b) => b.title === title)!.mine.next
  it('holds a book until you read it, and Notion hears of it', async () => {
    const l = await piled('Vol 01')
    expect(isOn((await again(l)).library, 'Vol 01')).toBe(true)
    const r = (await again(l, (t) => Object.assign(row(t, 'Vol 01'), { ReadStatus: 1, ___PercentRead: 12, DateLastRead: '2026-12-21T20:00:00Z' }))).library
    expect(isOn(r, 'Vol 01')).toBeUndefined()
    expect(r.books.find((b) => b.title === 'Vol 01')!.unsent).toMatchObject({ mine: true })
  })
  it('keeps one you had left half read, until you open it again', async () => {
    const [l, long] = [await piled('Walden'), (t: Record<string, Row[]>) => { row(t, 'Walden').DateLastRead = '2026-06-01T20:00:00Z' }]
    const left = { ...l, books: l.books.map((b) => (b.title === 'Walden' ? { ...b, lastRead: '2026-06-01', lastAt: undefined } : b)) }
    expect(isOn((await again(left, long)).library, 'Walden')).toBe(true)
    expect(isOn((await again(left, (t) => { Object.assign(row(t, 'Walden'), { ___PercentRead: 60, DateLastRead: '2026-12-21T20:00:00Z' }) })).library, 'Walden')).toBeUndefined()
  })
})
describe('what a Kobo forgets', () => {
  it('keeps a finished book finished when it is sent again, with its time and its notes', async () => {
    const l = await first()
    const r = await again(l, (t) => { Object.assign(row(t, 'The Odyssey'), { ReadStatus: 0, ___PercentRead: 0, TimeSpentReading: 0, LastTimeFinishedReading: null, DateLastRead: null }); t.Bookmark = [] })
    const o = r.library.books.find((b) => b.title === 'The Odyssey')!
    expect(o).toMatchObject({ status: 'finished', percent: 100, secsRead: 30000, secsKobo: 0, finished: '2026-10-02' })
    expect(r.library.notes.map((n) => n.gone)).toEqual(['2026-12-22', '2026-12-22'])
    const r2 = await again(r.library, (t) => { Object.assign(row(t, 'The Odyssey'), { ReadStatus: 1, ___PercentRead: 10, TimeSpentReading: 600 }) }, 24)
    expect(said(r2)[0]).toBe('again The Odyssey: Now at 10%')
    expect(r2.library.books.find((b) => b.title === 'The Odyssey')!.secsRead).toBe(30600)
    // And marks that come back are no longer gone.
    expect(r2.library.notes.map((n) => n.gone)).toEqual([undefined, undefined])
  })
  it('knows a book whose file was renamed', async () => {
    const l = await first()
    const id = l.books[1].id
    const r = await again(l, (t) => { row(t, 'The Odyssey').ContentID = `${SIDE}Homer/Odyssey, The.kepub.epub` })
    expect(r.library.books).toHaveLength(3)
    expect(r.library.books.find((b) => b.title === 'The Odyssey')!.id).toBe(id)
    expect(r.reading.news).toEqual([])
  })
  it('never writes over what you said, but takes a book you go back to as not given up', async () => {
    let l = await first()
    l = { ...l, books: l.books.map((b) => ({ ...b, mine: { verdict: 'loved' as const, note: 'mine', status: 'dropped' as const } })) }
    const same = await again(l)
    expect(same.library.books[0].mine).toEqual({ verdict: 'loved', note: 'mine', status: 'dropped' })
    const on = await again(l, (t) => Object.assign(row(t, 'Walden'), { ___PercentRead: 50 }))
    expect(on.library.books[0].mine).toEqual({ verdict: 'loved', note: 'mine', status: undefined })
    expect(on.library.books[0].unsent).toMatchObject({ mine: true })
  })
  it('asks when much is missing at once', () => {
    expect(looksWrong(40, 60)).toBe(true)
    expect(looksWrong(4, 6)).toBe(false)
    expect(looksWrong(10, 100)).toBe(false)
  })
})
describe('Calibre’s list', () => {
  it('gives tags and series to the book at the same path, whatever its capitals', async () => {
    const l = mergeReading(EMPTY, await found(undefined, { calibre: [{ path: 'thoreau, henry david/walden - henry david thoreau.KEPUB.epub', title: 'x', author: 'y', tags: ['Essays', 'Nature'], year: 1854 }] }), DAY(20)).library
    expect(l.books[0]).toMatchObject({ tags: ['Essays', 'Nature'], editionYear: 1854 })
  })
})
describe('places', () => {
  const starts: [string, number][] = [['a.xhtml', 0], ['b.xhtml', 0.2], ['c.xhtml', 0.6]]
  const chapters = [{ title: 'One', at: 0, file: 'a.xhtml' }, { title: 'Two', at: 0.6, file: 'c.xhtml' }]
  it('finds a place in a file that begins no chapter in the chapter around it', () => {
    expect(placeIn('b.xhtml', 0.5, starts, chapters)).toEqual({ at: 0.4, chapter: 'One' })
    expect(placeIn('OEBPS/c.xhtml', undefined, starts, chapters)).toEqual({ at: 0.6, chapter: 'Two' })
    expect(placeIn('z.xhtml', 0.5, starts, chapters)).toEqual({})
  })
})
describe('the book’s own file', () => {
  it('adds length and subjects, once', async () => {
    const l = await first()
    const f = { subjects: ['Essays'], words: 1000, chapters: [{ title: 'Economy!', at: 0, file: 'OEBPS/c1.xhtml' }, { title: 'Reading!', at: 0.5, file: 'OEBPS/c2.xhtml' }] }
    const kobo = await readKobo(await koboDb(TABLES()))
    const out = applyFile(l, l.books[0].id, f, 123, [['OEBPS/c1.xhtml', 0], ['OEBPS/c2.xhtml', 0.5]], kobo.notes, kobo.books[0].bookmark)
    expect(out.books[0]).toMatchObject({ words: 1000, tags: ['Essays'], chapter: 'Reading!', bytes: 123 })
    expect(out.notes.find((n) => n.id === 'n1')).toMatchObject({ chapter: 'Reading!', at: 0.75 })
    // The next reading keeps the better chapters.
    const next = mergeReading(out, await found(undefined, { starts: { [l.books[0].kobo]: [['OEBPS/c1.xhtml', 0], ['OEBPS/c2.xhtml', 0.5]] } }), DAY(23))
    expect(next.library.books[0].chapters!.map((c) => c.title)).toEqual(['Economy!', 'Reading!'])
    expect(next.reading.news).toEqual([])
  })
})
