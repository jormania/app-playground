// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { EMPTY, type Library, type Todo } from '../domain'
import { album } from '../lib/audio/fixtures/make'
import { linesOf, tracksFrom } from '../lib/lines'
import { mergeReading } from '../lib/merge'
import { scanPlayer } from '../lib/scan'
import { notion } from './fixtures/fakeNotion'
import { absorb, countUnsent, discard, elsewhere, markAlbum, markTodo, pull, push, readSaid, sayRead, setUp, tell, type Ids, type Link } from './notion'

let N: ReturnType<typeof notion>
let ids: Ids
beforeEach(async () => { N = notion(); ids = (await setUp(N.link)).ids; N.calls.length = 0 })

/** One device: a library, and its sync. */
function device(lib: Library) {
  const d: { lib: Library; change: (fn: (l: Library) => Library) => void; sync: (reads?: boolean) => ReturnType<typeof push> } = {
    lib,
    change: (fn: (l: Library) => Library) => { d.lib = fn(d.lib) },
    sync: async (reads = !!d.lib.reading) => {
      const got = await pull(N.link, ids, '2026-12-28', d.lib)
      await discard(N.link, got.twins)
      d.change((l) => absorb(l, got, reads))
      return push(N.link, ids, {
        library: () => d.lib,
        albumSent: (id, nid, sent) => d.change((l) => ({ ...l, albums: nid ? l.albums.map((a) => (a.id === id ? markAlbum(a, nid, sent) : a)) : l.albums.filter((a) => a.id !== id) })),
        todoSent: (id, nid, sent) => d.change((l) => ({ ...l, todos: nid ? l.todos.map((t) => (t.id === id ? markTodo(t, nid, sent) : t)) : l.todos.filter((t) => t.id !== id) })),
        cover: async () => new Blob(['jpg']),
      })
    },
  }
  return d
}
const read = async (lib: Library, files: Parameters<typeof scanPlayer>[0], on: string) => mergeReading(lib, await scanPlayer(files, {}), new Date(`${on}T12:00:00`)).library
const HARBOUR = 'Album/Ann Lee/1999 - Harbour'
const files = (o = {}) => [...album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 3, o), ...album('OST/2004 - Night Train', 'Bo', 'Night Train', '2004', 2)]
const todo = (o: Partial<Todo> = {}): Todo => ({ id: 't1', kind: 'add', state: 'looking', artist: 'Cy', title: 'Fresh', year: '2020', category: 'Album', folder: '', source: '', detail: '', was: '', added: '2026-12-01', doneOn: null, result: '', unsent: true, ...o })

describe('the databases', () => {
  it('are made on the page, and only once', async () => {
    expect([...N.dbs.values()].map((d) => d.title)).toEqual(['Liner Notes — Albums', 'Liner Notes — To do'])
    expect((await setUp(N.link)).ids).toEqual(ids)
    expect(N.dbs.size).toBe(2)
  })
  it('get back a column that was deleted, and a changed one is explained', async () => {
    const d = N.dbs.get(ids.albums)!
    delete d.properties.Genre
    await setUp(N.link)
    expect(d.properties.Genre).toBeTruthy()
    d.properties.Year = { type: 'rich_text' }
    await expect(setUp(N.link)).rejects.toThrow('“Year” should be of type number')
  })
  it('carry when the player was last read', async () => {
    const said = sayRead({ at: '2026-12-28T15:04:05.000Z', bytes: 19.42e9 }, 117)
    await tell(N.link, ids, said)
    expect((await setUp(N.link)).said).toBe('Player last read 2026-12-28T15:04Z: 117 albums, 19.4 GB.')
    expect(readSaid(said)).toEqual({ at: '2026-12-28T15:04:00.000Z', bytes: 19.4e9 })
    expect(readSaid('My own words')).toBeNull()
  })
})

