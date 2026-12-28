/**
 * The track list an album was published with, from MusicBrainz: a free public catalogue that anyone may ask,
 * without a key and without a model. It is what tells a missing last track, which nothing on the player can,
 * and an interlude from a file cut off.
 *
 * Only asked when the person presses the button. What is sent is the album's artist and title.
 * An album has many editions, so the claim is always the smallest one: the edition that fits best speaks.
 */
import type { Album, Published, Track } from '../domain'
import { sameKey } from './names'

const API = 'https://musicbrainz.org/ws/2/'
/**
 * They ask for no more than one question a second, and turn many away when busy, whoever asks: two of three on a
 * bad evening. The next try has the same odds as the last, so it is worth trying often and not worth waiting long.
 */
const PAUSES = [1100, 1500, 2000, 3000, 4000, 5000, 6000, 8000]
/** Not answering, however often it was asked. The album can be asked for later. */
export class Busy extends Error {}
/** Editions looked into, at most, for one album. */
const EDITIONS = 4

type Entry = Published['tracks'][number]
export interface Asking { fetch?: typeof fetch; wait?: (ms: number) => Promise<void>; signal?: AbortSignal; /** Turned away, and trying again. */ onBusy?: () => void }

const CLOSE = 5
const near = (t: Track, p: Entry, by = CLOSE) => p.secs > 0 && Math.abs(t.secs - p.secs) <= by
const manyDiscs = (xs: { disc: number }[]) => new Set(xs.map((x) => x.disc)).size > 1

export interface Fit {
  /** Published, and not on the player. */
  missing: (Entry & { key: string })[]
  /** Which published track each file is, by file. */
  as: Map<string, Entry>
  /** On the player, and not on that edition. */
  extra: Track[]
}
/** Lay a track list over an album. By title first; then by place and length, for titles in another alphabet. */
export function fit(tracks: Track[], list: Entry[]): Fit {
  const as = new Map<string, Entry>()
  const free = new Set(list)
  const left = new Set(tracks)
  const take = (same: (t: Track, p: Entry) => boolean) => {
    for (const t of left) for (const p of free) if (same(t, p)) { as.set(t.file, p); left.delete(t); free.delete(p); break }
  }
  const place = new Map(list.map((p, i) => [p, i + 1]))
  // A set may be numbered straight through its discs, here or there.
  const at = (t: Track, p: Entry) => t.no !== null && ((t.disc === p.disc && t.no === p.no) || t.no === place.get(p))
  const key = (s: string) => sameKey(s)
  take((t, p) => !!key(t.title) && key(t.title) === key(p.title) && (at(t, p) || near(t, p)))
  take((t, p) => !!key(t.title) && key(t.title) === key(p.title))
  take((t, p) => at(t, p) && near(t, p))
  take((t, p) => { const [a, b] = [key(t.title), key(p.title)]; return Math.min(a.length, b.length) > 3 && (a.includes(b) || b.includes(a)) && (at(t, p) || near(t, p)) })
  take((t, p) => near(t, p, 1))
  const extra = [...left]
  const discs = manyDiscs(tracks)
  // A track of another name in the same place is another version of it, not a hole.
  const missing = [...free].filter((p) => !extra.some((t) => at(t, p))).map((p) => ({ ...p, key: discs ? `${p.disc}-${String(p.no).padStart(2, '0')}` : manyDiscs(list) && p.disc > 1 ? `${p.disc}-${String(p.no).padStart(2, '0')}` : String(p.no) }))
  return { missing, as, extra }
}

/** Is this list the album's at all? Most of what is on the player has to be on it. */
const fits = (tracks: Track[], f: Fit) => tracks.length > 0 && f.as.size >= Math.max(1, Math.ceil(tracks.length * 0.7))

type Release = { id: string; title?: string; score?: number; status?: string; date?: string; 'track-count'?: number; media?: { 'track-count'?: number; position?: number; tracks?: { position?: number; title?: string; length?: number | null; recording?: { length?: number | null; title?: string } }[] }[] }
const countOf = (r: Release) => r['track-count'] ?? r.media?.reduce((s, m) => s + (m['track-count'] ?? 0), 0) ?? 0

/** Lucene reads these as commands. */
const plain = (s: string) => s.replace(/[+\-!(){}[\]^"~*?:\\/&|]/g, ' ').replace(/\b(AND|OR|NOT)\b/g, (w) => w.toLowerCase()).replace(/\s+/g, ' ').trim()

const aborted = (signal?: AbortSignal) => signal?.throwIfAborted()
async function get(path: string, params: Record<string, string>, { fetch: f = fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)), signal, onBusy }: Asking): Promise<any> {
  const url = `${API}${path}?${new URLSearchParams({ ...params, fmt: 'json' })}`
  for (let i = 0; ; i++) {
    aborted(signal)
    await wait(PAUSES[i])
    aborted(signal)
    let status = 0
    try {
      const res = await f(url, { signal, headers: { Accept: 'application/json' } })
      if (res.ok) return await res.json()
      status = res.status
    } catch (e) { if (signal?.aborted) throw e }
    if (status && status !== 503 && status !== 429 && status < 500) throw new Error('MusicBrainz didn’t understand the question.')
    if (i + 1 >= PAUSES.length) throw new Busy('MusicBrainz isn’t answering just now. Try again later: what was checked is kept.')
    onBusy?.()
  }
}

