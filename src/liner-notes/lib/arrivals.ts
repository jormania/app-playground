import type { Album, Category, Kind, Track } from '../domain'
import { yearOf, type Picture } from './audio'
import { checklist, clock, type Check } from './checks'
import { albumFor, albumKey } from './merge'
import { isCategory, sameKey } from './names'
import { albumTier, better, formatOf, meanKbps } from './quality'
import { albumFolder, hearAll, tagTrouble, tracksOf, type Progress } from './scan'
import type { SourceFile } from './source'

/** New music in the laptop's music folder, before it goes anywhere: one release each, as the skill's own script groups them. */
export interface Arrival {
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
  files: SourceFile[]
  cover?: () => Promise<Picture | null>
}

const distinct = (xs: (string | undefined)[]) => [...new Set(xs.map((x) => x?.trim()).filter((x): x is string => !!x))]
const one = (xs: (string | undefined)[]) => { const d = distinct(xs); return d.length === 1 ? d[0] : '' }

/** The skill's guess, by the same signs: genre and title words, or a conductor and a work. */
export function suggest(tags: { genre?: string; album?: string; conductor?: string; work?: string }[]): Category {
  const genre = tags.map((t) => t.genre ?? '').join(' ').toLowerCase()
  if (/soundtrack|\bost\b|\bscore\b/.test(`${genre} ${tags.map((t) => t.album ?? '').join(' ').toLowerCase()}`)) return 'OST'
  if (/classical|baroque|opera|symphon|chamber|romantic era/.test(genre) || tags.some((t) => t.conductor || t.work)) return 'Classical'
  return 'Album'
}

/** The folders already filed on the laptop are not new. */
export const alreadyFiled = (name: string) => isCategory(name)

export async function readArrivals(files: SourceFile[], onProgress?: (p: Progress) => void, signal?: AbortSignal): Promise<{ arrivals: Arrival[]; unreadable: string[] }> {
  const { heard, unreadable, covers } = await hearAll(files, {}, onProgress, signal)
  const groups = new Map<string, string[]>()
  for (const p of Object.keys(heard).sort()) { const k = `${albumFolder(p)}\n${heard[p].tags.album ?? ''}`; groups.set(k, [...(groups.get(k) ?? []), p]) }
  const by = new Map(files.map((f) => [f.path, f]))
  const arrivals = [...groups].map(([key, paths]): Arrival => {
    const source = key.split('\n')[0]
    const tags = paths.map((p) => heard[p].tags)
    const pictured = paths.find((p) => covers.has(p))
    return {
      source,
      artist: one(tags.map((t) => t.albumArtist)) || one(tags.map((t) => t.artist)),
      title: tags[0].album ?? '',
      year: one(tags.map((t) => yearOf(t.date))),
      originalYear: one(tags.map((t) => yearOf(t.originalDate))),
      category: suggest(tags),
      ...tracksOf(source, paths, heard),
      tagTrouble: tagTrouble(paths, heard),
      hasCover: !!pictured || files.some((f) => albumFolder(f.path) === source && /\.(jpe?g|png|webp)$/i.test(f.path)),
      files: paths.map((p) => by.get(p)!),
      cover: pictured ? covers.get(pictured) : undefined,
    }
  })
  return { arrivals, unreadable }
}

export type Verdict = 'new' | 'better' | 'fills' | 'same' | 'worse'
export const VERDICT: Record<Verdict, string> = {
  new: 'Not on the player', better: 'Better than the player’s copy', fills: 'Has tracks the player is missing', same: 'No better than the player’s copy', worse: 'Worse than the player’s copy',
}
/** A few seconds is another master; more is another song. */
const CLOSE_SECS = 5

export interface Comparison { verdict: Verdict; kind: Kind; onPlayer: Album | null; checks: Check[] }

