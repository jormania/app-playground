import type { Album, Track, Trouble } from '../domain'
import { albumKey } from './merge'
import { numberFromFile, titleFromFile } from './names'
import { fit } from './published'
import { clock, encodingOf, formatOf, sources, tierOf, VBR_FLOOR } from './quality'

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

/** `label` is the question, `wrong` the answer when it isn't as it should be. `filter` is its name in Notion too: don't reword it. */
export const TROUBLE: Record<Trouble, { label: string; wrong: string; state: 'bad' | 'look'; filter: string; what: string }> = {
  low: { label: 'Bitrate', wrong: 'Bitrate too low', state: 'bad', filter: 'Low bitrate', what: 'Below 192 kbps' },
  missing: { label: 'Every track there', wrong: 'Tracks missing', state: 'bad', filter: 'Missing tracks', what: 'Numbers skipped, or fewer than were published' },
  unread: { label: 'Every file can be read', wrong: 'Files that can’t be read', state: 'bad', filter: 'Unreadable', what: 'The files are there, and damaged' },
  cut: { label: 'No track cut off', wrong: 'Cut off', state: 'bad', filter: 'Cut off', what: 'The file stops before its own stated length' },
  short: { label: 'No suspiciously short track', wrong: 'Very short', state: 'look', filter: 'Very short', what: `Under ${SHORT_SECS} seconds: most are interludes. The published track list can tell` },
  mixed: { label: 'Even quality throughout', wrong: 'Quality differs from track to track', state: 'look', filter: 'Mixed quality', what: 'Different fixed bitrates, or MP3 among FLAC. Good variable MP3 is fine' },
  tags: { label: 'Tags complete and agreeing', wrong: 'Tags need fixing', state: 'look', filter: 'Tags', what: 'The player may split it up or show no name' },
  cover: { label: 'Has a cover', wrong: 'No cover', state: 'look', filter: 'No cover', what: 'No picture inside the files or beside them' },
  twice: { label: 'On the player once', wrong: 'On the player twice', state: 'look', filter: 'Twice', what: 'The same album in two folders' },
}

const some = (tracks: Track[], say: (t: Track) => string) => `${tracks.slice(0, 4).map(say).join(', ')}${tracks.length > 4 ? ` and ${tracks.length - 4} more` : ''}`
const called = (t: Track) => `${t.no ? `${t.no} ` : ''}${t.title}`
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

type Checked = Pick<Album, 'tracks' | 'missing' | 'tagTrouble' | 'hasCover' | 'unread' | 'published'>

/**
 * What isn't there. The published list knows better than the numbers do: it sees a missing last track, and an
 * edition that never had a number 7. Without one, it is the gaps.
 */
