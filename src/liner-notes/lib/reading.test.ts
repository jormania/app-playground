// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { EMPTY, type Album, type Library, type Todo } from '../domain'
import { adds, compare, fits, readArrivals } from './arrivals'
import { album } from './audio/fixtures/make'
import { brief } from './brief'
import { absent, checklist, openTroubles, shortOnes, twiceOver } from './checks'
import { find, NO_FILTER, asFilter } from './find'
import { linesOf, tracksFrom } from './lines'
import { mergeAlbum, mergePublished, mergeReading, reunite, sameAlbum, settle, wasOf } from './merge'
import { askPublished, fit, publishedFrom, publishedLines } from './published'
import { albumTier } from './quality'
import { largest, room, spares } from './room'
import { scanPlayer, Unplugged, type HeardBefore } from './scan'
import { isThere, type SourceFile } from './source'
import { todoBack, todoFor } from './suggest'

const day = (d: string) => new Date(`${d}T12:00:00`)
const HARBOUR = 'Album/Ann Lee/1999 - Harbour'
const LOW = 'Album/Ann Lee/2001 - Low'
const read = async (files: SourceFile[], lib: Library = EMPTY, on = '2026-12-28') => mergeReading(lib, await scanPlayer(files, {}), day(on)).library
const at = (lib: Library, folder: string) => lib.albums.find((a) => a.folder === folder)!
const flags = (a: Album) => openTroubles(a, new Set()).map((c) => c.id)
const harbour = (n = 4, o = {}) => album(HARBOUR, 'Ann Lee', 'Harbour', '1999', n, o)
const damaged = (path: string): SourceFile => ({ path, open: async () => { throw new Error('A device error') }, size: async () => 1 })
const list = (n: number, o: (no: number) => object = () => ({})) => ({ on: '2026-12-28', id: '00000000-0000-4000-8000-000000000001', tracks: Array.from({ length: n }, (_, i) => ({ disc: 1, no: i + 1, title: `Song ${i + 1}`, secs: 61 + i, ...o(i + 1) })) })

describe('a cable pulled while reading', () => {
  it('stops, believes nothing, and goes on from there the next time', async () => {
    const files = [...harbour(9), ...album(LOW, 'Ann Lee', 'Low', '2001', 9)]
    let opened = 0
    const pulled = files.map((f): SourceFile => ({ ...f, open: async () => { if (++opened > 10) throw new Error('NotFoundError'); return f.open() } }))
    let kept: HeardBefore = {}
    const gone = await scanPlayer(pulled, {}, { alive: async () => false, keep: async (h) => { kept = h } }).catch((e) => e)
    expect(gone).toBeInstanceOf(Unplugged)
    expect(Object.keys(kept).length).toBeGreaterThanOrEqual(8)
    expect(gone.done).toBe(Object.keys(kept).length)
    const after = await scanPlayer(files, kept)
    for (const p of Object.keys(kept)) expect(after.heard[p]).toBe(kept[p])
    expect(after.albums.map((a) => a.tracks.length)).toEqual([9, 9])
  })
  it('a drive that is still there has a damaged file, which is not a missing one', async () => {
    const files = harbour(5).map((f, i) => (i === 2 ? damaged(f.path) : f))
    const a = at(mergeReading(EMPTY, await scanPlayer(files, {}, { alive: async () => true }), day('2026-12-28')).library, HARBOUR)
    expect(a.missing).toEqual([])
    expect(openTroubles(a, new Set()).map((c) => [c.id, c.label, c.detail])).toEqual([['unread', 'Some files won’t open', 'Track 3, Song 3: damaged, so it won’t open']])
    expect(todoFor(a, openTroubles(a, new Set())).kind).toBe('replace')
  })
  it('an album with nothing readable left is damaged, not gone', async () => {
    const before = await read([...harbour(3), ...album(LOW, 'Ann Lee', 'Low', '2001', 3)])
    const { library, reading } = mergeReading(before, await scanPlayer([...harbour(3), ...album(LOW, 'Ann Lee', 'Low', '2001', 3).map((f) => damaged(f.path))], {}), day('2026-12-29'))
    expect(reading.gone).toEqual([])
    expect(at(library, LOW).gone).toBeNull()
    expect(flags(at(library, LOW))).toEqual(['unread'])
  })
})

