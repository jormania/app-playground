import type { Album, Library, PastReading, Published, Reading, Todo, Track } from '../domain'
import { absent, LENGTHS, missingWords, NAMED, openTroubles, shortOnes, twiceOver } from './checks'
import { hash } from '../../shared/notionFiles'
import { linesOf } from './lines'
import { stillFits } from './published'
import { isEvery, unfit } from './shows'
import { sameKey } from './names'
import { albumTier, better, encodings, fingerprint, formatOf, lowestKbps, sources, TIERS, type Tier } from './quality'
import type { Found, FoundAlbum } from './scan'

export const albumKey = (a: { artist: string; title: string }) => sameKey(a.artist, a.title)
type Called = { artist: string; title: string; year?: string; category?: string }
/**
 * The same album under another artist. A soundtrack goes by its composer on a job and by the film or a
 * collection's name on the player, because its folder says so; and "A, B" is one time "A & B" and one time "A".
 */
export function sameAlbum(a: Called, b: Called): boolean {
  if (albumKey(a) === albumKey(b)) return true
  if (!sameKey(a.title) || sameKey(a.title) !== sameKey(b.title) || (a.year && b.year && a.year !== b.year)) return false
  // A soundtrack or a compilation goes by whatever its folder says (the film, a series, Various Artists).
  if (a.category === 'OST' || b.category === 'OST' || a.category === 'VA' || b.category === 'VA') return true
  const [x, y] = [sameKey(a.artist), sameKey(b.artist)]
  return !!x && !!y && (x.includes(y) || y.includes(x))
}
/** The same recordings, whatever folders and tags call them now: as many tracks, each as long as it was. Few tracks must also have the same names. */
export function sameMusic(a: { tracks: Track[] }, b: { tracks: Track[] }): boolean {
  return a.tracks.length > 0 && a.tracks.length === b.tracks.length
    && a.tracks.every((t, i) => Math.abs(t.secs - b.tracks[i].secs) <= 1 && (a.tracks.length >= 4 || sameKey(t.title) === sameKey(b.tracks[i].title)))
}
/** Without LAME's setting: an older reading didn't know it, and knowing it is no change to the album. */
const lines = (a: { tracks: Track[] }) => linesOf(a.tracks.map(({ v: _v, ...t }) => t))
/** What Notion would say of it. An album that came from there has no file names or exact sizes, and is still the same album. */
const facts = (a: FoundAlbum | Album) => hash([a.folder, a.category, a.artist, a.title, a.year, a.genre, lines(a), a.missing, [...a.tagTrouble, ...(a.spills ?? [])], a.hasCover, ...(a.picture ? [a.picture] : []), Math.round(a.bytes / 1048576), ...(a.unread?.length ? [a.unread.length] : [])])
/** What a reading knows now and didn't use to: told to Notion, and not news to the person. */
const more = (a: FoundAlbum | Album) => hash([a.filesFrom ?? '', a.tracks.map((t) => t.v ?? '')])
const music = (a: FoundAlbum | Album) => hash([lines(a), a.missing])
/** A published list goes with the music it was compared with: another edition in its place may not be on that list. */
export const keepsList = (p: Published | undefined, was: Album, now: Album | FoundAlbum): boolean => music(was) === music(now) || stillFits(p, was.tracks, now.tracks)
const names = (a: { artist: string; title: string }) => [a.artist, a.title].filter(Boolean).join(', ')
export const folderKey = (s: string) => s.normalize('NFC').toLowerCase()

const above = (folder: string) => folder.split('/').slice(0, -1).join(' / ')
const moved = (was: { folder: string }, now: { folder: string }) => (above(was.folder) === above(now.folder) ? 'folder renamed' : `moved to ${above(now.folder) || 'the top folder'}`)
/** How an album differs from what it was, in the words of the reading's report. */
function difference(was: Album, now: FoundAlbum): string {
  const [a, b] = [formatOf(was.tracks), formatOf(now.tracks)]
  if (a !== b) return `${a} is now ${b}`
  if ((now.unread?.length ?? 0) > (was.unread?.length ?? 0)) return 'has files that can’t be read'
  const n = now.tracks.length - was.tracks.length
  if (n) return `${Math.abs(n)} ${Math.abs(n) === 1 ? 'track' : 'tracks'} ${n > 0 ? 'more' : 'fewer'}`
  if (was.folder !== now.folder) return moved(was, now)
  const untitled = (a: { tracks: Track[] }) => lines({ tracks: a.tracks.map((t) => ({ ...t, title: '' })) })
  if (untitled(was) !== untitled(now)) return 'files replaced'
  return 'tags or cover changed'
}

