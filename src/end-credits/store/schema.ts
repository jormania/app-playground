import { clean, type Details, type Left, type Mark, type Mine, type OnStremio, type Title, type Viewing } from '../domain'
import { toMinute } from '../lib/days'
import { epKey, epOf, epWords } from '../lib/names'
import { continuing } from '../lib/shelf'
import type { Item } from '../lib/view'
import { chosen, date, fileUrl, names, text, title, wDate, wMulti, wNum, wRel, wSel, wText, wTick, wTitle, type Column, type Page, type Props } from '../../shared/notionTables'

/**
 * The two databases in Notion, column by column. END_CREDITS.md shows them to a person; this is what is written and read.
 * Titles has a row for each film and series, Diary a row for each time you watched something.
 */
export const DATABASES = { titles: 'End Credits — Titles', diary: 'End Credits — Diary' } as const
export type Which = keyof typeof DATABASES
export const KIND = { film: 'Film', series: 'Series' } as const
const SAYS = { dropped: 'Dropped', watching: 'Still watching' } as const
const BY = { trakt: 'Trakt', hand: 'By hand', stremio: 'Stremio', app: 'Filled in' } as const
/** The day is that one or one of the few before it. Said with who noted it, as only Stremio leaves that open. */
const ABOUT = 'Stremio, about then'
/** You looked at what the app would have changed, and said it's right. */
const AS_NOTED = 'right as it was noted'
/** Only what stays true by itself: that a series has gone quiet depends on the day you look, so the app says that and Notion doesn't. */
const STANDS = { seen: 'Seen', begun: 'Begun', dropped: 'Dropped', waiting: 'Not started' } as const

export const COLUMNS: Record<Which, Record<string, Column>> = {
  titles: {
    Name: 'title', Kind: { select: Object.values(KIND) }, Year: 'number', Status: { select: Object.values(STANDS) }, 'Last watched': 'date', 'Times watched': 'number',
    'Episodes seen': 'number', 'Episodes aired': 'number', 'Filled in': 'rich_text', 'You say': { select: Object.values(SAYS) }, Note: 'rich_text', 'You told': 'rich_text',
    Minutes: 'number', 'Stopped at %': 'number', 'Stopped on': 'date', 'Stopped in': 'rich_text',
    Genres: { multi_select: [] }, Countries: { multi_select: [] }, 'Directed by': 'rich_text', 'Written by': 'rich_text', Cast: 'rich_text', 'Episodes by season': 'rich_text', 'Seasons began': 'rich_text', 'Latest episode': 'rich_text', 'Next episode': 'rich_text', 'May go on': 'checkbox', 'Looked up': 'date',
    'On Stremio': 'rich_text', Cover: 'files', Poster: 'rich_text', IMDb: 'rich_text', 'App ID': 'rich_text',
  },
  diary: {
    Name: 'title', Title: { relation: 'titles' }, Kind: { select: Object.values(KIND) }, Watched: 'date', Season: 'number', Episode: 'number', 'Episode name': 'rich_text', Where: 'rich_text',
    Counts: 'checkbox', 'Noted by': { select: [...Object.values(BY), ABOUT] }, 'Put right': 'rich_text', 'Came out': 'date', 'Trakt ID': 'rich_text', 'App ID': 'rich_text',
  },
}
/** What a column was called before (until 2027-01-01 the app only listed what was missing). */
export const BEFORE: Partial<Record<Which, Record<string, string>>> = { titles: { 'Filled in': 'Missing episodes' } }
export const COLOUR: Record<string, string> = { [STANDS.seen]: 'gray', [STANDS.begun]: 'blue', [STANDS.dropped]: 'brown', [STANDS.waiting]: 'default', [KIND.film]: 'yellow', [KIND.series]: 'blue' }