describe('what the published list knows', () => {
  it('a missing last track, and that short tracks are meant to be short', async () => {
    let lib = await read(harbour(4, { track: undefined, each: (i: number) => ({ track: String(i), ...(i === 2 ? { secs: 12 } : {}) }) }))
    expect(flags(at(lib, HARBOUR))).toEqual(['short'])
    lib = mergePublished(lib, at(lib, HARBOUR).id, list(5, (n) => (n === 2 ? { secs: 12 } : {})), day('2026-12-28'))
    const a = at(lib, HARBOUR)
    expect(absent(a)).toMatchObject([{ key: '5', title: 'Song 5' }])
    expect(shortOnes(a)).toEqual([])
    expect(flags(a)).toEqual(['missing'])
    expect(checklist(a).find((c) => c.id === 'missing')!.detail).toBe('Track 5 “Song 5” (1:05) is missing')
    // The missing one arrives: the list still speaks for the album, and the job is done.
    const job = { ...todoFor(a, openTroubles(a, new Set())), id: 't', added: '2026-12-28', doneOn: null, result: '' } as Todo
    const after = await read(harbour(5, { each: (i: number) => ({ track: String(i), ...(i === 2 ? { secs: 12 } : {}) }) }), { ...lib, todos: [job] }, '2026-12-29')
    expect(flags(at(after, HARBOUR))).toEqual([])
    expect(after.todos[0].state).toBe('done')
  })
  it('names every missing track on the job, also when the names are found later', async () => {
    let lib = await read(harbour(14, { skip: [3, 6] }))
    const before = at(lib, HARBOUR)
    expect(absent(before)).toMatchObject([{ key: '3', disc: 1, no: 3 }, { key: '6', disc: 1, no: 6 }])
    const job = { ...todoFor(before, openTroubles(before, new Set())), id: 't', added: '2026-12-28', doneOn: null, result: '' } as Todo
    expect(job.detail).toBe('Tracks 3, 6 not there')
    lib = mergePublished({ ...lib, todos: [{ ...job, state: 'ready', detail: `${job.detail}. Ask Ann` }] }, before.id, list(14), day('2026-12-28'))
    expect(lib.todos[0]).toMatchObject({ detail: 'Tracks 3 “Song 3” (1:03), 6 “Song 6” (1:06) not there. Ask Ann', unsent: true })
    expect(brief(lib.todos)).toContain('   note: Tracks 3 “Song 3” (1:03), 6 “Song 6” (1:06) not there. Ask Ann')
    // One of them comes: the job asks for the other.
    lib = await read(harbour(14, { skip: [6] }), lib, '2026-12-29')
    expect(lib.todos[0]).toMatchObject({ state: 'looking', source: '', detail: 'Track 6 “Song 6” (1:06) not there. Ask Ann' })
    // Ten of them: the checklist stops at eight, the job doesn't.
    const many = at(await read(harbour(14, { skip: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11] })), HARBOUR)
    expect(checklist(many).find((c) => c.id === 'missing')!.detail).toContain('and 2 more')
    expect(todoFor(many, openTroubles(many, new Set())).detail).toBe('Tracks 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 not there')
  })
  it('a track far shorter than published needs another copy, and a whole one settles it', async () => {
    const short = await read(harbour(3, { each: (i: number) => (i === 2 ? { secs: 9 } : {}) }))
    const lib = mergePublished(short, at(short, HARBOUR).id, list(3), day('2026-12-28'))
    const a = at(lib, HARBOUR)
    const job = { ...todoFor(a, openTroubles(a, new Set())), id: 't', added: '2026-12-28', doneOn: null, result: '' } as Todo
    expect([job.kind, job.detail]).toEqual(['replace', 'Track 2, Song 2, is 0:09, but should run 1:02'])
    expect((await read(harbour(3), { ...lib, todos: [job] }, '2026-12-29')).todos[0].state).toBe('done')
  })
  it('never calls another version a hole', () => {
    const t = (no: number, title: string, secs: number) => ({ file: `${no}`, disc: 1, no, title, secs, codec: 'mp3' as const, kbps: 320, vbr: false, hz: 44100, bits: null, bytes: 1 })
    const f = fit([t(1, 'Song 1', 61), t(2, 'Song 2 (live)', 300), t(3, 'さくら', 63)], list(3).tracks)
    expect(f.missing).toEqual([])
  })
  type Said = { title: string; tracks: { title: string; duration: number; track_position: number; disk_number: number }[] }
  const songs = (n: number, name = 'Song', secs = 61) => Array.from({ length: n }, (_, i) => ({ track_position: i + 1, disk_number: 1, title: `${name} ${i + 1}`, duration: secs + i }))
  /** Both catalogues, answering from memory. `brainz`: null when it only says that it is busy. */
  const catalogues = (deezer: Record<number, Said>, brainz: number | null = 0) => { const asked: string[] = []; return { asked, wait: async () => {}, fetch: (async (u: string) => {
    asked.push(u)
    if (!u.startsWith('/api/deezer/')) return brainz === null ? new Response('', { status: 503 }) : new Response(JSON.stringify(/release\/\w/.test(u) ? { media: [{ position: 1, tracks: songs(brainz).map((t) => ({ position: t.track_position, title: t.title, length: t.duration * 1000 })) }] } : { releases: brainz ? [{ id: 'b', title: 'Harbour', 'track-count': brainz }] : [] }))
    const one = /album\/(\d+)\/tracks/.exec(u)
    return new Response(JSON.stringify({ data: one ? deezer[Number(one[1])].tracks : Object.entries(deezer).map(([id, x]) => ({ id: Number(id), title: x.title, nb_tracks: x.tracks.length, artist: { name: 'Ann Lee' } })) }))
  }) as unknown as typeof fetch } }
  it('takes the edition that asks for the least, and none that isn’t the album', async () => {
    const a = at(await read(harbour(4)), HARBOUR)
    const both = await askPublished(a, '2026-12-28', catalogues({ 7: { title: 'Harbour', tracks: songs(6) }, 8: { title: 'Harbour', tracks: songs(4) } }))
    expect(both.id).toBe('8')
    expect(absent({ ...a, published: both })).toEqual([])
    const how = catalogues({ 9: { title: 'Harbour', tracks: songs(4, 'Nothing like it', 400) } }, 4)
    expect(await askPublished(a, '2026-12-28', how)).toEqual({ on: '2026-12-28', id: '', tracks: [] })
    expect(how.asked.every((u) => u.startsWith('/api/deezer/'))).toBe(true)
  })
  it('misses the last track of the album, and not the extras of a deluxe edition', async () => {
    const a = at(await read(harbour(4)), HARBOUR)
    const from = async (title: string, n: number) => absent({ ...a, published: await askPublished(a, '2026-12-28', catalogues({ 7: { title, tracks: songs(n) } })) }).length
    expect(await from('Harbour', 5)).toBe(1)
    expect(await from('Harbour (Deluxe Edition)', 5)).toBe(0)
    expect(await from('Harbour (20 Years)', 14)).toBe(0)
    // Where both are sold, the plain one speaks.
    const both = catalogues({ 7: { title: 'Harbour (Deluxe)', tracks: songs(9) }, 8: { title: 'Harbour', tracks: songs(5) } })
    expect(absent({ ...a, published: await askPublished(a, '2026-12-28', both) })).toHaveLength(1)
  })
  it('asks the second catalogue about a single album only', async () => {
    const a = at(await read(harbour(4)), HARBOUR)
    expect((await askPublished(a, '2026-12-28', { ...catalogues({}, 4), deep: true })).id).toBe('b')
    await expect(askPublished(a, '2026-12-28', { ...catalogues({}, null), deep: true })).rejects.toThrow('MusicBrainz isn’t answering')
  })
  it('waits when the catalogue is busy, and says so when it stays so', async () => {
    const a = at(await read(harbour(2)), HARBOUR)
    let n = 0
    const busy = (until: number) => askPublished(a, '2026-12-28', { wait: async () => {}, fetch: (async () => new Response(JSON.stringify(++n < until ? { error: { code: 4 } } : { data: [] }))) as unknown as typeof fetch })
    expect((await busy(3)).id).toBe('')
    n = 0
    await expect(busy(Infinity)).rejects.toThrow('Deezer isn’t answering')
  })
  it('goes to Notion as text and back', () => {
    const p = list(3, (n) => (n === 3 ? { secs: 0, title: 'One · Two' } : {}))
    expect(publishedFrom(publishedLines(p, []))).toEqual(p)
    const none = { on: '2026-12-28', id: '', tracks: [] }
    expect(publishedFrom(publishedLines(none, []))).toEqual(none)
    expect(publishedFrom(publishedLines({ ...p, id: '302127' }, []))).toEqual({ ...p, id: '302127' })
    expect(publishedFrom('Not found on MusicBrainz · 2026-12-28')).toEqual(none)
    expect(publishedFrom('')).toBeUndefined()
  })
})

