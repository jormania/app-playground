import { clean, type Details, type Library, type Title, type Viewing } from '../domain'
import { daysApart } from './days'
import { epKey } from './names'

/**
 * Stremio's open catalogue: one page a title, by its number on IMDb, without a key or an account. It is where the genres,
 * the countries, the people and the days of broadcast come from. It is asked only for titles already in the diary.
 */
const CATALOGUE = 'https://v3-cinemeta.strem.io/meta'
export type AskCatalogue = (kind: Title['kind'], imdb: string) => Promise<unknown>
export const askCatalogue: AskCatalogue = async (kind, imdb) => {
  const r = await fetch(`${CATALOGUE}/${kind === 'film' ? 'movie' : 'series'}/${imdb}.json`)
  if (!r.ok) throw new Error(`The catalogue answered ${r.status}.`)
  return ((await r.json()) as { meta?: unknown }).meta ?? null
}
/** What was said of one title, with the days and names of its episodes, which go to the viewings. */
export interface Learnt { details: Details; minutes?: number; poster?: string; released?: string; /** The first day of each season. */ began: string[]; episodes: Map<string, { day?: string; name?: string }> }

/** The catalogue sometimes writes a name as a web page would: O&apos;Brien. */
const plain = (s: string) => s.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(amp|apos|quot|lt|gt|nbsp));/gi, (all, hex, dec, name) => {
  if (name) return { amp: '&', apos: '’', quot: '"', lt: '<', gt: '>', nbsp: ' ' }[String(name).toLowerCase()]!
  const n = hex ? parseInt(hex, 16) : Number(dec)
  return n === 39 ? '’' : n > 31 && n <= 0x10ffff ? String.fromCodePoint(n) : all
})
const words = (x: unknown, most: number): string[] | undefined => {
  const all = (Array.isArray(x) ? x : typeof x === 'string' ? x.split(',') : []).map((s) => plain(String(s ?? '')).replace(/,/g, ' ').trim()).filter((s) => s && s !== 'N/A')
  return all.length ? [...new Set(all)].slice(0, most) : undefined
}
const day = (x: unknown) => (/^\d{4}-\d\d-\d\d/.test(String(x ?? '')) && String(x) > '1880' ? String(x).slice(0, 10) : undefined)
const mins = (x: unknown) => { const s = String(x ?? ''); const m = /(?:(\d+)\s*h)?\s*(?:(\d+)\s*(?:min|m\b))?/i.exec(s); const n = Number(m?.[1] ?? 0) * 60 + Number(m?.[2] ?? 0); return n >= 3 && n <= 600 ? n : undefined }

/** As many announced episodes as are kept: a long season, and room in Notion's column. */
const AHEAD = 40

export function learnt(meta: any, kind: Title['kind'], today: string): Learnt | null {
  if (!meta || typeof meta !== 'object' || !meta.name) return null
  const episodes: Learnt['episodes'] = new Map()
  const seasons: number[] = []
  const began: string[] = []
  const ahead: NonNullable<Details['later']> = []
  if (kind === 'series') for (const v of Array.isArray(meta.videos) ? meta.videos : []) {
    const [s, e, d] = [Number(v?.season), Number(v?.episode ?? v?.number), day(v?.released ?? v?.firstAired)]
    if (!(s > 0) || !(e > 0)) continue
    const name = plain(String(v.name ?? v.title ?? '')).trim()
    episodes.set(epKey(s, e), clean({ day: d, name: name && !/^(episode|tba|tbd)\b/i.test(name) ? name : undefined }))
    if (!d) continue
    if (d <= today) { seasons[s - 1] = Math.max(seasons[s - 1] ?? 0, e); if (!began[s - 1] || d < began[s - 1]) began[s - 1] = d }
    else ahead.push({ key: epKey(s, e), day: d })
  }
  ahead.sort((a, b) => a.day.localeCompare(b.day) || a.key.localeCompare(b.key, 'en', { numeric: true }))
  const [next, ...later] = ahead.slice(0, AHEAD)
  // A season nothing is known of makes the count of all the later ones worthless.
  const whole = seasons.length > 0 && !Array.from(seasons).some((n) => !n)
  return {
    details: clean({
      on: today, genres: words(meta.genres ?? meta.genre, 5), countries: words(meta.country, 4), cast: words(meta.cast, 4), by: words(meta.director, 3),
      seasons: whole ? seasons : undefined, next, later: later.length ? later : undefined, running: kind === 'series' && !/^(ended|canceled|cancelled)$/i.test(String(meta.status ?? '')) && !/[–-]\s*\d{4}$/.test(String(meta.releaseInfo ?? '')) ? true as const : undefined,
    }),
    minutes: mins(meta.runtime), poster: /^https:\/\//.test(String(meta.poster ?? '')) ? meta.poster : undefined, released: kind === 'film' ? day(meta.released) : undefined, began, episodes,
  }
}

