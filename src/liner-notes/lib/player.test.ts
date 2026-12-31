// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { EMPTY, type Album, type Library, type Todo } from '../domain'
import { album, fileAt, mp3 } from './audio/fixtures/make'
import { compare, readArrivals, seriesToVA, suggest, undecided, weigh } from './arrivals'
import { brief, shoppingList } from './brief'
import { openTroubles, twiceOver } from './checks'
import { forgetLeft, looksWrong, mergeReading, settle, sortedOut, wasOf } from './merge'
import { askedFor } from './find'
import { fixable, todoFor } from './suggest'
import { broken, fromFolder, hidesFile, sameKey } from './names'
import { formatOf } from './quality'
import { scanPlayer } from './scan'
import { fromList, notThePlayer, type SourceFile } from './source'

const day = (d: string) => new Date(`${d}T12:00:00`)
const HARBOUR = 'Album/Ann Lee/1999 - Harbour'
const read = async (files: SourceFile[], lib: Library = EMPTY, on = '2026-12-28') => mergeReading(lib, await scanPlayer(files, {}), day(on))
const at = (lib: Library, folder: string) => lib.albums.find((a) => a.folder === folder)!
const flags = (lib: Library, folder: string) => openTroubles(at(lib, folder), twiceOver(lib.albums)).map((c) => c.id)
const todo = (o: Partial<Todo>): Todo => ({ id: 't1', kind: 'add', state: 'ready', artist: 'Ann Lee', title: 'Harbour', year: '1999', category: 'Album', folder: '', source: '', detail: '', was: '', added: '2026-12-01', doneOn: null, result: '', ...o })
const about = (a: Album, o: Partial<Todo>) => todo({ folder: a.folder, was: wasOf(a), ...o })

