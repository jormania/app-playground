import { clean, type Left, type Library, type OnStremio, type Title, type Viewing } from '../domain'
import { caught } from './caught'
import { dayOf, daysApart } from './days'
import { nameKey } from './names'
import type { Export, FromTrakt } from './trakt'
import type { StremioItem } from './stremio'

/** Stopped in the evening and finished the next day, a thing is noted twice. So close together it is one viewing. */
export const SPLIT_DAYS = 3
export interface Brought { viewings: number; films: number; episodes: number; /** Noted twice, and taken for one. */ joined: number; titles: number; from?: string; to?: string; undated: number; odd: number; /** Filled in, and put under the right episode, in the whole diary. */ filled?: number; righted?: number }

const facts = (t: Title): Title => ({ ...t, unsent: { ...t.unsent, facts: true } })
type Sought = Pick<Title, 'id' | 'imdb' | 'kind' | 'title' | 'year' | 'stremio'>
const together = (a?: OnStremio, b?: OnStremio) => !!a?.added && !!a.last && a.added === b?.added && !!b.last && Math.abs(Date.parse(a.last) - Date.parse(b.last)) < 86_400_000
/** Stremio has some films twice, the second time by a number that isn't IMDb's. Those go by name and year, and where it gives no year, by having been added and played on the same days. */
const twins = (a: Sought, b: Sought) => a.kind === b.kind && (!a.imdb || !b.imdb) && (a.year && b.year ? Math.abs(a.year - b.year) <= 1 : together(a.stremio, b.stremio)) && nameKey(a.title) === nameKey(b.title)
/** The title this is: by its id, by its number on IMDb, or, for one you added by hand, by its name. */
function finder(titles: Title[]) {
  const [byId, byImdb] = [new Map(titles.map((t) => [t.id, t])), new Map(titles.flatMap((t) => (t.imdb ? [[t.imdb, t] as const] : [])))]
  const own = new Map(titles.filter((t) => !t.imdb && t.id.startsWith('own-')).map((t) => [`${t.kind} ${nameKey(t.title)}`, t]))
  return (x: Sought): Title | undefined => {
    const t = byId.get(x.id) ?? (x.imdb ? byImdb.get(x.imdb) : undefined)
    if (t) return t
    const mine = own.get(`${x.kind} ${nameKey(x.title)}`)
    // A year apart is a festival's year against a release's; more is another film.
    return mine && (!mine.year || !x.year || Math.abs(mine.year - x.year) <= 1) ? mine : titles.find((t) => twins(t, x))
  }
}
const sameThing = (v: Viewing, title: string, season?: number, episode?: number) => v.title === title && v.season === season && v.episode === episode
const isSeen = (vs: Viewing[], id: string, l: Left) => vs.some((v) => !v.out && !v.gone && v.by !== 'app' && sameThing(v, id, l.season, l.episode))

/** An export brought into what is here. The same one a second time changes nothing, and nothing you said is touched. */
export function takeExport(lib: Library, x: Export): { library: Library; brought: Brought } {
  const titles = new Map(lib.titles.map((t) => [t.id, t]))
  const find = finder(lib.titles)
  const idOf = new Map<string, string>()
  let fresh = 0
  // A play that is here already says which title its own is, whatever number Trakt gives that title by now.
  const home = new Map(lib.viewings.flatMap((v) => (v.trakt ?? []).map((n) => [n, v.title] as const)))
  const moved = new Map(x.plays.flatMap((p) => { const t = home.get(p.id); return t && t !== p.title ? [[p.title, t] as const] : [] }))
  const put = (f: FromTrakt) => {
    const had = find(f) ?? titles.get(moved.get(f.id) ?? '')
    idOf.set(f.id, had?.id ?? f.id)
    if (!had) { fresh += 1; titles.set(f.id, { ...f, mine: {}, unsent: { facts: true, mine: true } }); return }
    const now = titles.get(had.id)!
    const next = clean({ ...now, title: f.title, year: f.year ?? now.year, aired: Math.max(f.aired ?? 0, now.aired ?? 0) || undefined, imdb: f.imdb ?? now.imdb, gone: undefined })
    if (next.title !== now.title || next.year !== now.year || next.aired !== now.aired || next.imdb !== now.imdb || now.gone) titles.set(had.id, facts(next))
  }
  x.titles.forEach(put)

  const viewings = [...lib.viewings]
  const known = new Set(viewings.flatMap((v) => v.trakt ?? []))
  const touched = new Set<string>()
  const made = new Set<string>()
  const at = new Map<string, number[]>()
  const key = (title: string, s?: number, e?: number) => `${title} ${s ?? ''} ${e ?? ''}`
  // What the app filled in makes way for what was noted.
  viewings.forEach((v, i) => { if (v.by === 'app') return; const k = key(v.title, v.season, v.episode); at.set(k, [...(at.get(k) ?? []), i]) })
  let joined = 0
  for (const p of x.plays) {
    if (known.has(p.id)) continue
    const title = idOf.get(p.title)
    if (!title) continue
    const k = key(title, p.season, p.episode)
    const near = (at.get(k) ?? []).find((i) => !viewings[i].gone && Math.abs(daysApart(dayOf(viewings[i].at), dayOf(p.at))) <= SPLIT_DAYS)
    if (near !== undefined) {
      const v = viewings[near]
      // Trakt knows the minute of each; Stremio keeps only the last one of a title.
      viewings[near] = clean({ ...v, ...(v.by === 'stremio' ? { at: p.at, by: 'trakt' as const, about: undefined } : {}), trakt: [...(v.trakt ?? []), p.id].sort((a, b) => a - b), name: v.name ?? p.name, unsent: true })
      joined += 1
      continue
    }
    const v: Viewing = clean({ id: `t${p.id}`, title, at: p.at, season: p.season, episode: p.episode, name: p.name, by: 'trakt', trakt: [p.id], unsent: true })
    at.set(k, [...(at.get(k) ?? []), viewings.length])
    viewings.push(v)
    touched.add(title); made.add(v.id)
  }
  // Where you stopped: the latest place, unless you went on to finish it. One that Trakt has forgotten since is kept.
  for (const l of [...x.left].sort((a, b) => a.at.localeCompare(b.at))) {
    const id = idOf.get(l.title)
    const t = id ? titles.get(id) : undefined
    if (!t) continue
    const { title: _, ...place } = l
    const next = clean(place)
    if (isSeen(viewings, t.id, next) || (t.left && t.left.at >= next.at)) continue
    titles.set(t.id, facts({ ...t, left: next }))
  }
  const done = new Map([...titles].map(([id, t]) => [id, t.left && isSeen(viewings, id, t.left) ? facts(clean({ ...t, left: undefined })) : t]))
  // How far you are stands on the title's row too.
  for (const id of touched) done.set(id, facts(done.get(id)!))
  const news = viewings.filter((v) => made.has(v.id))
  const days = news.map((v) => dayOf(v.at)).sort()
  return {
    library: { titles: [...done.values()], viewings },
    brought: { viewings: news.length, films: news.filter((v) => v.season === undefined).length, episodes: news.filter((v) => v.season !== undefined).length, joined, titles: fresh, from: days[0], to: days.at(-1), undated: x.undated, odd: x.odd },
  }
}

