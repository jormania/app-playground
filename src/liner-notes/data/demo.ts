import type { Album, Category, Library, PastReading, Published, Todo, Track } from '../domain'
import type { Arrival } from '../lib/arrivals'
import { dayOf, mergeReading, wasOf } from '../lib/merge'
import type { Found, FoundAlbum } from '../lib/scan'

/**
 * An invented player: the artists, albums and songs are made up. It has one of every trouble, and it moves:
 * reading it again finds what "the skill" did meanwhile, so the whole round can be tried without a cable.
 */
type Kind = 'f16' | 'f24' | '320' | 'v0' | '192' | '128'
const KIND: Record<Kind, Pick<Track, 'codec' | 'kbps' | 'vbr' | 'hz' | 'bits'>> = {
  f16: { codec: 'flac', kbps: 912, vbr: true, hz: 44100, bits: 16 }, f24: { codec: 'flac', kbps: 2840, vbr: true, hz: 96000, bits: 24 },
  320: { codec: 'mp3', kbps: 320, vbr: false, hz: 44100, bits: null }, v0: { codec: 'mp3', kbps: 246, vbr: true, hz: 44100, bits: null },
  192: { codec: 'mp3', kbps: 192, vbr: false, hz: 44100, bits: null }, 128: { codec: 'mp3', kbps: 128, vbr: false, hz: 44100, bits: null },
}
interface Twist { missing?: number[]; cut?: number; short?: number; mixed?: Kind; tags?: string[]; noCover?: true; picture?: string }
type Row = [folder: string, genre: string, kind: Kind, tracks: number, twist?: Twist]

const ROWS: Row[] = [
  ['Album/Cold Orchard/1994 - Frost Dates', 'Dream pop', '320', 11],
  ['Album/Cold Orchard/1996 - Windfall', 'Dream pop', 'f16', 10, { picture: 'The cover is 1400 × 1400 pixels, and the player stops at 600 × 600' }],
  ['Album/Cold Orchard/1999 - The Long Row', 'Dream pop', '128', 12],
  ['Album/Hollis Ferriter/2011 - Slow Lamps', 'Ambient', 'f24', 7],
  ['Album/Hollis Ferriter/2014 - Eight Rooms', 'Ambient', 'f24', 8, { short: 3 }],
  ['Album/Hollis Ferriter/2019 - Tide Tables', 'Ambient', 'f16', 6],
  ['Album/Ilse Korrin/2003 - Paper Moons', 'Electronic', '320', 13],
  ['Album/Ilse Korrin/2006 - Glasshouse', 'Electronic', '320', 12, { missing: [4, 9] }],
  ['Album/Ilse Korrin/2010 - Signal Garden', 'Electronic', 'v0', 11],
  ['Album/Marlow Vane/1988 - Kerosene Sundays', 'Indie rock', '320', 14],
  ['Album/Marlow Vane/1989 - Tin Parade', 'Indie rock', '320', 15],
  ['Album/Marlow Vane/1991 - Motel Weather', 'Indie rock', '320', 13, { cut: 6 }],
  ['Album/Marlow Vane/1995 - Ordinary Thunder', 'Indie rock', '192', 12],
  ['Album/Northbound Radio/1979 - Entertainments', 'Post-punk', 'f16', 12],
  ['Album/Northbound Radio/1981 - Hard Shoulder', 'Post-punk', '320', 10, { mixed: '192' }],
  ['Album/Paper Harbour/2001 - Lantern Season', 'Folk', '320', 9],
  ['Album/Paper Harbour/2004 - Breakwater', 'Folk', '320', 10],
  ['Album/Paper Harbour/2012 - Salt Letters', 'Folk', 'f16', 11],
  ['Album/Quill & Ember/2008 - Small Hours Atlas', 'Hip-hop', '320', 16],
  ['Album/Quill & Ember/2011 - Second Pressing', 'Hip-hop', '320', 14, { tags: ['2 album names: Second Pressing / Second Pressing (Disc 1)'] }],
  ['Album/Tessera/1997 - Kaleidos', 'Electronic', 'v0', 10],
  ['Album/Tessera/2000 - Night Bus Suite', 'Electronic', '320', 11],
  ['Album/Tessera/2002 - Fold', 'Electronic', '320', 9, { noCover: true }],
  ['Album/The Quiet Ferries/2007 - Low Water', 'Modern classical', 'f24', 6],
  ['Album/The Quiet Ferries/2011 - Requiem for a Lighthouse', 'Modern classical', 'f24', 5],
  ['Album/The Quiet Ferries/2015 - Northern Interiors', 'Modern classical', 'f16', 9],
  ['Album/Vera Lund/1990 - Attic Songs', 'Singer-songwriter', '320', 12],
  ['Album/Vera Lund/1994 - Under the Stairs', 'Singer-songwriter', '320', 12],
  ['Album/Vera Lund/1998 - Choirboys', 'Singer-songwriter', '128', 12],
  ['OST/Saturn Diner/1998 - First Course', 'Soundtrack', '320', 17, { picture: 'The cover is a progressive JPEG, and the player only opens the ordinary kind' }],
  ['OST/Saturn Diner/1999 - Refills', 'Soundtrack', '320', 18],
  ['OST/Saturn Diner/1999 - Closing Time', 'Soundtrack', '192', 15, { missing: [15] }],
  ['OST/1982 - Rain on Sector Nine', 'Soundtrack', 'f16', 12],
  ['OST/2004 - The Cartographer’s Daughter', 'Soundtrack', '320', 21],
]