describe('names', () => {
  it('takes the folders at their word', () => {
    expect(fromFolder('Album/Ann Lee/1999 - Harbour')).toEqual({ category: 'Album', artist: 'Ann Lee', title: 'Harbour', year: '1999' })
    expect(fromFolder('OST/2004 - Night Train')).toEqual({ category: 'OST', artist: '', title: 'Night Train', year: '2004' })
    expect(fromFolder('OST/Star Diner/1998 - Second Menu')).toEqual({ category: 'OST', artist: 'Star Diner', title: 'Second Menu', year: '1998' })
    expect(fromFolder('VA/2001 - Late Night Tales')).toEqual({ category: 'VA', artist: 'Various Artists', title: 'Late Night Tales', year: '2001' })
    expect(fromFolder('VA/Nite Series/2003 - Volume Two')).toEqual({ category: 'VA', artist: 'Nite Series', title: 'Volume Two', year: '2003' })
  })
  it('guesses a compilation by its album artist, or by many artists and none (29 December 2026)', () => {
    expect(suggest([{ albumArtist: 'Various Artists', artist: 'Ann' }, { albumArtist: 'Various Artists', artist: 'Bo' }])).toBe('VA')
    expect(suggest([{ albumArtist: 'VA' }])).toBe('VA')
    expect(suggest([{ artist: 'Ann' }, { artist: 'Bo' }, { artist: 'Cy' }])).toBe('VA')
    expect(suggest([{ artist: 'Ann' }, { artist: 'Ann feat. Bo' }])).toBe('Album')
    expect(suggest([{ albumArtist: 'Ann', artist: 'Bo' }, { albumArtist: 'Ann', artist: 'Cy' }, { albumArtist: 'Ann', artist: 'Di' }])).toBe('Album')
    expect(suggest([{ albumArtist: 'Various Artists', genre: 'Soundtrack' }])).toBe('OST')
  })
  it('moves a Late Night Tales still waiting under Album to VA, and nothing else (29 December 2026)', () => {
    const lib = { albums: [], todos: [
      todo({ id: 'a', title: 'Late Night Tales: Bonobo', artist: 'Bonobo' }),
      todo({ id: 'b', title: 'LateNightTales - Air', artist: 'Various Artists; LateNightTales' }),
      todo({ id: 'c', title: 'Harbour' }),
      todo({ id: 'd', title: 'Late Night Tales: Four Tet', folder: 'Album/Four Tet/2004 - Late Night Tales' }),
      todo({ id: 'e', title: 'Late Night Tales: Air', category: 'VA' }),
    ] } as unknown as Library
    const out = seriesToVA(lib)
    expect(out.todos.map((t) => t.category)).toEqual(['VA', 'VA', 'Album', 'Album', 'VA'])
    expect(out.todos[0].unsent).toBe(true)
    expect(seriesToVA(out)).toBe(out)
  })
  it('sends every Late Night Tales, and any album mostly by others, to VA (29 December 2026)', () => {
    const by = (albumArtist: string, album: string, ...artists: string[]) => artists.map((artist) => ({ albumArtist, album, artist }))
    // A curator's volume: the album artist is the curator, the tracks are everyone else's.
    expect(suggest(by('Bonobo', 'Late Night Tales: Bonobo', 'Nina Simone', 'Bonobo', 'Bibio', 'Grace Jones', 'Lapalux'))).toBe('VA')
    expect(suggest(by('Groove Armada; LateNightTales, LateNightTales', 'LateNightTales - Groove Armada', 'Groove Armada'))).toBe('VA')
    expect(suggest(by('Four Tet', 'Late Night Tales- Four Tet', 'Four Tet'))).toBe('VA')
    expect(suggest([{ compilation: '1', artist: 'Ann', album: 'Mix' }])).toBe('VA')
    expect(suggest(by('Ann', 'Mixed', 'Bo', 'Cy', 'Di', 'Ann'))).toBe('VA')
    // One artist's record with guests, or a split of two, stays an album.
    expect(suggest(by('Ann', 'Harbour', 'Ann', 'Ann feat. Bo', 'Ann (with Cy)', 'Ann ft. Di', 'Ann & Ed'))).toBe('Album')
    expect(suggest(by('Ann / Bo', 'Split', 'Ann', 'Ann', 'Bo', 'Bo'))).toBe('Album')
    expect(suggest(by('Ann', 'Harbour', 'Ann', 'Ann', 'Ann', 'Bo', 'Cy'))).toBe('Album')
  })
  it('knows an album by any of its spellings', () => {
    expect(sameKey('The Şoim', 'Harbour (Deluxe Edition)')).toBe(sameKey('soim', 'Harbour'))
    expect(sameKey('Ann & Bo', 'X')).toBe(sameKey('Ann and Bo', 'X'))
    expect(sameKey('Ann', 'One')).not.toBe(sameKey('Ann', 'One Two'))
  })
})

