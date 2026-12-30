import { VARIOUS, type Album, type Category, type Kind, type Library, type Todo, type Track } from '../domain'
import { foldText } from '../../shared/text'
import { yearOf, type Picture } from './audio'
import { absent as holes, checklist, clock, missingWords, shortOnes, type Check } from './checks'
import { albumFor, albumKey, folderKey, sameAlbum, wasOf } from './merge'
import { isCategory, sameKey } from './names'
import { albumTier, better, formatOf, meanKbps } from './quality'
import { albumFolder, hearAll, tagTrouble, tracksOf, type HeardBefore, type Hearing } from './scan'
import { NARROW } from './room'
import type { SourceFile } from './source'
import { needsFiles, type NewTodo } from './suggest'
import { gb, plural } from './words'

/** New music in the laptop's music folder, before it goes anywhere: one release each, as the skill's own script groups them. */
export interface Arrival {
  /** Its folder and album tag: the same release at the next check, whatever you wrote over its names. */
  id: string
  /** The folder inside the music folder; '' for files lying loose in it. */
  source: string
  artist: string
  title: string
  year: string
  /** The first release's year, where the tags give another: folders carry that one. */
  originalYear: string
  category: Category
  tracks: Track[]
  missing: string[]
  tagTrouble: string[]
  hasCover: boolean
  unread?: string[]
  files: SourceFile[]
  cover?: () => Promise<Picture | null>
}

const distinct = (xs: (string | undefined)[]) => [...new Set(xs.map((x) => x?.trim()).filter((x): x is string => !!x))]
const one = (xs: (string | undefined)[]) => { const d = distinct(xs); return d.length === 1 ? d[0] : '' }

/** Series that are compilations whoever curates a volume (29 December 2026: Late Night Tales always goes to VA). */
export const COMPILATION_SERIES = /^\s*(late ?night ?tales|dj-?kicks|back to mine|fabric(live)?|global underground|kitsun[eé] maison|caf[eé] del mar|buddha[- ]bar)\b/i
/**
 * A compilation series' album still waiting to go to the player under Album goes under VA (29 December 2026, the
 * owner's word: Late Night Tales always goes to VA). Only what the skill hasn't been given or answered: an album
 * put back where it was keeps its folder. The same library when nothing changes.
 */