/** Raise it when a check changes its mind: the albums it may concern are then sent to Notion again, where the old verdict stands. 2: good variable MP3 isn't mixed. 3: a cover or a tag the player can't show. */
const RULES = 3
/** How many earlier readings are remembered. */
const PAST = 400

/** One album read again, or for the first time: what it was with what was found now. */
function renew(old: Album, f: FoundAlbum, day: string, rules: number | undefined): { album: Album; same: boolean } {
  // What the player can't show was there all along when an earlier reading didn't look for it: told to Notion, and not news.
  const [seen, sees] = rules === RULES ? [old, f] : [old, f].map((a) => ({ ...a, picture: undefined, spills: undefined }))
  const same = facts(seen) === facts(sees) && !old.gone
  const rejudged = (rules !== RULES && encodings(f.tracks).length > 1) || more(old) !== more(f) || facts(old) !== facts(f)
  // What was marked fine was this copy's trouble, not the next one's.
  const sameMusic = music(old) === music(f)
  // An unchanged album isn't sent again only for the date: Notion's page says when the player was read.
  return { same, album: { ...old, picture: undefined, spills: undefined, ...f, filesFrom: f.filesFrom ?? old.filesFrom, published: keepsList(old.published, old, f) ? old.published : undefined, lastSeen: day, gone: null, dropped: undefined, fine: sameMusic ? old.fine : [], unsent: same ? (rejudged ? { ...old.unsent, facts: true } : old.unsent) : { ...old.unsent, facts: true, ...(sameMusic || !old.fine.length ? {} : { note: true as const }), ...(f.hasCover ? { cover: true as const } : {}) } } }
}
const made = (f: FoundAlbum, id: string, day: string): Album => ({ ...f, id, firstSeen: day, lastSeen: day, gone: null, note: '', fine: [], unsent: { facts: true, ...(f.hasCover ? { cover: true as const } : {}) } })
/** Put a reading into the library: what is new, changed or gone, with your notes and dates kept. */
export function mergeReading(lib: Library, found: Found, at: Date): { library: Library; reading: Reading } {
  const day = dayOf(at)
  // An album already let go (waiting only to leave Notion) is never taken up again: its music, back, is a new album.
  const byFolder = new Map(lib.albums.filter((a) => !a.dropped).map((a) => [folderKey(a.folder), a]))
  const claimed = new Set<string>()
  const here = new Set(found.albums.map((a) => folderKey(a.folder)))
  const damaged = new Set(found.damaged?.map(folderKey))
  // A folder that was moved or renamed is the same album: found by name, or by its music, among those whose folder is no longer there.
  const homeless = lib.albums.filter((a) => !a.dropped && !here.has(folderKey(a.folder)) && !damaged.has(folderKey(a.folder)))
  const owner = new Map<string, Album>()
  const claim = (f: FoundAlbum, a: Album | undefined) => { if (a && !claimed.has(a.id)) { claimed.add(a.id); owner.set(f.folder, a) } }
  for (const f of found.albums) claim(f, byFolder.get(folderKey(f.folder)))
  for (const like of [(a: Album, f: FoundAlbum) => albumKey(a) === albumKey(f), sameMusic, sameAlbum]) {
    for (const f of found.albums) if (!owner.has(f.folder)) claim(f, homeless.find((a) => !claimed.has(a.id) && like(a, f)))
  }
  const reading: Reading = { at: at.toISOString(), bytes: found.bytes, added: [], changed: [], gone: [], unreadable: found.unreadable }
  const ids = new Set(lib.albums.map((a) => a.id))
  const next: Album[] = found.albums.map((f) => {
    const old = owner.get(f.folder)
    if (!old) {
      let id = `a${hash(f.folder)}`
      while (ids.has(id)) id += 'x'
      ids.add(id)
      reading.added.push(f.folder)
      return made(f, id, day)
    }
    const { album, same } = renew(old, f, day, lib.rules)
    if (!same) reading.changed.push({ folder: f.folder, what: difference(old, f) })
    return album
  })
  for (const a of lib.albums) {
    if (claimed.has(a.id)) continue
    // Its folder is there and nothing in it can be read. That is not the same as gone.
    if (damaged.has(folderKey(a.folder))) { const unread = a.tracks.map((t) => t.file); next.push({ ...a, gone: null, unread, unsent: a.unread?.length === unread.length ? a.unsent : { ...a.unsent, facts: true } }); continue }
    // Not on the player any more: let go, not kept as "gone" (29 December 2026, the owner's word). A Notion row goes too.
    if (a.dropped) { next.push(a); continue }
    reading.gone.push(a.folder)
    if (a.notionId) next.push({ ...a, dropped: true })
  }
  const todos = settle(reworded(followed(lib.todos, lib.albums, next), lib.albums, next), next, day, lib.albums, reading.at)
  return { library: { ...lib, albums: next, todos, reading, rules: RULES, past: remember(lib, { albums: next, todos }, reading) }, reading }
}