describe('a reading of the player', () => {
  it('finds nothing wrong with a good album', async () => {
    const { library, reading } = await read(album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 4))
    const a = at(library, HARBOUR)
    expect(a).toMatchObject({ artist: 'Ann Lee', title: 'Harbour', year: '1999', category: 'Album', missing: [], tagTrouble: [], hasCover: true, firstSeen: '2026-12-28' })
    expect(a.tracks.map((t) => t.kbps)).toEqual([320, 320, 320, 320])
    expect(flags(library, HARBOUR)).toEqual([])
    expect(reading.added).toEqual([HARBOUR])
  })
  it('flags each trouble, and says which files', async () => {
    const { library } = await read([
      ...album('Album/Ann Lee/2001 - Low', 'Ann Lee', 'Low', '2001', 3, { kbps: 128 }),
      ...album('Album/Ann Lee/2002 - Holes', 'Ann Lee', 'Holes', '2002', 6, { skip: [3, 6] }),
      ...album('Album/Ann Lee/2003 - Cut', 'Ann Lee', 'Cut', '2003', 3, { each: (i) => (i === 2 ? { part: 0.4 } : {}) }),
      ...album('Album/Ann Lee/2004 - Short', 'Ann Lee', 'Short', '2004', 3, { each: (i) => (i === 1 ? { secs: 9 } : {}) }),
      ...album('Album/Ann Lee/2005 - Mixed', 'Ann Lee', 'Mixed', '2005', 3, { each: (i) => (i === 3 ? { kbps: 192 } : {}) }),
      ...album('Album/Ann Lee/2006 - Tags', 'Ann Lee', 'Tags', '2006', 3, { cover: false, each: (i) => (i === 3 ? { album: 'Other' } : {}) }),
    ])
    expect(flags(library, 'Album/Ann Lee/2001 - Low')).toEqual(['low'])
    expect(flags(library, 'Album/Ann Lee/2002 - Holes')).toEqual(['missing'])
    expect(at(library, 'Album/Ann Lee/2002 - Holes').missing).toEqual(['3', '6'])
    expect(flags(library, 'Album/Ann Lee/2003 - Cut')).toContain('cut')
    expect(flags(library, 'Album/Ann Lee/2004 - Short')).toEqual(['short'])
    expect(flags(library, 'Album/Ann Lee/2005 - Mixed')).toEqual(['mixed'])
    expect(flags(library, 'Album/Ann Lee/2006 - Tags')).toEqual(['tags', 'cover'])
    const [cut] = openTroubles(at(library, 'Album/Ann Lee/2003 - Cut'), new Set())
    expect(cut.files).toEqual(['02 - Song 2.mp3'])
    expect(cut.detail).toBe('Track 2, Song 2, stops at 0:25, but should run 1:02')
  })
  it('notices the same album in two folders', async () => {
    const { library } = await read([...album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 2), ...album('Album/Ann Lee/2009 - Harbour (Remastered)', 'Ann Lee', 'Harbour', '2009', 2)])
    expect(flags(library, HARBOUR)).toEqual(['twice'])
  })
  it('puts discs together and numbers their gaps by disc', async () => {
    const f = 'Album/Ann Lee/2010 - Double'
    const { library } = await read([...album(`${f}/Disc 1`, 'Ann Lee', 'Double', '2010', 2, { disc: '1/2' }), ...album(`${f}/Disc 2`, 'Ann Lee', 'Double', '2010', 3, { disc: '2/2', skip: [2] })])
    expect(library.albums).toHaveLength(1)
    expect(at(library, f).missing).toEqual(['2-02'])
  })
  it('reads only what changed the second time', async () => {
    const files = album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 3)
    const first = await scanPlayer(files, {})
    const marked = Object.fromEntries(Object.entries(first.heard).map(([k, h]) => [k, { ...h, tags: { ...h.tags, title: `kept ${h.tags.title}` } }]))
    const again = await scanPlayer([...files.slice(0, 2), fileAt(files[2].path, mp3({ title: 'New', track: '3', album: 'Harbour' }), 2)], marked)
    expect(again.albums[0].tracks.map((t) => t.title)).toEqual(['kept Song 1', 'kept Song 2', 'New'])
  })
  it('lists what it couldn’t read and goes on', async () => {
    const { library, reading } = await read([...album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 2), fileAt(`${HARBOUR}/03 - Broken.mp3`, new Uint8Array(400))])
    expect(library.albums).toHaveLength(1)
    expect(reading.unreadable).toHaveLength(1)
    expect(reading.unreadable[0]).toContain('03 - Broken.mp3')
  })
})