const sameTrack = (a: Track, b: Track) => sameKey(a.title) === sameKey(b.title) || (a.no !== null && a.no === b.no && a.disc === b.disc && Math.abs(a.secs - b.secs) <= CLOSE_SECS)

/** An arrival against the checklist and against the player. */
export function compare(a: Arrival, albums: Album[]): Comparison {
  const here = albums.filter((x) => !x.gone)
  const p = albumFor({ folder: '', artist: a.artist, title: a.title }, here) ?? here.find((x) => sameKey(x.title) === sameKey(a.title) && x.tracks.some((t) => a.tracks.some((n) => sameTrack(t, n)))) ?? null
  const checks: Check[] = checklist(a).filter((c) => c.id !== 'twice')
  if (!a.title || !a.artist || !a.year) {
    const no = [!a.artist && 'artist', !a.title && 'title', !a.year && 'year'].filter(Boolean).join(', ')
    checks.push({ id: 'named', label: 'Artist, title and year', state: 'bad', detail: `The tags don’t give the ${no}. Fill it in below.` })
  } else if (a.originalYear && a.originalYear !== a.year) checks.push({ id: 'named', label: 'Year of the first release', state: 'look', detail: `This edition is from ${a.year}, the first from ${a.originalYear}. The player’s folders use the first.` })
  if (!p) return { verdict: 'new', kind: 'add', onPlayer: null, checks }

  const absent = p.tracks.filter((t) => !a.tracks.some((n) => sameTrack(n, t)))
  const off = p.tracks.flatMap((t) => { const n = a.tracks.find((x) => sameTrack(x, t)); return n && Math.abs(n.secs - t.secs) > CLOSE_SECS ? [{ t, n }] : [] })
  const fills = p.missing.length > 0 && a.tracks.some((n) => !p.tracks.some((t) => sameTrack(t, n)))
  checks.push({
    id: 'whole', label: 'Has every track the player has', state: absent.length && !fills ? 'bad' : 'ok',
    detail: absent.length ? (fills ? `Only the missing ones: the other ${absent.length} are on the player` : `Not here: ${absent.slice(0, 4).map((t) => t.title).join(', ')}${absent.length > 4 ? ` and ${absent.length - 4} more` : ''}`) : `All ${p.tracks.length}`,
  })
  checks.push({
    id: 'lengths', label: 'Same lengths as on the player', state: off.length ? 'look' : 'ok',
    detail: off.length ? `${off.slice(0, 3).map(({ t, n }) => `${t.title}: ${clock(n.secs)} here, ${clock(t.secs)} there`).join('; ')}${off.length > 3 ? ` and ${off.length - 3} more` : ''}. Another version, or cut off.` : `Within ${CLOSE_SECS} seconds`,
    files: off.map(({ n }) => n.file),
  })
  const [mine, theirs] = [albumTier(a), albumTier(p)]
  const up = better(mine, theirs) || (mine === theirs && mine !== 'lossless' && meanKbps(a.tracks) > meanKbps(p.tracks) + 16) || (mine === theirs && mine === 'lossless' && (a.tracks[0]?.bits ?? 0) > (p.tracks[0]?.bits ?? 0))
  const down = better(theirs, mine) || (mine === theirs && mine !== 'lossless' && meanKbps(p.tracks) > meanKbps(a.tracks) + 16)
  const verdict: Verdict = fills && absent.length ? 'fills' : up ? 'better' : fills ? 'fills' : down ? 'worse' : 'same'
  checks.push({
    id: 'better', label: 'Better than what is there', state: verdict === 'better' || verdict === 'fills' ? 'ok' : verdict === 'same' ? 'look' : 'bad',
    detail: `${formatOf(a.tracks)} here, ${formatOf(p.tracks)} on the player`,
  })
  return { verdict, kind: verdict === 'fills' ? 'fill' : 'replace', onPlayer: p, checks }
}
export const arrivalKey = (a: Arrival) => `${a.source}\n${albumKey(a)}`