/** The reading's line in the history, by name. A reading that found nothing new leaves none. */
function remember(before: Library, now: Pick<Library, 'albums' | 'todos'>, r: Reading): PastReading[] {
  const called = new Map([...before.albums, ...now.albums].map((a) => [a.folder, names(a)]))
  const name = (f: string) => called.get(f) ?? f
  const entry = (x: Reading, albums: number, done: string[], first: boolean): PastReading => ({
    at: x.at, albums, bytes: x.bytes, ...(first ? { first: true as const } : {}),
    added: first ? [] : x.added.map(name), changed: x.changed.map((c) => ({ name: name(c.folder), what: c.what })), gone: [], done,
  })
  // The one made before there was a history starts it.
  const past = before.past ?? (before.reading ? [entry(before.reading, before.albums.filter((a) => !a.gone).length, [], before.reading.added.length >= before.albums.length)] : [])
  const waiting = new Set(before.todos.filter((t) => t.state !== 'done').map((t) => t.id))
  const done = now.todos.filter((t) => t.state === 'done' && waiting.has(t.id)).map((t) => names(t) || t.detail)
  if (!(r.added.length || r.changed.length || done.length)) return past
  return [entry(r, now.albums.filter((a) => !a.gone).length, done, !before.albums.length), ...past].slice(0, PAST)
}