describe('variable MP3', () => {
  const made = async (each: [number, boolean][]) => { const a = (await read(album(HARBOUR, 'Ann Lee', 'Harbour', '1999', each.length))).library.albums[0]; return { ...a, tracks: a.tracks.map((t, i) => ({ ...t, kbps: each[i][0], vbr: each[i][1] })) } }
  const open = (a: Album) => openTroubles(a, new Set()).map((c) => c.id)

  it('is no mix, by itself or beside a constant one', async () => {
    const own = await made([[245, true], [190, true], [221, true]])
    const beside = await made([[245, true], [320, false], [221, true]])
    expect([open(own), open(beside)]).toEqual([[], []])
    expect(formatOf(own.tracks)).toMatch(/^MP3 variable, about 2\d\d$/)
    expect(formatOf(beside.tracks)).toMatch(/^MP3 320 and variable, about 2\d\d$/)
  })
  it('still leaves a real mix and a poor file to be seen', async () => {
    const mix = await made([[245, true], [320, false], [320, false], [192, false]])
    expect(openTroubles(mix, new Set())).toMatchObject([{ id: 'mixed', detail: '2 tracks in MP3 320, 1 in MP3 192', files: ['04 - Song 4.mp3'] }])
    expect(open(await made([[245, true], [90, true]]))).toEqual(['low'])
    const flac = await made([[245, true], [900, false]])
    expect(open({ ...flac, tracks: flac.tracks.map((t, i) => (i ? { ...t, codec: 'flac' as const, bits: 16 } : t)) })).toEqual(['mixed'])
  })
  it('takes the old verdict back: the job goes, and Notion is told once', async () => {
    const files = album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 3)
    const found = await scanPlayer(files, {})
    found.albums[0].tracks = found.albums[0].tracks.map((t, i) => ({ ...t, kbps: i ? 245 : 320, vbr: i > 0 }))
    const old = mergeReading(EMPTY, found, day('2026-12-28')).library
    const lib: Library = { albums: old.albums.map((a) => ({ ...a, unsent: undefined })), reading: null, todos: [
      { ...todo({ kind: 'replace', folder: HARBOUR }), state: 'looking', detail: '2 × MP3 variable, 1 × MP3 320', was: wasOf(old.albums[0]) },
      { ...todo({ kind: 'replace', folder: HARBOUR }), state: 'looking', detail: 'I want the FLAC', was: wasOf(old.albums[0]) }] }
    const next = mergeReading(lib, found, day('2026-12-29')).library
    expect(next.albums[0].unsent).toMatchObject({ facts: true })
    expect(next.todos.map((t) => t.state)).toEqual(['done', 'looking'])
    expect(mergeReading({ ...next, albums: next.albums.map((a) => ({ ...a, unsent: undefined })) }, found, day('2026-12-30')).library.albums[0].unsent).toBeUndefined()
  })
})