const sameStremio = (a?: OnStremio, b?: OnStremio) => JSON.stringify(a && Object.entries({ ...a, on: '' }).sort()) === JSON.stringify(b && Object.entries({ ...b, on: '' }).sort())
/** Only Stremio knew of it, and no longer does: nothing holds it here. */
const empty = (t: Title, used: Set<string>) => !used.has(t.id) && !t.stremio && !t.left && !t.mine.says && !t.mine.note

/** What Stremio has now: running times, posters, what waits in your library there, and what you watched since it was last asked. */
export function takeStremio(lib: Library, listed: StremioItem[], since?: string): { library: Library; added: number; left: number; seen: Viewing[] } {
  // Of a film that is there twice, the one with IMDb's number speaks for both.
  const items = listed.filter((i) => i.imdb || !listed.some((o) => o.imdb && twins(o, i)))
  const titles = new Map(lib.titles.map((t) => [t.id, t]))
  const known = [...lib.titles]
  const find = finder(known)
  const seen = caught(lib, items, find, since)
  const viewings = [...lib.viewings, ...seen]
  const fresh = new Set(seen.map((v) => v.title))
  const used = new Set(viewings.filter((v) => !v.gone).map((v) => v.title))
  const there = new Set<string>()
  let added = 0
  for (const { going: _, ...i } of items) {
    const had = find(i)
    if (had && there.has(had.id)) continue
    // Something you once opened for a minute is no part of a collection.
    if (!had && !i.stremio.library && !i.stremio.watched && !i.stremio.ticked && !i.stremio.percent) continue
    const id = had?.id ?? i.id
    there.add(id)
    if (!had) { added += 1; const t: Title = { ...i, ...(i.kind === 'series' ? { minutes: undefined } : {}), mine: {}, unsent: { facts: true, mine: true } }; known.push(t); titles.set(id, t); continue }
    const now = titles.get(id)!
    // Of a series it only says how long the episode was that you played last, and that can be a double one: the catalogue knows better.
    const next = clean({ ...now, imdb: now.imdb ?? i.imdb, year: now.year ?? i.year, poster: i.poster ?? now.poster, minutes: now.minutes ?? (i.kind === 'film' ? i.minutes : undefined), stremio: i.stremio, gone: undefined })
    const news = !sameStremio(now.stremio, next.stremio) || now.imdb !== next.imdb || now.year !== next.year || now.poster !== next.poster || now.minutes !== next.minutes || now.gone
    titles.set(id, news ? facts(next) : { ...next, stremio: now.stremio })
  }
  let left = 0
  const all = [...titles.values()].map((x): Title => {
    // How far you are stands on the title's row too, and what you finished is no longer left.
    const t = fresh.has(x.id) ? facts(x.left && isSeen(viewings, x.id, x.left) ? clean({ ...x, left: undefined }) : x) : x
    if (!t.stremio || there.has(t.id)) return t
    const next = facts(clean({ ...t, stremio: undefined }))
    if (!empty(next, used)) return next
    left += 1
    return { ...next, gone: true }
  })
  return { library: { viewings, titles: all.filter((t) => !t.gone || t.notionId) }, added, left, seen }
}
