// @vitest-environment node
/**
 * Years of use, played at random: a Kobo whose books are read, sent again under other names, taken off and put back; two
 * computers that read it, a phone that only says things, and a Notion that breaks off in the middle. Whatever the order,
 * nothing you did may be lost, doubled or counted twice.
 */
import { describe, expect, it } from 'vitest'
import { fakeTables } from '../../shared/fakeNotionTables'
import { EMPTY, type Book, type Library, type Note } from '../domain'
import type { KoboBook, KoboNote } from '../lib/kobo'
import { mergeReading, type Found } from '../lib/merge'
import { absorb, behind, countUnsent, discard, markBook, markNote, pull, push, sayRead, setUp, tell } from './notion'

interface Real { title: string; name: number; on: boolean; percent: number; status: KoboBook['status']; secs: number; total: number; finished: boolean; notes: string[]; ever: Set<string>; seen: boolean; /** What of `total` any computer could have seen. */ known: number }
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

async function play(seed: number, steps: number) {
  const r = rng(seed)
  const one = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]
  const fake = fakeTables()
  let clock = Date.parse('2026-01-01T08:00:00Z')
  let n = 0
  const kobo: Real[] = Array.from({ length: 8 }, (_, i) => ({ title: `Book ${'ABCDEFGH'[i]}`, name: 0, on: true, percent: 0, status: 'unread', secs: 0, total: 0, finished: false, notes: [], ever: new Set(), seen: false, known: 0 }))
  const idOf = (b: Real) => `file:///mnt/onboard/${b.title} ${b.name}.epub`
  const found = (): Found => ({
    device: 'Kobo', calibre: [], starts: {}, kobo: {
      books: kobo.filter((b) => b.on).map((b): KoboBook => ({ id: idOf(b), title: b.title, author: 'Ann Author', format: 'EPUB', status: b.status, percent: b.percent, secsRead: b.secs, shelves: [], chapters: [], ...(b.status === 'unread' ? {} : { lastRead: new Date(clock).toISOString().slice(0, 10) }), ...(b.status === 'finished' ? { finished: new Date(clock).toISOString().slice(0, 10) } : {}) })),
      notes: kobo.filter((b) => b.on).flatMap((b) => b.notes.map((id): KoboNote => ({ id, book: idOf(b), chapterId: '', text: `text of ${id}`, said: '' }))),
    },
  })
  const device = (reads: boolean) => ({ lib: EMPTY as Library, reads })
  const all = [device(true), device(true), device(false)]
  const said = new Map<string, string>()
  const starred = new Set<string>()
  const read = (d: (typeof all)[number]) => {
    d.lib = mergeReading(d.lib, found(), new Date(clock)).library
    // What a computer has seen is what has to be kept from then on.
    for (const b of kobo) if (b.on) { b.seen = true; b.known = b.total; b.notes.forEach((x) => b.ever.add(x)); if (b.status === 'finished') b.finished = true }
  }
  const sync = async (d: (typeof all)[number], breaks = false) => {
    let left = breaks ? 3 + Math.floor(r() * 12) : Infinity
    fake.refuseWhen(() => (--left < 0 ? 502 : null))
    try {
      const { ids, said: words } = await setUp(fake.link)
      const got = await pull(fake.link, ids, d.lib, words)
      d.lib = behind(absorb(d.lib, got))
      if (got.twins?.length) await discard(fake.link, got.twins)
      await push(fake.link, ids, {
        library: () => d.lib, cover: async () => null, wantSent: () => {},
        bookSent: (id, nid, s) => { d.lib = { ...d.lib, books: nid ? d.lib.books.map((b) => (b.id === id ? markBook(b, nid, s) : b)) : d.lib.books.filter((b) => b.id !== id) } },
        noteSent: (id, nid, s) => { d.lib = { ...d.lib, notes: nid ? d.lib.notes.map((x) => (x.id === id ? markNote(x, nid, s) : x)) : d.lib.notes.filter((x) => x.id !== id) } },
      })
      if (d.lib.reading) { const at = /last read (\S+)Z/.exec(words)?.[1] ?? ''; if (at <= d.lib.reading.at.slice(0, 16)) await tell(fake.link, ids, sayRead(d.lib.reading.at, 1)) }
    } catch (e) { if (!breaks) throw e } finally { fake.refuseWhen(null) }
  }
  for (let i = 0; i < steps; i++) {
    clock += 3_600_000 * (1 + Math.floor(r() * 40))
    // Once in a while the databases are emptied by hand.
    if (r() < 0.012) for (const t of fake.dbs.values()) t.rows.length = 0
    const x = r()
    const b = one(kobo)
    if (x < 0.3 && b.on) { const s = 600 + Math.floor(r() * 4000); b.secs += s; b.total += s; b.percent = Math.min(100, b.percent + 10 + Math.floor(r() * 40)); if (b.percent === 100) b.status = 'finished'; else b.status = 'reading'; if (r() < 0.5) b.notes.push(`n${++n}`) }
    // Finished, and begun again.
    else if (x < 0.34 && b.on && b.status === 'finished') { b.status = 'reading'; b.percent = 3 }
    // Sent again: a clean slate, often under another name. A computer had read the Kobo before, or nobody could know.
    else if (x < 0.42 && b.on) { read(one(all.slice(0, 2))); Object.assign(b, { status: 'unread', percent: 0, secs: 0, notes: [], name: r() < 0.6 ? b.name + 1 : b.name }) }
    else if (x < 0.46) b.on = !b.on || kobo.filter((k) => k.on).length < 4
    else if (x < 0.62) read(one(all.slice(0, 2)))
    else if (x < 0.72) { const d = one(all); const have = d.lib.books.filter((k) => !k.gone); if (have.length) { const k = one(have); const v = `said ${i}`; d.lib = { ...d.lib, books: d.lib.books.map((q) => (q.id === k.id ? { ...q, mine: { ...q.mine, note: v }, unsent: { ...q.unsent, mine: true } } : q)) }; said.set(k.title, v); await sync(d); for (const o of all) if (o !== d) await sync(o) } }
    else if (x < 0.78) { const d = one(all); if (d.lib.notes.length) { const k = one(d.lib.notes); starred.add(k.id); d.lib = { ...d.lib, notes: d.lib.notes.map((q): Note => (q.id === k.id ? { ...q, star: true, unsent: true, edited: true } : q)) } } }
    else await sync(one(all), r() < 0.35)
  }
  clock += 3_600_000; read(all[0]); for (let k = 0; k < 3; k++) for (const d of all) await sync(d)
  return { all, kobo, fake, said, starred }
}