describe('the next reading', () => {
  it('says what is new, better and gone, and keeps your note and dates', async () => {
    const one = await read([...album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 3, { kbps: 128 }), ...album('OST/2004 - Night Train', 'Bo', 'Night Train', '2004', 2)])
    const lib = { ...one.library, albums: one.library.albums.map((a) => ({ ...a, note: 'From the attic', fine: ['low' as const], unsent: undefined })) }
    const two = await read([...album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 3), ...album('Album/Cy/2020 - Fresh', 'Cy', 'Fresh', '2020', 3)], lib, '2027-01-05')
    expect(two.reading).toMatchObject({ added: ['Album/Cy/2020 - Fresh'], changed: [{ folder: HARBOUR, what: 'MP3 128 is now MP3 320' }], gone: ['OST/2004 - Night Train'] })
    expect(at(two.library, HARBOUR)).toMatchObject({ note: 'From the attic', fine: [], firstSeen: '2026-12-28', lastSeen: '2027-01-05', unsent: { facts: true, note: true, cover: true } })
    // Not on the player any more: simply off the list, with no row in Notion to take out.
    expect(two.library.albums.map((a) => a.folder)).not.toContain('OST/2004 - Night Train')
    expect(two.library.past?.[0].gone).toEqual([])
  })
  it('lets an album off the player go, marked to leave Notion when it has a row there', async () => {
    const one = await read(album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 3))
    const lib = { ...one.library, albums: one.library.albums.map((a) => ({ ...a, notionId: 'n1' })) }
    const two = await read(album('OST/2004 - Night Train', 'Bo', 'Night Train', '2004', 2), lib, '2027-01-05')
    expect(two.library.albums.find((a) => a.notionId === 'n1')).toMatchObject({ dropped: true, gone: null })
    // Back on the player, it is a new album: the one let go is never taken up again.
    const three = await read(album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 3), two.library, '2027-01-06')
    expect(three.library.albums.filter((a) => a.folder === HARBOUR && !a.dropped)).toHaveLength(1)
  })
  it('lets go what an earlier version kept as no longer on the player', () => {
    const base = { id: 'x', gone: '2026-12-01' } as Album
    const lib = { albums: [base, { ...base, id: 'y', notionId: 'n' }, { ...base, id: 'z', gone: null }] } as Library
    expect(forgetLeft(lib).albums.map((a) => [a.id, !!a.dropped])).toEqual([['y', true], ['z', false]])
    const once = forgetLeft(lib)
    expect(forgetLeft(once)).toBe(once)
  })
  it('sends nothing for an album that hasn’t changed', async () => {
    const files = album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 3)
    const one = await read(files)
    const two = await read(files, { ...one.library, albums: one.library.albums.map((a) => ({ ...a, unsent: undefined })) }, '2027-01-05')
    expect(two.library.albums[0].unsent).toBeUndefined()
    expect(two.reading).toMatchObject({ added: [], changed: [], gone: [] })
  })
  it('follows an album whose folder was renamed', async () => {
    const one = await read(album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 3))
    const two = await read(album('Album/Ann Lee/1998 - Harbour', 'Ann Lee', 'Harbour', '1998', 3), one.library, '2027-01-05')
    expect(two.library.albums).toHaveLength(1)
    expect(two.library.albums[0].id).toBe(one.library.albums[0].id)
  })
  it('stops to ask when a great part of the player isn’t there', () => {
    const r = (n: number) => ({ at: '', bytes: 0, added: [], changed: [], gone: Array(n).fill('x'), unreadable: [] })
    expect(looksWrong(r(30), 100)).toBe(true)
    expect(looksWrong(r(4), 6)).toBe(false)
    expect(looksWrong(r(10), 100)).toBe(false)
  })
})

describe('what was asked for and is now there', () => {
  it('ticks off each kind when the player shows it', async () => {
    const low = (await read(album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 3, { kbps: 128 }))).library.albums[0]
    const good = (await read(album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 3))).library.albums[0]
    const holes = (await read(album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 3, { skip: [2] }))).library.albums[0]
    const run = (t: Todo, albums: Album[]) => { const [r] = settle([t], albums, '2027-01-05'); return [r.state, r.result] }
    expect(run(todo({}), [])).toEqual(['ready', ''])
    expect(run(todo({}), [good])).toEqual(['done', 'On the player: MP3 320'])
    expect(run(about(low, { kind: 'replace' }), [low])).toEqual(['ready', ''])
    expect(run(about(low, { kind: 'replace' }), [good])).toEqual(['done', 'Now MP3 320'])
    expect(run(about(holes, { kind: 'fill' }), [holes])).toEqual(['ready', ''])
    expect(run(about(holes, { kind: 'fill' }), [good])).toEqual(['done', 'All 3 tracks are there'])
    expect(run(about(good, { kind: 'remove' }), [good])).toEqual(['ready', ''])
    expect(run(about(good, { kind: 'remove' }), [{ ...good, gone: '2027-01-05' }])).toEqual(['done', 'Off the player'])
    expect(run(about(good, { kind: 'ask' }), [good])).toEqual(['ready', ''])
    // Short tracks are asked about before a new copy is looked for, and the question goes once they are marked fine.
    const brief_ = { ...good, tracks: [{ ...good.tracks[0], secs: 12 }, ...good.tracks.slice(1)] }
    const asked = { ...about(brief_, {}), ...todoFor(brief_, openTroubles(brief_, new Set())) }
    expect(asked).toMatchObject({ kind: 'ask', state: 'ready', detail: expect.stringMatching(/^Check the published track lengths: .*0:12$/) })
    expect(run(asked, [brief_])).toEqual(['ready', ''])
    expect(run(asked, [{ ...brief_, fine: ['short'] }])).toEqual(['done', 'They’re the right length'])
  })
})

