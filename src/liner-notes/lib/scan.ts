import type { Album, Category, Track } from '../domain'
import { isAudio, numberOf, readAudio, yearOf, type Over, type Picture, type PictureFacts, type Sound, type Tags } from './audio'
import { broken, DISC, fromFolder, hidesFile, numberFromFile, sameKey, titleFromFile } from './names'
import { pictureTrouble, spillsOf } from './shows'
import type { SourceFile } from './source'

/** What one file said, kept so that the next reading only opens files that changed. */
export interface Heard { bytes: number; mtime: number; codec: 'mp3' | 'flac'; sound: Sound; tags: Tags; /** Its cover, and the tags too long for the player. */ pic?: PictureFacts; over?: Over[]; /** Which `HEARING` measured it. */ by?: number }
export type HeardBefore = Record<string, Heard>

/** Raise it when files are measured better. 2: a variable MP3 without a header is listened to in several places. 3: LAME's setting is read. 4: how large the cover is and how it was saved, and FLAC tags the player has no room for. */
const HEARING = 4

/** An album as a reading finds it: everything but what only you or time can say. */
export type FoundAlbum = Omit<Album, 'id' | 'firstSeen' | 'lastSeen' | 'gone' | 'note' | 'fine' | 'published' | 'notionId' | 'unsent'>
/** The drive went away while it was being read. What was heard by then is kept (`keep`); nothing else is to be believed. */
export class Unplugged extends Error { constructor(public done: number, public total: number) { super('It was disconnected.'); this.name = 'Unplugged' } }
/** `damaged`: folders where not one file could be read. They are there, so what is known of them stands. */
export interface Found { albums: FoundAlbum[]; unreadable: string[]; damaged?: string[]; bytes: number; heard: HeardBefore; covers: Map<string, () => Promise<Picture | null>> }
export interface Progress { done: number; total: number; name: string }

/** Files side by side: a USB player gains from a few at once and nothing from many. */
const AT_ONCE = 4
/** How often what was heard is put away, in files. */
const KEEP_EVERY = 120
export interface Hearing { onProgress?: (p: Progress) => void; signal?: AbortSignal; alive?: () => Promise<boolean>; /** What was heard so far, so that a reading that is stopped can go on from there. */ keep?: (heard: HeardBefore) => Promise<void> }

const parent = (p: string) => p.slice(0, Math.max(0, p.lastIndexOf('/')))
const distinct = (xs: (string | undefined)[]) => [...new Set(xs.map((x) => x?.trim()).filter((x): x is string => !!x))]

/** The album a file belongs to: its folder, or the one above a "Disc 2". */
export function albumFolder(path: string): string {
  const dir = parent(path)
  return DISC.test(dir.split('/').at(-1) ?? '') ? parent(dir) : dir
}