const A = ['Slow', 'Paper', 'Winter', 'Second', 'Copper', 'Night', 'Glass', 'Borrowed', 'Quiet', 'Northern', 'Hollow', 'Yellow', 'Late', 'Salt', 'Open', 'Distant', 'Velvet', 'Broken', 'Harbour', 'Small']
const B = ['Signals', 'Window', 'Ferry', 'Weather', 'Rooms', 'Letters', 'Engine', 'Garden', 'Static', 'Lights', 'Bridge', 'Morning', 'Orchard', 'Stairs', 'Radio', 'Tide', 'Ribbon', 'Machine', 'Season', 'Ghosts']
/** The same name gives the same numbers, on every device. */
function dice(seed: string) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296 } }

function tracksOf(name: string, kind: Kind, n: number, x: Twist = {}): Track[] {
  const roll = dice(name)
  const ambient = /Ferriter|Ferries/.test(name)
  const [a, b] = [Math.floor(roll() * 20), Math.floor(roll() * 20)]
  return Array.from({ length: n }, (_, i) => i + 1).flatMap((no): Track[] => {
    const title = `${A[(a + no * 7) % 20]} ${B[(b + no * 3) % 20]}`
    const long = Math.round((ambient ? 260 : 150) + roll() * (ambient ? 420 : 160))
    if (x.missing?.includes(no)) return []
    const k = KIND[x.mixed && no % 5 === 0 ? x.mixed : kind]
    const secs = x.cut === no ? Math.round(long * 0.42) : x.short === no ? 14 : long
    // Thrown either way, so a FLAC of an album has the lengths its MP3 has.
    const spread = 0.86 + roll() * 0.28
    const kbps = k.vbr ? Math.round(k.kbps * spread) : k.kbps
    return [{ ...k, kbps, file: `${String(no).padStart(2, '0')} - ${title}.${k.codec}`, disc: 1, no, title, secs, bytes: Math.round((secs * kbps * 1000) / 8), ...(x.cut === no ? { cutFrom: long } : {}) }]
  })
}
function made([folder, genre, kind, n, x = {}]: Row): FoundAlbum {
  const [category, ...rest] = folder.split('/')
  const [year, title] = [rest.at(-1)!.slice(0, 4), rest.at(-1)!.slice(7)]
  const tracks = tracksOf(folder, kind, n, x)
  return {
    folder, category: category as Category, artist: rest.length > 1 ? rest[0] : folder.includes('Sector') ? 'Emil Vantor' : 'Rosa Lindqvist', title, year, genre, tracks,
    missing: (x.missing ?? []).map(String), tagTrouble: x.tags ?? [], hasCover: !x.noCover, ...(x.picture ? { picture: x.picture } : {}), bytes: tracks.reduce((s, t) => s + t.bytes, 400_000),
  }
}
const found = (rows: Row[]): Found => { const albums = rows.map(made); return { albums, unreadable: [], bytes: albums.reduce((s, a) => s + a.bytes, 0), heard: {}, covers: new Map() } }

/** What the second reading finds: a better copy, a new album, the missing tracks, and something new to look at. */
const LATER: Row[] = [
  ...ROWS.map((r): Row => r[0].endsWith('The Long Row') ? [r[0], r[1], 'f16', 12] : r[0].endsWith('Glasshouse') ? [r[0], r[1], r[2], r[3]] : r),
  ['Album/Tessera/2005 - Afterimage', 'Electronic', '320', 10, { missing: [7] }],
]
const ago = (now: Date, days: number) => { const d = new Date(now); d.setDate(d.getDate() - days); return d }