const LENGTHS_RIGHT = '2027-01-02'
/** Which are to be asked about: each once, and a series again while it may go on. */
export function toAsk(lib: Library, today: string): Title[] {
  const held = new Set(lib.viewings.filter((v) => !v.gone).map((v) => v.title))
  return lib.titles.filter((t) => {
    if (!t.imdb || t.gone || (!held.has(t.id) && !t.left && !t.stremio?.library && !t.stremio?.watched && !t.stremio?.ticked && !t.stremio?.percent && !t.stremio?.plays)) return false
    if (!t.details) return true
    const age = daysApart(t.details.on, today)
    // Until then a series could have the length of one episode of it, as Stremio gave it. From the day after on, so that one answer is enough.
    if (t.kind === 'series' && t.details.on <= LENGTHS_RIGHT && today > LENGTHS_RIGHT) return true
    return t.kind === 'series' ? age >= (t.details.running ? 3 : 90) : !t.details.genres && age >= 30
  })
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** How many episodes each season had. The catalogue sometimes counts another series in: then Trakt's count, if it ends with a season, unless what follows is new. */
function cut({ details: { seasons }, began }: Learnt, aired: number | undefined, seen: Viewing[], today: string): number[] | undefined {
  if (!seasons) return undefined
  let [n, sum] = [0, 0]
  while (aired && n < seasons.length && sum < aired) sum += seasons[n++]
  while (n < seasons.length && began[n] && daysApart(began[n], today) < 400) n += 1
  const cutAt = aired && sum === aired ? seasons.slice(0, n) : seasons
  const fits = (by: number[]) => seen.every((v) => !v.season || v.episode! <= (by[v.season - 1] ?? 0))
  // What you watched has the last word.
  return fits(cutAt) ? cutAt : fits(seasons) ? seasons : undefined
}
/** What was learnt, put on the titles and on each viewing. */
export function learn(lib: Library, of: Map<string, Learnt | null>, today: string): Library {
  const seen = new Map<string, Viewing[]>()
  for (const v of lib.viewings) if (!v.gone) seen.set(v.title, [...(seen.get(v.title) ?? []), v])
  const titles = lib.titles.map((t): Title => {
    if (!of.has(t.id)) return t
    const l = of.get(t.id)
    // Not there: remembered too, so that it isn't asked every time.
    if (!l) return { ...t, details: { ...t.details, on: today }, unsent: { ...t.unsent, facts: true } }
    const seasons = cut(l, t.aired, (seen.get(t.id) ?? []).filter((v) => v.by !== 'app'), today)
    const began = seasons && Array.from(seasons, (_, n) => l.began[n])
    const details = clean({ ...l.details, seasons, began: began?.every(Boolean) ? began : undefined, next: seasons ? l.details.next : undefined, later: seasons ? l.details.later : undefined })
    const next = clean({ ...t, details, minutes: t.kind === 'series' ? l.minutes ?? t.minutes : t.minutes ?? l.minutes, poster: t.poster ?? l.poster, aired: seasons ? seasons.reduce((a, b) => a + b, 0) : t.aired })
    const news = !same({ ...next.details, on: 0 }, { ...t.details, on: 0 }) || next.minutes !== t.minutes || next.poster !== t.poster || next.aired !== t.aired
    return news ? { ...next, unsent: { ...t.unsent, facts: true } } : { ...next, details: { ...next.details!, on: today } }
  })
  const viewings = lib.viewings.map((v): Viewing => {
    const l = of.get(v.title)
    if (!l || v.gone) return v
    const e = v.season === undefined ? { day: l.released, name: undefined } : l.episodes.get(epKey(v.season, v.episode!))
    const next = clean({ ...v, released: e?.day ?? v.released, name: v.name ?? e?.name })
    return next.released === v.released && next.name === v.name ? v : { ...next, unsent: true }
  })
  return { titles, viewings }
}
/** A few at a time. What fails is left for the next time. */
export async function askAll(titles: Title[], today: string, ask: AskCatalogue, each?: (done: number) => void): Promise<Map<string, Learnt | null>> {
  const out = new Map<string, Learnt | null>()
  const left = [...titles]
  let [done, failed] = [0, 0]
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let t = left.shift(); t; t = left.shift()) {
      // The catalogue itself is away: no use in asking for the rest.
      if (failed >= 8 && !out.size) return
      try { const m = await ask(t.kind, t.imdb!); out.set(t.id, learnt(m, t.kind, today)) } catch { failed += 1 }
      each?.(++done)
    }
  }))
  return out
}
