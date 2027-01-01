import type { Library, Title, Viewing } from '../domain'
import { hash } from '../../shared/notionFiles'
import { describe, discard, findTables, itsOwnFault, late, linkTo, rows, setUpTables, trashRow, writeRow, type Props, type Refused, type TableLink, type Tables } from '../../shared/notionTables'
import { dayKey } from '../lib/days'
import { epWords } from '../lib/names'
import { itemOf } from '../lib/view'
import { COLOUR, COLUMNS, DATABASES, factProps, mineProps, sumProps, titleFromPage, viewingFromPage, viewingProps, type Which } from './schema'

/**
 * Notion is the record: a row for every film and series, and a row for every time you watched one. What is on a device is a
 * working copy, so a sync is "bring in what changed there, then send what changed here"; it can stop anywhere and be run again.
 */
export type Link = TableLink
export { linkTo, discard, type Refused }
export type Ids = Record<Which, string>
export const WHICH = Object.keys(DATABASES) as Which[]
const TABLES: Tables<Which> = { names: DATABASES, columns: COLUMNS, colours: COLOUR, which: (name) => (/diary/i.test(name) ? 'diary' : /titles/i.test(name) ? 'titles' : null) }
export const look = (link: Link): Promise<Partial<Ids>> => findTables(link, TABLES)
export const setUp = async (link: Link): Promise<{ ids: Ids; said: string }> => { const { ids, said } = await setUpTables(link, TABLES); return { ids, said: said.diary ?? '' } }
export const tell = (link: Link, ids: Ids, said: string) => describe(link, ids.diary, said)

/** When the last export was brought in, said under the diary's name for every device. */
export const sayImport = (at: string, upTo: string) => `Trakt export last added ${at.slice(0, 16)}Z, with everything up to ${upTo}.`
export const importSaid = (s: string): { at: string; upTo: string } | null => { const m = /last added (\d{4}-\d\d-\d\dT\d\d:\d\d)Z, with everything up to (\d{4}-\d\d-\d\d)/.exec(s); return m ? { at: `${m[1]}:00.000Z`, upTo: m[2] } : null }

/** `twins`: rows that say again what another says, to be thrown away. `adrift`: diary rows tied to no title. */
export interface Pulled { titles: Title[]; viewings: Viewing[]; twins: string[]; adrift: number }
export async function pull(link: Link, ids: Ids, held?: Library): Promise<Pulled> {
  const [a, b] = [await rows(link, ids.titles), await rows(link, ids.diary)]
  const known = (xs: { notionId?: string }[]) => xs.flatMap((x) => (x.notionId ? [x.notionId] : []))
  if (held) { a.push(...await late(link, a, known(held.titles))); b.push(...await late(link, b, known(held.viewings))) }
  const mine = new Map(held?.titles.flatMap((t) => (t.notionId ? [[t.notionId, t.id] as const] : [])))
  const all = a.flatMap((p) => { const t = titleFromPage(p); return t ? [t.id ? t : { ...t, id: mine.get(p.id) ?? `own-${hash(p.id)}`, unsent: { facts: true as const } }] : [] })
  const { stay: titles, twins } = oneEach(all, (t) => t.id, (t) => (Object.keys(t.mine).length ? 0 : 1))
  // Both rows of a pair lead to the one title.
  const idOf = new Map(all.map((t) => [t.notionId!, t.id]))
  const here = new Map(held?.viewings.flatMap((v) => (v.notionId ? [[v.notionId, v.title] as const] : [])))
  const lost = new Set(twins)
  let adrift = 0
  const seen = b.flatMap((p): Viewing[] => {
    const v = viewingFromPage(p)
    if (!v) return []
    const title = idOf.get(v.title) ?? here.get(v.notionId!)
    if (!title) { adrift += 1; return [] }
    return [{ ...v, title, ...(v.id ? {} : { id: `n${hash(v.notionId)}` }), ...(!v.id || lost.has(v.title) || !idOf.has(v.title) ? { unsent: true as const } : {}) }]
  })
  const diary = oneEach(seen, (v) => v.id, (v) => (v.where || v.out ? 0 : 1))
  return { titles, viewings: diary.stay, twins: [...twins, ...diary.twins], adrift }
}
/** The same thing in two rows, from two devices that sent it at the same moment. What a person added says which stays, then the id, so that every device picks the same one. */
function oneEach<T extends { notionId?: string }>(all: T[], id: (x: T) => string, rank: (x: T) => number): { stay: T[]; twins: string[] } {
  const by = new Map<string, T>()
  const better = (a: T, b: T) => rank(a) - rank(b) || a.notionId!.localeCompare(b.notionId!)
  for (const x of all) { const had = by.get(id(x)); if (!had || better(x, had) < 0) by.set(id(x), x) }
  const stay = all.filter((x) => by.get(id(x)) === x)
  return { stay, twins: all.filter((x) => by.get(id(x)) !== x).map((x) => x.notionId!) }
}

