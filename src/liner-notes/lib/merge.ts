import type { Album, Library, PastReading, Published, Reading, Todo, Track } from '../domain'
import { absent, LENGTHS, missingWords, NAMED, openTroubles, shortOnes, twiceOver } from './checks'
import { hash } from '../../shared/notionFiles'
import { linesOf } from './lines'
import { stillFits } from './published'
import { sameKey } from './names'
import { albumTier, better, encodings, fingerprint, formatOf, lowestKbps, sources, TIERS, type Tier } from './quality'
import type { Found, FoundAlbum } from './scan'

export const albumKey = (a: { artist: string; title: string }) => sameKey(a.artist, a.title)
/** Without LAME's setting: an older reading didn't know it, and knowing it is no change to the album. */
const lines = (a: { tracks: Track[] }) => linesOf(a.tracks.map(({ v: _v, ...t }) => t))
/** What Notion would say of it. An album that came from there has no file names or exact sizes, and is still the same album. */
const facts = (a: FoundAlbum | Album) => hash([a.folder, a.category, a.artist, a.title, a.year, a.genre, lines(a), a.missing, a.tagTrouble, a.hasCover, Math.round(a.bytes / 1048576), ...(a.unread?.length ? [a.unread.length] : [])])
/** What a reading knows now and didn't use to: told to Notion, and not news to the person. */
const more = (a: FoundAlbum | Album) => hash([a.filesFrom ?? '', a.tracks.map((t) => t.v ?? '')])
const music = (a: FoundAlbum | Album) => hash([lines(a), a.missing])
const names = (a: { artist: string; title: string }) => [a.artist, a.title].filter(Boolean).join(', ')
const folderKey = (s: string) => s.normalize('NFC').toLowerCase()

/** How an album differs from what it was, in the words of the reading's report. */
function difference(was: Album, now: FoundAlbum): string {
  const [a, b] = [formatOf(was.tracks), formatOf(now.tracks)]
  if (a !== b) return `${a} is now ${b}`
  if ((now.unread?.length ?? 0) > (was.unread?.length ?? 0)) return 'has files that can’t be read'
  const n = now.tracks.length - was.tracks.length
  if (n) return `${Math.abs(n)} ${Math.abs(n) === 1 ? 'track' : 'tracks'} ${n > 0 ? 'more' : 'fewer'}`
  if (was.folder !== now.folder) return 'moved to another folder'
  const untitled = (a: { tracks: Track[] }) => lines({ tracks: a.tracks.map((t) => ({ ...t, title: '' })) })
  if (untitled(was) !== untitled(now)) return 'files replaced'
  return 'tags or cover changed'
}

/** Raise it when a check changes its mind: the albums it may concern are then sent to Notion again, where the old verdict stands. 2: good variable MP3 isn't mixed. */
const RULES = 2
/** How many earlier readings are remembered. */
const PAST = 60

/** One album read again, or for the first time: what it was with what was found now. */
function renew(old: Album, f: FoundAlbum, day: string, rules: number | undefined): { album: Album; same: boolean } {
  const same = facts(old) === facts(f) && !old.gone
  const rejudged = (rules !== RULES && encodings(f.tracks).length > 1) || more(old) !== more(f)
  // What was marked fine was this copy's trouble, not the next one's.
  const sameMusic = music(old) === music(f)
  // An unchanged album isn't sent again only for the date: Notion's page says when the player was read.
  return { same, album: { ...old, ...f, filesFrom: f.filesFrom ?? old.filesFrom, published: sameMusic || stillFits(old.published, old.tracks, f.tracks) ? old.published : undefined, lastSeen: day, gone: null, dropped: undefined, fine: sameMusic ? old.fine : [], unsent: same ? (rejudged ? { ...old.unsent, facts: true } : old.unsent) : { ...old.unsent, facts: true, ...(sameMusic || !old.fine.length ? {} : { note: true as const }), ...(f.hasCover ? { cover: true as const } : {}) } } }
}
const made = (f: FoundAlbum, id: string, day: string): Album => ({ ...f, id, firstSeen: day, lastSeen: day, gone: null, note: '', fine: [], unsent: { facts: true, ...(f.hasCover ? { cover: true as const } : {}) } })
/** Put a reading into the library: what is new, changed or gone, with your notes and dates kept. */
export function mergeReading(lib: Library, found: Found, at: Date): { library: Library; reading: Reading } {
  const day = dayOf(at)
  const byFolder = new Map(lib.albums.map((a) => [folderKey(a.folder), a]))
  const claimed = new Set<string>()
  const here = new Set(found.albums.map((a) => folderKey(a.folder)))
  // A folder renamed is the same album: found by its name among those whose folder is no longer there.
  const homeless = new Map(lib.albums.filter((a) => !here.has(folderKey(a.folder))).map((a) => [albumKey(a), a]))
  const reading: Reading = { at: at.toISOString(), bytes: found.bytes, added: [], changed: [], gone: [], unreadable: found.unreadable }
  const ids = new Set(lib.albums.map((a) => a.id))
  const next: Album[] = found.albums.map((f) => {
    const old = byFolder.get(folderKey(f.folder)) ?? homeless.get(albumKey(f))
    if (!old || claimed.has(old.id)) {
      let id = `a${hash(f.folder)}`
      while (ids.has(id)) id += 'x'
      ids.add(id)
      reading.added.push(f.folder)
      return made(f, id, day)
    }
    claimed.add(old.id)
    const { album, same } = renew(old, f, day, lib.rules)
    if (old.gone) reading.added.push(f.folder)
    else if (!same) reading.changed.push({ folder: f.folder, what: difference(old, f) })
    return album
  })
  const damaged = new Set(found.damaged?.map(folderKey))
  for (const a of lib.albums) {
    if (claimed.has(a.id)) continue
    // Its folder is there and nothing in it can be read. That is not the same as gone.
    if (damaged.has(folderKey(a.folder))) { const unread = a.tracks.map((t) => t.file); next.push({ ...a, gone: null, unread, unsent: a.unread?.length === unread.length ? a.unsent : { ...a.unsent, facts: true } }); continue }
    if (!a.gone) reading.gone.push(a.folder)
    next.push(a.gone ? a : { ...a, gone: day, unsent: { ...a.unsent, facts: true } })
  }
  const todos = settle(reworded(lib.todos, lib.albums, next), next, day)
  return { library: { ...lib, albums: next, todos, reading, rules: RULES, past: remember(lib, { albums: next, todos }, reading) }, reading }
}

