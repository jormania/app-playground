import type { Album } from '../domain'
import { numberOf, type Over, type PictureFacts } from './audio'
import { numberFromFile } from './names'
import type { HeardBefore } from './scan'

/**
 * What the player's own firmware can show (a Hidizs AP30; LINER_NOTES.md, "What the player can show"). It says nothing
 * when it can't: a cover over these limits is its default picture, and a tag over its room runs into the next.
 */
export const COVER_PX = 600
export const COVER_BYTES = 256 * 1024

/** Why the player won't show this picture, or nothing. */
export function unseen(p: PictureFacts): string {
  if (Math.max(p.w, p.h) > COVER_PX) return `${p.w} × ${p.h} pixels, and the player stops at ${COVER_PX} × ${COVER_PX}`
  if (p.kind === 'progressive') return 'a progressive JPEG, and the player only opens the ordinary kind'
  if (p.kind !== 'jpeg') return `${p.kind === 'png' ? 'a PNG' : 'not a JPEG'}, and the player only opens JPEG`
  if (p.bytes > COVER_BYTES) return `${Math.round(p.bytes / 1024)} KB, and the player stops at ${COVER_BYTES / 1024}`
  return ''
}
/** The album's covers in one sentence. Every track carries its own, and mostly it is the same one. */
export function pictureTrouble(paths: string[], heard: HeardBefore): string {
  const why = paths.map((p) => (heard[p].pic ? unseen(heard[p].pic) : ''))
  const bad = why.filter(Boolean)
  if (!bad.length) return ''
  const most = [...new Set(bad)].sort((a, b) => bad.filter((x) => x === b).length - bad.filter((x) => x === a).length)[0]
  return bad.length === paths.length ? `The cover is ${most}` : `On ${bad.length} of ${paths.length} tracks the cover is ${most}`
}

/** How the sentence about track numbers opens: the one job for every album looks for it. */
export const FRACTIONS = 'Track numbers like “1/12”'
const NAMES: Record<Over, string> = { track: 'number', title: 'title', artist: 'artist', album: 'album name', genre: 'genre', albumArtist: 'album artist' }
export function spillsOf(paths: string[], heard: HeardBefore): string[] {
  const of = (k: Over) => paths.filter((p) => heard[p].over?.includes(k))
  const out: string[] = []
  const n = of('track').length
  if (n) out.push(`${FRACTIONS} in ${n === paths.length ? 'every file' : `${n} of ${paths.length} files`}, which the player mixes up with the year`)
  for (const k of ['title', 'artist', 'album', 'genre', 'albumArtist'] as const) {
    const long = of(k)
    if (!long.length) continue
    const which = long.map((p) => numberOf(heard[p].tags.track).no ?? numberFromFile(p)).filter((x) => x !== null)
    out.push(`Too long for the player: the ${NAMES[k]} of ${long.length === paths.length ? 'every track' : which.length === long.length && long.length <= 4 ? `track ${which.join(', ')}` : `${long.length} tracks`}`)
  }
  return out
}
/** Something that `EVERY` puts right: no words are needed for it, only a smaller picture and a plain number. */
export const unfit = (a: Pick<Album, 'picture' | 'spills' | 'tagTrouble'>) => !!a.picture || [...a.tagTrouble, ...(a.spills ?? [])].some((s) => s.startsWith(FRACTIONS))
/** The one job that does it for the whole player. Its name is how it is known, here and in Notion. */
export const EVERY = 'Covers and track numbers the player can’t show'
export const isEvery = (t: { kind: string; title: string; folder: string }) => t.kind === 'tags' && !t.folder && t.title === EVERY