export function seriesToVA(lib: Library): Library {
  const moves = (t: Todo) => t.kind === 'add' && t.category === 'Album' && !t.folder && !t.said && !t.doneOn && !t.dropped
    && (COMPILATION_SERIES.test(t.title) || /late ?night ?tales/i.test(t.artist))
  if (!lib.todos.some(moves)) return lib
  return { ...lib, todos: lib.todos.map((t) => (moves(t) ? { ...t, category: 'VA' as const, unsent: true as const } : t)) }
}
/** A track's own artist without its guests: "Ann feat. Bo" and "Ann (with Bo)" are Ann's. */
export const leadArtist = (s: string) => foldText(s.replace(/\s*[([](feat|ft|featuring|with)\b.*$/i, '').replace(/\s+(feat\.?|ft\.?|featuring|with|vs\.?)\s+.*$/i, '')).replace(/[^\p{L}\p{N}]+/gu, '')
/**
 * Many artists, few of them the album's own: a curator's mix (Bonobo's Late Night Tales) as much as a label's sampler.
 * Four tracks or more, three lead artists or more, and the album's artist (its album artist, else the most frequent) leading
 * fewer than half. One artist's record with guests, or a split of two, stays an album.
 */
export function manyArtists(tags: { artist?: string; albumArtist?: string }[]): boolean {
  const leads = tags.map((t) => leadArtist(t.artist ?? '')).filter(Boolean)
  if (leads.length < 4 || new Set(leads).size < 3) return false
  const named = distinct(tags.flatMap((t) => (t.albumArtist ?? '').split(/[;,/]/))).map(leadArtist).filter(Boolean)
  const counts = new Map<string, number>(); for (const l of leads) counts.set(l, (counts.get(l) ?? 0) + 1)
  const own = named.length ? named : [[...counts].sort((a, b) => b[1] - a[1])[0][0]]
  return leads.filter((l) => own.some((o) => l.includes(o) || o.includes(l))).length * 2 < leads.length
}

/**
 * The skill's guess, by the same signs: genre and title words, or a conductor and a work; then a compilation: the
 * compilation flag, an album artist of Various Artists or VA, a compilation series (Late Night Tales and its like),
 * many artists and few of them the album's own (`manyArtists`), or, with no album artist, more than two.
 */
export function suggest(tags: { genre?: string; album?: string; conductor?: string; work?: string; artist?: string; albumArtist?: string; compilation?: string }[]): Category {
  const genre = tags.map((t) => t.genre ?? '').join(' ').toLowerCase()
  if (/soundtrack|\bost\b|\bscore\b/.test(`${genre} ${tags.map((t) => t.album ?? '').join(' ').toLowerCase()}`)) return 'OST'
  if (/classical|baroque|opera|symphon|chamber|romantic era/.test(genre) || tags.some((t) => t.conductor || t.work)) return 'Classical'
  if (tags.some((t) => /^\s*1\b/.test(t.compilation ?? '') || /^\s*(various( artists)?|va)\s*$/i.test(t.albumArtist ?? ''))) return 'VA'
  if (tags.some((t) => COMPILATION_SERIES.test(t.album ?? '') || /late ?night ?tales/i.test(t.albumArtist ?? ''))) return 'VA'
  if (manyArtists(tags) || (!tags.some((t) => t.albumArtist?.trim()) && distinct(tags.map((t) => t.artist)).length > 2)) return 'VA'
  return 'Album'
}

/** The folders already filed on the laptop are not new. */
export const alreadyFiled = (name: string) => isCategory(name)

export async function readArrivals(files: SourceFile[], how: Hearing = {}, before: HeardBefore = {}): Promise<{ arrivals: Arrival[]; unreadable: string[]; heard: HeardBefore }> {
  const { heard, unreadable, lost, covers } = await hearAll(files, before, how)
  const groups = new Map<string, string[]>()
  for (const p of Object.keys(heard).sort()) { const k = `${albumFolder(p)}\n${heard[p].tags.album ?? ''}`; groups.set(k, [...(groups.get(k) ?? []), p]) }
  const by = new Map(files.map((f) => [f.path, f]))
  const arrivals = [...groups].map(([key, paths]): Arrival => {
    const source = key.split('\n')[0]
    const tags = paths.map((p) => heard[p].tags)
    const pictured = paths.find((p) => covers.has(p))
    // A folder may hold two releases, and a file that can't be read doesn't say whose it is: then neither is told.
    const alone = [...groups.keys()].filter((k) => k.split('\n')[0] === source).length === 1
    const unread = alone ? lost.filter((p) => albumFolder(p) === source) : []
    const category = suggest(tags)
    return {
      id: key, source,
      artist: one(tags.map((t) => t.albumArtist)) || one(tags.map((t) => t.artist)) || (category === 'VA' ? VARIOUS : ''),
      title: tags[0].album ?? '',
      year: one(tags.map((t) => yearOf(t.date))),
      originalYear: one(tags.map((t) => yearOf(t.originalDate))),
      category,
      ...tracksOf(source, paths, heard, unread),
      unread: unread.map((p) => (source ? p.slice(source.length + 1) : p)),
      tagTrouble: tagTrouble(paths, heard),
      hasCover: !!pictured || files.some((f) => albumFolder(f.path) === source && /\.(jpe?g|png|webp)$/i.test(f.path)),
      files: paths.map((p) => by.get(p)!),
      cover: pictured ? covers.get(pictured) : undefined,
    }
  })
  return { arrivals, unreadable, heard }
}

export type Verdict = 'new' | 'better' | 'fills' | 'same' | 'worse'
export const VERDICT: Record<Verdict, string> = {
  new: 'New to your player', better: 'Better than the one you have', fills: 'Has the tracks you’re missing', same: 'No better than the one you have', worse: 'Worse than the one you have',
}
/** A few seconds is another master; more is another song. */
const CLOSE_SECS = 5

type Gap = ReturnType<typeof holes>[number]
const fitsGap = (t: Track, g: Gap) => (g.title ? sameKey(g.title) === sameKey(t.title) && (!g.secs || Math.abs(g.secs - t.secs) <= CLOSE_SECS) : t.no === g.no && (t.disc ?? 1) === g.disc)

export interface Comparison { verdict: Verdict; kind: Kind; onPlayer: Album | null; checks: Check[] }

const sameTrack = (a: Track, b: Track) => sameKey(a.title) === sameKey(b.title) || (a.no !== null && a.no === b.no && a.disc === b.disc && Math.abs(a.secs - b.secs) <= CLOSE_SECS)

/** On the player, but not whole: it stops early, or can't be read. */
const hurtTrack = (p: Album) => { const short = new Set(shortOnes(p).flatMap((x) => (x.published ? [x.t.file] : []))); return (t: Track) => !!t.cutFrom || short.has(t.file) }

/** An arrival against the checklist and against the player. `about`: the album it is known to be for, whatever its tags say. */
export function compare(a: Arrival, albums: Album[], about?: Album): Comparison {
  const here = albums.filter((x) => !x.gone)
  const p = about ?? albumFor({ folder: '', artist: a.artist, title: a.title, year: a.originalYear || a.year, category: a.category }, here) ?? here.find((x) => sameKey(x.title) === sameKey(a.title) && x.tracks.some((t) => a.tracks.some((n) => sameTrack(t, n)))) ?? null
  const checks: Check[] = checklist(a).filter((c) => c.id !== 'twice' && c.id !== 'picture')
  // About an album that is there, its names are known. Only a new one has to bring them.
  if (p) { /* nothing to ask */ } else if (!a.title || !a.artist || !a.year) {
    const no = [!a.artist && 'artist', !a.title && 'title', !a.year && 'year'].filter(Boolean).join(', ')
    checks.push({ id: 'named', label: 'Something is missing from the tags', state: 'bad', detail: `The files don’t say the ${no}. Fill it in below.` })
  } else if (a.originalYear && a.originalYear !== a.year) checks.push({ id: 'named', label: 'This is a later edition', state: 'look', detail: `It’s from ${a.year}, but the album first came out in ${a.originalYear}. Your folders use the first year.` })
  if (!p) return { verdict: 'new', kind: 'add', onPlayer: null, checks }

  const absent = p.tracks.filter((t) => !a.tracks.some((n) => sameTrack(n, t)))
  const hurt = hurtTrack(p)
  const off = p.tracks.filter((t) => !hurt(t)).flatMap((t) => { const n = a.tracks.find((x) => sameTrack(x, t)); return n && Math.abs(n.secs - t.secs) > CLOSE_SECS ? [{ t, n }] : [] })
  const gaps = holes(p)
  // Only some of the album: what isn't there yet, or whole copies of what is cut off.
  const lacks = a.tracks.some((n) => !p.tracks.some((t) => sameTrack(t, n)))
  const mends = p.tracks.filter(hurt).filter((t) => a.tracks.some((n) => sameTrack(t, n) && !n.cutFrom && n.secs > t.secs))
  const fills = (gaps.length > 0 && lacks) || (absent.length > 0 && mends.length > 0 && a.tracks.every((n) => mends.some((t) => sameTrack(t, n))))
  checks.push({
    id: 'whole', label: absent.length && !fills ? 'You’d lose some tracks' : 'Has every track you have now', state: absent.length && !fills ? 'bad' : 'ok',
    detail: absent.length ? (fills ? `Just the missing ones: you have the other ${absent.length} already` : `This one doesn’t have ${absent.slice(0, 4).map((t) => t.title).join(', ')}${absent.length > 4 ? ` and ${absent.length - 4} more` : ''}`) : `All ${p.tracks.length}`,
  })
  checks.push({
    id: 'lengths', label: off.length ? 'The tracks aren’t the same length as yours' : 'Same track lengths as yours', state: off.length ? 'look' : 'ok',
    detail: off.length ? `${off.slice(0, 3).map(({ t, n }) => `${t.title}: ${clock(n.secs)} here, ${clock(t.secs)} there`).join('; ')}${off.length > 3 ? ` and ${off.length - 3} more` : ''}. It may be another version, or cut off.` : `Within ${CLOSE_SECS} seconds of each other`,
    files: off.map(({ n }) => n.file),
  })
  const [mine, theirs] = [albumTier(a), albumTier(p)]
  const whole = !a.unread?.length && !a.tracks.some((t) => t.cutFrom)
  const up = better(mine, theirs) || (whole && !better(theirs, mine) && (p.tracks.some(hurt) || !!p.unread?.length)) || (mine === theirs && mine !== 'lossless' && meanKbps(a.tracks) > meanKbps(p.tracks) + 16) || (mine === theirs && mine === 'lossless' && (a.tracks[0]?.bits ?? 0) > (p.tracks[0]?.bits ?? 0))
  const down = better(theirs, mine) || (mine === theirs && mine !== 'lossless' && meanKbps(p.tracks) > meanKbps(a.tracks) + 16)
  const verdict: Verdict = fills && absent.length ? 'fills' : up ? 'better' : fills ? 'fills' : down ? 'worse' : 'same'
  if (verdict === 'fills' && absent.length) {
    // A part of an album has gaps of its own, and that is no fault. What counts is whether it closes the player's.
    const i = checks.findIndex((x) => x.id === 'missing')
    const left = gaps.filter((g) => !a.tracks.some((n) => fitsGap(n, g)))
    checks[i] = { id: 'missing', label: left.length ? 'Some tracks are still missing' : 'Fills every gap', state: left.length ? 'look' : 'ok', detail: left.length ? `Still to find: ${left.slice(0, 4).map((g) => g.title || `track ${g.key}`).join(', ')}${left.length > 4 ? ` and ${left.length - 4} more` : ''}` : plural(a.tracks.length, 'track') }
  }
  checks.push({
    id: 'better', label: verdict === 'worse' ? 'Worse than the one you have' : verdict === 'same' ? 'No better than the one you have' : 'Better than the one you have', state: verdict === 'better' || verdict === 'fills' ? 'ok' : verdict === 'same' ? 'look' : 'bad',
    detail: `${formatOf(a.tracks)} here, ${formatOf(p.tracks)} on the player`,
  })
  return { verdict, kind: verdict === 'fills' ? 'fill' : 'replace', onPlayer: p, checks }
}

/** What it adds to the player once it is in: a better copy takes the place of the old one. */
export const adds = (a: Arrival, onPlayer: Album | null, kind: Kind): number => {
  const n = a.tracks.reduce((s, t) => s + t.bytes, 0)
  if (!onPlayer || kind === 'add') return n
  return kind === 'fill' ? a.tracks.filter((t) => !onPlayer.tracks.some((p) => sameTrack(p, t))).reduce((s, t) => s + t.bytes, 0) : n - onPlayer.bytes
}
export const isNamed = (a: Arrival) => !!a.title.trim() && !!a.artist.trim() && /^\d{4}$/.test(a.year)
/** What the skill is told about a release that is wanted. */
export function jobFor(a: Arrival, c: Comparison): NewTodo {
  const p = c.onPlayer
  const wrong = c.checks.filter((x) => x.state === 'bad').map((x) => x.detail)
  return {
    kind: c.kind, state: 'ready', artist: p?.artist || a.artist.trim(), title: p?.title || a.title.trim(), year: p?.year || a.year, category: p?.category ?? a.category, folder: p?.folder ?? '', source: a.source, was: p ? wasOf(p) : '',
    detail: [c.kind === 'fill' && p ? missingWords(p) : '', wrong.length ? `You looked at this and still want it: ${wrong.join('. ')}` : ''].filter(Boolean).join('. '),
  }
}
/** The job that waited for these files, now that they are here. Your own words on it stay. */
export function joined(t: Todo, a: Arrival, c: Comparison): Todo {
  const j = jobFor(a, c)
  const tracks = c.kind === 'fill' && c.onPlayer ? missingWords(c.onPlayer) : ''
  return {
    ...t, kind: j.kind, state: 'ready', artist: t.artist || j.artist, title: t.title || j.title, year: t.year || j.year, category: t.category || j.category, folder: j.folder || t.folder, was: t.was || j.was,
    // Tracks found by their names may come from several folders, and the script finds them the same way.
    source: byTrack(a, c) ? '' : a.source, detail: tracks && !t.detail.includes(tracks) ? [t.detail, tracks].filter(Boolean).join('. ') : t.detail, said: undefined, unsent: true,
  }
}
/** Its own tags name another album: only its tracks say what it is for. */
const byTrack = (a: Arrival, c: Comparison) => c.kind === 'fill' && !!c.onPlayer && sameKey(a.title) !== sameKey(c.onPlayer.title)

/** One release as it stands: what it is for, whether it is on the list, and whether it can go there without you. */
export interface Weighed {
  a: Arrival
  c: Comparison
  /** The job it is on the list for. */
  on?: Todo
  /** The job that was waiting for it. */
  sought?: Todo
  /** What it adds to the player. */
  bytes: number
  /** New or better, nothing wrong, nothing to choose, and it fits. */
  ok: boolean
}
const waits = (t: Todo) => t.state === 'looking' || (t.state === 'ready' && (!t.source || (!!t.said && t.said.how !== 'done')))

/**
 * Every release in the music folder against the player and the list. `dull`: ids that the sound test found out.
 * Which year to file it under, and which of two copies of one album, is for a person to say.
 */
export function weigh(arrivals: Arrival[], lib: Library, free: number, dull: string[] = []): { rows: Weighed[]; free: number } {
  const jobs = lib.todos.filter((t) => t.state !== 'done' && !t.dropped && needsFiles(t.kind))
  const about = (t: Todo) => (t.folder ? lib.albums.find((x) => !x.gone && folderKey(x.folder) === folderKey(t.folder)) : undefined)
  const rows = arrivals.map((raw): Weighed => {
    let a = raw
    let c = compare(a, lib.albums)
    const same = (t: Todo) => (t.folder ? !!c.onPlayer && folderKey(c.onPlayer.folder) === folderKey(t.folder)
      : t.kind === 'add' && !!t.title && (sameAlbum({ ...t, year: '', category: t.category || undefined }, a) || (!t.artist && sameKey(t.title) === sameKey(a.title))))
    let job = jobs.find((t) => t.source === a.source && !waits(t) && same(t)) ?? jobs.find((t) => waits(t) && same(t))
    if (!job) {
      // Missing tracks from a single or a compilation: known by their own names.
      job = jobs.find((t) => { const p = t.kind === 'fill' ? about(t) : undefined; const gaps = p ? holes(p).filter((g) => g.title) : []; return a.tracks.length > 0 && a.tracks.every((x) => gaps.some((g) => fitsGap(x, g))) })
      if (job) c = compare(a, lib.albums, about(job))
    }
    if (job && !c.onPlayer) {
      // What you wrote when you asked for it is settled.
      a = { ...a, artist: job.artist || a.artist, title: job.title || a.title, year: job.year || a.year, originalYear: job.year ? '' : a.originalYear, category: job.category || a.category }
      c = compare(a, lib.albums)
    }
    const on = job && job.state === 'ready' && !job.said && (job.source === a.source || byTrack(a, c)) ? job : undefined
    return { a, c, on, sought: job && !on && (waits(job) || byTrack(a, c)) ? job : undefined, bytes: adds(a, c.onPlayer, c.kind), ok: false }
  })
  let left = free - rows.filter((x) => x.on).reduce((s, x) => s + x.bytes, 0)
  const rest = left
  for (const x of rows) {
    const twin = rows.some((y) => y !== x && (byTrack(x.a, x.c) ? false : albumKey(y.a) === albumKey(x.a) || (!!x.sought && y.sought === x.sought && !byTrack(y.a, y.c))))
    if (x.on || twin || dull.includes(x.a.id) || x.c.verdict === 'same' || x.c.verdict === 'worse' || !(x.c.onPlayer || isNamed(x.a)) || x.c.checks.some((k) => k.state === 'bad' || (k.id === 'named' && k.state !== 'ok')) || x.bytes > left) continue
    x.ok = true
    left -= Math.max(0, x.bytes)
  }
  return { rows, free: rest }
}
/** It is wanted, or could be, and only a person can say how it goes on. */
export const undecided = (x: Weighed) => !x.on && !x.ok && (!!x.sought || !(x.c.verdict === 'same' || x.c.verdict === 'worse'))

/** What was done of itself about a release, by its id and what its files were: the same files are never acted on twice. */
export type Acted = Record<string, string>
/**
 * What the app may do by itself: give a job the files it waited for, and put what is new and passes on the list. Never the
 * same files twice, so that what you undo stays undone; nor what was there before it began to look (`acted` is null then).
 */
export function takeUp(rows: Weighed[], stamp: (a: Arrival) => string, acted: Acted | null, yours: (id: string) => boolean): { join: { x: Weighed; job: Todo; key: string }[]; add: { x: Weighed; job: NewTodo; key: string }[]; seen: [key: string, job: string][] } {
  const join: ReturnType<typeof takeUp>['join'] = []
  const add: ReturnType<typeof takeUp>['add'] = []
  const seen: [string, string][] = []
  const given = new Set<string>()
  for (const x of rows) {
    const key = `${x.a.id} ${stamp(x.a)}`
    // On the list by your hand: taken off again, it stays off.
    if (x.on) { if (acted?.[key] !== x.on.id) seen.push([key, x.on.id]); continue }
    if (yours(x.a.id)) { if (acted?.[key] === undefined) seen.push([key, '']); continue }
    if (x.ok && x.sought && acted?.[key] !== x.sought.id && (!given.has(x.sought.id) || byTrack(x.a, x.c))) { given.add(x.sought.id); join.push({ x, job: joined(x.sought, x.a, x.c), key }) }
    else if (x.ok && !x.sought && acted && acted[key] === undefined) add.push({ x, job: jobFor(x.a, x.c), key })
    else if (acted?.[key] === undefined) seen.push([key, ''])
  }
  return { join, add, seen }
}
/** Will it go on? `free` is what is left once everything already on the list from here is on it. */
export function fits(bytes: number, free: number): Check {
  if (bytes <= 0) return { id: 'room', label: 'It fits on the player', state: 'ok', detail: 'It takes no extra room' }
  const state = bytes > free ? 'bad' : bytes > free - NARROW ? 'look' : 'ok'
  return { id: 'room', state, label: state === 'bad' ? 'It won’t fit on the player' : state === 'look' ? 'It only just fits on the player' : 'It fits on the player', detail: `It needs ${gb(bytes)} and you have about ${gb(Math.max(0, free))}` }
}
