// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { fakeTables } from '../../shared/fakeNotionTables'
import { buildDemo, demoFound } from '../data/demo'
import { EMPTY, type Book, type Library, type Note } from '../domain'
import { kindOf } from '../lib/kinds'
import { mergeReading } from '../lib/merge'
import { latest } from '../lib/recap'
import { statusOf } from '../lib/shelf'
import { absorb, behind, countUnsent, elsewhere, markBook, markNote, markWant, pull, push, readSaid, sayRead, setUp, tell, type Pushing } from './notion'

const NOW = new Date(2026, 11, 29, 12)
/** One of your devices: its own copy, and a sync as the app does it. */
function device(lib: Library, fake: ReturnType<typeof fakeTables>) {
  const d = {
    lib,
    async sync(meanwhile = () => {}) {
      const { ids, said } = await setUp(fake.link)
      d.lib = behind(absorb(d.lib, await pull(fake.link, ids, d.lib, said)))
      meanwhile()
      const p: Pushing = {
        library: () => d.lib,
        bookSent: (id, nid, sent) => { d.lib = { ...d.lib, books: nid ? d.lib.books.map((b) => (b.id === id ? markBook(b, nid, sent) : b)) : d.lib.books.filter((b) => b.id !== id) } },
        noteSent: (id, nid, sent) => { d.lib = { ...d.lib, notes: nid ? d.lib.notes.map((n) => (n.id === id ? markNote(n, nid, sent) : n)) : d.lib.notes.filter((n) => n.id !== id) } },
        wantSent: (id, nid, sent) => { d.lib = { ...d.lib, wants: nid ? d.lib.wants.map((w) => (w.id === id ? markWant(w, nid, sent) : w)) : d.lib.wants.filter((w) => w.id !== id) } },
        cover: async () => new Blob(['x']),
      }
      const refused = await push(fake.link, ids, p)
      if (d.lib.reading) await tell(fake.link, ids, sayRead(d.lib.reading.at, d.lib.books.filter((b) => !b.gone).length))
      return refused
    },
    book: (t: string) => d.lib.books.find((b) => b.title === t)!,
    say: (t: string, mine: Partial<Book['mine']>) => { d.lib = { ...d.lib, books: d.lib.books.map((b) => (b.title === t ? { ...b, mine: { ...b.mine, ...mine }, unsent: { ...b.unsent, mine: true } } : b)) } },
  }
  return d
}
const KEEP = ['Walden', 'Moby-Dick', 'Solaris', 'The Odyssey', 'Why We Sleep', 'A Room of One’s Own', 'Heart of Darkness']
const small = (): Library => {
  const l = buildDemo(NOW)
  const books = l.books.filter((b) => KEEP.includes(b.title)).map((b): Book => ({ ...b, unsent: { facts: true, mine: true } }))
  const ids = new Set(books.map((b) => b.id))
  return { ...l, books, notes: l.notes.filter((n) => ids.has(n.book)).map((n): Note => ({ ...n, unsent: true })) }
}
const set = (fake: ReturnType<typeof fakeTables>, title: string, props: object) => { Object.assign(fake.rows(/Books/).find((r) => r.properties.Name.title[0].text.content === title).properties, props) }

