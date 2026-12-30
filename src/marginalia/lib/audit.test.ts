// @vitest-environment happy-dom
/** What the audit of 2026-12-30 found (MARGINALIA_AUDIT.md), each as it failed then. */
import { describe, expect, it } from 'vitest'
import { fakeTables } from '../../shared/fakeNotionTables'
import { EMPTY, type Book, type Library } from '../domain'
import { koboDb, SIDE, TABLES, type Row } from './fixtures/koboDb'
import { readKobo, type FromCalibre } from './kobo'
import { looksWrong, mergeReading, type Found } from './merge'
import { absorb, behind, markBook, markNote, markWant, pull, push, sayRead, setUp, tell } from '../store/notion'
import { restored } from '../store/backup'
import { settle, newWant } from './wants'
import { yearSoFar, finishedOf } from './insights'
import { weighAll, NO_WISH } from './next'
import { sameWork } from './openLibrary'
import { readFile } from './epub'
import { zip } from './fixtures/epub'

const DAY = (n: number) => new Date(2026, 11, n, 12)
type T = Record<string, Row[]>
const found = async (change: (t: T) => void = () => {}, more: Partial<Found> = {}): Promise<Found> => { const t = TABLES(); change(t); return { device: 'Kobo Libra 2', kobo: await readKobo(await koboDb(t)), calibre: [], starts: {}, ...more } }
const row = (t: T, title: string) => t.content.find((r) => r.Title === title)!
const rename = (t: T, from: string, to: string, title?: string, author?: string) => { for (const k of ['content', 'Bookmark', 'ShelfContent']) for (const r of t[k]) for (const c of Object.keys(r)) if (typeof r[c] === 'string') r[c] = (r[c] as string).split(from).join(to); const b = t.content.find((r) => r.ContentID === to)!; if (title) b.Title = title; if (author) b.Attribution = author }
const WAL = `${SIDE}Thoreau, Henry David/Walden - Henry David Thoreau.kepub.epub`
const cal = (path: string, title: string, author: string, uuid: string): FromCalibre => ({ path, title, author, uuid, tags: [] })
type Tables_ = Awaited<ReturnType<typeof setUp>>['ids']
interface Dev { lib: Library; read: (f: Found, n: number) => void; pull: () => Promise<Tables_>; push: (ids: Tables_) => Promise<void>; sync: () => Promise<void>; book: (t: string) => Book }
/** One of your devices: its own copy, and a sync as the app does it. */
function dev(lib: Library, fake: ReturnType<typeof fakeTables>): Dev {
  const d: Dev = { lib,
    read: (f: Found, n: number) => { d.lib = mergeReading(d.lib, f, DAY(n)).library },
    async pull() { const { ids, said } = await setUp(fake.link); d.lib = behind(absorb(d.lib, await pull(fake.link, ids, d.lib, said))); return ids },
    async push(ids) { await push(fake.link, ids, { library: () => d.lib, cover: async () => null,
      bookSent: (id, nid, s) => { d.lib = { ...d.lib, books: nid ? d.lib.books.map((b) => b.id === id ? markBook(b, nid, s) : b) : d.lib.books.filter((b) => b.id !== id) } },
      noteSent: (id, nid, s) => { d.lib = { ...d.lib, notes: nid ? d.lib.notes.map((b) => b.id === id ? markNote(b, nid, s) : b) : d.lib.notes.filter((b) => b.id !== id) } },
      wantSent: (id, nid, s) => { d.lib = { ...d.lib, wants: nid ? d.lib.wants.map((b) => b.id === id ? markWant(b, nid, s) : b) : d.lib.wants.filter((b) => b.id !== id) } } })
      if (d.lib.reading) await tell(fake.link, ids, sayRead(d.lib.reading.at, 3)) },
    async sync() { await d.push(await d.pull()) },
    book: (t: string) => d.lib.books.find((b) => b.title === t)! }
  return d
}