describe('one album looked at again', () => {
  it('loses the trouble that was put right, and nothing else moves', async () => {
    const before = await read([...harbour(3, { kbps: 128 }), ...album(LOW, 'Ann Lee', 'Low', '2001', 3)], EMPTY, '2026-12-20')
    const a = at(before, HARBOUR)
    const job = { ...todoFor(a, openTroubles(a, new Set())), id: 't', added: '2026-12-20', doneOn: null, result: '' } as Todo
    const found = await scanPlayer(harbour(3), {}, {}, false)
    const after = mergeAlbum({ ...before, todos: [job] }, a.id, found.albums[0], day('2026-12-28'))
    expect(flags(at(after, HARBOUR))).toEqual([])
    expect(after.todos[0]).toMatchObject({ state: 'done', result: 'Now MP3 320' })
    expect(at(after, LOW)).toBe(at(before, LOW))
    expect(after.reading).toBe(before.reading)
  })
  it('a whole copy of a cut one is better, though its bitrate is the same', async () => {
    const cut = at(await read(harbour(3, { each: (i: number) => (i === 2 ? { part: 0.4 } : {}) })), HARBOUR)
    const job = { ...todoFor(cut, openTroubles(cut, new Set())), id: 't', added: '2026-12-20', doneOn: null, result: '' } as Todo
    expect(wasOf(cut)).toMatch(/\(top, 320, cut\)$/)
    expect(settle([job], [cut], '2026-12-28')[0].state).toBe('ready' === job.state ? 'ready' : 'looking')
    expect(settle([job], (await read(harbour(3))).albums, '2026-12-28')[0].state).toBe('done')
  })
})