/* ── writing ─────────────────────────────────────────────────────────────── */
const told = (marks: Record<string, Mark> = {}) => Object.entries(marks).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([k, m]) => `${k} ${m}`).join(', ')
const stremioWords = (s?: OnStremio) => (s ? [s.library ? 'in library' : 'not in library', s.added && `added ${s.added}`, s.last && `last ${s.last}`, s.at && `at ${s.at}`, s.percent && `${s.percent}%`, s.watched && 'watched', s.ticked && `${s.ticked} ticked`, s.ticks && `ticks ${s.ticks}`, s.plays && `${s.plays} played`, s.resume && 'to continue', s.through && 'played through', `asked ${s.on}`].filter(Boolean).join('; ') : '')
/** The part that is yours. */
export const mineProps = (t: Title): Props => ({ 'You say': wSel(t.mine.says ? SAYS[t.mine.says] : ''), Note: wText(t.mine.note ?? ''), 'You told': wText(told(t.mine.marks)) })
const dayed = (n: { key: string; day: string }) => `${epWords(...epOf(n.key))} on ${n.day}`
const detailProps = (d?: Details): Props => ({
  Genres: wMulti(d?.genres ?? []), Countries: wMulti(d?.countries ?? []), 'Directed by': wText((d?.by ?? []).join(', ')), 'Written by': wText((d?.writers ?? []).join(', ')), Cast: wText((d?.cast ?? []).join(', ')), 'Episodes by season': wText((d?.seasons ?? []).join(', ')), 'Seasons began': wText((d?.began ?? []).join(', ')),
  'Latest episode': wText(d?.latest ? dayed(d.latest) : ''), 'Next episode': wText(d?.next ? [d.next, ...(d.later ?? [])].map(dayed).join(', ') : ''), 'May go on': wTick(!!d?.running), 'Looked up': wDate(d?.on),
})
export const factProps = (t: Title): Props => ({
  Name: wTitle(t.title), Kind: wSel(KIND[t.kind]), Year: wNum(t.year ?? null), 'Episodes aired': wNum(t.aired ?? null), Minutes: wNum(t.minutes ?? null),
  'Stopped at %': wNum(t.left?.percent ?? null), 'Stopped on': wDate(t.left?.at), 'Stopped in': wText(t.left?.season !== undefined ? epKey(t.left.season, t.left.episode ?? 0) : ''),
  ...detailProps(t.details), 'On Stremio': wText(stremioWords(t.stremio)), Poster: wText(t.poster ?? ''), IMDb: wText(t.imdb ?? ''), 'App ID': wText(t.id),
})
/** What follows from the diary, for a person who looks in Notion. The app never reads these back. */
export const sumProps = (i: Item): Props => ({
  Status: wSel(i.state === 'dropped' ? STANDS.dropped : i.state === 'seen' ? STANDS.seen : i.state === 'waiting' && !continuing(i) ? STANDS.waiting : STANDS.begun),
  'Last watched': wDate(i.last), 'Times watched': wNum(i.viewings.length), 'Episodes seen': wNum(i.t.kind === 'series' ? i.seen : null), 'Filled in': wText(i.filled.map((c) => epWords(c.season, c.episode)).join(', ')),
})
export const viewingProps = (v: Viewing, t: Title): Props => ({
  Name: wTitle(v.season === undefined ? t.title : `${t.title}, ${epWords(v.season, v.episode!)}`), Title: wRel(t.notionId ? [t.notionId] : []), Kind: wSel(KIND[t.kind]), Watched: wDate(v.at),
  Season: wNum(v.season ?? null), Episode: wNum(v.episode ?? null), 'Episode name': wText(v.name ?? ''), Where: wText(v.where ?? ''), Counts: wTick(!v.out), 'Noted by': wSel(v.about && v.by === 'stremio' ? ABOUT : BY[v.by]),
  'Put right': wText(v.sure ? AS_NOTED : v.was ? `was ${epWords(...epOf(v.was))}` : ''), 'Came out': wDate(v.released),
  'Trakt ID': wText((v.trakt ?? []).join(', ')), 'App ID': wText(v.id),
})

/** Whether the row still says what follows from the diary: a later version of the app may see a thing differently, and Notion is to say the same. */
export const sumsHold = (page: Page, i: Item): boolean => {
  const [is, has] = [sumProps(i), page.properties]
  return chosen(has.Status) === (is.Status as any).select?.name && (num(has['Times watched']) ?? 0) === i.viewings.length && (i.t.kind === 'film' || (num(has['Episodes seen']) ?? 0) === i.seen)
}

