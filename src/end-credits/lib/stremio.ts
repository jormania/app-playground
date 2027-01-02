import { clean, type Kind, type OnStremio, type Title } from '../domain'
import { dayKey, toMinute } from './days'
import { epKey } from './names'

/**
 * Your library at Stremio, asked for only when you press the button. The app calls three things there and no more: it
 * signs in, reads the library, signs out. Nothing in this file can change anything you have at Stremio.
 * Its interface is undocumented; the shapes here are those of Stremio's own open source (stremio-core).
 */
const API = 'https://api.strem.io/api'
export type StremioItem = Omit<Title, 'mine' | 'unsent' | 'notionId' | 'gone' | 'left'> & { stremio: OnStremio; /** Played there, and not only marked. */ played?: true; /** Something of it is begun and not finished. */ going?: true }
export class StremioSaid extends Error { constructor(message: string, public code?: number) { super(message) } }
export type Ask = (method: 'login' | 'datastoreGet' | 'logout', body: object) => Promise<unknown>

export const askStremio: Ask = async (method, body) => {
  let res: Response
  try { res = await fetch(`${API}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(40_000) }) } catch { throw new StremioSaid('Stremio can’t be reached just now.') }
  const said = await res.json().catch(() => null) as { result?: unknown; error?: { message?: string; code?: number } } | null
  if (said?.error) throw new StremioSaid(said.error.code === 1 ? 'Stremio no longer knows this key. Connect it again.' : `Stremio said: ${said.error.message ?? 'no reason given'}`, said.error.code)
  if (!res.ok || !said || !('result' in said)) throw new StremioSaid(`Stremio’s answer couldn’t be read (${res.status}).`)
  return said.result
}
/** The key for an address and a password. Neither is kept. */
export async function signIn(email: string, password: string, ask: Ask = askStremio): Promise<string> {
  const r = await ask('login', { type: 'Login', email: email.trim(), password, facebook: false }) as { authKey?: unknown } | null
  if (typeof r?.authKey !== 'string' || !r.authKey) throw new StremioSaid('Stremio signed you in, but gave no key.')
  return r.authKey
}
/** A key as it was pasted: itself, in quotes, or inside the whole profile that Stremio Web keeps. */
export function keyIn(pasted: string): string {
  const s = pasted.trim()
  try {
    const j = JSON.parse(s)
    if (typeof j === 'string') return j.trim()
    const k = j?.auth?.key ?? j?.key ?? j?.authKey
    return typeof k === 'string' ? k.trim() : ''
  } catch { return /\s/.test(s) ? '' : s }
}

const spans = (eps: number[]) => eps.reduce<[number, number][]>((r, e) => { const z = r.at(-1); if (z && z[1] === e - 1) z[1] = e; else r.push([e, e]); return r }, []).map(([a, z]) => (a === z ? a : `${a}-${z}`)).join(',')
/**
 * The ticks of a series are a row of bits, packed: "tt1:2:3:57:eJw…". The last ticked is season 2, episode 3, and is the
 * 57th of its videos, in order of season and episode. So those before it can be named, back to the start of that season;
 * which the rest are only the catalogue knows, and they are counted.
 */
export async function ticksIn(field: unknown): Promise<{ ticked: number; ticks?: string } | undefined> {
  if (typeof field !== 'string' || !field.includes(':')) return undefined
  try {
    const bytes = Uint8Array.from(atob(field.slice(field.lastIndexOf(':') + 1)), (c) => c.charCodeAt(0))
    const bits = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())
    let n = 0
    for (const b of bits) for (let x = b; x; x &= x - 1) n += 1
    const m = /:(\d+):(\d+):(\d+):[^:]*$/.exec(field)
    const [season, episode, upTo] = m ? m.slice(1).map(Number) : [0, 0, 0]
    const on = (i: number) => i >= 0 && !!((bits[i >> 3] ?? 0) >> (i & 7) & 1)
    const eps = season > 0 && on(upTo - 1) ? Array.from({ length: episode }, (_, i) => i + 1).filter((e) => on(upTo - 1 - episode + e)) : []
    return clean({ ticked: n, ticks: eps.length ? `${season}x${spans(eps)} at ${upTo}` : undefined })
  } catch { return undefined }
}
const KINDS: Record<string, Kind> = { movie: 'film', series: 'series' }
/** One of its dates; the first day of 1970 is its way of saying never. */
const moment = (x: unknown) => { const t = Date.parse(String(x ?? '')); return Number.isFinite(t) && t > Date.UTC(1971, 0, 1) ? toMinute(new Date(t).toISOString()) : undefined }
/** Counted as seen from here on, as Stremio does. */
const SEEN = 0.7
export async function itemFrom(x: any, today: string): Promise<StremioItem | null> {
  const kind = KINDS[x?.type]
  if (!kind || typeof x._id !== 'string' || typeof x.name !== 'string' || !x.name) return null
  const s = x.state ?? {}
  const mins = Math.round(Number(s.duration) / 60_000)
  const part = Number(s.duration) > 0 ? Number(s.timeOffset) / Number(s.duration) : 0
  const place = /:(\d+):(\d+)$/.exec(String(s.video_id ?? ''))
  const watched = kind === 'film' && (Number(s.timesWatched) > 0 || Number(s.flaggedWatched) > 0)
  const ticked = kind === 'series' ? await ticksIn(s.watched) : undefined
  const added = moment(x._ctime)
  const plays = Number(s.timesWatched)
  return clean({
    id: x._id, imdb: /^tt\d+$/.test(x._id) ? x._id : undefined, kind, title: x.name, year: Number(String(x.year ?? '').slice(0, 4)) || undefined,
    minutes: mins >= 3 && mins <= 600 ? mins : undefined, poster: /^https:\/\//.test(String(x.poster ?? '')) ? x.poster : undefined,
    stremio: clean({
      on: today, library: !x.removed && !x.temp, added: added && dayKey(new Date(added)), last: moment(s.lastWatched),
      percent: part > 0.01 && part < SEEN ? Math.round(part * 100) : undefined, at: kind === 'series' && place ? epKey(Number(place[1]), Number(place[2])) : undefined,
      watched: watched || undefined, ticked: ticked?.ticked || undefined, ticks: ticked?.ticks, plays: plays > 0 ? plays : undefined,
      // Its own rule (`is_in_continue_watching`). After an episode it moves on to the next, which then stands at its very beginning.
      resume: ((!x.removed || x.temp) && Number(s.timeOffset) > 0) || undefined, through: (kind === 'film' && Number(s.flaggedWatched) > 0) || undefined,
    }),
    going: part > 0.01 ? true as const : undefined,
  })
}
export async function readStremio(authKey: string, today: string, ask: Ask = askStremio): Promise<StremioItem[]> {
  const r = await ask('datastoreGet', { authKey, collection: 'libraryItem', ids: [], all: true })
  if (!Array.isArray(r)) throw new StremioSaid('Stremio’s answer wasn’t a library.')
  const out: StremioItem[] = []
  for (const x of r) { const i = await itemFrom(x, today); if (i) out.push(i) }
  // Nothing at all, where there was something, is more likely a hiccup than an empty shelf; the caller asks.
  return out
}
export const onAndroid = () => /Android/.test(navigator.userAgent)
/**
 * The same title in Stremio, at an episode if one is given. An Android phone is asked for the app itself, by the address Stremio
 * documents (`stremio:///detail/…`), and goes to the site if it isn't there. Elsewhere a page can't tell whether the app is
 * installed, so it is the site.
 */
export function inStremio(t: Pick<Title, 'imdb' | 'kind'>, ep?: readonly [season: number, episode: number], android = onAndroid()): string | null {
  if (!t.imdb) return null
  const at = `detail/${t.kind === 'film' ? 'movie' : 'series'}/${t.imdb}${ep ? `/${encodeURIComponent(`${t.imdb}:${ep[0]}:${ep[1]}`)}` : ''}`
  const site = `https://web.stremio.com/#/${at}`
  return android ? `intent:///${at}#Intent;scheme=stremio;S.browser_fallback_url=${encodeURIComponent(site)};end` : site
}