/** The reading's line in the history, by name. A reading that found nothing new leaves none. */
function remember(before: Library, now: Pick<Library, 'albums' | 'todos'>, r: Reading): PastReading[] {
  const called = new Map([...before.albums, ...now.albums].map((a) => [a.folder, names(a)]))
  const name = (f: string) => called.get(f) ?? f
  const entry = (x: Reading, albums: number, done: string[], first: boolean): PastReading => ({
    at: x.at, albums, bytes: x.bytes, ...(first ? { first: true as const } : {}),
    added: first ? [] : x.added.map(name), changed: x.changed.map((c) => ({ name: name(c.folder), what: c.what })), gone: x.gone.map(name), done,
  })
  // The one made before there was a history starts it.
  const past = before.past ?? (before.reading ? [entry(before.reading, before.albums.filter((a) => !a.gone).length, [], before.reading.added.length >= before.albums.length)] : [])
  const waiting = new Set(before.todos.filter((t) => t.state !== 'done').map((t) => t.id))
  const done = now.todos.filter((t) => t.state === 'done' && waiting.has(t.id)).map((t) => names(t) || t.detail)
  if (!(r.added.length || r.changed.length || r.gone.length || done.length)) return past
  return [entry(r, now.albums.filter((a) => !a.gone).length, done, !before.albums.length), ...past].slice(0, PAST)
}

/** One album looked at again, on its own. The rest of the player, and when it was last read, stay as they are. */
export function mergeAlbum(lib: Library, id: string, f: FoundAlbum, at: Date): Library {
  const day = dayOf(at)
  const albums = lib.albums.map((a) => (a.id === id ? renew(a, f, day, RULES).album : a))
  return { ...lib, albums, todos: settle(reworded(lib.todos, lib.albums, albums), albums, day) }
}

/** What the catalogue answered, and the questions it settles. */
export function mergePublished(lib: Library, id: string, published: Published, at: Date): Library {
  const albums = lib.albums.map((a) => (a.id === id ? { ...a, published, unsent: { ...a.unsent, facts: true as const } } : a))
  return { ...lib, albums, todos: settle(reworded(lib.todos, lib.albums, albums), albums, dayOf(at)) }
}

/** A job names the tracks that weren't there when it was written. Once their names are known, or one of them has come, it says so; your own words around it stay. */
function reworded(todos: Todo[], before: Album[], after: Album[]): Todo[] {
  return todos.map((t) => {
    if (t.state === 'done' || t.dropped || !t.folder || !t.detail) return t
    const now = albumFor(t, after)
    const was = now && before.find((x) => x.id === now.id)
    const words = now && missingWords(now)
    const old = was && words && [missingWords(was), missingWords(was, NAMED)].find((w) => w && w !== words && t.detail.includes(w))
    return old ? { ...t, detail: t.detail.replace(old, () => words), unsent: true } : t
  })
}