/** What Notion holds, brought into what is here. Notion is right, except about what was changed here and hasn't been sent. */
export function absorb(lib: Library, got: Pick<Pulled, 'titles' | 'viewings'>): Library {
  /* the diary */
  const row = new Map(got.viewings.map((v) => [v.notionId!, v]))
  const byId = new Map(got.viewings.map((v) => [v.id, v]))
  const byTrakt = new Map(got.viewings.flatMap((v) => (v.trakt ?? []).map((n) => [n, v] as const)))
  const used = new Set<string>()
  const viewings = lib.viewings.flatMap((v): Viewing[] => {
    const r = (v.notionId && row.get(v.notionId)) || byId.get(v.id) || (v.trakt ?? []).map((n) => byTrakt.get(n)).find(Boolean)
    if (!r) {
      if (v.gone) return []
      // Its row is gone from Notion: so is the viewing, unless it was changed here since.
      return v.notionId && !v.unsent ? [] : [v.notionId ? { ...v, notionId: undefined } : v]
    }
    if (used.has(r.notionId!)) return []
    used.add(r.notionId!)
    if (v.gone) return [{ ...v, notionId: r.notionId }]
    if (!v.unsent) return [r]
    const trakt = [...new Set([...(v.trakt ?? []), ...(r.trakt ?? [])])].sort((a, b) => a - b)
    return [{ ...v, id: r.id, notionId: r.notionId, ...(trakt.length ? { trakt } : {}) }]
  }).concat(got.viewings.filter((v) => !used.has(v.notionId!)))

  /* the titles */
  const there = new Map(got.titles.map((t) => [t.notionId!, t]))
  const named = new Map(got.titles.map((t) => [t.id, t]))
  const wanted = new Set(viewings.filter((v) => !v.gone).map((v) => v.title))
  const taken = new Set<string>()
  const titles = lib.titles.flatMap((t): Title[] => {
    const r = (t.notionId && there.get(t.notionId)) || named.get(t.id)
    if (!r) {
      if (t.gone) return []
      if (t.notionId && !t.unsent && !wanted.has(t.id)) return []
      return [t.notionId ? { ...t, notionId: undefined, unsent: { facts: true, mine: true } } : t]
    }
    if (taken.has(r.notionId!)) return []
    taken.add(r.notionId!)
    // Watched again meanwhile, on another device: then it stays.
    if (t.gone && !wanted.has(t.id)) return [{ ...t, notionId: r.notionId }]
    const facts = t.unsent?.facts ? { ...t, gone: undefined } : r
    return [{ ...facts, id: t.id, notionId: r.notionId, mine: t.unsent?.mine ? t.mine : r.mine, unsent: t.unsent ?? r.unsent }]
  }).concat(got.titles.filter((t) => !taken.has(t.notionId!)))
  return { titles, viewings }
}

