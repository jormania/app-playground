import { unzip, zipOf } from '../../shared/zip'
import type { Kind, Left } from '../domain'
import { toMinute } from './days'

/**
 * Trakt's own export (Settings → Data → Export): a zip of JSON files. Only four kinds are opened. The one with your name,
 * address and settings never is.
 */
export interface FromTrakt { id: string; imdb?: string; kind: Kind; title: string; year?: number; aired?: number }
export interface Play { id: number; title: string; at: string; season?: number; episode?: number; name?: string }
export interface Export {
  titles: FromTrakt[]
  plays: Play[]
  left: (Left & { title: string })[]
  /** Noted without a day, so they can't stand in a diary. */ undated: number
  /** Entries that couldn't be understood. */ odd: number
}
export class NotAnExport extends Error {}

const num = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? x : undefined)
const str = (x: unknown): string | undefined => (typeof x === 'string' && x.trim() ? x.trim() : undefined)
type Raw = Record<string, any>

function titleIn(e: Raw): FromTrakt | null {
  const kind: Kind = e.show ? 'series' : 'film'
  const t = e.show ?? e.movie
  const [title, imdb, own] = [str(t?.title), str(t?.ids?.imdb), num(t?.ids?.trakt)]
  if (!title || (!imdb && !own)) return null
  const aired = num(t.aired_episodes)
  return { id: imdb ?? `trakt-${kind}-${own}`, ...(imdb ? { imdb } : {}), kind, title, ...(num(t.year) ? { year: t.year } : {}), ...(kind === 'series' && aired ? { aired } : {}) }
}
/** Trakt writes the first day of 1970 where you said you don't know when. */
const dated = (iso: unknown): string | null => { const t = Date.parse(String(iso ?? '')); return Number.isFinite(t) && t > Date.UTC(1971, 0, 1) ? toMinute(new Date(t).toISOString()) : null }

const HISTORY = /(^|\/)watched-history-\d+\.json$/i
const PLAYBACK = /(^|\/)watched-playback(-\d+)?\.json$/i
const WATCHED = /(^|\/)watched-(shows|movies)(-\d+)?\.json$/i

export async function readExport(file: Blob): Promise<Export> {
  const zip = await zipOf(file)
  if (!zip) throw new NotAnExport('That isn’t a ZIP file. Choose the one Trakt sent you, as it is.')
  const named = (re: RegExp) => [...zip.keys()].filter((n) => re.test(n))
  const open = async (name: string): Promise<Raw[]> => {
    const bytes = await unzip(file, zip.get(name)!)
    let list: unknown
    try { list = bytes && JSON.parse(new TextDecoder().decode(bytes)) } catch { list = null }
    if (!Array.isArray(list)) throw new NotAnExport(`A file in that export can’t be read (${name.split('/').at(-1)}). Nothing was changed. Ask Trakt for a new export.`)
    return list
  }
  const history = named(HISTORY)
  if (!history.length) throw new NotAnExport('That ZIP has no watching history from Trakt in it. Nothing was changed.')
  const titles = new Map<string, FromTrakt>()
  const know = (e: Raw) => { const t = titleIn(e); if (!t) return null; titles.set(t.id, { ...titles.get(t.id), ...t }); return t }
  const plays = new Map<number, Play>()
  let [undated, odd] = [0, 0]
  for (const name of history) for (const e of await open(name)) {
    const id = num(e?.id)
    const [s, n] = [num(e?.episode?.season), num(e?.episode?.number)]
    const t = e && (e.type !== 'episode' || (s !== undefined && n !== undefined)) ? know(e) : null
    if (!id || !t) { odd += 1; continue }
    const at = dated(e.watched_at)
    if (!at) { undated += 1; continue }
    plays.set(id, { id, title: t.id, at, ...(t.kind === 'series' ? { season: s, episode: n, ...(str(e.episode.title) ? { name: str(e.episode.title) } : {}) } : {}) })
  }
  const left: Export['left'] = []
  for (const name of named(PLAYBACK)) for (const e of await open(name)) {
    const [percent, at] = [num(e?.progress), dated(e?.paused_at)]
    const t = e && percent !== undefined && at ? know(e) : null
    if (!t || !at) continue
    left.push({ title: t.id, percent: Math.round(percent!), at, ...(t.kind === 'series' ? { season: num(e.episode?.season), episode: num(e.episode?.number) } : {}) })
  }
  // How many episodes there are by now is said here too, and sometimes better.
  for (const name of named(WATCHED)) for (const e of await open(name)) { const t = e && titleIn(e); if (t && titles.has(t.id)) titles.set(t.id, { ...titles.get(t.id)!, ...t }) }
  const played = new Set([...plays.values()].map((p) => p.title).concat(left.map((l) => l.title)))
  return { titles: [...titles.values()].filter((t) => played.has(t.id)), plays: [...plays.values()].sort((a, b) => a.at.localeCompare(b.at) || a.id - b.id), left, undated, odd }
}