describe('years of use', () => {
  it.each(Array.from({ length: 40 }, (_, i) => i + 1))('loses and doubles nothing (%i)', async (seed) => {
    const { all, kobo, fake, said, starred } = await play(seed, 90)
    const rows = fake.rows(/Books/).map((x) => x.properties['App ID'].rich_text[0].text.content)
    expect(new Set(rows).size, 'one row a book').toBe(rows.length)
    const marks = fake.rows(/Notes/).map((x) => x.properties['App ID'].rich_text[0].text.content)
    expect(new Set(marks).size, 'one row a note').toBe(marks.length)
    for (const [i, d] of all.entries()) {
      const who = `device ${i}`
      expect(countUnsent(d.lib), `${who} has nothing left to send`).toBe(0)
      for (const b of kobo.filter((k) => k.seen)) {
        const mine = d.lib.books.filter((x) => x.title === b.title)
        expect(mine.map((x: Book) => x.title), `${who} has ${b.title} once`).toEqual([b.title])
        if (b.finished) expect(!!mine[0].finished || mine[0].status === 'finished', `${who} knows ${b.title} was finished`).toBe(true)
        // Notion keeps whole minutes, so a book that goes through it can be off by a few.
        expect(mine[0].secsRead, `${who} counts ${b.title} once`).toBeLessThanOrEqual(b.total + 300)
        if (said.has(b.title)) expect(mine[0].mine.note, `${who} has what was said of ${b.title}`).toBe(said.get(b.title))
        for (const id of b.ever) expect(d.lib.notes.some((x) => x.id === id && x.book === mine[0].id), `${who} has note ${id}`).toBe(true)
      }
      for (const id of starred) expect(d.lib.notes.find((x) => x.id === id)?.star, `${who} has the star on ${id}`).toBe(true)
    }
  })
})