/* ── reading ─────────────────────────────────────────────────────────────── */
const num = (p: any): number | undefined => (typeof p?.number === 'number' ? p.number : undefined)
const keyOf = <K extends string>(map: Record<K, string>, name: string): K | undefined => (Object.keys(map) as K[]).find((k) => map[k].toLowerCase() === name.toLowerCase())
/** A moment, or the day alone where nothing more was said. */
const moment = (p: any): string => { const s = String(p?.date?.start ?? ''); return s.length <= 10 ? s : Number.isFinite(Date.parse(s)) ? toMinute(s) : s.slice(0, 10) }
function marksFrom(s: string): Record<string, Mark> | undefined {
  const out: Record<string, Mark> = {}
  for (const m of s.matchAll(/(\d+x\d+) (seen|skipped)/g)) out[m[1]] = m[2] as Mark
  return Object.keys(out).length ? out : undefined
}
function stremioFrom(s: string): OnStremio | undefined {
  const on = /asked (\d{4}-\d\d-\d\d)/.exec(s)?.[1]
  if (!on) return undefined
  return clean({
    on, library: !/not in library/.test(s), added: /added (\d{4}-\d\d-\d\d)/.exec(s)?.[1], last: /last (\d{4}-\d\d-\d\dT[\d:.]+Z)/.exec(s)?.[1],
    at: /\bat (\d+x\d+)/.exec(s)?.[1], percent: Number(/(\d+)%/.exec(s)?.[1]) || undefined, watched: /(^|; )watched(;|$)/.test(s) || undefined, ticked: Number(/(\d+) ticked/.exec(s)?.[1]) || undefined,
    ticks: /ticks (\d+x[\d,-]+ at \d+)/.exec(s)?.[1], plays: Number(/(\d+) played/.exec(s)?.[1]) || undefined,
    resume: /(^|; )to continue(;|$)/.test(s) || undefined, through: /(^|; )played through(;|$)/.test(s) || undefined,
  })
}
const some = (xs: string[]) => (xs.length ? xs : undefined)
const listed = (p: any) => some(text(p).split(/,\s*/).filter(Boolean))
function detailsFrom(p: Props): Details | undefined {
  const on = date(p['Looked up'])
  if (!on) return undefined
  const seasons = listed(p['Episodes by season'])?.map(Number)
  const began = listed(p['Seasons began'])
  const days = (of: any) => (listed(of) ?? []).flatMap((x) => { const m = /^S(\d+) E(\d+) on (\d{4}-\d\d-\d\d)$/.exec(x); return m ? [{ key: epKey(Number(m[1]), Number(m[2])), day: m[3] }] : [] })
  const [next, ...later] = days(p['Next episode'])
  return clean({
    on, genres: some(names(p.Genres)), countries: some(names(p.Countries)), by: listed(p['Directed by']), writers: listed(p['Written by']), cast: listed(p.Cast), seasons: seasons?.every((n) => n > 0) ? seasons : undefined, began: began?.every((d) => /^\d{4}-\d\d-\d\d$/.test(d)) ? began : undefined,
    latest: days(p['Latest episode'])[0], next, later: later.length ? later : undefined, running: p['May go on']?.checkbox === true ? true as const : undefined,
  })
}
/** Null for a row without a name. One you typed there yourself counts, and gets an id of its own. */
export function titleFromPage(page: Page): Title | null {
  const p = page.properties
  const name = title(p.Name)
  if (!name) return null
  const [percent, stopped, place] = [num(p['Stopped at %']), moment(p['Stopped on']), /^(\d+)x(\d+)$/.exec(text(p['Stopped in']))]
  const left: Left | undefined = percent !== undefined && stopped ? clean({ percent, at: stopped, season: place ? Number(place[1]) : undefined, episode: place ? Number(place[2]) : undefined }) : undefined
  const mine: Mine = clean({ says: keyOf(SAYS, chosen(p['You say'])), note: text(p.Note) || undefined, marks: marksFrom(text(p['You told'])) })
  return clean({
    id: text(p['App ID']), imdb: text(p.IMDb) || undefined, kind: keyOf(KIND, chosen(p.Kind)) ?? 'film', title: name, year: num(p.Year), aired: num(p['Episodes aired']), minutes: num(p.Minutes),
    poster: text(p.Poster) || undefined, cover: fileUrl(p.Cover) ? true as const : undefined, left, stremio: stremioFrom(text(p['On Stremio'])), details: detailsFrom(p), mine, notionId: page.id,
  })
}
/** `title` is still the row in Titles; the sync puts the app's own id there. Null where a row can't be tied to a title and a day. */
export function viewingFromPage(page: Page): Viewing | null {
  const p = page.properties
  const [row, at] = [p.Title?.relation?.[0]?.id ?? '', moment(p.Watched)]
  if (!at) return null
  const trakt = text(p['Trakt ID']).split(/[\s,]+/).map(Number).filter((n) => n > 0)
  const [season, episode] = [num(p.Season), num(p.Episode)]
  const by = chosen(p['Noted by'])
  const right = text(p['Put right'])
  const was = /^was S(\d+) E(\d+)$/.exec(right)
  const filled = by === BY.app
  const both = season !== undefined && episode !== undefined
  const id = text(p['App ID'])
  return clean({
    id, title: String(row), at, season: both ? season : undefined, episode: both ? episode : undefined, name: text(p['Episode name']) || undefined, where: text(p.Where) || undefined,
    by: trakt.length ? 'trakt' as const : filled ? 'app' as const : /^Stremio/.test(by) ? 'stremio' as const : 'hand' as const, about: filled || (!trakt.length && by === ABOUT) ? true as const : undefined, trakt: trakt.length ? trakt : undefined,
    was: was ? epKey(Number(was[1]), Number(was[2])) : undefined, sure: right === AS_NOTED ? true as const : undefined, released: date(p['Came out']) || undefined,
    // A row you typed there counts, whether you thought of the tick or not.
    out: id && p.Counts?.checkbox === false ? true as const : undefined, notionId: page.id,
  })
}