describe('the history', () => {
  it('keeps what each reading found different, and nothing of one that found nothing', async () => {
    const one = await read(harbour(3, { kbps: 128 }), EMPTY, '2026-12-01')
    const same = await read(harbour(3, { kbps: 128 }), one, '2026-12-02')
    const two = await read([...harbour(3), ...album(LOW, 'Ann Lee', 'Low', '2001', 3)], same, '2026-12-03')
    expect(two.past!.map((r) => [r.at.slice(0, 10), r.first ?? false, r.albums, r.added, r.changed])).toEqual([
      ['2026-12-03', false, 2, ['Ann Lee, Low'], [{ name: 'Ann Lee, Harbour', what: 'MP3 128 is now MP3 320' }]],
      ['2026-12-01', true, 1, [], []],
    ])
  })
  it('a file date or LAME’s setting, known since, is no news', async () => {
    const one = await read(harbour(3), EMPTY, '2026-12-01')
    const old = { ...one, albums: one.albums.map(({ filesFrom: _f, ...a }) => ({ ...a, unsent: undefined })) }
    const later = harbour(3).map((f) => ({ ...f, open: async () => { const x = await f.open(); return new File([x], x.name, { lastModified: Date.parse('2024-05-06T12:00:00') }) } }))
    const { reading, library } = mergeReading(old, await scanPlayer(later, {}), day('2026-12-02'))
    expect(reading.changed).toEqual([])
    expect(library.albums[0]).toMatchObject({ filesFrom: '2024-05-06', unsent: { facts: true } })
  })
})