/** One album looked at again, on its own. The rest of the player, and when it was last read, stay as they are. */
export function mergeAlbum(lib: Library, id: string, f: FoundAlbum, at: Date): Library {
  const day = dayOf(at)
  const albums = lib.albums.map((a) => (a.id === id ? renew(a, f, day, RULES).album : a))
  return { ...lib, albums, todos: settle(reworded(lib.todos, lib.albums, albums), albums, day, lib.albums) }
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

/** A job goes where its album goes: the skill is told the folder. */
function followed(todos: Todo[], before: Album[], after: Album[]): Todo[] {
  const now = new Map(after.map((a) => [a.id, a.folder]))
  const to = new Map(before.flatMap((a) => { const f = now.get(a.id); return f && f !== a.folder ? [[folderKey(a.folder), f] as const] : [] }))
  return to.size ? todos.map((t) => { const f = t.folder && t.state !== 'done' && to.get(folderKey(t.folder)); return f ? { ...t, folder: f, unsent: true } : t }) : todos
}

/**
 * An album that is said to have left, while the same music came in elsewhere on or after that day: it was moved, and an
 * earlier version of the app took it for two. They become one again, with your note and what you marked fine.
 */
export function reunite(lib: Library): Library {
  const pairs = lib.albums.flatMap((a) => {
    const now = a.gone && !a.dropped && lib.albums.find((b) => !b.gone && !b.dropped && b.firstSeen >= a.gone! && sameMusic(a, b) && (sameAlbum(a, b) || sameKey(a.title) === sameKey(b.title)))
    return now ? [{ a, now }] : []
  })
  if (!pairs.length) return lib
  const albums = lib.albums.map((x): Album => {
    if (pairs.some((p) => p.a.id === x.id)) return { ...x, dropped: true }
    const was = pairs.find((p) => p.now.id === x.id)?.a
    return was ? { ...x, note: x.note || was.note, fine: [...new Set([...x.fine, ...was.fine])], firstSeen: was.firstSeen < x.firstSeen ? was.firstSeen : x.firstSeen, published: x.published ?? was.published, unsent: { ...x.unsent, facts: true, note: true } } : x
  })
  const [came, left] = [new Map(pairs.map((p) => [p.now.folder, p])), new Set(pairs.map((p) => p.a.folder))]
  const r = lib.reading
  const reading = r && { ...r, gone: r.gone.filter((f) => !left.has(f)), added: r.added.filter((f) => !came.has(f)), changed: [...r.changed, ...r.added.flatMap((f) => { const p = came.get(f); return p ? [{ folder: f, what: moved(p.a, p.now) }] : [] })] }
  const past = lib.past?.map((x) => pairs.reduce((e, { a, now }) => (e.gone.includes(names(a)) && e.added.includes(names(now))
    ? { ...e, gone: e.gone.filter((n) => n !== names(a)), added: e.added.filter((n) => n !== names(now)), changed: [...e.changed, { name: names(now), what: moved(a, now) }] } : e), x))
  const todos = lib.todos.map((t) => { const p = t.state !== 'done' && pairs.find((q) => q.a.folder === t.folder); return p ? { ...t, folder: p.now.folder, unsent: true as const } : t })
  return { ...lib, albums, todos, reading, ...(past ? { past } : {}) }
}

/** More than a fifth of the player gone at once is a wrong card or a bad cable more often than a clear-out. */
export const looksWrong = (r: Reading, known: number) => r.gone.length > 5 && r.gone.length > known * 0.2

/** The album a to-do is about: by its folder, or by name when it was asked for before it was there. */
export function albumFor(t: Called & { folder: string }, albums: Album[]): Album | undefined {
  if (t.folder) { const f = folderKey(t.folder); const a = albums.find((x) => folderKey(x.folder) === f); if (a) return a }
  const k = albumKey(t)
  return albums.find((a) => !a.gone && albumKey(a) === k) ?? (t.title ? albums.find((a) => !a.gone && sameAlbum(t, a)) : undefined) ?? albums.find((a) => albumKey(a) === k)
}

/** Shorter than published, not merely short. */
const tooShort = (a: Album) => shortOnes(a).some((x) => x.published)
/** "MP3 128, 12 tracks (low, 128)": enough to tell, at the next reading, whether it got better. */
export const wasOf = (a: Album) => { const hurt = [a.tracks.some((t) => t.cutFrom) && 'cut', !!a.unread?.length && 'unread', tooShort(a) && 'short'].filter(Boolean).join(' '); return `${fingerprint(a.tracks)} (${albumTier(a)}, ${lowestKbps(a.tracks)}${hurt && `, ${hurt}`})` }
const tierIn = (was: string): { tier: Tier; kbps: number; hurt: boolean } | null => {
  const m = /\((\w+), (\d+)(?:, ([\w ]+))?\)$/.exec(was)
  return m && (TIERS as readonly string[]).includes(m[1]) ? { tier: m[1] as Tier, kbps: Number(m[2]), hurt: !!m[3] } : null
}

const NONE = new Set<string>()
const untidy = (a: Album) => openTroubles(a, NONE).some((c) => c.id === 'tags' || c.id === 'cover' || c.id === 'picture')
/** Names or a cover put right: a trouble that is gone, another name, or files written since it was asked for. What nobody can see is yours to tick off. */
const corrected = (t: Todo, was: Album | undefined, a: Album) => !untidy(a) && !!was
  && (untidy(was) || names(was) !== names(a) || was.year !== a.year || lines(was) !== lines(a) || (!!a.filesFrom && a.filesFrom !== was.filesFrom && a.filesFrom >= t.added))
/** What the player now shows to be done is ticked off, with what it became. Nobody has to report back. `before`: the albums as they were. */
export function settle(todos: Todo[], all: Album[], day: string, before: Album[] = [], /** When the whole player was read. */ at = ''): Todo[] {
  // One that only waits to leave Notion is off the player.
  const albums = all.filter((a) => !a.dropped)
  const done = (t: Todo, result: string): Todo => ({ ...t, state: 'done', doneOn: day, result, said: undefined, unsent: true })
  const seen = todos.map((t): Todo => {
    if (t.state === 'done' || t.dropped) return t
    // Only a reading of the whole player can say that of every album.
    if (isEvery(t)) return at && albums.length && !albums.some((x) => !x.gone && unfit(x)) ? done(t, 'The player can show them all now') : t
    // Removing is about that folder. Another copy of the album, elsewhere, stays where it is.
    const a = t.kind === 'remove' && t.folder ? albums.find((x) => folderKey(x.folder) === folderKey(t.folder)) : albumFor(t, albums)
    // Of the questions, only this one answers itself: the skill marks the album fine once it has looked the lengths up.
    if (t.kind === 'ask') return a && !a.gone && t.folder && t.detail.startsWith(LENGTHS) && (a.fine.includes('short') || !shortOnes(a).length) ? done(t, 'They’re the right length') : t
    if (t.kind === 'remove') return a && !a.gone ? t : done(t, 'Off the player')
    if (!a || a.gone) return t
    if (t.kind === 'add') return done(t, `On the player: ${formatOf(a.tracks)}`)
    if (t.kind === 'fill') {
      const had = tracksIn(t.was)
      const grew = had === null || a.tracks.length > had
      if (!absent(a).length && !a.unread?.length && (grew || (tierIn(t.was)?.hurt && !a.tracks.some((x) => x.cutFrom) && !tooShort(a)))) return done(t, `All ${a.tracks.length} tracks are there`)
      // Some came and some didn't: what is left is looked for again. Its words were brought up to date on the way here.
      return had !== null && grew && t.state === 'ready' ? { ...t, state: 'looking', source: '', was: wasOf(a), said: undefined, unsent: true } : t
    }
    if (t.kind === 'tags') return corrected(t, before.find((x) => x.id === a.id), a) ? done(t, 'Corrected') : t
    // Asked for only because variable MP3 used to count as a mix.
    if (/^(\d+ × MP3 (\d+|variable)(, |$))+$/.test(t.detail) && t.detail.includes('variable') && sources(a.tracks).length < 2) return done(t, 'It was fine already: variable MP3')
    const was = tierIn(t.was)
    const now = albumTier(a)
    // One that was asked for because files were cut off or damaged is done when none are.
    const mended = was?.hurt && !a.unread?.length && !a.tracks.some((x) => x.cutFrom) && !tooShort(a) && !better(was.tier, now)
    const improved = mended || was && (better(now, was.tier) || (now === was.tier && now !== 'lossless' && lowestKbps(a.tracks) > was.kbps + 16))
    return improved ? done(t, `Now ${formatOf(a.tracks)}`) : t
  })
  // The skill said it was done, and the player has been read since: what no check can see is taken from its word, and what isn't so is open again.
  return seen.map((t) => {
    if (t.state === 'done' || t.dropped || t.said?.how !== 'done' || at <= t.said.at) return t
    // Those that are left had a reason, and the skill told it.
    if (isEvery(t)) return done(t, t.said.text || 'Done by the skill')
    const a = albumFor(t, albums)
    return t.kind !== 'remove' && a && !a.gone ? done(t, t.said.text || 'Done by the skill') : { ...t, said: undefined, unsent: true }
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

/**
 * Albums an earlier version kept as "no longer on the player": let go now, as a reading does (29 December 2026). One with
 * a Notion row is marked to leave it; the rest simply go. Run after `reunite`, which still pairs a moved album first.
 */
export function forgetLeft(lib: Library): Library {
  if (!lib.albums.some((a) => a.gone && !a.dropped)) return lib
  return { ...lib, albums: lib.albums.flatMap((a): Album[] => (!a.gone || a.dropped ? [a] : a.notionId ? [{ ...a, gone: null, dropped: true }] : [])) }
}