/** Every audio file's facts, reusing what is known of a file whose size and date haven't changed. */
export async function hearAll(files: SourceFile[], before: HeardBefore, { onProgress, signal, alive, keep }: Hearing = {}) {
  const audio = files.filter((f) => isAudio(f.path))
  const heard: HeardBefore = {}
  const unreadable: string[] = []
  const lost: string[] = []
  let fresh = 0
  const covers = new Map<string, () => Promise<Picture | null>>()
  let next = 0
  let done = 0
  let stopped = false
  const one = async () => {
    while (next < audio.length && !stopped) {
      signal?.throwIfAborted()
      const f = audio[next++]
      const old = before[f.path]
      try {
        const file = await f.open()
        const at = { bytes: file.size, mtime: file.lastModified }
        const again = () => readAudio(file, f.path)
        // What was measured as well as it would be now: an MP3 without a picture since 3, a constant one since 2.
        const sure = old && (old.by === HEARING || (old.codec === 'mp3' && !old.tags.picture && (old.by === 3 || (old.by === 2 && !old.sound.vbr))))
        if (sure && old.bytes === at.bytes && old.mtime === at.mtime) {
          heard[f.path] = old
          if (old.tags.picture) covers.set(f.path, async () => (await again()).cover?.() ?? null)
        } else {
          const { codec, sound, tags, cover, pic, over } = await again()
          heard[f.path] = { ...at, codec, sound, tags, ...(pic ? { pic } : {}), ...(over ? { over } : {}), by: HEARING }
          if (cover) covers.set(f.path, cover)
          if (++fresh % KEEP_EVERY === 0) await keep?.({ ...heard })
        }
      } catch (e) {
        if (signal?.aborted) throw e
        // A damaged file and a pulled cable fail alike. The drive itself tells which.
        if (alive && !(await alive())) { stopped = true; throw new Unplugged(Object.keys(heard).length, audio.length) }
        lost.push(f.path)
        unreadable.push(`${f.path}: ${e instanceof Error ? e.message : 'could not be read'}`)
      }
      done += 1
      onProgress?.({ done, total: audio.length, name: f.path })
    }
  }
  const all = await Promise.allSettled(Array.from({ length: AT_ONCE }, one))
  const failed = all.find((x) => x.status === 'rejected')
  if (failed) {
    if (fresh) await keep?.({ ...heard })
    // The files open at that moment may still have made it.
    throw failed.reason instanceof Unplugged ? new Unplugged(Object.keys(heard).length, audio.length) : failed.reason
  }
  return { heard, unreadable: unreadable.sort(), lost, covers }
}

/**
 * Files that an earlier reading of everything found, and that this one couldn't see (`hidesFile`). They are kept
 * as they were, unless their place on the player is gone or something visible has taken it: the same file under a
 * better name, or the same number of the same album.
 */
export function stillHidden(files: SourceFile[], before: HeardBefore, heard: HeardBefore): HeardBefore {
  const there = new Set(files.map((f) => f.path))
  const lost = Object.keys(before).filter((p) => hidesFile(p) && !there.has(p))
  if (!lost.length) return {}
  const marks = (p: string, h: Heard) => {
    const { disc, track, album } = h.tags
    const no = `${numberOf(disc).no ?? 1}-${numberOf(track).no ?? numberFromFile(p)}`
    return [`${h.bytes}, ${h.sound.secs}`, `${albumFolder(p)}/${no}`, ...(album ? [`${sameKey(album)}|${no}`] : [])]
  }
  const taken = new Set(Object.entries(heard).flatMap(([p, h]) => marks(p, h)))
  // The nearest folder above it that can be seen has to be there: another card has none of this.
  const standing = (p: string) => { const parts = p.split('/'); const at = parts.slice(0, parts.findIndex(hidesFile)).join('/'); return files.some((f) => f.path.startsWith(at ? `${at}/` : '')) }
  return Object.fromEntries(lost.filter((p) => standing(p) && !marks(p, before[p]).some((m) => taken.has(m))).map((p) => [p, before[p]]))
}