describe('newest first', () => {
  it('goes by the files’ dates for what was there at the first reading, and by arrival after it', () => {
    const a = (id: string, firstSeen: string, filesFrom?: string) => ({ id, title: id, artist: 'A', year: '', genre: '', category: 'Album', note: '', tracks: [], missing: [], tagTrouble: [], hasCover: true, fine: [], gone: null, bytes: 0, folder: id, firstSeen, lastSeen: '', filesFrom }) as Album
    const xs = [a('old', '2026-12-01', '2020-01-01'), a('newer', '2026-12-01', '2025-01-01'), a('came', '2026-12-10', '2019-01-01')]
    expect(find(xs, { ...NO_FILTER, sort: 'new' }, new Set()).map((x) => x.id)).toEqual(['came', 'newer', 'old'])
  })
  it('a filter kept from another day is taken only as far as it makes sense', () => {
    expect(asFilter({ query: 'x', tier: 'gold', trouble: 'cut', sort: 7 })).toEqual({ ...NO_FILTER, query: 'x', trouble: 'cut' })
    expect(asFilter(null)).toEqual(NO_FILTER)
  })
})

describe('quality and room', () => {
  it('takes LAME at its word for quiet music', () => {
    const t = (kbps: number, v?: number) => ({ tracks: [{ file: 'a', disc: 1, no: 1, title: 'A', secs: 60, codec: 'mp3' as const, kbps, vbr: true, hz: 44100, bits: null, bytes: 1, ...(v === undefined ? {} : { v }) }] })
    expect([albumTier(t(110, 0)), albumTier(t(110, 4)), albumTier(t(110, 7)), albumTier(t(110))]).toEqual(['top', 'fair', 'low', 'low'])
    expect(tracksFrom(linesOf(t(110, 2).tracks))[0]).toMatchObject({ kbps: 110, vbr: true, v: 2 })
  })
  it('says before it goes on the list whether it will fit, and a better copy counts only what it adds', async () => {
    const lib = await read(harbour(4, { kbps: 128 }))
    const { arrivals: [a] } = await readArrivals(album('new', 'Ann Lee', 'Harbour', '1999', 4))
    const c = compare(a, lib.albums)
    const n = adds(a, c.onPlayer, c.kind)
    expect(n).toBe(a.tracks.reduce((s, t) => s + t.bytes, 0) - at(lib, HARBOUR).bytes)
    expect([fits(2e9, 1e9), fits(1e9, 1.2e9), fits(1e9, 9e9), fits(-1, 0)].map((x) => x.state)).toEqual(['bad', 'look', 'ok', 'ok'])
  })
  it('keeps the better of two copies', async () => {
    const lib = await read([...harbour(3, { kbps: 128 }), ...album('Album/Ann Lee/2009 - Harbour (Remastered)', 'Ann Lee', 'Harbour', '2009', 3)])
    expect(twiceOver(lib.albums).size).toBe(2)
    expect(spares(lib.albums).map((x) => x.goes.folder)).toEqual([HARBOUR])
    expect(largest(lib.albums, 1)[0].folder).toContain('2009')
    expect(room(lib, 64)).toMatchObject({ full: false, used: lib.reading!.bytes })
  })
})

