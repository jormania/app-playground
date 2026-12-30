// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EMPTY, type Album, type Library, type Todo } from '../domain'
import { albumFromPage, factProps } from '../store/schema'
import { compare, readArrivals } from './arrivals'
import { readAudio, type AudioFacts } from './audio'
import { album } from './audio/fixtures/make'
import { pictureFacts } from './audio/picture'
import { brief } from './brief'
import { checklist, openTroubles } from './checks'
import { mergeReading } from './merge'
import { scanPlayer, type Found } from './scan'
import { EVERY, isEvery, pictureTrouble, spillsOf, unfit, unseen } from './shows'
import { everyCover } from './suggest'

const u16 = (n: number) => [n >> 8, n & 255]
/** The start of a JPEG: a colour profile, a thumbnail with its own size inside, then the picture's own size. */
const jpeg = (w: number, h: number, sof = 0xc0, size = 4000) => {
  const thumb = [0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, ...u16(99), ...u16(99), 3]
  const b = new Uint8Array(size)
  b.set([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...Array(14).fill(0), 0xff, 0xe1, ...u16(thumb.length + 2), ...thumb, 0xff, sof, 0, 17, 8, ...u16(h), ...u16(w), 3])
  return b
}
const facts = (b: Uint8Array) => pictureFacts(async (at, n) => b.subarray(at, at + n), b.length)

describe('a cover’s own first bytes', () => {
  it('tell its size and how it was saved, past a thumbnail with a size of its own', async () => {
    expect(await facts(jpeg(1400, 1200))).toEqual({ kind: 'jpeg', w: 1400, h: 1200, bytes: 4000 })
    expect((await facts(jpeg(500, 500, 0xc2)))!.kind).toBe('progressive')
    expect(await facts(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 1, 0x90, 0, 0, 1, 0x2c]))).toEqual({ kind: 'png', w: 400, h: 300, bytes: 24 })
  })
  it('claim nothing when they can’t be made out', async () => {
    expect(await facts(new Uint8Array(500).fill(7))).toBeNull()
    expect(await facts(new Uint8Array([0xff, 0xd8, ...Array(200).fill(1)]))).toBeNull()
    expect(await facts(jpeg(1400, 1400).slice(0, 30))).toBeNull()
  })
  it('show on the player up to 600 × 600, 256 KB and an ordinary JPEG', () => {
    const at = (o: object) => unseen({ kind: 'jpeg', w: 600, h: 600, bytes: 262144, ...o })
    expect(at({})).toBe('')
    expect(at({ h: 601 })).toBe('600 × 601 pixels, and the player stops at 600 × 600')
    expect(at({ bytes: 300000 })).toBe('293 KB, and the player stops at 256')
    expect(at({ kind: 'progressive' })).toContain('progressive')
    expect(at({ kind: 'png' })).toContain('a PNG')
  })
})

/** The fixture with its tags and its picture swapped for these. */
function flac(comments: string[], picture = jpeg(1400, 1400)) {
  const from = new Uint8Array(readFileSync(new URL('./audio/fixtures/cover.flac', import.meta.url)))
  const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
  const le = (n: number) => u32(n).reverse()
  const text = (s: string) => [...new TextEncoder().encode(s)]
  const block = (kind: number, body: number[]) => [kind, ...u32(body.length).slice(1), ...body]
  let at = 4
  for (let last = false; !last;) { last = (from[at] & 0x80) !== 0; at += 4 + (from[at + 1] << 16) + (from[at + 2] << 8) + from[at + 3] }
  const head = [
    ...from.slice(0, 4), 0, ...from.slice(5, 42),
    ...block(4, [...le(1), 65, ...le(comments.length), ...comments.flatMap((c) => [...le(text(c).length), ...text(c)])]),
    ...block(0x86, [...u32(3), ...u32(10), ...text('image/jpeg'), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(picture.length), ...picture]),
  ]
  return new Blob([new Uint8Array([...head, ...from.slice(at)])])
}
const heard = (all: AudioFacts[]) => Object.fromEntries(all.map(({ codec, sound, tags, pic, over }, i) => [`Album/Ann/1999 - H/0${i + 1} - S.flac`, { size: 1, mtime: 1, codec, sound, tags, pic, over }])) as never