/** The tracks of one folder, in playing order, and the numbers that aren't there. `lost`: files that are there and can't be read, so their numbers aren't missing. */
export function tracksOf(folder: string, paths: string[], heard: HeardBefore, lost: string[] = []): { tracks: Track[]; missing: string[] } {
  const totals = new Map<number, number>()
  const tracks = paths.map((p): Track => {
    const h = heard[p]
    const file = folder ? p.slice(folder.length + 1) : p
    const n = numberOf(h.tags.track)
    const inDisc = DISC.exec(parent(file).split('/').at(-1) ?? '')
    const disc = numberOf(h.tags.disc).no ?? (inDisc ? Number(inDisc[1]) : 1)
    if (n.of) totals.set(disc, Math.max(totals.get(disc) ?? 0, n.of))
    return {
      file, disc: disc || 1, no: n.no ?? numberFromFile(file), title: h.tags.title || titleFromFile(file),
      secs: Math.round(h.sound.secs), codec: h.codec, kbps: h.sound.kbps, vbr: h.sound.vbr, hz: h.sound.hz, bits: h.sound.bits, bytes: h.bytes,
      ...(h.sound.v === undefined ? {} : { v: h.sound.v }),
      ...(h.sound.cutFrom ? { cutFrom: Math.round(h.sound.cutFrom) } : {}),
    }
  }).sort((a, b) => a.disc - b.disc || (a.no ?? 999) - (b.no ?? 999) || a.file.localeCompare(b.file))
  const inside = (p: string) => (folder ? p.slice(folder.length + 1) : p)
  const silent = lost.map((p) => { const d = DISC.exec(parent(inside(p)).split('/').at(-1) ?? ''); return { disc: d ? Number(d[1]) : tracks[0]?.disc ?? 1, no: numberFromFile(p) } })
  const discs = [...new Set(tracks.map((t) => t.disc))]
  const missing: string[] = []
  for (const d of discs) {
    const have = new Set([...tracks, ...silent].filter((t) => t.disc === d).map((t) => t.no))
    if (have.has(null)) continue // Without every number, a gap can't be told from a missing tag.
    const top = Math.max(...[...have].map((x) => x ?? 0))
    // A second disc numbered on from the first starts where that one stopped.
    const from = d > 1 && Math.min(...[...have].map((x) => x ?? 0)) > 1 && !have.has(1) ? Math.min(...[...have].map((x) => x ?? 0)) : 1
    // A total in the tags is believed only when it is near what is there: many say the whole set's.
    const said = totals.get(d) ?? 0
    const until = said > top && said - top <= 4 ? said : top
    for (let i = from; i <= until; i++) if (!have.has(i)) missing.push(discs.length > 1 ? `${d}-${String(i).padStart(2, '0')}` : String(i))
  }
  return { tracks, missing }
}

/** What would make a player split the album up, or list it without a name. */
export function tagTrouble(paths: string[], heard: HeardBefore): string[] {
  const tags = paths.map((p) => heard[p].tags)
  const n = (k: keyof Tags) => tags.filter((t) => !t[k]).length
  const out: string[] = []
  const say = (count: number, what: string) => { if (count) out.push(count === tags.length ? `No track has ${what}` : `${count} of ${tags.length} tracks without ${what}`) }
  say(n('album'), 'an album name')
  say(n('title'), 'a title')
  say(n('track'), 'a track number')
  const bad = tags.filter((t) => broken(t.title) || broken(t.artist) || broken(t.album)).length
  if (bad) out.push(`Broken characters in the tags of ${bad} of ${tags.length} tracks`)
  const odd = paths.filter(hidesFile)
  if (odd.length) out.push(`Broken characters in ${odd.length === 1 ? 'a file name' : `${odd.length} file names`}: ${odd.slice(0, 6).map((p) => { const no = numberOf(heard[p].tags.track).no ?? numberFromFile(p); return no ? `track ${no}` : titleFromFile(p) }).join(', ')}${odd.length > 6 ? ' and more' : ''}`)
  const albums = distinct(tags.map((t) => t.album))
  if (albums.length > 1) out.push(`${albums.length} album names: ${albums.slice(0, 3).join(' / ')}`)
  const owners = distinct(tags.map((t) => t.albumArtist))
  if (owners.length > 1) out.push(`${owners.length} album artists: ${owners.slice(0, 3).join(' / ')}`)
  else if (owners.length && n('albumArtist')) out.push(`${n('albumArtist')} of ${tags.length} tracks without the album artist`)
  else if (!owners.length && distinct(tags.map((t) => t.artist)).length > 1) out.push('Several artists and no album artist')
  return out
}

const COVER = /^(cover|folder|front|album|albumart.*)\.(jpe?g|png|webp)$/i