describe('is the player connected', () => {
  const drive = (names: string[], permission = 'granted', gone = false) => ({ queryPermission: async () => permission, async *values() { if (gone) throw new DOMException('gone', 'NotFoundError'); for (const name of names) yield { kind: 'directory', name } } }) as unknown as FileSystemDirectoryHandle
  it('knows it from another stick under the same letter, and doesn’t guess without permission', async () => {
    expect(await isThere(drive(['Album', 'OST']))).toBe('here')
    expect(await isThere(drive(['Photos']))).toBe('away')
    expect(await isThere(drive(['Album'], 'granted', true))).toBe('away')
    expect(await isThere(drive(['Album'], 'prompt'))).toBe('unsure')
  })
  it('is passed on to the skill', () => {
    expect(brief([])).toContain('The player is connected.')
    expect(brief([], true)).toContain('ask me to connect it')
  })
})

describe('an album that was moved', () => {
  const [OLD, NEW] = ['OST/Glass City Night Edition', 'OST/Glass City Collection/2003 - Glass City Night Edition']
  const score = (folder: string, o = {}) => album(folder, 'Vera Lund', 'Glass City Night Edition', '2003', 5, o)
  const job = (o: Partial<Todo>): Todo => ({ id: 't', kind: 'add', state: 'ready', artist: '', title: '', year: '', category: 'OST', folder: '', source: '', detail: '', was: '', added: '2026-12-28', doneOn: null, result: '', ...o })

  it('is the same album in another place, though its folder gives it another artist', async () => {
    const one = await read([...score(OLD, { kbps: 128 }), ...harbour()])
    const lib = { ...one, albums: one.albums.map((a) => (a.folder === OLD ? { ...a, note: 'From the attic', fine: ['low' as const] } : a)), todos: [job({ kind: 'replace', folder: OLD, was: wasOf(at(one, OLD)), title: 'Glass City Night Edition', artist: 'Vera Lund' })] }
    const { library, reading } = mergeReading(lib, await scanPlayer([...score(NEW, { kbps: 128 }), ...harbour()], {}), day('2027-01-05'))
    expect(reading).toMatchObject({ added: [], gone: [], changed: [{ folder: NEW, what: 'moved to OST / Glass City Collection' }] })
    expect(library.albums).toHaveLength(2)
    expect(at(library, NEW)).toMatchObject({ id: at(one, OLD).id, artist: 'Glass City Collection', gone: null, note: 'From the attic', fine: ['low'], firstSeen: '2026-12-28' })
    // And its job knows where it is now.
    expect(library.todos[0]).toMatchObject({ state: 'ready', folder: NEW })
    expect(library.past?.[0]).toMatchObject({ gone: [], changed: [{ what: 'moved to OST / Glass City Collection' }] })
  })
  it('becomes one again where it had been taken for two', async () => {
    const one = await read(score(OLD))
    const two = await read(score(NEW))
    const [left, came] = [{ ...at(one, OLD), gone: '2026-12-28', note: 'From the attic', notionId: 'r1' }, { ...at(two, NEW), notionId: 'r2' }]
    const lib: Library = { ...one, albums: [left, came], reading: { at: '2026-12-28T20:00:00.000Z', bytes: 1, added: [NEW], changed: [], gone: [OLD], unreadable: [] }, past: [{ at: '2026-12-28T20:00:00.000Z', albums: 1, bytes: 1, added: ['Glass City Collection, Glass City Night Edition'], changed: [], gone: ['Vera Lund, Glass City Night Edition'], done: [] }] }
    const whole = reunite(lib)
    expect(whole.albums).toMatchObject([{ dropped: true }, { note: 'From the attic', gone: null }])
    expect(whole.reading).toMatchObject({ added: [], gone: [], changed: [{ folder: NEW, what: 'moved to OST / Glass City Collection' }] })
    expect(whole.past![0]).toMatchObject({ added: [], gone: [], changed: [{ name: 'Glass City Collection, Glass City Night Edition' }] })
    expect(reunite(whole)).toBe(whole)
    // One that left long before the other came, or is other music, stays as it is.
    expect(reunite({ ...lib, albums: [left, { ...came, firstSeen: '2026-12-01' }] }).albums[0].dropped).toBeUndefined()
    expect(reunite({ ...lib, albums: [left, { ...came, tracks: came.tracks.map((t) => ({ ...t, secs: t.secs + 9 })) }] }).albums[0].dropped).toBeUndefined()
  })
  it('that was asked for by its composer is found under the film', async () => {
    const lib = await read(score(NEW))
    const [done] = settle([job({ artist: 'Vera Lund, Bo Ek', title: 'Glass City Night Edition (Prime Original Series Soundtrack)', year: '2003' })], lib.albums, '2026-12-28')
    expect(done).toMatchObject({ state: 'done', result: 'On the player: MP3 320' })
    expect(sameAlbum({ artist: 'Ann Lee', title: 'Low', year: '2001', category: 'Album' }, { artist: 'Cy', title: 'Low', year: '2001', category: 'Album' })).toBe(false)
    expect(sameAlbum({ artist: 'Vera Lund, Bo Ek', title: 'Low', year: '2001' }, { artist: 'Vera Lund', title: 'Low', year: '2001' })).toBe(true)
    // And new files of it are measured against that copy.
    const [again] = (await readArrivals(score('new', { album: 'Glass City Night Edition (Original Motion Picture Soundtrack)' }))).arrivals
    expect(compare({ ...again, artist: 'Vera Lund' }, lib.albums).verdict).toBe('same')
  })
})