describe('Notion', () => {
  it('gets everything, and nothing twice', async () => {
    const fake = fakeTables()
    const d = device(small(), fake)
    expect(await d.sync()).toEqual([])
    expect(countUnsent(d.lib)).toBe(0)
    expect(fake.rows(/Books/)).toHaveLength(7)
    expect(fake.rows(/Notes/)).toHaveLength(d.lib.notes.length)
    // Each note points at its book.
    const n = fake.rows(/Notes/)[0].properties
    expect(n.Book.relation).toHaveLength(1)
    const before = fake.calls.length
    await d.sync()
    expect(fake.calls.slice(before).filter((c) => /^(POST pages|PATCH pages)/.test(c))).toEqual([])
  })
  it('makes the same library on a phone that never saw the Kobo', async () => {
    const fake = fakeTables()
    const [desk, phone] = [device(small(), fake), device(EMPTY, fake)]
    await desk.sync(); await phone.sync()
    expect(phone.lib.books).toHaveLength(7)
    for (const b of desk.lib.books) {
      const p = phone.book(b.title)
      expect({ s: statusOf(p), k: kindOf(p).type, g: kindOf(p).genres, v: p.mine.verdict, n: p.mine.note, pc: p.percent, c: p.chapter }).toEqual({ s: statusOf(b), k: kindOf(b).type, g: kindOf(b).genres, v: b.mine.verdict, n: b.mine.note, pc: b.percent, c: b.chapter })
    }
    expect(phone.lib.notes.map((n) => n.text).sort()).toEqual(desk.lib.notes.map((n) => n.text).sort())
    expect(countUnsent(phone.lib)).toBe(0)
    expect(phone.lib.elsewhere?.at).toBe(`${desk.lib.reading!.at.slice(0, 16)}:00.000Z`)
  })
  it('carries what you say on the phone to the computer, and the reading back', async () => {
    const fake = fakeTables()
    const [desk, phone] = [device(small(), fake), device(EMPTY, fake)]
    await desk.sync(); await phone.sync()
    phone.say('Solaris', { verdict: 'so-so', note: 'On second thought', type: 'Essays' })
    await phone.sync()
    const found = demoFound(3, NOW)
    found.kobo.books = found.kobo.books.filter((b) => KEEP.includes(b.title))
    desk.lib = mergeReading(desk.lib, found, NOW).library
    await desk.sync()
    expect(desk.book('Solaris').mine).toMatchObject({ verdict: 'so-so', note: 'On second thought', type: 'Essays' })
    await phone.sync()
    expect(phone.book('Moby-Dick').percent).toBe(58)
    expect(phone.book('Solaris').mine.note).toBe('On second thought')
    expect(phone.lib.notes.some((n) => /I try all things/.test(n.text))).toBe(true)
    expect(countUnsent(phone.lib) + countUnsent(desk.lib)).toBe(0)
  })
  it('tells a phone what is new, once, however the rows got there', async () => {
    const fake = fakeTables()
    const [desk, phone] = [device(small(), fake), device(EMPTY, fake)]
    await desk.sync(); await phone.sync()
    // All of it is new to a phone that has just been connected, so none of it is news.
    expect(latest(phone.lib)).toBeNull()
    const [before, gone] = [desk.book('Moby-Dick'), desk.book('Why We Sleep')]
    const at = new Date(Date.parse(desk.lib.reading!.at) + 3 * 86_400_000).toISOString()
    const on = (b: Book): Book => (b.id === before.id ? { ...b, percent: 80, secsRead: b.secsRead + 3600, unsent: { facts: true } } : b.id === gone.id ? { ...b, gone: at.slice(0, 10), unsent: { facts: true } } : b)
    // Half way through the computer's sending: the rows have changed, but it hasn't said that it is done.
    set(fake, 'Moby-Dick', { 'Read %': { type: 'number', number: 80 } })
    await phone.sync()
    expect(latest(phone.lib)).toBeNull()
    desk.lib = { ...desk.lib, reading: { ...desk.lib.reading!, at }, books: desk.lib.books.map(on) }
    await desk.sync(); await phone.sync()
    const { recap } = latest(phone.lib)!
    expect(recap.read).toMatchObject([{ title: 'Moby-Dick', from: before.percent, to: 80 }])
    expect(recap.removed.map((n) => n.title)).toEqual(['Why We Sleep'])
    expect([recap.since?.slice(0, 10), recap.at.slice(0, 10)]).toEqual([phone.lib.past[0].since?.slice(0, 10), at.slice(0, 10)])
    expect(recap.since).toBeTruthy()
    await phone.sync(); await phone.sync()
    expect(phone.lib.past).toHaveLength(2)
  })
  it('takes a description in English from the row, over its own in another language and never the other way round', async () => {
    const [FR, EN] = ['Un homme quitte la ville et construit une maison dans la forêt, où il vit seul et écrit ce qu’il voit sur les saisons.', 'A man leaves the town, builds a house in the woods and writes down what he sees of the seasons.']
    const N = fakeTables()
    const d = device({ ...small(), books: small().books.map((b) => ({ ...b, about: FR })) }, N)
    await d.sync()
    const rows = N.rows(/Books/)
    for (const r of rows) r.properties.About = { rich_text: [{ plain_text: EN }] }
    await d.sync()
    expect(d.lib.books.map((b) => b.about)).toEqual(d.lib.books.map(() => EN))
    for (const r of rows) r.properties.About = { rich_text: [{ plain_text: FR }] }
    await d.sync()
    expect(d.lib.books.map((b) => b.about)).toEqual(d.lib.books.map(() => EN))
  })
  it('takes what you type in Notion itself', async () => {
    const fake = fakeTables()
    const d = device(small(), fake)
    await d.sync()
    set(fake, 'Solaris', { Verdict: { select: { name: 'Liked it' } }, Type: { select: { name: 'Essays' } }, Year: { number: 1960 }, 'My note': { rich_text: [{ plain_text: 'typed there' }] } })
    await d.sync()
    expect(d.book('Solaris').mine).toMatchObject({ verdict: 'liked', type: 'Essays', year: 1960, note: 'typed there' })
    // And says there that it is yours.
    expect(fake.rows(/Books/).find((r) => r.properties.Name.title[0].text.content === 'Solaris').properties['Set by me'].multi_select.map((x: any) => x.name)).toEqual(['Type', 'Year'])
    expect(countUnsent(d.lib)).toBe(0)
  })
  it('doesn’t write over what you type there while it is still sending', async () => {
    const fake = fakeTables()
    const d = device(small(), fake)
    await d.sync()
    // Read on the Kobo again, so there is something to send; and you type in the row after the app has looked at it.
    d.lib = { ...d.lib, books: d.lib.books.map((b) => (b.title === 'Solaris' ? { ...b, secsRead: b.secsRead + 6000, unsent: { facts: true as const } } : b)) }
    const type = () => set(fake, 'Solaris', { Type: { select: { name: 'Essays' } }, Genres: { multi_select: [{ name: 'Philosophy' }] }, Year: { number: 1960 }, 'Set by me': { multi_select: [{ name: 'Type' }, { name: 'Genres' }, { name: 'Year' }] } })
    await d.sync(type)
    const row = () => fake.rows(/Books/).find((r) => r.properties.Name.title[0].text.content === 'Solaris').properties
    expect([row().Type.select.name, row().Year.number]).toEqual(['Essays', 1960])
    await d.sync()
    expect(d.book('Solaris').mine).toMatchObject({ type: 'Essays', genres: ['Philosophy'], year: 1960 })
    expect([row().Type.select.name, row().Year.number, countUnsent(d.lib)]).toEqual(['Essays', 1960, 0])
  })
  it('keeps the list of books to find on every device, one typed in Notion too', async () => {
    const fake = fakeTables()
    const want = (id: string, title: string) => ({ id, title, author: 'A. Writer', why: 'a friend', year: 1970, link: 'https://x.org/1', on: '2026-12-01', unsent: true as const })
    const [desk, phone] = [device({ ...EMPTY, wants: [want('w1', 'One'), want('w2', 'Two')] }, fake), device(EMPTY, fake)]
    await desk.sync(); await phone.sync()
    const bare = (l: Library) => l.wants.map(({ notionId: _, ...w }) => w).sort((a, b) => a.id.localeCompare(b.id))
    expect(bare(phone.lib)).toEqual([want('w1', 'One'), want('w2', 'Two')].map(({ unsent: _, ...w }) => w))
    // Found on the phone, taken off on the desk: each goes to the other.
    phone.lib = { ...phone.lib, wants: phone.lib.wants.map((w) => (w.id === 'w1' ? { ...w, found: '2026-12-20', unsent: true as const } : w)) }
    desk.lib = { ...desk.lib, wants: desk.lib.wants.map((w) => (w.id === 'w2' ? { ...w, dropped: true as const } : w)) }
    await phone.sync(); await desk.sync(); await phone.sync()
    for (const d of [desk, phone]) expect(d.lib.wants.map((w) => [w.id, w.found])).toEqual([['w1', '2026-12-20']])
    // A row with only a name gets its id and its day, once.
    const row = fake.rows(/To find/).find((r) => r.properties.Name.title[0].text.content === 'One')
    Object.assign(row.properties, { 'App ID': { rich_text: [] }, Name: { title: [{ plain_text: 'Typed there', text: { content: 'Typed there' } }] } })
    const third = device(EMPTY, fake)
    await third.sync()
    expect(third.lib.wants[0]).toMatchObject({ title: 'Typed there', id: expect.stringMatching(/^w/) })
    const n = fake.calls.length
    await third.sync()
    expect(fake.calls.slice(n).filter((c) => /^(POST pages|PATCH pages)/.test(c))).toEqual([])
    expect(countUnsent(desk.lib) + countUnsent(phone.lib) + countUnsent(third.lib)).toBe(0)
  })
  it('gives up and finishes by hand, both ways', async () => {
    const fake = fakeTables()
    const [desk, phone] = [device(small(), fake), device(EMPTY, fake)]
    await desk.sync()
    expect(fake.rows(/Books/).find((r) => /Sleep/.test(r.properties.Name.title[0].text.content)).properties.Status.select.name).toBe('Gave up')
    desk.say('Moby-Dick', { status: 'finished' })
    await desk.sync(); await phone.sync()
    expect(statusOf(phone.book('Moby-Dick'))).toBe('finished')
    phone.say('Moby-Dick', { status: undefined })
    await phone.sync(); await desk.sync()
    expect(statusOf(desk.book('Moby-Dick'))).toBe('reading')
  })
  it('makes a row again that was deleted there, unless the book has left the Kobo', async () => {
    const fake = fakeTables()
    const d = device(small(), fake)
    await d.sync()
    d.lib = { ...d.lib, books: d.lib.books.map((b) => (b.title === 'Solaris' ? { ...b, gone: '2026-12-01' } : b)) }
    for (const t of ['Solaris', 'Walden']) { const rows = fake.rows(/Books/); rows.splice(rows.findIndex((r) => r.properties.Name.title[0].text.content === t), 1) }
    await d.sync()
    expect(d.book('Solaris')).toBeUndefined()
    expect(fake.rows(/Books/).filter((r) => r.properties.Name.title[0].text.content === 'Walden')).toHaveLength(1)
  })
  it('goes on past a row Notion refuses', async () => {
    const fake = fakeTables()
    const d = device(small(), fake)
    fake.refuseWhen((path, body) => (path === 'pages' && body.properties.Name.title[0].text.content === 'Walden' ? 400 : null))
    expect((await d.sync()).map((r) => r.name)).toContain('Walden')
    expect(fake.rows(/Books/)).toHaveLength(6)
  })
  it('sends everything again to another page', () => {
    const l = elsewhere(small())
    expect(countUnsent(l)).toBe(l.books.length + l.notes.length + l.wants.length)
    expect(readSaid(sayRead('2026-12-29T10:11:12.000Z', 3))).toEqual({ at: '2026-12-29T10:11:00.000Z' })
    expect(readSaid('anything')).toBeNull()
  })
})