describe('an album that is there twice', () => {
  const OTHER = 'OST/1999 - Harbour'
  const [one, two] = [album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 3), album(OTHER, 'Ann Lee', 'Harbour', '1999', 3, { kbps: 192 })]
  const more = [1, 2, 3, 4].flatMap((n) => album(`Album/Bo/200${n} - No ${n}`, 'Bo', `No ${n}`, `200${n}`, n + 3))
  it('loses the copy that was to go, and the job is done, with its row still in Notion or not', async () => {
    for (const row of [undefined, 'row']) {
      for (const both of [true, false]) {
        const had = (await read([...one, ...(both ? two : []), ...more])).library
        const lib = { ...had, albums: had.albums.map((a) => ({ ...a, notionId: row && `${row} ${a.id}` })), todos: [about(at(had, HARBOUR), { kind: 'remove' })] }
        const now = (await read([...(both ? two : []), ...more], lib, '2027-01-03')).library
        expect([row, both, now.todos[0].state, now.todos[0].result]).toEqual([row, both, 'done', 'Off the player'])
      }
    }
  })
  it('is not asked to lose both: the better one stays', async () => {
    const { library: lib } = await read([...one, ...two, ...more])
    const twice = twiceOver(lib.albums)
    const pair = [at(lib, HARBOUR), at(lib, OTHER)]
    expect(flags(lib, HARBOUR)).toContain('twice')
    expect(fixable(lib.albums, lib.albums, twice).map((a) => a.folder)).toEqual([OTHER])
    // A job names the copy it is about.
    expect(pair.map((a) => askedFor(a, [about(pair[1], { kind: 'remove' })]).length)).toEqual([0, 1])
  })
})

describe('new music, before it goes on', () => {
  const player = async (o = {}) => (await read(album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 4, o))).library.albums
  const arrive = async (files: SourceFile[], albums: Album[]) => { const { arrivals } = await readArrivals(files); return arrivals.map((a) => ({ a, c: compare(a, albums) })) }
  const state = (c: ReturnType<typeof compare>, id: string) => c.checks.find((x) => x.id === id)?.state

  it('lets those that pass go on the list together', async () => {
    const { library } = await read(album('Album/Vera Lund/1998 - Choirboys', 'Vera Lund', 'Choirboys', '1998', 3, { kbps: 128 }))
    const found = (await readArrivals([
      ...album('one', 'Ann Lee', 'New One', '2001', 3), ...album('two', 'Bo', 'New Two', '2002', 3), ...album('better', 'Vera Lund', 'Choirboys', '1998', 3),
      ...album('low', 'Cy', 'Low', '2003', 3, { kbps: 128 }), ...album('twin a', 'Di', 'Twin', '2004', 3), ...album('twin b', 'Di', 'Twin', '2004', 3), ...album('no year', 'Ed', 'Yearless', '', 3),
    ])).arrivals
    const names = (free: number, dull: string[] = []) => weigh(found, library, free, dull).rows.filter((x) => x.ok).map((x) => x.a.source).sort()
    expect(names(1e9)).toEqual(['better', 'one', 'two'])
    expect(names(1e9, [found.find((a) => a.source === 'one')!.id])).toEqual(['better', 'two'])
    const each = weigh(found, library, 1e9).rows.find((x) => x.a.source === 'one')!.bytes
    expect(names(each * 1.5)).not.toContain('two')
    // Low, twice there and without a year: those are yours to decide.
    expect(weigh(found, library, 1e9).rows.filter(undecided).map((x) => x.a.source).sort()).toEqual(['low', 'no year', 'twin a', 'twin b'])
  })
  it('tells a new album from a better copy, a worse one and the missing tracks', async () => {
    const low = await player({ kbps: 128 })
    const holes = await player({ skip: [2] })
    const [fresh] = await arrive(album('new', 'Cy', 'Fresh', '2020', 3), low)
    expect(fresh.c).toMatchObject({ verdict: 'new', kind: 'add', onPlayer: null })
    const [up] = await arrive(album('new', 'Ann Lee', 'Harbour', '1999', 4), low)
    expect(up.c).toMatchObject({ verdict: 'better', kind: 'replace' })
    const [down] = await arrive(album('new', 'Ann Lee', 'Harbour', '1999', 4, { kbps: 128 }), await player())
    expect(down.c.verdict).toBe('worse')
    const [same] = await arrive(album('new', 'Ann Lee', 'Harbour', '1999', 4), await player())
    expect(same.c.verdict).toBe('same')
    const [fill] = await arrive(album('new', 'Ann Lee', 'Harbour', '1999', 4, { skip: [1, 3, 4] }), holes)
    expect(fill.c).toMatchObject({ verdict: 'fills', kind: 'fill' })
  })
  it('won’t call it a replacement when tracks are short or absent', async () => {
    const low = await player({ kbps: 128 })
    const [absent] = await arrive(album('new', 'Ann Lee', 'Harbour', '1999', 4, { skip: [4] }), low)
    expect(state(absent.c, 'whole')).toBe('bad')
    const [longer] = await arrive(album('new', 'Ann Lee', 'Harbour', '1999', 4, { each: (i) => (i === 2 ? { secs: 100 } : {}) }), low)
    expect(state(longer.c, 'lengths')).toBe('look')
    const [cut] = await arrive(album('new', 'Ann Lee', 'Harbour', '1999', 4, { each: (i) => (i === 2 ? { part: 0.3 } : {}) }), low)
    expect(state(cut.c, 'cut')).toBe('bad')
  })
  it('asks for the name the tags don’t give, and points at an earlier first release', async () => {
    const [nameless] = await arrive(album('new', 'Ann Lee', 'Harbour', '1999', 2, { year: '' }), [])
    expect(nameless.c.checks.find((c) => c.id === 'named')).toMatchObject({ state: 'bad', detail: expect.stringContaining('year') })
    const [reissue] = await arrive(album('new', 'Ann Lee', 'Harbour', '2015', 2, { first: '1999' }), [])
    expect(reissue.c.checks.find((c) => c.id === 'named')).toMatchObject({ state: 'look', detail: expect.stringContaining('1999') })
  })
})

