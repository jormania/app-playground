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
  low: { label: 'Bitrate', wrong: 'The bitrate is too low', state: 'bad', filter: 'Low bitrate', what: 'Under 192 kbps, so they won’t sound their best' },
  missing: { label: 'Nothing missing', wrong: 'Some tracks are missing', state: 'bad', filter: 'Missing tracks', what: 'These albums aren’t complete' },
  unread: { label: 'Every file opens', wrong: 'Some files won’t open', state: 'bad', filter: 'Unreadable', what: 'The files are there, but damaged' },
  cut: { label: 'Nothing cut off', wrong: 'Something is cut off', state: 'bad', filter: 'Cut off', what: 'A song stops before it’s over' },
  short: { label: 'No oddly short tracks', wrong: 'Very short tracks', state: 'look', filter: 'Very short', what: `Under ${SHORT_SECS} seconds. Often just an interlude` },
  mixed: { label: 'Same quality all the way through', wrong: 'The quality isn’t the same throughout', state: 'look', filter: 'Mixed quality', what: 'Some tracks are better copies than others' },
  tags: { label: 'The tags are in order', wrong: 'The tags need fixing', state: 'look', filter: 'Tags', what: 'The player may show a wrong name, or split the album up' },
  cover: { label: 'Has a cover', wrong: 'No cover', state: 'look', filter: 'No cover', what: 'The player has no picture to show' },
  picture: { label: 'The cover fits the player', wrong: 'The player can’t show the cover', state: 'look', filter: 'Cover won’t show', what: 'Too large for the player, so you see its default picture' },
  twice: { label: 'Only there once', wrong: 'It’s there twice', state: 'look', filter: 'Twice', what: 'The same album, in two folders' },
}

const some = (tracks: Track[], say: (t: Track) => string) => `${tracks.slice(0, 4).map(say).join('; ')}${tracks.length > 4 ? `; and ${tracks.length - 4} more` : ''}`
const called = (t: Track) => (t.no ? `Track ${t.no}, ${t.title},` : t.title)
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

type Checked = Pick<Album, 'tracks' | 'missing' | 'tagTrouble' | 'hasCover' | 'picture' | 'spills' | 'unread' | 'published'>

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
/** The same, as you would say it. What is on a to-do keeps the skill's wording, and is only shown in this one. */
export const plain = (s: string) => s.replace(/\b(Tracks?) (\d.*?) not there/g, (_, w: string, them: string) => (w === 'Track' ? `Track ${them} is missing` : `Tracks ${them.replace(/, (?=[\d-]+(?: “[^”]*”(?: \([\d:]+\))?)?$)/, ' and ')} are missing`))
/** As many as the checklist names. The track list below it has them all. */
export const NAMED = 8
export function troublesOf(a: Checked, twice = false): Partial<Record<Trouble, { detail: string; files?: string[] }>> {
  const out: ReturnType<typeof troublesOf> = {}
  const low = a.tracks.filter((t) => tierOf(t) === 'low')
  if (low.length) out.low = { detail: `${low.length === a.tracks.length ? 'Every track is' : `${count(low.length, 'track')} ${low.length === 1 ? 'is' : 'are'}`} ${lowRange(low)} kbps`, files: low.map((t) => t.file) }
  const gone = missingWords(a, NAMED)
  if (gone) out.missing = { detail: plain(gone) }
  if (a.unread?.length) out.unread = { detail: `${a.unread.slice(0, 4).map((f) => { const no = numberFromFile(f); return no ? `Track ${no}, ${titleFromFile(f)}` : f }).join('; ')}${a.unread.length > 4 ? `; and ${a.unread.length - 4} more` : ''}: damaged, so it won’t open` }
  const cut = a.tracks.filter((t) => t.cutFrom)
  if (cut.length) out.cut = { detail: some(cut, (t) => `${called(t)} stops at ${clock(t.secs)}, but should run ${clock(t.cutFrom!)}`), files: cut.map((t) => t.file) }
  const short = shortOnes(a)
  if (short.length) out.short = { detail: some(short.map((x) => x.t), (t) => { const p = short.find((x) => x.t === t)!.published; return `${called(t)} is ${clock(t.secs)}${p ? `, but should run ${clock(p)}` : ''}` }), files: short.map((x) => x.t.file) }
  const kinds = sources(a.tracks)
  if (kinds.length > 1) {
    const usual = kinds[0].name
    out.mixed = { detail: kinds.map((k, i) => `${i ? k.n : count(k.n, 'track')} in ${k.name}`).join(', '), files: a.tracks.filter((t) => encodingOf(t) !== usual && kinds.some((k) => k.name === encodingOf(t))).map((t) => t.file) }
  }
  const tags = [...a.tagTrouble, ...(a.spills ?? [])]
  if (tags.length) out.tags = { detail: tags.join('. ') }
  if (!a.hasCover) out.cover = { detail: 'There’s no picture in the files, or next to them' }
  if (a.picture) out.picture = { detail: a.picture }
  if (twice) out.twice = { detail: 'There’s another copy in a different folder' }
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
  low: (a) => { const k = Math.min(...a.tracks.map((t) => t.kbps)); const v = a.tracks.find((t) => t.v !== undefined && t.kbps < VBR_FLOOR)?.v; return a.tracks.every((t) => t.codec === 'flac') ? 'All lossless' : v === undefined ? `Nothing under ${k} kbps` : `It’s quiet music, not a poor copy (variable, V${v})` },
  missing: (a) => (a.published?.id ? `${count(a.tracks.length, 'track')}` : count(a.tracks.length, 'track')),
  unread: () => 'All of them do',
  cut: () => 'Every track plays to its full length',
  short: (a) => (a.tracks.some((t) => t.secs < SHORT_SECS) ? 'The short ones are meant to be short' : 'None'),
  mixed: (a) => formatOf(a.tracks),
  tags: () => 'Titles, numbers and names all match',
  cover: () => 'Yes',
  picture: (a) => (a.hasCover ? 'No problem found' : 'There’s none to show'),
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
