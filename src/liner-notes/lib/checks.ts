import type { Album, Track, Trouble } from '../domain'
import { albumKey } from './merge'
import { clock, encodingOf, formatOf, sources, tierOf } from './quality'

export { clock }

/**
 * The checklist every album goes through, on the player and before it gets there. One list, so what is
 * asked of new music is what is asked of the old.
 *
 * `bad` is something to fix, `look` something only you can judge, `unknown` not checked yet.
 */
export type State = 'ok' | 'bad' | 'look' | 'unknown'
export interface Check { id: string; label: string; state: State; detail: string; /** Track files it is about. */ files?: string[] }

/** Interludes are short too, so this is a question and not a verdict. */
export const SHORT_SECS = 20
/** What a to-do about short tracks opens with: most are meant to be short, so the published length is asked for before a new copy is. */
export const LENGTHS = 'Check the published track lengths'

export const TROUBLE: Record<Trouble, { label: string; state: 'bad' | 'look'; filter: string; what: string }> = {
  low: { label: 'Bitrate', state: 'bad', filter: 'Low bitrate', what: 'Below 192 kbps' },
  missing: { label: 'Every track there', state: 'bad', filter: 'Missing tracks', what: 'Numbers skipped, or fewer than the tags promise' },
  cut: { label: 'No track cut off', state: 'bad', filter: 'Cut off', what: 'The file stops before its own stated length' },
  short: { label: 'No suspiciously short track', state: 'look', filter: 'Very short', what: `Under ${SHORT_SECS} seconds: most are interludes. The skill can check the published length` },
  mixed: { label: 'Even quality throughout', state: 'look', filter: 'Mixed quality', what: 'Different fixed bitrates, or MP3 among FLAC. Good variable MP3 is fine' },
  tags: { label: 'Tags complete and agreeing', state: 'look', filter: 'Tags', what: 'The player may split it up or show no name' },
  cover: { label: 'Has a cover', state: 'look', filter: 'No cover', what: 'No picture inside the files or beside them' },
  twice: { label: 'On the player once', state: 'look', filter: 'Twice', what: 'The same album in two folders' },
}

const some = (tracks: Track[], say: (t: Track) => string) => `${tracks.slice(0, 4).map(say).join(', ')}${tracks.length > 4 ? ` and ${tracks.length - 4} more` : ''}`
const called = (t: Track) => `${t.no ? `${t.no} ` : ''}${t.title}`
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

type Checked = Pick<Album, 'tracks' | 'missing' | 'tagTrouble' | 'hasCover'>
export function troublesOf(a: Checked, twice = false): Partial<Record<Trouble, { detail: string; files?: string[] }>> {
  const out: ReturnType<typeof troublesOf> = {}
  const low = a.tracks.filter((t) => tierOf(t) === 'low')
  if (low.length) out.low = { detail: `${low.length === a.tracks.length ? 'Every track' : count(low.length, 'track')} at ${lowRange(low)} kbps`, files: low.map((t) => t.file) }
  if (a.missing.length) out.missing = { detail: `${a.missing.length === 1 ? 'Track' : 'Tracks'} ${a.missing.slice(0, 8).join(', ')}${a.missing.length > 8 ? ` and ${a.missing.length - 8} more` : ''} not there` }
  const cut = a.tracks.filter((t) => t.cutFrom)
  if (cut.length) out.cut = { detail: some(cut, (t) => `${called(t)} stops at ${clock(t.secs)} of ${clock(t.cutFrom!)}`), files: cut.map((t) => t.file) }
  const short = a.tracks.filter((t) => !t.cutFrom && t.secs < SHORT_SECS)
  if (short.length) out.short = { detail: some(short, (t) => `${called(t)}, ${clock(t.secs)}`), files: short.map((t) => t.file) }
  const kinds = sources(a.tracks)
  if (kinds.length > 1) {
    const usual = kinds[0].name
    out.mixed = { detail: kinds.map((k) => `${k.n} × ${k.name}`).join(', '), files: a.tracks.filter((t) => encodingOf(t) !== usual && kinds.some((k) => k.name === encodingOf(t))).map((t) => t.file) }
  }
  if (a.tagTrouble.length) out.tags = { detail: a.tagTrouble.join('. ') }
  if (!a.hasCover) out.cover = { detail: 'No picture found' }
  if (twice) out.twice = { detail: 'Also in another folder' }
  return out
}
const lowRange = (ts: Track[]) => { const [a, b] = [Math.min(...ts.map((t) => t.kbps)), Math.max(...ts.map((t) => t.kbps))]; return a === b ? String(a) : `${a} to ${b}` }

const PASSED: Record<Trouble, (a: Checked) => string> = {
  low: (a) => { const k = Math.min(...a.tracks.map((t) => t.kbps)); return a.tracks.every((t) => t.codec === 'flac') ? 'All lossless' : `None below ${k} kbps` },
  missing: (a) => count(a.tracks.length, 'track'),
  cut: () => 'Each as long as it says',
  short: () => 'None',
  mixed: (a) => formatOf(a.tracks),
  tags: () => 'Titles, numbers and names agree',
  cover: () => 'Yes',
  twice: () => 'Yes',
}

/** Folders of albums that are on the player more than once. */
export function twiceOver(albums: Album[]): Set<string> {
  const by = new Map<string, string[]>()
  for (const a of albums) if (!a.gone) by.set(albumKey(a), [...(by.get(albumKey(a)) ?? []), a.id])
  return new Set([...by.values()].filter((ids) => ids.length > 1).flat())
}

export type AlbumCheck = Check & { id: Trouble; fine: boolean }
export function checklist(a: Checked & { fine?: Trouble[] }, twice = false): AlbumCheck[] {
  const wrong = troublesOf(a, twice)
  return (Object.keys(TROUBLE) as Trouble[]).map((id) => {
    const w = wrong[id]
    return { id, label: TROUBLE[id].label, state: w ? TROUBLE[id].state : 'ok', detail: w?.detail ?? PASSED[id](a), files: w?.files, fine: !!w && !!a.fine?.includes(id) }
  })
}
/** What still asks for something: found, and not marked fine. */
export const openTroubles = (a: Album, twice: Set<string>): AlbumCheck[] => (a.gone ? [] : checklist(a, twice.has(a.id)).filter((c) => c.state !== 'ok' && !c.fine))