describe('a job to correct names or a cover', () => {
  it('is done when the cover is there, not before', async () => {
    const bare = await read(harbour(4, { cover: false }))
    const a = at(bare, HARBOUR)
    const t: Todo = { ...todoFor(a, openTroubles(a, new Set())), id: 't', added: '2026-12-28', doneOn: null, result: '' }
    expect(t.kind).toBe('tags')
    const still = await read(harbour(4, { cover: false }), { ...bare, todos: [t] }, '2026-12-29')
    expect(still.todos[0].state).toBe('ready')
    expect((await read(harbour(4), still, '2026-12-30')).todos[0]).toMatchObject({ state: 'done', result: 'Corrected' })
  })
  it('about something only you can see waits for a change', async () => {
    const lib = await read(harbour())
    const a = at(lib, HARBOUR)
    const t: Todo = { ...todoFor(a, checklist(a).slice(0, 1).map((c) => ({ ...c, id: 'tags' as const }))), kind: 'tags', detail: 'The third title is wrong', id: 't', added: '2026-12-28', doneOn: null, result: '' }
    const same = await read(harbour(), { ...lib, todos: [t] }, '2026-12-29')
    expect(same.todos[0].state).toBe('ready')
    expect((await read(harbour(4, { each: (no: number) => (no === 3 ? { title: 'Rain' } : {}) }), same, '2026-12-30')).todos[0].state).toBe('done')
  })
})

describe('an album that was removed', () => {
  it('can go back where it was, from the laptop, and is ticked off when it is there', async () => {
    const lib = await read(harbour(3))
    const a = { ...at(lib, HARBOUR), gone: '2026-12-28' }
    const t: Todo = { ...todoBack(a), id: 't', added: '2026-12-28', doneOn: null, result: '' }
    const said = brief([t])
    expect(said).toContain('“Music - removed from player”')
    expect(said).toContain(`where it was on the player: "${HARBOUR}"`)
    expect(said).not.toContain('new files:')
    expect(settle([t], [a], '2026-12-29')[0].state).toBe('ready')
    expect(settle([t], [{ ...a, gone: null }], '2026-12-29')[0].state).toBe('done')
  })
})