describe('the words for the skill', () => {
  it('carries every decision, and nothing that isn’t ready', () => {
    const text = brief([
      todo({ source: 'dl/harbour' }),
      todo({ kind: 'replace', title: 'Low', folder: 'Album/Ann Lee/2001 - Low', was: 'MP3 128, 3 tracks (low, 128)', detail: "The 2015 remaster\n\n From Bo" }),
      todo({ state: 'looking', title: 'Not yet' }),
      todo({ kind: 'remove', title: 'Off', folder: 'Album/Ann Lee/2002 - Off', was: 'MP3 320, 3 tracks (top, 320)', dropped: true }),
    ])
    expect(text).toContain('1. Add Ann Lee, Harbour (1999)\n   artist: Ann Lee\n   album: Harbour\n   category: Album\n   new files: "dl/harbour" in the music folder')
    expect(text).toContain('2. Replace Ann Lee, Low (1999)\n   new files: in the music folder\n   on the player: "Album/Ann Lee/2001 - Low", now MP3 128, 3 tracks\n   note: The 2015 remaster. From Bo')
    expect(text).not.toMatch(/Not yet|Off/)
    expect(shoppingList([todo({ state: 'looking' })])).toBe('Ann Lee, Harbour (1999): Look for FLAC, or MP3 at 320. 192 will do, 128 and 160 won’t.')
  })
})