/** More than a fifth of the player gone at once is a wrong card or a bad cable more often than a clear-out. */
export const looksWrong = (r: Reading, known: number) => r.gone.length > 5 && r.gone.length > known * 0.2

/** The album a to-do is about: by its folder, or by name when it was asked for before it was there. */
export function albumFor(t: Pick<Todo, 'folder' | 'artist' | 'title'>, albums: Album[]): Album | undefined {
  if (t.folder) { const f = folderKey(t.folder); const a = albums.find((x) => folderKey(x.folder) === f); if (a) return a }
  const k = albumKey(t)
  return albums.find((a) => !a.gone && albumKey(a) === k) ?? albums.find((a) => albumKey(a) === k)
}

/** Shorter than published, not merely short. */
const tooShort = (a: Album) => shortOnes(a).some((x) => x.published)
/** "MP3 128, 12 tracks (low, 128)": enough to tell, at the next reading, whether it got better. */
export const wasOf = (a: Album) => { const hurt = [a.tracks.some((t) => t.cutFrom) && 'cut', !!a.unread?.length && 'unread', tooShort(a) && 'short'].filter(Boolean).join(' '); return `${fingerprint(a.tracks)} (${albumTier(a)}, ${lowestKbps(a.tracks)}${hurt && `, ${hurt}`})` }
const tierIn = (was: string): { tier: Tier; kbps: number; hurt: boolean } | null => {
  const m = /\((\w+), (\d+)(?:, ([\w ]+))?\)$/.exec(was)
  return m && (TIERS as readonly string[]).includes(m[1]) ? { tier: m[1] as Tier, kbps: Number(m[2]), hurt: !!m[3] } : null
}

/** What the player now shows to be done is ticked off, with what it became. Nobody has to report back. */
export function settle(todos: Todo[], albums: Album[], day: string): Todo[] {
  const done = (t: Todo, result: string): Todo => ({ ...t, state: 'done', doneOn: day, result, unsent: true })
  return todos.map((t) => {
    if (t.state === 'done' || t.dropped) return t
    const a = albumFor(t, albums)
    // Of the questions, only this one answers itself: the skill marks the album fine once it has looked the lengths up.
    if (t.kind === 'ask') return a && !a.gone && t.folder && t.detail.startsWith(LENGTHS) && (a.fine.includes('short') || !shortOnes(a).length) ? done(t, 'As long as they should be') : t
    if (t.kind === 'remove') return a && !a.gone ? t : done(t, 'Off the player')
    if (!a || a.gone) return t
    if (t.kind === 'add') return done(t, `On the player: ${formatOf(a.tracks)}`)
    if (t.kind === 'fill') return absent(a).length || a.unread?.length || (tracksIn(t.was) !== null && a.tracks.length <= tracksIn(t.was)!) ? t : done(t, `All ${a.tracks.length} tracks there`)
    if (t.kind === 'tags') return a.tagTrouble.length ? t : done(t, 'Tags agree')
    // Asked for only because variable MP3 used to count as a mix.
    if (/^(\d+ × MP3 (\d+|variable)(, |$))+$/.test(t.detail) && t.detail.includes('variable') && sources(a.tracks).length < 2) return done(t, 'Good as it is: variable MP3')
    const was = tierIn(t.was)
    const now = albumTier(a)
    // One that was asked for because files were cut off or damaged is done when none are.
    const mended = was?.hurt && !a.unread?.length && !a.tracks.some((x) => x.cutFrom) && !tooShort(a) && !better(was.tier, now)
    const improved = mended || was && (better(now, was.tier) || (now === was.tier && now !== 'lossless' && lowestKbps(a.tracks) > was.kbps + 16))
    return improved ? done(t, `Now ${formatOf(a.tracks)}`) : t
  })
}
/** What asked for something before a reading and no longer does, by title: jobs ticked off, and albums now in order. */
export function sortedOut(before: Library, after: Library): string[] {
  const open = (l: Library) => { const twice = twiceOver(l.albums); return new Set(l.albums.filter((a) => openTroubles(a, twice).length).map((a) => a.id)) }
  const [was, now] = [open(before), open(after)]
  const waiting = new Set(before.todos.filter((t) => t.state !== 'done').map((t) => t.id))
  return [...new Set([
    ...after.todos.filter((t) => t.state === 'done' && waiting.has(t.id)).map((t) => t.title || t.artist),
    ...after.albums.filter((a) => !a.gone && was.has(a.id) && !now.has(a.id)).map((a) => a.title),
  ])]
}
const tracksIn = (was: string): number | null => { const m = /, (\d+) tracks?\b/.exec(was); return m ? Number(m[1]) : null }

/** The day where the person is. */
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export { names as albumName }