describe('time read', () => {
  it('a second computer that starts from Notion doesn’t count it twice', async () => {
    const f = await found((t) => { row(t, 'Walden').TimeSpentReading = 7235 })
    const fake = fakeTables(); const a = dev(EMPTY, fake); a.read(f, 20); await a.sync()
    const b = dev(EMPTY, fake); await b.sync(); b.read(f, 21)
    expect(b.book('Walden').secsRead).toBeLessThan(7300)
  })
  it('nor after a book was sent again', async () => {
    const fake = fakeTables(); const a = dev(EMPTY, fake)
    a.read(await found((t) => { row(t, 'Walden').TimeSpentReading = 28800 }), 20)
    const f = await found((t) => { row(t, 'Walden').TimeSpentReading = 7200 })
    a.read(f, 21); await a.sync(); expect(a.book('Walden').secsRead).toBe(36000)
    const b = dev(EMPTY, fake); await b.sync(); b.read(f, 22)
    expect(b.book('Walden').secsRead).toBe(36000)
  })
})
describe('identity', () => {
  it('a title put right in Calibre is the same book', async () => {
    const f = await found(() => {}, { calibre: [cal('Thoreau, Henry David/Walden - Henry David Thoreau.kepub.epub', 'Walden', 'Henry David Thoreau', 'U1')] })
    let l = mergeReading(EMPTY, f, DAY(20)).library
    l = { ...l, books: l.books.map((b) => b.title === 'Walden' ? { ...b, mine: { verdict: 'loved', note: 'mine' } } : b) }
    const to = 'Thoreau, Henry David/Walden, or Life in the Woods - Henry David Thoreau.kepub.epub'
    const g = await found((t) => rename(t, WAL, SIDE + to, 'Walden, or Life in the Woods'), { calibre: [cal(to, 'Walden, or Life in the Woods', 'Henry David Thoreau', 'U1')] })
    const r = mergeReading(l, g, DAY(21))
    expect(r.library.books).toHaveLength(3)
    expect(r.library.books.find((b) => b.title.startsWith('Walden,'))!.mine.verdict).toBe('loved')
  })
  it('a computer that read first and then met Notion has the book once', async () => {
    const fake = fakeTables(); const a = dev(EMPTY, fake); a.read(await found(), 20)
    const f = await found((t) => rename(t, WAL, `${SIDE}x/Walden.epub`)); a.read(f, 21)
    a.lib = { ...a.lib, books: a.lib.books.map((b) => b.title === 'Walden' ? { ...b, mine: { verdict: 'loved' }, unsent: { facts: true, mine: true } } : b) }; await a.sync()
    const b = dev(EMPTY, fake); b.read(f, 22); await b.sync()
    expect(b.lib.books.filter((x) => x.title === 'Walden')).toHaveLength(1)
    expect(b.book('Walden').mine.verdict).toBe('loved')
    expect(b.lib.notes.every((n) => b.lib.books.some((x) => x.id === n.book))).toBe(true)
  })
  it('two that were there and have gone: the one just gone is meant', async () => {
    const f = await found((t) => { t.content.push({ ContentID: `${SIDE}a.epub`, ContentType: '6', Title: 'Emma', Attribution: 'Jane Austen', ReadStatus: 0, IsDownloaded: 'true' }) })
    const l = mergeReading(EMPTY, f, DAY(1)).library
    const emma = l.books.find((b) => b.title === 'Emma')!
    const two: Library = { ...l, books: [{ ...emma, id: 'now', mine: { verdict: 'loved' } }, ...l.books.filter((b) => b !== emma), { ...emma, id: 'old', kobo: `${SIDE}old.epub`, gone: '2020-01-01' }] }
    const g = await found((t) => { t.content.push({ ContentID: `${SIDE}b.epub`, ContentType: '6', Title: 'Emma', Attribution: 'Jane Austen', ReadStatus: 0, IsDownloaded: 'true' }) })
    expect(mergeReading(two, g, DAY(2)).library.books.find((b) => !b.gone && b.title === 'Emma')!.id).toBe('now')
  })
})
describe('a reading that is not whole', () => {
  it('an empty Kobo is asked about, however few there were', () => { expect(looksWrong(3, 3)).toBe(true) })
  it('marks that can’t be read aren’t gone', async () => {
    const l = mergeReading(EMPTY, await found(), DAY(20)).library
    const r = mergeReading(l, await found((t) => { delete t.Bookmark }), DAY(21)).library
    expect(r.notes.filter((n) => n.gone)).toEqual([])
    // None at all is another thing.
    expect(mergeReading(l, await found((t) => { t.Bookmark = [] }), DAY(21)).library.notes.filter((n) => n.gone)).toHaveLength(2)
  })
  it('half a database is refused', async () => {
    const t = TABLES(); for (let i = 0; i < 400; i++) t.content.push({ ContentID: `${SIDE}${i}.epub`, ContentType: '6', Title: `Book ${i}`, Description: 'x'.repeat(300), IsDownloaded: 'true' })
    const db = await koboDb(t)
    for (const part of [0.3, 0.6, 0.95]) await expect(readKobo(db.slice(0, Math.floor(db.length * part)))).rejects.toThrow()
  })
  it('damage in the middle is refused', async () => {
    const t = TABLES(); for (let i = 0; i < 400; i++) t.content.push({ ContentID: `${SIDE}${i}.epub`, ContentType: '6', Title: `Book ${i}`, Description: 'x'.repeat(300), IsDownloaded: 'true' })
    const db = await koboDb(t); const out: string[] = []
    for (let p = 1; p < db.length / 4096; p++) { const c = db.slice(); c.fill(0, p * 4096, (p + 1) * 4096); try { const r = await readKobo(c); if (r.books.length !== 403 || r.notes.length !== 2) out.push(`page ${p}: ${r.books.length}/${r.notes.length}`) } catch { /* said */ } }
    expect(out).toEqual([])
  })
})
describe('finished', () => {
  it('a book you were reading again, and sent again, is still finished', async () => {
    let l = mergeReading(EMPTY, await found(), DAY(20)).library
    l = mergeReading(l, await found((t) => { Object.assign(row(t, 'The Odyssey'), { ReadStatus: 1, ___PercentRead: 5 }) }), DAY(21)).library
    l = mergeReading(l, await found((t) => { Object.assign(row(t, 'The Odyssey'), { ReadStatus: 0, ___PercentRead: 0, LastTimeFinishedReading: null }) }), DAY(22)).library
    expect(l.books.find((b) => b.title === 'The Odyssey')!.status).toBe('finished')
  })
  it('and counts in the year it was finished while you read it again', async () => {
    let l = mergeReading(EMPTY, await found(), DAY(20)).library
    const n = yearSoFar(l, '2026-12-22').n
    l = mergeReading(l, await found((t) => { Object.assign(row(t, 'The Odyssey'), { ReadStatus: 1, ___PercentRead: 5 }) }), DAY(21)).library
    expect([yearSoFar(l, '2026-12-22').n, finishedOf(l).length]).toEqual([n, 1])
  })
  it('a book finished after midnight on New Year’s Day belongs to the new year', async () => {
    const f = await found((t) => { row(t, 'The Odyssey').LastTimeFinishedReading = '2025-12-31T22:30:00Z' })
    expect(f.kobo.books.find((b) => b.title === 'The Odyssey')!.finished).toBe('2026-01-01')
  })
  it('another copy of a book you finished isn’t suggested', async () => {
    const l = mergeReading(EMPTY, await found((t) => { t.content.push({ ContentID: `${SIDE}two.epub`, ContentType: '6', Title: 'The Odyssey', Attribution: 'Homer', ReadStatus: 0, IsDownloaded: 'true' }) }), DAY(20)).library
    expect(weighAll(l, NO_WISH, '2026-12-20').map((p) => p.book.title)).not.toContain('The Odyssey')
  })
})
describe('two devices', () => {
  it('a star and a thought from the phone outlive a reading on the computer', async () => {
    const fake = fakeTables(); const a = dev(EMPTY, fake); a.read(await found(), 20); await a.sync()
    const ph = dev(EMPTY, fake); await ph.sync()
    ph.lib = { ...ph.lib, notes: ph.lib.notes.map((n) => n.id === 'n1' ? { ...n, star: true, later: 'My own thought', unsent: true, edited: true } : n) }; await ph.sync()
    a.read(await found((t) => { t.Bookmark = t.Bookmark.filter((r) => r.BookmarkID !== 'n1') }), 21); await a.sync(); await ph.sync()
    expect(a.lib.notes.find((n) => n.id === 'n1')).toMatchObject({ later: 'My own thought', star: true })
    expect(ph.lib.notes.find((n) => n.id === 'n1')).toMatchObject({ later: 'My own thought', star: true })
  })
  it('a phone that was behind doesn’t put old progress over new', async () => {
    const fake = fakeTables(); const a = dev(EMPTY, fake); a.read(await found(), 20); await a.sync()
    const ph = dev(EMPTY, fake); await ph.sync()
    a.read(await found((t) => { Object.assign(row(t, 'Walden'), { ReadStatus: 2, ___PercentRead: 100, LastTimeFinishedReading: '2026-12-21T10:00:00Z' }) }), 21); await a.sync()
    ph.lib = { ...ph.lib, books: ph.lib.books.map((b) => b.title === 'Walden' ? { ...b, asked: { on: '2026-12-21', key: '/works/1' }, unsent: { facts: true } } : b) }
    await ph.sync()
    expect(ph.book('Walden')).toMatchObject({ status: 'finished', asked: { key: '/works/1' } })
    expect(fake.rows(/Books/).find((r) => r.properties.Name.title[0].text.content === 'Walden').properties['Read %'].number).toBe(100)
  })
  it('one at 100% that isn’t finished is still being read, on the phone as well', async () => {
    const fake = fakeTables(); const a = dev(EMPTY, fake); a.read(await found((t) => { row(t, 'Walden').___PercentRead = 100 }), 20); await a.sync()
    const ph = dev(EMPTY, fake); await ph.sync()
    expect([a.book('Walden').status, ph.book('Walden').status]).toEqual(['reading', 'reading'])
  })
  it('what one device asked Open Library again reaches the other, over its old "not found"', async () => {
    const fake = fakeTables(); const a = dev(EMPTY, fake); a.read(await found(), 20)
    const say = (d: Dev, asked: (t: string) => Book['asked']) => { d.lib = { ...d.lib, books: d.lib.books.map((b) => ({ ...b, asked: asked(b.title), unsent: { ...b.unsent, facts: true as const } })) } }
    say(a, () => ({ on: '2026-12-20' })); await a.sync()
    const ph = dev(EMPTY, fake); await ph.sync()
    expect(ph.book('Walden').asked).toEqual({ on: '2026-12-20' })
    say(a, (t) => (t === 'Walden' ? { on: '2026-12-31', key: '/works/1' } : { on: '2026-12-31', unknown: true })); await a.sync(); await ph.sync()
    expect(ph.book('Walden').asked).toMatchObject({ on: '2026-12-31', key: '/works/1' })
    expect(ph.book('The Odyssey').asked).toEqual({ on: '2026-12-31', unknown: true })
    // And an old one still on its way from the phone doesn't undo it.
    say(ph, () => ({ on: '2026-12-20' })); await ph.sync(); await a.sync()
    expect(a.book('Walden').asked!.key).toBe('/works/1')
  })
  it('many rows Notion’s index is behind on aren’t made twice', async () => {
    const fake = fakeTables(); const a = dev(EMPTY, fake)
    a.read(await found((t) => { for (let i = 0; i < 30; i++) t.content.push({ ContentID: `${SIDE}${i}.epub`, ContentType: '6', Title: `Book ${i}`, IsDownloaded: 'true' }) }), 20); await a.sync()
    const n = fake.rows(/Books/).length
    fake.rows(/Books/).slice(-25).forEach((r) => fake.behind.add(r.id)); await a.sync()
    expect(fake.rows(/Books/)).toHaveLength(n)
  })
})
describe('history', () => {
  it('a computer that reads a book sent again before it met Notion doesn’t wipe its past', async () => {
    const fake = fakeTables(); const a = dev(EMPTY, fake); a.read(await found(), 20); await a.sync()
    const f = await found((t) => { Object.assign(row(t, 'The Odyssey'), { ReadStatus: 0, ___PercentRead: 0, TimeSpentReading: 0, LastTimeFinishedReading: null, DateLastRead: null }) })
    const b = dev(EMPTY, fake); b.read(f, 25); await b.sync(); await a.sync()
    for (const d of [a, b]) expect(d.book('The Odyssey')).toMatchObject({ status: 'finished', percent: 100, finished: '2026-10-02', secsRead: 30000 })
  })
  it('two books without an author that share a title stay two', async () => {
    const vol = (dir: string) => (t: T) => { const v = t.content.find((r) => r.Title === 'Vol 01')!; Object.assign(v, { ContentID: `${SIDE}${dir}/Vol 01.cbz`, Series: null, SeriesNumber: null }) }
    let l = mergeReading(EMPTY, await found(vol('one')), DAY(20)).library
    l = { ...l, books: l.books.map((b) => (b.title === 'Vol 01' ? { ...b, mine: { verdict: 'loved' as const } } : b)) }
    expect(mergeReading(l, await found(vol('two')), DAY(21)).library.books.find((b) => b.title === 'Vol 01' && !b.gone)!.mine).toEqual({})
  })
})
describe('one thing in two rows', () => {
  it('becomes one, with what was said in both; where they disagree both stay', async () => {
    const fake = fakeTables(); const a = dev(EMPTY, fake); a.read(await found(), 20); await a.sync()
    const twin = (title: string, more: object) => { const r = structuredClone(fake.rows(/Books/).find((x) => x.properties.Name.title[0].text.content === title)); r.id = `z-${title}`; Object.assign(r.properties, more); fake.rows(/Books/).push(r) }
    const says = (t: string) => ({ rich_text: [{ type: 'text', plain_text: t, text: { content: t } }] })
    twin('Walden', { 'My note': says('from the other') }); twin('The Odyssey', { Verdict: { select: { name: 'Loved it' } } }); fake.rows(/Books/).find((x) => x.properties.Name.title[0].text.content === 'The Odyssey').properties.Verdict = { select: { name: 'So-so' } }
    const { ids } = await setUp(fake.link); const got = await pull(fake.link, ids, a.lib)
    expect(got.twins).toEqual(['z-Walden'])
    const l = absorb(a.lib, got)
    expect(l.books).toHaveLength(3)
    expect(l.books.find((b) => b.title === 'Walden')).toMatchObject({ mine: { note: 'from the other' }, unsent: { mine: true } })
  })
  it('a note that points at a row that was thrown away is sent again', async () => {
    const fake = fakeTables(); const a = dev(EMPTY, fake); a.read(await found(), 20); await a.sync()
    fake.rows(/Notes/)[0].properties.Book = { relation: [{ id: 'old' }] }
    await a.sync()
    expect(fake.rows(/Notes/)[0].properties.Book.relation[0].id).toBe(a.book('Walden').notionId)
  })
})
describe('what has left the Kobo', () => {
  const setup = async () => { const fake = fakeTables(); const a = dev(EMPTY, fake); a.read(await found(), 20); a.read(await found((t) => { t.content = t.content.filter((r) => !String(r.ContentID).includes('Walden') && !String(r.BookID).includes('Walden')); t.Bookmark = t.Bookmark.slice(0, 1).map((r) => ({ ...r, VolumeID: 'other' })) }), 21); await a.sync(); expect(a.book('Walden').gone).toBeTruthy(); return { fake, a } }
  it('stays here when the databases were emptied, and goes back to Notion', async () => {
    const { fake, a } = await setup()
    a.lib = { ...a.lib, wants: [{ id: 'w1', title: 'Piranesi', author: 'Susanna Clarke', on: '2026-12-01', unsent: true }] }; await a.sync()
    const had = [a.lib.books.length, a.lib.notes.length, a.lib.wants.length]
    for (const d of fake.dbs.values()) d.rows.length = 0
    await a.sync(); await a.sync()
    expect([a.lib.books.length, a.lib.notes.length, a.lib.wants.length]).toEqual(had)
    expect([fake.rows(/Books/).length, fake.rows(/Notes/).length]).toEqual(had.slice(0, 2))
    expect(a.book('Walden').gone).toBeTruthy()
  })
  it('comes back with a backup when Notion was emptied', async () => {
    const { fake, a } = await setup(); const file = JSON.parse(JSON.stringify({ app: 'marginalia', version: 1, exportedAt: '2026-12-21', library: a.lib }))
    for (const d of fake.dbs.values()) d.rows.length = 0
    a.lib = restored(file); await a.sync()
    expect([!!a.book('Walden'), a.lib.notes.length]).toEqual([true, 2])
  })
})
describe('the same work', () => {
  const same = (a: string, b: string, w = 'Isaac Asimov') => sameWork({ title: a, author: w }, { title: b, author: w })
  it('a sequel isn’t the book before it', () => {
    expect([same('Foundation', 'Foundation and Empire'), same('One Piece, Vol. 1', 'One Piece, Vol. 12', 'Eiichiro Oda'), same('Berserk: Volume 3', 'Berserk: Volume 5', 'Kentaro Miura'), same('The Lord of the Rings: The Two Towers', 'The Lord of the Rings: The Return of the King', 'J.R.R. Tolkien')]).toEqual([false, false, false, false])
    expect([same('Frankenstein', 'Frankenstein or the Modern Prometheus'), same('Sapiens', 'Sapiens: A Brief History'), same('Emma', 'Emma (Penguin Classics)')]).toEqual([true, true, true])
    expect([same('The Two Towers (The Lord of the Rings, Part 2)', 'The Two Towers'), same('Walden, or Life in the Woods', 'Walden'), same('Trick or Treat', 'Trick or Vote'), same('The Roman Empire', 'The'), same('The Jungle Book', 'The Jungle Book 2')]).toEqual([true, true, false, false, false])
    expect(settle([newWant({ title: 'Foundation and Empire', author: 'Isaac Asimov' }, '2026-12-01', 's')], [{ title: 'Foundation', author: 'Isaac Asimov' } as Book], '2026-12-20')[0].found).toBeUndefined()
  })
})
describe('odd files', () => {
  it('are survived', async () => {
    const opf = (x: string) => `<package xmlns="http://www.idpf.org/2007/opf"><metadata/><manifest><item id="a" href="${x}" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>`
    const c = '<container><rootfiles><rootfile full-path="content.opf"/></rootfiles></container>'
    const a = await readFile(zip({ 'META-INF/container.xml': c, 'content.opf': opf('Capitolul%20%C3%AEnt%C3%A2i.xhtml'), 'Capitolul întâi.xhtml': '<p>unu doi trei</p>' }), 'EPUB')
    const amp = await readFile(zip({ 'META-INF/container.xml': c, 'content.opf': opf('Q&amp;A.xhtml'), 'Q&A.xhtml': '<p>one two</p>' }), 'EPUB')
    const caseless = await readFile(zip({ 'META-INF/container.xml': c, 'content.opf': opf('Text/One.xhtml'), 'text/one.xhtml': '<p>one two</p>' }), 'EPUB')
    const bad = await readFile(zip({ 'META-INF/container.xml': c, 'content.opf': '<package><oops' }), 'EPUB')
    const nfd = await readFile(zip({ 'META-INF/container.xml': c, 'content.opf': opf('caf%C3%A9.xhtml'), ['café.xhtml'.normalize('NFD')]: '<p>one two</p>' }), 'EPUB')
    expect([a?.words, amp?.words, caseless?.words, nfd?.words]).toEqual([3, 2, 2, 2])
    expect(bad).not.toBe(undefined)
    const t = Date.now(); await readFile(zip({ 'META-INF/container.xml': c, 'content.opf': opf('b.xhtml'), 'b.xhtml': `<div>${'<div>a <span>b '.repeat(60000)}` }), 'EPUB'); expect(Date.now() - t).toBeLessThan(3000)
  })
})