/** The day most of the files are from. A clock that was never set says 1980, and that is no date. */
function dayFrom(times: number[]): string | undefined {
  const real = times.filter((t) => t > Date.UTC(1996, 0, 1) && t < Date.now() + 86_400_000).sort((a, b) => a - b)
  if (!real.length) return undefined
  const d = new Date(real[real.length >> 1])
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The player, read: every folder with music in it becomes an album. `all` when `files` can't have left any out. */
export async function scanPlayer(files: SourceFile[], before: HeardBefore, how: Hearing = {}, all = true): Promise<Found> {
  const { heard, unreadable, lost, covers } = await hearAll(files, before, how)
  if (!all) Object.assign(heard, stillHidden(files, before, heard))
  const folders = new Map<string, string[]>()
  for (const p of Object.keys(heard).sort()) { const f = albumFolder(p); folders.set(f, [...(folders.get(f) ?? []), p]) }
  const loose = files.filter((f) => !isAudio(f.path))
  const albumCovers: Found['covers'] = new Map()
  const albums: FoundAlbum[] = []
  // Sizes come with the files the browser listed, or from opening them: only the pictures and booklets are left to ask.
  const weigh = new Map<string, number>()
  let bytes = Object.values(heard).reduce((s, h) => s + h.bytes, 0)
  for (const f of loose) {
    how.signal?.throwIfAborted()
    const n = await f.size().catch(async () => { if (how.alive && !(await how.alive())) throw new Unplugged(Object.keys(heard).length, Object.keys(heard).length); return 0 })
    weigh.set(f.path, n)
    bytes += n
  }
  for (const [folder, paths] of folders) {
    const said = fromFolder(folder)
    const tags = paths.map((p) => heard[p].tags)
    const dumb = lost.filter((p) => albumFolder(p) === folder)
    const { tracks, missing } = tracksOf(folder, paths, heard, dumb)
    const from = dayFrom(paths.map((p) => heard[p].mtime))
    const beside = loose.filter((f) => f.path.startsWith(`${folder}/`))
    const file = beside.find((f) => COVER.test(f.path.split('/').at(-1)!))
    const inside = paths.find((p) => covers.has(p))
    if (inside) albumCovers.set(folder, covers.get(inside)!)
    else if (file) albumCovers.set(folder, async () => { const b = await file.open(); return { type: b.type || 'image/jpeg', bytes: new Uint8Array(await b.arrayBuffer()) } })
    const owner = distinct(tags.map((t) => t.albumArtist))
    const singers = distinct(tags.map((t) => t.artist))
    const [picture, spills] = [pictureTrouble(paths, heard), spillsOf(paths, heard)]
    albums.push({
      folder,
      category: said.category ?? 'Album',
      artist: said.artist || (owner.length === 1 ? owner[0] : singers.length === 1 ? singers[0] : ''),
      title: said.title || distinct(tags.map((t) => t.album))[0] || folder,
      year: said.year || distinct(tags.map((t) => yearOf(t.date)))[0] || '',
      genre: distinct(tags.flatMap((t) => t.genre?.split('; ') ?? [])).slice(0, 3).join('; '),
      tracks, missing, tagTrouble: tagTrouble(paths, heard), unread: dumb.map((p) => p.slice(folder.length + 1)), ...(from ? { filesFrom: from } : {}),
      hasCover: !!inside || !!file || tags.some((t) => t.picture), ...(picture ? { picture } : {}), ...(spills.length ? { spills } : {}),
      bytes: paths.reduce((s, p) => s + heard[p].bytes, 0) + beside.reduce((s, f) => s + (weigh.get(f.path) ?? 0), 0),
    })
  }
  const damaged = [...new Set(lost.map(albumFolder))].filter((f) => !folders.has(f))
  return { albums, unreadable, damaged, bytes, heard, covers: albumCovers }
}

export const totalSecs = (a: { tracks: Track[] }) => a.tracks.reduce((s, t) => s + t.secs, 0)
export type { Category }