describe('the folder that was picked', () => {
  const f = (p: string) => Object.assign(new File(['x'], p.split('/').at(-1)!), { webkitRelativePath: p })
  it('is the player whether or not the browser gives the drive a name', () => {
    expect(fromList([f('MUSIC/Album/A/1.mp3')]).files[0].path).toBe('Album/A/1.mp3')
    expect(fromList([f('Album/A/1.mp3')]).files[0].path).toBe('Album/A/1.mp3')
    expect(notThePlayer(fromList([f('MUSIC/Album/A/1.mp3')]))).toBeNull()
    expect(notThePlayer(fromList([f('Pictures/a.jpg')]))).toContain('doesn’t look like the player')
    expect(notThePlayer({ name: 'Album', files: [], alive: async () => true })).toContain('only its Album folder')
  })
})

describe('what was put right in between', () => {
  it('names a job that is done and an album that is in order, whoever did it', async () => {
    const REEDS = 'Album/Ann Lee/2002 - Reeds'
    const player = (kbps: number, skip: number[]) => [...album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 3, { kbps }), ...album(REEDS, 'Ann Lee', 'Reeds', '2002', 4, { skip })]
    const first = (await read(player(128, [2]))).library
    const low = first.albums.find((a) => a.folder === HARBOUR)!
    const before = { ...first, todos: [todo({ kind: 'replace', folder: HARBOUR, title: 'Harbour', artist: 'Ann Lee', was: wasOf(low) })] }
    expect(sortedOut(before, (await read(player(128, [2]), before)).library)).toEqual([])
    // Only one of the two was ever on the list.
    expect(sortedOut(before, (await read(player(320, []), before)).library)).toEqual(['Harbour', 'Reeds'])
  })
})

describe('files Chrome hides', () => {
  const C = 'Album/Ann Lee/2004 - Dots'
  const tag = (n: number, title: string) => ({ title, artist: 'Ann Lee', albumArtist: 'Ann Lee', album: 'Dots', year: '2004', track: String(n), cover: true, secs: 60 + n })
  const plain = [1, 2, 4].map((n) => fileAt(`${C}/0${n} - Song ${n}.mp3`, mp3(tag(n, `Song ${n}`))))
  const odd = [3, 5].map((n) => fileAt(`${C}/0${n} - to\u0081c ${n}.mp3`, mp3(tag(n, `to\u0081c ${n}`))))
  const quick = async (files: SourceFile[], heard: Parameters<typeof scanPlayer>[1]) => scanPlayer(files, heard, {}, false)

  it('knows them by their names, and leaves real letters alone', () => {
    expect(['to\u0081c.mp3', 'a\u200bb.mp3', 'a\u00adb.mp3'].every(hidesFile)).toBe(true)
    expect(['Ștefan’s Room….mp3', '山と海.mp3', 'می\u200cخواهم.mp3', 'a~b %.mp3'].some(hidesFile)).toBe(false)
    expect([broken('to\u0081c'), broken('one\ntwo'), broken('…'), broken(undefined)]).toEqual([true, false, false, false])
  })
  it('flags them when everything is read, and keeps them through a quick reading', async () => {
    const first = await quick(plain, {})
    expect(first.albums[0].missing).toEqual(['3'])
    const all = await scanPlayer([...plain, ...odd], first.heard)
    expect(all.albums[0]).toMatchObject({ missing: [], tagTrouble: ['Broken characters in the tags of 2 of 5 tracks', 'Broken characters in 2 file names: track 3, track 5'] })
    const later = await quick(plain, all.heard)
    expect(later.albums).toEqual(all.albums)
    expect((await quick(plain, later.heard)).albums).toEqual(all.albums)
  })
  it('lets them go once they are renamed, retagged, taken off, or the card is another', async () => {
    const { heard } = await scanPlayer([...plain, ...odd], {})
    const renamed = [fileAt(`${C}/03 - to….mp3`, mp3(tag(3, 'to…'))), fileAt(`${C}/05 - to… 5.mp3`, mp3(tag(5, 'to… 5')))]
    expect((await quick([...plain, ...renamed], heard)).albums[0]).toMatchObject({ missing: [], tagTrouble: [], tracks: { length: 5 } })
    expect((await scanPlayer(plain, heard)).albums[0].tracks).toHaveLength(3)
    expect((await quick(album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 2), heard)).albums).toHaveLength(1)
  })
})