describe('the track list', () => {
  it('reads back as it was written', async () => {
    const lib = await read(EMPTY, [...album('Album/A/2001 - Discs/CD1', 'A', 'Discs', '2001', 2, { disc: '1', each: (i) => (i === 2 ? { part: 0.5, title: 'One · Two' } : {}) }), ...album('Album/A/2001 - Discs/CD2', 'A', 'Discs', '2001', 2, { disc: '2' })], '2026-12-28')
    const text = linesOf(lib.albums[0].tracks)
    expect(text.split('\n')[1]).toBe('1-02 · 0:31 · MP3 320 · 44.1 kHz · 1.2 MB · cut off, should be 1:02 · One · Two')
    expect(linesOf(tracksFrom(`typed by hand\n${text}`))).toBe(text)
    const flac = linesOf([{ file: 'x', disc: 1, no: null, title: 'Hi', secs: 3725, codec: 'flac', kbps: 2847, vbr: true, hz: 96000, bits: 24, bytes: 5e8 }])
    expect(flac).toBe('– · 1:02:05 · FLAC 24-bit 2847 · 96 kHz · 477 MB · Hi')
    expect(linesOf(tracksFrom(flac))).toBe(flac)
  })
})

describe('sync', () => {
  it('sends everything once, and then nothing', async () => {
    const d = device({ ...(await read(EMPTY, files(), '2026-12-28')), todos: [todo()] })
    expect(await d.sync()).toEqual([])
    expect(countUnsent(d.lib)).toBe(0)
    expect(N.rows(/Albums/)).toHaveLength(2)
    expect(N.covers.size).toBe(2)
    expect(N.rows(/Albums/)[0].properties).toMatchObject({ Quality: { select: { name: '320 and near it' } }, 'Lowest kbps': { number: 320 }, Tracks: { number: 3 }, 'On the player': { checkbox: true } })
    N.calls.length = 0
    await d.sync()
    expect(N.calls.filter((c) => !c.endsWith('/query'))).toEqual([])
  })
  it('gives a second device the same library, which a reading there finds unchanged', async () => {
    const one = device({ ...(await read(EMPTY, files(), '2026-12-28')), todos: [todo()] })
    await one.sync()
    const two = device(EMPTY)
    await two.sync()
    expect(two.lib.albums.map((a) => [a.id, a.folder, linesOf(a.tracks), a.hasCover])).toEqual(one.lib.albums.map((a) => [a.id, a.folder, linesOf(a.tracks), a.hasCover]))
    expect(two.lib.todos).toHaveLength(1)
    expect(countUnsent(two.lib)).toBe(0)
    const { reading } = mergeReading(two.lib, await scanPlayer(files(), {}), new Date('2026-12-29T12:00:00'))
    expect(reading).toMatchObject({ added: [], changed: [], gone: [] })
  })
  it('takes your note from Notion, unless you wrote one here since', async () => {
    const d = device(await read(EMPTY, files(), '2026-12-28'))
    await d.sync()
    const row = N.rows(/Albums/)[0]
    row.properties.Note = { rich_text: [{ plain_text: 'From Notion' }] }
    row.properties['Marked fine'] = { multi_select: [{ name: 'No cover' }] }
    await d.sync()
    expect(d.lib.albums[0]).toMatchObject({ note: 'From Notion', fine: ['cover'] })
    d.change((l) => ({ ...l, albums: l.albums.map((a, i) => (i ? a : { ...a, note: 'From here', unsent: { note: true } })) }))
    row.properties.Note = { rich_text: [{ plain_text: 'Later in Notion' }] }
    await d.sync()
    expect(d.lib.albums[0].note).toBe('From here')
    expect(row.properties.Note.rich_text[0].text.content).toBe('From here')
  })
  it('lets the later reading say what an album is', async () => {
    const one = device(await read(EMPTY, files({ kbps: 128 }), '2026-12-28'))
    await one.sync()
    const two = device(EMPTY)
    await two.sync()
    two.lib = await read(two.lib, files(), '2027-01-03')
    await two.sync()
    await one.sync()
    expect(one.lib.albums.find((a) => a.folder === HARBOUR)!.tracks[0].kbps).toBe(320)
    expect(countUnsent(one.lib)).toBe(0)
    expect(N.rows(/Albums/)).toHaveLength(2)
  })
  it('an album that left the player is not brought back by a phone that still had it', async () => {
    const laptop = device(await read(EMPTY, files(), '2026-12-28'))
    await laptop.sync()
    const phone = device(EMPTY)
    await phone.sync()
    laptop.lib = await read(laptop.lib, files().filter((f) => !f.path.startsWith(HARBOUR)), '2026-12-29')
    await laptop.sync()
    await phone.sync()
    await laptop.sync()
    expect([laptop, phone].map((d) => d.lib.albums.map((a) => a.title))).toEqual([['Night Train'], ['Night Train']])
    // Deleted by hand in Notion it is still on the player, and the device that reads it says so again.
    N.rows(/Albums/)[0].archived = true
    await phone.sync()
    await laptop.sync()
    await phone.sync()
    expect([laptop, phone].map((d) => d.lib.albums.length)).toEqual([1, 1])
  })
  it('a second reading on the same day reaches the phone, and a look at a track list there doesn’t undo it', async () => {
    const laptop = device(await read(EMPTY, files({ kbps: 128 }), '2026-12-28'))
    await laptop.sync()
    const phone = device(EMPTY)
    await phone.sync()
    laptop.lib = await read(laptop.lib, files(), '2026-12-28')
    await laptop.sync()
    const list = { on: '2026-12-28', id: '1', tracks: [1, 2, 3].map((no) => ({ disc: 1, no, title: `Song ${no}`, secs: 60 + no })) }
    phone.change((l) => ({ ...l, albums: l.albums.map((a) => ({ ...a, ...(a.folder === HARBOUR ? { published: list, unsent: { facts: true as const } } : {}) })) }))
    await phone.sync()
    await laptop.sync()
    expect([laptop, phone].map((d) => d.lib.albums.find((a) => a.folder === HARBOUR)!.tracks[0].kbps)).toEqual([320, 320])
    expect(N.rows(/Albums/).map((r) => r.properties['Lowest kbps'].number)).toEqual([320, 320])
    expect(laptop.lib.albums.find((a) => a.folder === HARBOUR)!.published).toEqual(list)
  })
  it('a track list doesn’t come back once other music has taken the album’s place', async () => {
    const list = { on: '2026-12-28', id: '1', tracks: [1, 2, 3].map((no) => ({ disc: 1, no, title: `Song ${no}`, secs: 60 + no })) }
    const laptop = device(await read(EMPTY, files(), '2026-12-28'))
    laptop.change((l) => ({ ...l, albums: l.albums.map((a) => (a.folder === HARBOUR ? { ...a, published: list } : a)) }))
    await laptop.sync()
    laptop.lib = await read(laptop.lib, files({ each: (i: number) => ({ title: `Live ${i}`, secs: 200 + i * 20 }) }), '2026-12-29')
    const there = () => laptop.lib.albums.find((a) => a.folder === HARBOUR)!
    expect(there().published).toBeUndefined()
    await laptop.sync()
    expect(there().published).toBeUndefined()
    await laptop.sync()
    expect(there().published).toBeUndefined()
  })
  it('carries the published list, the files’ age and the damaged ones, and the later answer stands', async () => {
    const list = (on: string, n: number) => ({ on, id: '00000000-0000-4000-8000-000000000001', tracks: Array.from({ length: n }, (_, i) => ({ disc: 1, no: i + 1, title: `Song ${i + 1}`, secs: 61 + i })) })
    const one = device(await read(EMPTY, files(), '2026-12-28'))
    one.change((l) => ({ ...l, albums: l.albums.map((a) => (a.folder === HARBOUR ? { ...a, published: list('2026-12-28', 4), unread: ['04 - Song 4.mp3'], filesFrom: '2024-05-06' } : a)) }))
    await one.sync()
    const two = device(EMPTY)
    await two.sync()
    const there = () => two.lib.albums.find((a) => a.folder === HARBOUR)!
    expect(there()).toMatchObject({ published: list('2026-12-28', 4), unread: ['04 - Song 4.mp3'], filesFrom: '2024-05-06' })
    two.change((l) => ({ ...l, albums: l.albums.map((a) => (a.folder === HARBOUR ? { ...a, published: list('2026-12-30', 5), unsent: { ...a.unsent, facts: true as const } } : a)) }))
    await one.sync()
    await two.sync()
    await one.sync()
    expect(one.lib.albums.find((a) => a.folder === HARBOUR)!.published).toEqual(list('2026-12-30', 5))
    expect([countUnsent(one.lib), countUnsent(two.lib)]).toEqual([0, 0])
    N.calls.length = 0
    await one.sync()
    expect(N.calls.filter((c) => !c.endsWith('/query'))).toEqual([])
  })
  it('adopts a row that is already there instead of making a second', async () => {
    const one = device(await read(EMPTY, files(), '2026-12-28'))
    await one.sync()
    const fresh = device(await read(EMPTY, files(), '2026-12-30'))
    await fresh.sync()
    expect(N.rows(/Albums/)).toHaveLength(2)
  })
  it('brings back the row of an album that is on the player, and lets one that left go', async () => {
    const d = device(await read(EMPTY, files(), '2026-12-28'))
    d.lib = await read(d.lib, files().slice(0, 3), '2026-12-30')
    await d.sync()
    N.rows(/Albums/).length = 0
    await d.sync()
    expect(d.lib.albums.map((a) => a.folder)).toEqual([HARBOUR])
    expect(N.rows(/Albums/)).toHaveLength(1)
  })
  it('still knows a removal by its former name', async () => {
    const d = device(EMPTY)
    N.rows(/To do/)?.splice(0)
    await d.sync()
    N.rows(/To do/).push({ id: 'old', properties: { Name: { title: [{ plain_text: 'Cy, Fresh' }] }, What: { select: { name: 'Take off' } } } })
    await d.sync()
    expect(d.lib.todos.find((t) => t.notionId === 'old')?.kind).toBe('remove')
  })
  it('takes a to-do typed in Notion, and one deleted on either side goes from both', async () => {
    const d = device({ ...EMPTY, todos: [todo()] })
    await d.sync()
    N.rows(/To do/).push({ id: 'typed', properties: { Name: { title: [{ plain_text: 'That live album from Cluj' }] } } })
    await d.sync()
    const typed = d.lib.todos.find((t) => t.notionId === 'typed')!
    expect(typed).toMatchObject({ kind: 'ask', state: 'looking', detail: 'That live album from Cluj' })
    expect(d.lib.todos).toHaveLength(2)
    N.rows(/To do/).splice(0, 1)
    d.change((l) => ({ ...l, todos: l.todos.map((t) => (t.notionId === 'typed' ? { ...t, dropped: true } : t)) }))
    await d.sync()
    expect(d.lib.todos).toEqual([])
    expect(N.rows(/To do/)).toEqual([])
  })
  it('leaves one of two rows that say the same, and every device keeps the same one', async () => {
    const [laptop, phone] = [device({ ...EMPTY, todos: [todo(), todo({ id: 't2', title: 'Other' })] }), device(EMPTY)]
    await laptop.sync()
    // Another tab sent the first at the same moment.
    const all = N.rows(/To do/)
    all.push({ ...structuredClone(all[0]), id: 'row999' })
    await phone.sync(); await laptop.sync(); await phone.sync(); await laptop.sync()
    expect(all.map((r) => r.id)).toEqual(['row3', 'row4'])
    for (const d of [laptop, phone]) expect(d.lib.todos.map((t) => t.title)).toEqual(['Fresh', 'Other'])
    // Not the same words, or one of them done: two jobs.
    const other = device({ ...EMPTY, todos: [todo({ id: 'a', detail: 'the 2015 one' }), todo({ id: 'b' }), todo({ id: 'c', state: 'done', doneOn: '2026-12-20' })] })
    await other.sync(); await other.sync()
    expect(other.lib.todos.filter((t) => t.title === 'Fresh')).toHaveLength(4 - 1)
  })
  it('throws away the second row of an album, and keeps the one with your words', async () => {
    const d = device(await read(EMPTY, files(), '2026-12-28'))
    await d.sync()
    const all = N.rows(/Albums/)
    const [a, b] = all.map((r) => r.id)
    all.push({ ...structuredClone(all[0]), id: 'row998' }, { ...structuredClone(all[1]), id: 'row999' })
    all[3].properties.Note = { rich_text: [{ plain_text: 'From the attic', text: { content: 'From the attic' } }] }
    await d.sync(); await d.sync()
    expect(all.map((r) => r.id)).toEqual([a, 'row999'])
    expect(b).not.toBe('row999')
    expect(d.lib.albums).toHaveLength(2)
    expect(d.lib.albums[1]).toMatchObject({ note: 'From the attic', notionId: 'row999' })
  })
  it('does not take a row for deleted because the index is behind', async () => {
    const d = device({ ...(await read(EMPTY, files(), '2026-12-28')), todos: [todo()] })
    await d.sync()
    for (const r of [...N.rows(/To do/), ...N.rows(/Albums/)]) N.behind.add(r.id)
    const n = N.rows(/Albums/).length
    await d.sync()
    expect([d.lib.todos.length, N.rows(/To do/).length, N.rows(/Albums/).length]).toEqual([1, 1, n])
    expect(countUnsent(d.lib)).toBe(0)
  })
  it('sent to another page, starts there from nothing and loses nothing here', async () => {
    const d = device({ ...(await read(EMPTY, files(), '2026-12-28')), todos: [todo()] })
    await d.sync()
    N = notion(); ids = (await setUp(N.link)).ids
    d.change(elsewhere)
    await d.sync()
    expect([N.rows(/Albums/).length, N.rows(/To do/).length, d.lib.albums.length, d.lib.todos.length, countUnsent(d.lib)]).toEqual([2, 1, 2, 1, 0])
  })
  it('forgets an album that left, on both sides', async () => {
    const d = device(await read(EMPTY, files(), '2026-12-28'))
    await d.sync()
    d.change((l) => ({ ...l, albums: l.albums.map((a, i) => (i ? a : { ...a, dropped: true })) }))
    await d.sync()
    await d.sync()
    expect(d.lib.albums).toHaveLength(1)
    expect(N.rows(/Albums/)).toHaveLength(1)
  })
  it('names the one Notion refuses and sends the rest', async () => {
    const d = device(await read(EMPTY, files(), '2026-12-28'))
    N.refuseWhen((p, b) => (p === 'pages' && b.properties.Name.title[0].text.content === 'Harbour' ? 400 : null))
    expect(await d.sync()).toEqual([{ id: d.lib.albums[0].id, name: 'Harbour', why: 'Notion said no' }])
    expect(N.rows(/Albums/)).toHaveLength(1)
    expect(countUnsent(d.lib)).toBe(1)
    N.refuseWhen(null)
    expect(await d.sync()).toEqual([])
    expect(countUnsent(d.lib)).toBe(0)
  })
  it('stops on a lost connection and picks up where it was', async () => {
    const d = device(await read(EMPTY, files(), '2026-12-28'))
    let n = 0
    N.refuseWhen((p) => (p === 'pages' && ++n > 1 ? 503 : null))
    await expect(d.sync()).rejects.toThrow()
    N.refuseWhen(null)
    await d.sync()
    expect(N.rows(/Albums/)).toHaveLength(2)
    expect(countUnsent(d.lib)).toBe(0)
  })
  it('keeps a change made while its row was being written', async () => {
    const d = device({ ...EMPTY, todos: [todo()] })
    const call = N.link.call
    N.link.call = (async (c: any) => { if (c.path === 'pages') d.change((l) => ({ ...l, todos: l.todos.map((t) => ({ ...t, detail: 'changed meanwhile', unsent: true as const })) })); return call(c) }) as Link['call']
    await d.sync()
    expect(d.lib.todos[0]).toMatchObject({ detail: 'changed meanwhile', unsent: true })
    N.link.call = call
    await d.sync()
    expect(N.rows(/To do/)[0].properties.Details.rich_text[0].text.content).toBe('changed meanwhile')
  })
})
