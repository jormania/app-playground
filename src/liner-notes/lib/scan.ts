import type { Album, Category, Track } from '../domain'
import { isAudio, numberOf, readAudio, yearOf, type Picture, type Sound, type Tags } from './audio'
import { broken, DISC, fromFolder, hidesFile, numberFromFile, sameKey, titleFromFile } from './names'
import type { SourceFile } from './source'

/** What one file said, kept so that the next reading only opens files that changed. */
export interface Heard { bytes: number; mtime: number; codec: 'mp3' | 'flac'; sound: Sound; tags: Tags; /** Which `HEARING` measured it. */ by?: number }
export type HeardBefore = Record<string, Heard>

/** Raise it when files are measured better. 2: a variable MP3 without a header is listened to in several places. */
const HEARING = 2

/** An album as a reading finds it: everything but what only you or time can say. */
export type FoundAlbum = Omit<Album, 'id' | 'firstSeen' | 'lastSeen' | 'gone' | 'note' | 'fine' | 'notionId' | 'unsent'>
export interface Found { albums: FoundAlbum[]; unreadable: string[]; bytes: number; heard: HeardBefore; covers: Map<string, () => Promise<Picture | null>> }
export interface Progress { done: number; total: number; name: string }

/** Files side by side: a USB player gains from a few at once and nothing from many. */
const AT_ONCE = 4

const parent = (p: string) => p.slice(0, Math.max(0, p.lastIndexOf('/')))
const distinct = (xs: (string | undefined)[]) => [...new Set(xs.map((x) => x?.trim()).filter((x): x is string => !!x))]

/** The album a file belongs to: its folder, or the one above a "Disc 2". */
export function albumFolder(path: string): string {
  const dir = parent(path)
  return DISC.test(dir.split('/').at(-1) ?? '') ? parent(dir) : dir
}

/** Every audio file's facts, reusing what is known of a file whose size and date haven't changed. */
export async function hearAll(files: SourceFile[], before: HeardBefore, onProgress?: (p: Progress) => void, signal?: AbortSignal) {
  const audio = files.filter((f) => isAudio(f.path))
  const heard: HeardBefore = {}
  const unreadable: string[] = []
  const covers = new Map<string, () => Promise<Picture | null>>()
  let next = 0
  let done = 0
  const one = async () => {
    while (next < audio.length) {
      signal?.throwIfAborted()
      const f = audio[next++]
      const old = before[f.path]
      try {
        const file = await f.open()
        const at = { bytes: file.size, mtime: file.lastModified }
        const again = () => readAudio(file, f.path)
        // Only a constant MP3 could have been measured wrongly before.
        const sure = old && (old.by === HEARING || old.codec === 'flac' || old.sound.vbr)
        if (sure && old.bytes === at.bytes && old.mtime === at.mtime) {
          heard[f.path] = old
          if (old.tags.picture) covers.set(f.path, async () => (await again()).cover?.() ?? null)
        } else {
          const { codec, sound, tags, cover } = await again()
          heard[f.path] = { ...at, codec, sound, tags, by: HEARING }
          if (cover) covers.set(f.path, cover)
        }
      } catch (e) {
        if (signal?.aborted) throw e
        unreadable.push(`${f.path}: ${e instanceof Error ? e.message : 'could not be read'}`)
      }
      done += 1
      onProgress?.({ done, total: audio.length, name: f.path })
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, one))
  return { heard, unreadable: unreadable.sort(), covers }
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

/** The tracks of one folder, in playing order, and the numbers that aren't there. */
export function tracksOf(folder: string, paths: string[], heard: HeardBefore): { tracks: Track[]; missing: string[] } {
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
      ...(h.sound.cutFrom ? { cutFrom: Math.round(h.sound.cutFrom) } : {}),
    }
  }).sort((a, b) => a.disc - b.disc || (a.no ?? 999) - (b.no ?? 999) || a.file.localeCompare(b.file))
  const discs = [...new Set(tracks.map((t) => t.disc))]
  const missing: string[] = []
  for (const d of discs) {
    const have = new Set(tracks.filter((t) => t.disc === d).map((t) => t.no))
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

/** The player, read: every folder with music in it becomes an album. `all` when `files` can't have left any out. */
export async function scanPlayer(files: SourceFile[], before: HeardBefore, onProgress?: (p: Progress) => void, signal?: AbortSignal, all = true): Promise<Found> {
  const { heard, unreadable, covers } = await hearAll(files, before, onProgress, signal)
  if (!all) Object.assign(heard, stillHidden(files, before, heard))
  const folders = new Map<string, string[]>()
  for (const p of Object.keys(heard).sort()) { const f = albumFolder(p); folders.set(f, [...(folders.get(f) ?? []), p]) }
  const loose = files.filter((f) => !isAudio(f.path))
  const albumCovers: Found['covers'] = new Map()
  const albums: FoundAlbum[] = []
  // Sizes come with the files the browser listed, or from opening them: only the pictures and booklets are left to ask.
  const weigh = new Map<string, number>()
  let bytes = Object.values(heard).reduce((s, h) => s + h.bytes, 0)
  for (const f of loose) { const n = await f.size().catch(() => 0); weigh.set(f.path, n); bytes += n }
  for (const [folder, paths] of folders) {
    const said = fromFolder(folder)
    const tags = paths.map((p) => heard[p].tags)
    const { tracks, missing } = tracksOf(folder, paths, heard)
    const beside = loose.filter((f) => f.path.startsWith(`${folder}/`))
    const file = beside.find((f) => COVER.test(f.path.split('/').at(-1)!))
    const inside = paths.find((p) => covers.has(p))
    if (inside) albumCovers.set(folder, covers.get(inside)!)
    else if (file) albumCovers.set(folder, async () => { const b = await file.open(); return { type: b.type || 'image/jpeg', bytes: new Uint8Array(await b.arrayBuffer()) } })
    const owner = distinct(tags.map((t) => t.albumArtist))
    const singers = distinct(tags.map((t) => t.artist))
    albums.push({
      folder,
      category: said.category ?? 'Album',
      artist: said.artist || (owner.length === 1 ? owner[0] : singers.length === 1 ? singers[0] : ''),
      title: said.title || distinct(tags.map((t) => t.album))[0] || folder,
      year: said.year || distinct(tags.map((t) => yearOf(t.date)))[0] || '',
      genre: distinct(tags.flatMap((t) => t.genre?.split('; ') ?? [])).slice(0, 3).join('; '),
      tracks, missing, tagTrouble: tagTrouble(paths, heard),
      hasCover: !!inside || !!file || tags.some((t) => t.picture),
      bytes: paths.reduce((s, p) => s + heard[p].bytes, 0) + beside.reduce((s, f) => s + (weigh.get(f.path) ?? 0), 0),
    })
  }
  return { albums, unreadable, bytes, heard, covers: albumCovers }
}

export const totalSecs = (a: { tracks: Track[] }) => a.tracks.reduce((s, t) => s + t.secs, 0)
export type { Category }