describe('a FLAC the player trips over', () => {
  it('says so of its cover, its track number and its long tags', async () => {
    const long = 'x'.repeat(128)
    const one = await readAudio(flac([`TITLE=${long}`, 'TRACKNUMBER=1/12', 'ARTIST=Ann']), 'a.flac')
    expect(one.pic).toEqual({ kind: 'jpeg', w: 1400, h: 1400, bytes: 4000 })
    expect(one.over).toEqual(['track', 'title'])
    const two = await readAudio(flac(['TITLE=Short', 'TRACKNUMBER=104', 'TRACKTOTAL=120'], jpeg(500, 500)), 'b.flac')
    expect(two.over).toBeUndefined()
    const all = heard([one, two])
    expect(pictureTrouble(Object.keys(all), all)).toBe('On 1 of 2 tracks the cover is 1400 × 1400 pixels, and the player stops at 600 × 600')
    expect(spillsOf(Object.keys(all), all)).toEqual(['Track numbers like “1/12” in 1 of 2 files, which the player mixes up with the year', 'Too long for the player: the title of track 1'])
  })
})

const HARBOUR = 'Album/Ann Lee/1999 - Harbour'
const day = (d: string) => new Date(`${d}T12:00:00`)
const PIC = 'The cover is 1400 × 1400 pixels, and the player stops at 600 × 600'
const scanned = async (picture?: string): Promise<Found> => {
  const f = await scanPlayer([...album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 4), ...album('Album/Bo/2001 - Low', 'Bo', 'Low', '2001', 4)], {})
  return { ...f, albums: f.albums.map((a) => ({ ...a, ...(picture ? { picture } : {}) })) }
}
const whole = (lib: Library): Todo => ({ ...everyCover(lib.albums.length), id: 'e', added: '2026-12-30', doneOn: null, result: '' }) as Todo

describe('what the player can’t show', () => {
  it('is one thing to look at on the album, and none in new music, which the skill makes fit', async () => {
    const a = mergeReading(EMPTY, await scanned(PIC), day('2026-12-30')).library.albums[0]
    expect(openTroubles(a, new Set()).map((c) => [c.id, c.label, c.detail])).toEqual([['picture', 'The player can’t show the cover', PIC]])
    expect(checklist({ ...a, picture: undefined }).find((c) => c.id === 'picture')).toMatchObject({ state: 'ok', label: 'The cover fits the player' })
    const { arrivals } = await readArrivals(album('New', 'Cy', 'Fresh', '2010', 3))
    expect(compare(arrivals[0], []).checks.map((c) => c.id)).not.toContain('picture')
  })
  it('isn’t news about a hundred albums the first time it is looked for, but Notion hears of it', async () => {
    const before = mergeReading(EMPTY, await scanned(), day('2026-12-29')).library
    const old: Library = { ...before, rules: 2, albums: before.albums.map((a) => ({ ...a, sent: true }) as Album) }
    const first = mergeReading(old, await scanned(PIC), day('2026-12-30'))
    expect(first.reading.changed).toEqual([])
    expect(first.library.albums.map((a) => a.picture)).toEqual([PIC, PIC])
    // From then on it is an ordinary fact, which goes as it came.
    const next = mergeReading(first.library, await scanned(), day('2026-12-31'))
    expect(next.library.albums.map((a) => a.picture)).toEqual([undefined, undefined])
  })
  it('is one job for the whole player, done when no album is left with it', async () => {
    const lib = mergeReading(EMPTY, await scanned(PIC), day('2026-12-30')).library
    const job = whole(lib)
    expect(isEvery(job)).toBe(true)
    expect(job).toMatchObject({ title: EVERY, detail: '2 albums', state: 'ready' })
    expect(brief([job])).toContain('1. Fit the covers and track numbers of every album on the player\n   ref: e')
    const still = mergeReading({ ...lib, todos: [job] }, { ...(await scanned(PIC)), albums: (await scanned(PIC)).albums.map((a, i) => (i ? a : { ...a, picture: undefined })) }, day('2026-12-31'))
    expect(still.library.todos[0].state).toBe('ready')
    const after = mergeReading(still.library, await scanned(), day('2026-12-31'))
    expect(after.library.todos[0].state).toBe('done')
    expect(after.library.albums.some(unfit)).toBe(false)
  })
  it('goes to Notion and back', async () => {
    const a = { ...mergeReading(EMPTY, await scanned(PIC), day('2026-12-30')).library.albums[0], spills: ['Track numbers like “1/12” in every file, which the player mixes up with the year'] }
    const sent = factProps(a, ['picture', 'tags']) as Record<string, any>
    const properties = Object.fromEntries(Object.entries(sent).map(([k, v]) => [k, v.rich_text ? { rich_text: v.rich_text.map((t: any) => ({ plain_text: t.text.content })) } : v]))
    const back = albumFromPage({ id: 'p', properties } as never)!.album
    expect(back.picture).toBe(PIC)
    // The other device can't tell the two kinds of tag trouble apart, and has no need to.
    expect(back.tagTrouble).toEqual(a.spills)
    expect(unfit({ ...back, picture: undefined })).toBe(true)
  })
})