/** Another Notion page than the one these were sent to, or other databases on it: everything is sent, and nothing here is taken for deleted. */
export const elsewhere = (lib: Library, which: readonly Which[] = WHICH): Library => ({
  titles: !which.includes('titles') ? lib.titles : lib.titles.filter((t) => !t.gone).map((t) => ({ ...t, notionId: undefined, unsent: { facts: true, mine: true } })),
  // A row in the diary points at its title's row, so new titles mean that the diary is written again too.
  viewings: lib.viewings.filter((v) => !(v.gone && which.includes('diary'))).map((v) => ({ ...v, notionId: which.includes('diary') ? undefined : v.notionId, unsent: true })),
})
const waits = (t: Title) => !!t.gone || !!t.unsent && Object.keys(t.unsent).length > 0
export const unsentIn = (lib: Library) => ({ titles: lib.titles.filter(waits), viewings: lib.viewings.filter((v) => v.unsent || v.gone) })
export const countUnsent = (lib: Library) => { const u = unsentIn(lib); return u.titles.length + u.viewings.length }

export interface Pushing {
  library: () => Library
  /** The row was written with `sent`; whatever changed here meanwhile is still to be sent. */
  titleSent: (id: string, notionId: string | null, sent: Title) => void
  viewingSent: (id: string, notionId: string | null, sent: Viewing) => void
  onProgress?: (done: number, total: number) => void
  signal?: AbortSignal
}
export async function push(link: Link, ids: Ids, p: Pushing, today = dayKey(new Date())): Promise<Refused[]> {
  const refused: Refused[] = []
  const first = unsentIn(p.library())
  const total = first.titles.length + first.viewings.length
  let done = 0
  const careful = async (id: string, name: string, fn: () => Promise<void>) => {
    p.signal?.throwIfAborted()
    try { await fn() } catch (e) { if (!itsOwnFault(e)) throw e; refused.push({ id, name, why: (e as Error).message }) }
    p.onProgress?.(++done, total)
  }
  const write = (w: Which, notionId: string | undefined, props: Props) => writeRow(link, ids[w], notionId, props)
  const titleOf = (id: string) => p.library().titles.find((x) => x.id === id)
  // Titles first: a row in the diary points at one.
  for (const { id, title } of first.titles) await careful(id, title, async () => {
    const t = titleOf(id)
    if (!t || t.gone) return
    const at = itemOf(t, p.library().viewings.filter((v) => v.title === id), today)
    const [facts, mine] = [t.unsent?.facts || !t.notionId, t.unsent?.mine || !t.notionId]
    p.titleSent(id, await write('titles', t.notionId, { ...(facts ? factProps(t) : {}), ...(mine ? mineProps(t) : {}), ...sumProps(at) }), t)
  })
  for (const { id } of first.viewings) {
    const was = p.library().viewings.find((x) => x.id === id)
    const t = was && titleOf(was.title)
    await careful(id, was && t ? [t.title, was.season !== undefined && epWords(was.season, was.episode!)].filter(Boolean).join(', ') : 'A viewing', async () => {
      if (!was) return
      if (was.gone) { if (was.notionId) await trashRow(link, was.notionId); p.viewingSent(id, null, was); return }
      if (!t?.notionId) throw Object.assign(new Error('Its title isn’t in Notion yet.'), { status: 409 })
      p.viewingSent(id, await write('diary', was.notionId, viewingProps(was, t)), was)
    })
  }
  // What goes, goes last: nothing may point at it any more.
  for (const { id, title } of first.titles.filter((t) => t.gone)) await careful(id, title, async () => {
    const t = titleOf(id)
    if (!t?.gone) return
    if (t.notionId) await trashRow(link, t.notionId)
    p.titleSent(id, null, t)
  })
  return refused
}

/** Clear what was sent and still is as it was sent. */
export function markTitle(now: Title, notionId: string, sent: Title): Title {
  const left = { ...now.unsent }
  const facts = (t: Title) => hash({ ...t, mine: 0, unsent: 0, notionId: 0, gone: 0 })
  if (facts(now) === facts(sent)) delete left.facts
  if (hash(now.mine) === hash(sent.mine)) delete left.mine
  return { ...now, notionId, unsent: Object.keys(left).length ? left : undefined }
}
const bare = (v: Viewing) => hash({ ...v, unsent: 0, notionId: 0 })
export const markViewing = (now: Viewing, notionId: string, sent: Viewing): Viewing => ({ ...now, notionId, unsent: bare(now) === bare(sent) ? undefined : true })
