/**
 * The track list an album was published with, from Deezer: a free public catalogue that anyone may ask, without
 * a key and without a model. It is what tells a missing last track, which nothing on the player can, and an
 * interlude from a file cut off. MusicBrainz knows more editions and turned away four questions of five when it was
 * measured (2026-12-28), so it is only the second try, for one album at a time.
 *
 * Only asked when the person presses the button. What is sent is the album's artist and title.
 * An album has many editions, so the claim is always the smallest one: the edition that fits best speaks.
 */
import type { Album, Published, Track } from '../domain'
import { sameKey } from './names'

/** Deezer lets no other site's page read its answers, so ours passes them on (`vercel.json`, `vite.config.js`). */
const DEEZER = { name: 'Deezer', at: '/api/deezer/', pauses: [0, 500, 1500, 3000, 5000] }
/** One question a second is their rule, and the next try has the same odds as the last. */
const BRAINZ = { name: 'MusicBrainz', at: 'https://musicbrainz.org/ws/2/', pauses: [1100, 1500, 2000, 3000, 4000, 5000, 6000, 8000] }
type Catalogue = typeof DEEZER
/** A release's id says whose it is: Deezer's are numbers. */
export const catalogueOf = (id: string) => (/^\d+$/.test(id) ? DEEZER : BRAINZ).name
/** Not answering, however often it was asked. The album can be asked for later. */
export class Busy extends Error {}
/** Editions looked into, at most, for one album. */
const EDITIONS = 4

type Entry = Published['tracks'][number]
export interface Asking { fetch?: typeof fetch; wait?: (ms: number) => Promise<void>; signal?: AbortSignal; /** One album, worth a second catalogue and a wait. */ deep?: boolean; /** Turned away, and trying again. */ onBusy?: () => void }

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
async function get(from: Catalogue, path: string, params: Record<string, string>, { fetch: f = fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)), signal, onBusy }: Asking): Promise<any> {
  const url = `${from.at}${path}?${new URLSearchParams(params)}`
  for (let i = 0; ; i++) {
    aborted(signal)
    if (from.pauses[i]) await wait(from.pauses[i])
    aborted(signal)
    let status = 0
    try {
      const res = await f(url, { signal, headers: { Accept: 'application/json' } })
      const said = res.ok ? await res.json() : null
      // Deezer says "too many" (4) and "busy" (700) with a 200.
      if (said && !said.error) return said
      // And "nothing here" (800), of an edition it lists and doesn't have.
      if (said?.error.code === 800) return {}
      status = !said ? res.status : [4, 700].includes(said.error.code) ? 429 : 400
    } catch (e) { if (signal?.aborted) throw e }
    if (status && status !== 503 && status !== 429 && status < 500) throw new Error(`${from.name} didn’t understand the question.`)
    if (i + 1 >= from.pauses.length) throw new Busy(`${from.name} isn’t answering just now. Try again later: what was compared is kept.`)
    onBusy?.()
  }
}

const listOf = (r: Release): Entry[] => (r.media ?? []).flatMap((m, d) => (m.tracks ?? []).map((t, i) => ({ disc: m.position ?? d + 1, no: t.position ?? i + 1, title: t.title ?? t.recording?.title ?? '', secs: Math.round((t.length ?? t.recording?.length ?? 0) / 1000) })))