const listOf = (r: Release): Entry[] => (r.media ?? []).flatMap((m, d) => (m.tracks ?? []).map((t, i) => ({ disc: m.position ?? d + 1, no: t.position ?? i + 1, title: t.title ?? t.recording?.title ?? '', secs: Math.round((t.length ?? t.recording?.length ?? 0) / 1000) })))

/** Which editions to look into: those as long as the player's copy, then the next longer, the commonest first. */
export function worthALook(found: Release[], have: number, title: string): Release[] {
  const want = sameKey(title)
  const named = found.filter((r) => { const k = sameKey(r.title ?? ''); return countOf(r) > 0 && (k === want || k.includes(want) || want.includes(k)) })
  const common = new Map<number, number>()
  for (const r of named) common.set(countOf(r), (common.get(countOf(r)) ?? 0) + 1)
  const exact = (r: Release) => (sameKey(r.title ?? '') === want ? 0 : 1)
  const official = (r: Release) => (r.status === 'Official' ? 0 : 1)
  const far = (n: number) => (n === have ? 0 : n > have ? n - have : 100 + have - n)
  const sorted = [...named].sort((a, b) => far(countOf(a)) - far(countOf(b)) || exact(a) - exact(b) || official(a) - official(b) || (b.score ?? 0) - (a.score ?? 0))
  // One edition of each length, and a second of the player's own: two can share a length and not a list.
  const taken = new Map<number, number>()
  return sorted.filter((r) => { const n = countOf(r); const k = taken.get(n) ?? 0; taken.set(n, k + 1); return k < (n === have ? 2 : 1) }).slice(0, EDITIONS)
}

/** Ask for one album. An empty id means that nothing there could be matched for sure. */
export async function askPublished(a: Pick<Album, 'artist' | 'title' | 'tracks'>, day: string, how: Asking = {}): Promise<Published> {
  const [artist, title] = [plain(a.artist), plain(a.title)]
  const nothing: Published = { on: day, id: '', tracks: [] }
  if (!title || !a.tracks.length) return nothing
  const questions = [...(artist ? [`release:(${title}) AND artist:(${artist})`] : []), `release:(${[artist, title].filter(Boolean).join(' ')})`, ...(artist ? [`release:"${title}"`] : [])]
  let best: { p: Published; bad: number } | null = null
  for (const query of [...new Set(questions)]) {
    const { releases = [] } = (await get('release', { query, limit: '100' }, how)) as { releases?: Release[] }
    for (const r of worthALook(releases, a.tracks.length, a.title)) {
      // A longer edition can only have more missing.
      if (best && (countOf(r) - a.tracks.length) * 2 >= best.bad) continue
      const tracks = listOf((await get(`release/${r.id}`, { inc: 'recordings' }, how)) as Release)
      const f = fit(a.tracks, tracks)
      if (!fits(a.tracks, f)) continue
      const bad = f.missing.length * 2 + f.extra.length
      if (!best || bad < best.bad) best = { p: { on: day, id: r.id, tracks }, bad }
      if (!bad) return best.p
    }
    if (best) break
  }
  return best?.p ?? nothing
}
export const pageOf = (id: string) => `https://musicbrainz.org/release/${id}`

/** Is a list still the album's after its files changed? Another edition may have taken its place. */
export const stillFits = (p: Published | undefined, before: Track[], now: Track[]): boolean => {
  if (!p?.id) return false
  const [a, b] = [fit(before, p.tracks), fit(now, p.tracks)]
  return b.extra.length <= a.extra.length && b.missing.length <= a.missing.length && fits(now, b)
}

/* ── as text, for the album's row in Notion ─────────────────────────────── */
const at = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
export function publishedLines(p: Published | undefined, tracks: Track[]): string {
  if (!p) return ''
  if (!p.id) return `Not found on MusicBrainz · ${p.on}`
  const { missing } = fit(tracks, p.tracks)
  const head = `MusicBrainz ${p.id} · ${p.on} · ${missing.length ? `not on the player: ${missing.map((m) => `${m.key} ${m.title}`).join('; ')}` : 'all there'}`
  return [head, ...p.tracks.map((t) => `${t.disc}-${String(t.no).padStart(2, '0')} · ${t.secs ? at(t.secs) : '?'} · ${t.title}`)].join('\n')
}
export function publishedFrom(text: string): Published | undefined {
  const [head = '', ...rest] = text.split('\n')
  const none = /^Not found on MusicBrainz · (\d{4}-\d\d-\d\d)/.exec(head)
  if (none) return { on: none[1], id: '', tracks: [] }
  const m = /^MusicBrainz ([0-9a-f-]{36}) · (\d{4}-\d\d-\d\d)/.exec(head)
  if (!m) return undefined
  const tracks = rest.flatMap((l) => { const t = /^(\d+)-(\d+) · (?:(\d+):(\d\d)|\?) · (.*)$/.exec(l); return t ? [{ disc: Number(t[1]), no: Number(t[2]), title: t[5], secs: t[3] ? Number(t[3]) * 60 + Number(t[4]) : 0 }] : [] })
  return tracks.length ? { on: m[2], id: m[1], tracks } : undefined
}
/** The one that was asked for later. */
export const later = (a: Published | undefined, b: Published | undefined) => (!a ? b : !b ? a : b.on > a.on ? b : a)