export interface Gap { key: string; disc: number; no: number; title?: string; secs?: number }
export function absent(a: Pick<Album, 'tracks' | 'missing' | 'unread' | 'published'>): Gap[] {
  if (!a.published?.id) return a.missing.map((key) => { const [no, disc = a.tracks[0]?.disc ?? 1] = key.split('-').map(Number).reverse(); return { key, disc, no } })
  // A file that can't be read is there, whatever it is called.
  const dumb = new Set((a.unread ?? []).map(numberFromFile))
  return fit(a.tracks, a.published.tracks).missing.filter((m) => !dumb.has(m.no))
}
/** "Tracks 4 “Harbour” (3:28), 9 “Rain” (4:01) not there". On a to-do it names every one, and the skill's script finds the files by it (LINER_NOTES.md, "For the skill"). */
export function missingWords(a: Pick<Album, 'tracks' | 'missing' | 'unread' | 'published'>, most = Infinity): string {
  const gaps = absent(a)
  if (!gaps.length) return ''
  const one = (m: Gap) => `${m.key}${m.title ? ` “${m.title}”${m.secs ? ` (${clock(m.secs)})` : ''}` : ''}`
  return `${gaps.length === 1 ? 'Track' : 'Tracks'} ${gaps.slice(0, most).map(one).join(', ')}${gaps.length > most ? ` and ${gaps.length - most} more` : ''} not there`
}
/** As many as the checklist names. The track list below it has them all. */
export const NAMED = 8
export function troublesOf(a: Checked, twice = false): Partial<Record<Trouble, { detail: string; files?: string[] }>> {
  const out: ReturnType<typeof troublesOf> = {}
  const low = a.tracks.filter((t) => tierOf(t) === 'low')
  if (low.length) out.low = { detail: `${low.length === a.tracks.length ? 'Every track' : count(low.length, 'track')} at ${lowRange(low)} kbps`, files: low.map((t) => t.file) }
  const gone = missingWords(a, NAMED)
  if (gone) out.missing = { detail: gone }
  if (a.unread?.length) out.unread = { detail: `${a.unread.slice(0, 4).map((f) => { const no = numberFromFile(f); return no ? `Track ${no}, ${titleFromFile(f)}` : f }).join('; ')}${a.unread.length > 4 ? `; and ${a.unread.length - 4} more` : ''}: there, but can’t be read` }
  const cut = a.tracks.filter((t) => t.cutFrom)
  if (cut.length) out.cut = { detail: some(cut, (t) => `${called(t)} stops at ${clock(t.secs)} of ${clock(t.cutFrom!)}`), files: cut.map((t) => t.file) }
  const short = shortOnes(a)
  if (short.length) out.short = { detail: some(short.map((x) => x.t), (t) => { const p = short.find((x) => x.t === t)!.published; return `${called(t)}, ${clock(t.secs)}${p ? `, published at ${clock(p)}` : ''}` }), files: short.map((x) => x.t.file) }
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
/** Short tracks, less those published that short, and with those published more than twice as long. */
export function shortOnes(a: Pick<Album, 'tracks' | 'published'>): { t: Track; published?: number }[] {
  const as = a.published?.id ? fit(a.tracks, a.published.tracks).as : null
  return a.tracks.flatMap((t) => {
    if (t.cutFrom) return []
    const p = as?.get(t.file)?.secs || undefined
    if (p) return t.secs < p * 0.5 ? [{ t, published: p }] : t.secs < SHORT_SECS && p - t.secs > 5 ? [{ t, published: p }] : []
    return t.secs < SHORT_SECS ? [{ t }] : []
  })
}
const lowRange = (ts: Track[]) => { const [a, b] = [Math.min(...ts.map((t) => t.kbps)), Math.max(...ts.map((t) => t.kbps))]; return a === b ? String(a) : `${a} to ${b}` }

const PASSED: Record<Trouble, (a: Checked) => string> = {
  low: (a) => { const k = Math.min(...a.tracks.map((t) => t.kbps)); const v = a.tracks.find((t) => t.v !== undefined && t.kbps < VBR_FLOOR)?.v; return a.tracks.every((t) => t.codec === 'flac') ? 'All lossless' : v === undefined ? `None below ${k} kbps` : `Variable, encoded at V${v}: quiet music, not a poor copy` },
  missing: (a) => (a.published?.id ? `${count(a.tracks.length, 'track')}, as published` : count(a.tracks.length, 'track')),
  unread: () => 'All of them',
  cut: () => 'Each as long as it says',
  short: (a) => (a.tracks.some((t) => t.secs < SHORT_SECS) ? 'Short ones are as long as published' : 'None'),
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
    return { id, label: w ? TROUBLE[id].wrong : TROUBLE[id].label, state: w ? TROUBLE[id].state : 'ok', detail: w?.detail ?? PASSED[id](a), files: w?.files, fine: !!w && !!a.fine?.includes(id) }
  })
}
/** What still asks for something: found, and not marked fine. */
export function openTroubles(a: Album, twice: Set<string>): AlbumCheck[] {
  if (a.gone) return []
  // Asked for by every list on every screen, and an album is never changed in place.
  const t = twice.has(a.id)
  const known = KNOWN.get(a)
  if (known?.t === t) return known.open
  const open = checklist(a, t).filter((c) => c.state !== 'ok' && !c.fine)
  KNOWN.set(a, { t, open })
  return open
}
const KNOWN = new WeakMap<Album, { t: boolean; open: AlbumCheck[] }>()