/** Which editions to look into: those as long as the player's copy, then the next longer, the commonest first. */
export function worthALook(found: Release[], have: number, title: string): Release[] {
  const want = sameKey(title)
  const named = found.filter((r) => { const k = sameKey(r.title ?? ''); return countOf(r) >= Math.ceil(have * 0.7) && (k === want || k.includes(want) || want.includes(k)) })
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

/** Sold with more than the album had. */
const LONGER = /deluxe|expanded|extended|anniversary|bonus|collector|legacy|special|complete|\b(edition|years|box|version)\b/i
/** On such an edition, what comes after the album's own last track is an extra, and nobody misses it. */
export function withoutExtras(name: string, a: Asked, list: Entry[]): Entry[] {
  if (!longer(name, a)) return list
  const own = new Set(fit(a.tracks, list).as.values())
  return list.slice(0, list.reduce((last, p, i) => (own.has(p) ? i + 1 : last), 0))
}
/** An album that is called "The Complete …" to begin with is no longer than itself. */
const longer = (name: string, a: Asked) => LONGER.test(name) && !LONGER.test(a.title)

type Kept = { p: Published; bad: number }
/** The edition that asks for the least. One sold with extras speaks only when no plain one fits: with its own end cut off, it would hide a last track that is missing. */
const least = async (a: Asked, day: string, found: Release[], tracksOf: (r: Release) => Promise<Entry[]>): Promise<Kept | null> => {
  const more = (r: Release) => longer(r.title ?? '', a)
  return await leastOf(a, day, found.filter((r) => !more(r)), tracksOf) ?? leastOf(a, day, found.filter(more), tracksOf)
}
async function leastOf(a: Asked, day: string, found: Release[], tracksOf: (r: Release) => Promise<Entry[]>): Promise<Kept | null> {
  let best: Kept | null = null
  for (const r of worthALook(found, a.tracks.length, a.title)) {
    if (best && !best.bad) break
    if (best && !longer(r.title ?? '', a) && (countOf(r) - a.tracks.length) * 2 >= best.bad) continue
    const tracks = withoutExtras(r.title ?? '', a, await tracksOf(r))
    const f = fit(a.tracks, tracks)
    if (!fits(a.tracks, f)) continue
    const bad = f.missing.length * 2 + f.extra.length
    if (!best || bad < best.bad) best = { p: { on: day, id: r.id, tracks }, bad }
  }
  return best
}

type Asked = Pick<Album, 'artist' | 'title' | 'tracks'>
async function askDeezer(a: Asked, day: string, how: Asking): Promise<Kept | null> {
  const [artist, title] = [plain(a.artist), plain(a.title)]
  const who = sameKey(a.artist)
  for (const q of new Set([[artist, title].filter(Boolean).join(' '), title])) {
    const { data = [] } = (await get(DEEZER, 'search/album', { q, limit: '50' }, how)) as { data?: { id: number; title: string; nb_tracks: number; artist?: { name?: string } }[] }
    const found = data.map((x): Release => { const k = sameKey(x.artist?.name ?? ''); return { id: String(x.id), title: x.title, 'track-count': x.nb_tracks, status: who && k && (k.includes(who) || who.includes(k)) ? 'Official' : '' } })
    const best = await least(a, day, found, async (r) => {
      const { data: tracks = [] } = (await get(DEEZER, `album/${r.id}/tracks`, { limit: '500' }, how)) as { data?: { title: string; duration: number; track_position?: number; disk_number?: number }[] }
      return tracks.map((t, i) => ({ disc: t.disk_number || 1, no: t.track_position || i + 1, title: t.title, secs: t.duration }))
    })
    if (best) return best
  }
  return null
}

async function askBrainz(a: Asked, day: string, how: Asking): Promise<Kept | null> {
  const [artist, title] = [plain(a.artist), plain(a.title)]
  for (const query of new Set([...(artist ? [`release:(${title}) AND artist:(${artist})`] : []), `release:(${[artist, title].filter(Boolean).join(' ')})`, ...(artist ? [`release:"${title}"`] : [])])) {
    const { releases = [] } = (await get(BRAINZ, 'release', { query, limit: '100', fmt: 'json' }, how)) as { releases?: Release[] }
    const best = await least(a, day, releases, async (r) => listOf((await get(BRAINZ, `release/${r.id}`, { inc: 'recordings', fmt: 'json' }, how)) as Release))
    if (best) return best
  }
  return null
}

/** Ask for one album. An empty id means that nothing there could be matched for sure. */
export async function askPublished(a: Asked, day: string, how: Asking = {}): Promise<Published> {
  const nothing: Published = { on: day, id: '', tracks: [] }
  if (!plain(a.title) || !a.tracks.length) return nothing
  let silent: unknown = null
  const first = await askDeezer(a, day, how).catch((e) => { if (!how.deep || !(e instanceof Busy)) throw e; silent = e; return null })
  if (first || !how.deep) return first?.p ?? nothing
  try { return (await askBrainz(a, day, how))?.p ?? (silent ? Promise.reject(silent) : nothing) } catch (e) {
    if (e instanceof Busy && !silent) throw new Busy('Deezer doesn’t have this album, and MusicBrainz isn’t answering just now. Try again later.')
    throw e
  }
}
export const pageOf = (id: string) => (catalogueOf(id) === 'Deezer' ? `https://www.deezer.com/album/${id}` : `https://musicbrainz.org/release/${id}`)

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
  if (!p.id) return `Not found · ${p.on}`
  const { missing } = fit(tracks, p.tracks)
  const head = `${catalogueOf(p.id)} ${p.id} · ${p.on} · ${missing.length ? `not on the player: ${missing.map((m) => `${m.key} ${m.title}`).join('; ')}` : 'all there'}`
  return [head, ...p.tracks.map((t) => `${t.disc}-${String(t.no).padStart(2, '0')} · ${t.secs ? at(t.secs) : '?'} · ${t.title}`)].join('\n')
}
export function publishedFrom(text: string): Published | undefined {
  const [head = '', ...rest] = text.split('\n')
  const none = /^Not found(?: on MusicBrainz)? · (\d{4}-\d\d-\d\d)/.exec(head)
  if (none) return { on: none[1], id: '', tracks: [] }
  const m = /^(?:MusicBrainz|Deezer) ([0-9a-f-]{36}|\d+) · (\d{4}-\d\d-\d\d)/.exec(head)
  if (!m) return undefined
  const tracks = rest.flatMap((l) => { const t = /^(\d+)-(\d+) · (?:(\d+):(\d\d)|\?) · (.*)$/.exec(l); return t ? [{ disc: Number(t[1]), no: Number(t[2]), title: t[5], secs: t[3] ? Number(t[3]) * 60 + Number(t[4]) : 0 }] : [] })
  return tracks.length ? { on: m[2], id: m[1], tracks } : undefined
}
/** The one that was asked for later. */
export const later = (a: Published | undefined, b: Published | undefined) => (!a ? b : !b ? a : b.on > a.on ? b : a)