export function buildDemo(now = new Date()): Library {
  const first = mergeReading({ albums: [], todos: [], reading: null }, found(ROWS.filter((r) => !/Saturn Diner|Kaleidos/.test(r[0]))), ago(now, 60)).library
  const { library, reading } = mergeReading(first, found(ROWS), ago(now, 4))
  const at = (title: string) => library.albums.find((a) => a.title === title)!
  const about = (a: Album, o: Pick<Todo, 'id' | 'kind' | 'state'> & Partial<Todo>): Todo => ({
    artist: a.artist, title: a.title, year: a.year, category: a.category, folder: a.folder, source: '', detail: '', was: wasOf(a), added: dayOf(ago(now, 3)), doneOn: null, result: '', ...o,
  })
  const todos: Todo[] = [
    about(at('The Long Row'), { id: 'demo-1', kind: 'replace', state: 'ready', source: 'Cold Orchard - The Long Row (FLAC)' }),
    about(at('Glasshouse'), { id: 'demo-2', kind: 'fill', state: 'ready', source: 'glasshouse missing', detail: 'Tracks 4, 9 not there' }),
    { ...about(at('Fold'), { id: 'demo-3', kind: 'add', state: 'ready', source: 'Tessera - Afterimage' }), title: 'Afterimage', year: '2005', folder: '', was: '' },
    about(at('Choirboys'), { id: 'demo-4', kind: 'replace', state: 'looking', detail: 'The 2015 remaster if there is one' }),
    { ...about(at('Kaleidos'), { id: 'demo-5', kind: 'add', state: 'done', doneOn: dayOf(ago(now, 4)), result: 'On the player: MP3 variable, about 244' }), added: dayOf(ago(now, 9)) },
    // Tried by the skill, and handed back with its reason.
    about(at('Hard Shoulder'), { id: 'demo-6', kind: 'replace', state: 'ready', source: 'Hard Shoulder new', said: { how: 'files', at: ago(now, 1).toISOString(), text: 'The new files are MP3 192 throughout. That is no better than what is on the player, so it was left as it is.' } }),
  ]
  const own = (a: Album): Album => ({ ...a, unsent: undefined, note: a.title === 'Slow Lamps' ? 'Best on the big headphones.' : '', fine: a.title === 'Eight Rooms' ? ['short'] : [] })
  const past: PastReading[] = [
    { at: reading.at, albums: library.albums.length, bytes: library.albums.reduce((s, a) => s + a.bytes, 0), added: ['Tessera, Kaleidos', 'Saturn Diner, First Course', 'Saturn Diner, Refills', 'Saturn Diner, Closing Time'], changed: [], gone: [], done: ['Kaleidos'] },
    { at: ago(now, 60).toISOString(), albums: first.albums.length, bytes: first.albums.reduce((s, a) => s + a.bytes, 0), first: true, added: [], changed: [], gone: [], done: [] },
  ]
  return { albums: library.albums.map(own), todos, reading, past }
}
/** The demo's player, as "Read the player" finds it. */
export const demoFound = (): Found => found(LATER)

/** What an invented catalogue says of an invented album. One has a last track that the player lacks, which only a published list can tell. */
export function demoPublished(a: Pick<Album, 'title' | 'folder' | 'tracks'>, on: string): Published {
  const row = [...ROWS, ...LATER].find((r) => r[0] === a.folder)
  if (!row) return { on, id: '', tracks: [] }
  const more = a.title === 'Breakwater' ? 1 : 0
  const whole = tracksOf(row[0], row[2], row[3])
  const here = new Map(a.tracks.map((t) => [t.no, t]))
  const list = whole.map((t) => ({ disc: 1, no: t.no!, title: t.title, secs: (!here.get(t.no)?.cutFrom && here.get(t.no)?.secs) || t.secs }))
  return { on, id: '0', tracks: more ? [...list, { disc: 1, no: list.length + 1, title: 'Harbour Lights Out', secs: 297 }] : list }
}

/** What is in the demo's music folder: a better copy, a worse one, a new one with something wrong and one with nothing. */
export function demoArrivals(): Arrival[] {
  const make = (source: string, row: Row, o: Partial<Arrival> = {}): Arrival => { const a = made(row); return { id: source, source, artist: a.artist, title: a.title, year: a.year, originalYear: '', category: a.category, tracks: a.tracks, missing: a.missing, tagTrouble: a.tagTrouble, hasCover: a.hasCover, files: [], ...o } }
  const same = (row: Row, folder: string): Partial<Arrival> => ({ tracks: tracksOf(folder, row[2], row[3], row[4]) })
  const choir: Row = ['Album/Vera Lund/1998 - Choirboys', 'Singer-songwriter', 'f16', 12]
  const thunder: Row = ['Album/Marlow Vane/1995 - Ordinary Thunder', 'Indie rock', '128', 12]
  return [
    make('Choirboys FLAC', choir, same(choir, choir[0])),
    make('Hollis Ferriter - Meridian', ['Album/Hollis Ferriter/2023 - Meridian', 'Ambient', '320', 7, { cut: 5 }], { originalYear: '2021' }),
    make('ordinary thunder', thunder, same(thunder, thunder[0])),
    make('Hollis Ferriter - Low Lamps', ['Album/Hollis Ferriter/2024 - Low Lamps', 'Ambient', '320', 8, { missing: [6] }]),
  ]
}
