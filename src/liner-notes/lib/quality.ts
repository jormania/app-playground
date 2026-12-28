import type { Album, Track } from '../domain'

/** 128 and 160 are too low, 192 will do: the owner's own line, in the music-library skill too. */
export const FLOOR = 192
/** A variable file spends little on quiet music, so its average is judged more gently. */
export const VBR_FLOOR = 144

export const TIERS = ['lossless', 'top', 'fair', 'low'] as const
export type Tier = (typeof TIERS)[number]
export const TIER_LABEL: Record<Tier, string> = { lossless: 'Lossless', top: '320 and near it', fair: '192 and up', low: 'Below 192' }

/** V0 to V2 can't be told from the CD by ear and V4 is still sound; what they average says how busy the music is. */
export function tierOf(t: Pick<Track, 'codec' | 'kbps' | 'vbr' | 'v'>): Tier {
  if (t.codec === 'flac') return 'lossless'
  if (t.vbr && t.v !== undefined && t.v <= 2) return 'top'
  if (t.vbr && t.v !== undefined && t.v <= 4) return t.kbps >= 220 ? 'top' : 'fair'
  if (t.kbps < (t.vbr ? VBR_FLOOR : FLOOR)) return 'low'
  // LAME's best variable setting averages about 245.
  return t.kbps >= (t.vbr ? 220 : 300) ? 'top' : 'fair'
}
const rank = (t: Tier) => TIERS.indexOf(t)
/** An album is as good as its worst track. */
export const albumTier = (a: Pick<Album, 'tracks'>): Tier => TIERS[Math.max(0, ...a.tracks.map((t) => rank(tierOf(t))))]
export const better = (a: Tier, b: Tier) => rank(a) < rank(b)

const khz = (hz: number) => String(Math.round(hz / 100) / 10)
/** "FLAC 24/96", "MP3 320", "MP3 variable": what the files are, not how large. */
export const encodingOf = (t: Track): string => (t.codec === 'flac' ? `FLAC ${t.bits ?? 16}/${khz(t.hz)}` : t.vbr ? 'MP3 variable' : `MP3 ${t.kbps}`)
export function encodings(tracks: Track[]): { name: string; n: number }[] {
  const by = new Map<string, number>()
  for (const t of tracks) by.set(encodingOf(t), (by.get(encodingOf(t)) ?? 0) + 1)
  return [...by].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n)
}
/**
 * What an album is really made of. A variable MP3 differs from track to track by design, and an encoder may leave a
 * loud track at a constant 320: good ones are never a mix with other MP3s. Beside FLAC every MP3 counts.
 */
export function sources(tracks: Track[]): { name: string; n: number }[] {
  if (tracks.some((t) => t.codec === 'flac')) return encodings(tracks)
  const rest = tracks.filter((t) => !t.vbr || tierOf(t) === 'low')
  return encodings(rest.length ? rest : tracks)
}
export const meanKbps = (tracks: Track[]) => {
  const secs = tracks.reduce((s, t) => s + t.secs, 0)
  return secs ? Math.round(tracks.reduce((s, t) => s + t.kbps * t.secs, 0) / secs) : 0
}
export const lowestKbps = (tracks: Track[]) => (tracks.length ? Math.min(...tracks.map((t) => t.kbps)) : 0)
/** One line for an album: "MP3 320", "MP3 variable, about 238", "MP3 320 and variable, about 260", "FLAC 16/44.1", "Mixed: MP3 320, MP3 128". */
export function formatOf(tracks: Track[]): string {
  const all = encodings(tracks)
  if (!all.length) return ''
  if (all.length > 1 && sources(tracks).length < 2) return `${all.find((e) => e.name !== 'MP3 variable')!.name} and variable, about ${meanKbps(tracks)}`
  if (all.length > 1) return `Mixed: ${all.slice(0, 3).map((e) => e.name).join(', ')}`
  return all[0].name === 'MP3 variable' ? `MP3 variable, about ${meanKbps(tracks)}` : all[0].name
}

/** Tells one copy of an album from another, and is readable in Notion and in a brief. */
export const fingerprint = (tracks: Track[]) => (tracks.length ? `${formatOf(tracks)}, ${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'}` : '')

/** 252 seconds is 4:12. */
export const clock = (secs: number) => { const s = Math.round(secs); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}` }
