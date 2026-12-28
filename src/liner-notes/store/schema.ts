import { CATEGORIES, type Album, type Category, type Kind, type Todo, type TodoState, type Trouble } from '../domain'
import { saidFrom, saidLine } from '../lib/answers'
import { TROUBLE } from '../lib/checks'
import { linesOf, tracksFrom } from '../lib/lines'
import { publishedFrom, publishedLines } from '../lib/published'
import { albumTier, formatOf, lowestKbps, meanKbps, TIER_LABEL, TIERS } from '../lib/quality'

/**
 * The two databases in Notion, column by column. LINER_NOTES.md shows them to a person; this is what is
 * written and read. Select names can't hold a comma, so none does.
 */
export const DATABASES = { albums: 'Liner Notes — Albums', todos: 'Liner Notes — To do' } as const
export type Which = keyof typeof DATABASES

type Column = 'title' | 'rich_text' | 'number' | 'date' | 'checkbox' | 'files' | { select: string[] } | { multi_select: string[] }
const TROUBLE_NAMES = Object.values(TROUBLE).map((t) => t.filter)
export const KIND_NAME: Record<Kind, string> = { add: 'Add', replace: 'Better copy', fill: 'Missing tracks', remove: 'Remove from the player', tags: 'Fix tags or cover', ask: 'Question' }
/** What `remove` was called until 2026-12-28. */
const WAS_REMOVE = 'Take off'
export const STATE_NAME: Record<TodoState, string> = { looking: 'To find', ready: 'Ready for the skill', done: 'Done' }

export const COLUMNS: Record<Which, Record<string, Column>> = {
  albums: {
    Name: 'title', Artist: 'rich_text', Year: 'number', Category: { select: [...CATEGORIES] },
    Quality: { select: Object.values(TIER_LABEL) }, Format: 'rich_text', 'Lowest kbps': 'number', 'Average kbps': 'number',
    Tracks: 'number', Minutes: 'number', 'Size MB': 'number', 'Needs a look': { multi_select: TROUBLE_NAMES }, 'Marked fine': { multi_select: TROUBLE_NAMES },
    'Missing tracks': 'rich_text', 'Tag trouble': 'rich_text', 'Unreadable files': 'rich_text', 'On the player': 'checkbox', 'First seen': 'date', 'Files from': 'date', 'Last read': 'date', 'Left on': 'date',
    Genre: 'rich_text', Note: 'rich_text', Cover: 'files', Folder: 'rich_text', 'Track list': 'rich_text', 'Published list': 'rich_text', 'App ID': 'rich_text',
  },
  todos: {
    Name: 'title', What: { select: Object.values(KIND_NAME) }, Status: { select: Object.values(STATE_NAME) }, Artist: 'rich_text', Album: 'rich_text',
    Year: 'number', Category: { select: [...CATEGORIES] }, Details: 'rich_text', 'On the player': 'rich_text', 'New files': 'rich_text',
    Was: 'rich_text', Result: 'rich_text', 'From the skill': 'rich_text', Added: 'date', 'Done on': 'date', 'App ID': 'rich_text',
  },
}
const COLOUR: Record<string, string> = { [TIER_LABEL.lossless]: 'gray', [TIER_LABEL.top]: 'default', [TIER_LABEL.fair]: 'yellow', [TIER_LABEL.low]: 'orange', [STATE_NAME.looking]: 'orange', [STATE_NAME.ready]: 'blue', [STATE_NAME.done]: 'gray' }
export const define = (c: Column): Record<string, unknown> => {
  if (typeof c === 'string') return { [c]: {} }
  const [[type, names]] = Object.entries(c) as [string, string[]][]
  return { [type]: { options: names.map((name) => ({ name, ...(COLOUR[name] ? { color: COLOUR[name] } : {}) })) } }
}

/* ── writing ─────────────────────────────────────────────────────────────── */
type Value = Record<string, unknown>
export type Props = Record<string, any>
export const wText = (s: string): Value => {
  const rich_text = []
  // 2,000 characters an item, a hundred items a call: 190,000 is a very long track list.
  for (let i = 0; i < s.length && rich_text.length < 100; i += 1900) rich_text.push({ type: 'text', text: { content: s.slice(i, i + 1900) } })
  return { rich_text }
}
const wTitle = (s: string): Value => ({ title: [{ type: 'text', text: { content: s.slice(0, 1900) } }] })
const wNum = (n: number | null): Value => ({ number: n })
const wSel = (name: string): Value => ({ select: name ? { name } : null })
const wMulti = (names: string[]): Value => ({ multi_select: names.map((name) => ({ name })) })
const wDate = (d: string | null): Value => ({ date: d ? { start: d } : null })
const year = (y: string) => (/^\d{4}$/.test(y) ? Number(y) : null)

const filters = (ids: Trouble[]) => ids.map((t) => TROUBLE[t].filter)
/** The part that is yours. What still needs a look depends on it, so it goes along. */
export const noteProps = (a: Album, open: Trouble[]): Props => ({ Note: wText(a.note), 'Marked fine': wMulti(filters(a.fine)), 'Needs a look': wMulti(filters(open)) })
export const factProps = (a: Album, open: Trouble[]): Props => ({
  Name: wTitle(a.title), Artist: wText(a.artist), Year: wNum(year(a.year)), Category: wSel(a.category),
  Quality: wSel(TIER_LABEL[albumTier(a)]), Format: wText(formatOf(a.tracks)), 'Lowest kbps': wNum(lowestKbps(a.tracks)), 'Average kbps': wNum(meanKbps(a.tracks)),
  Tracks: wNum(a.tracks.length), Minutes: wNum(Math.round(a.tracks.reduce((s, t) => s + t.secs, 0) / 60)), 'Size MB': wNum(Math.round(a.bytes / 1048576)),
  'Needs a look': wMulti(filters(open)), 'Missing tracks': wText(a.missing.join(', ')), 'Tag trouble': wText(a.tagTrouble.join('. ')), 'Unreadable files': wText((a.unread ?? []).join('\n')),
  'On the player': { checkbox: !a.gone }, 'First seen': wDate(a.firstSeen), 'Files from': wDate(a.filesFrom ?? null), 'Last read': wDate(a.lastSeen), 'Left on': wDate(a.gone),
  Genre: wText(a.genre), Folder: wText(a.folder), 'Track list': wText(linesOf(a.tracks)), 'Published list': wText(publishedLines(a.published, a.tracks)), 'App ID': wText(a.id),
})
export const todoProps = (t: Todo): Props => ({
  Name: wTitle([t.artist, t.title].filter(Boolean).join(', ') || t.detail || KIND_NAME[t.kind]),
  What: wSel(KIND_NAME[t.kind]), Status: wSel(STATE_NAME[t.state]), Artist: wText(t.artist), Album: wText(t.title), Year: wNum(year(t.year)),
  Category: wSel(t.category), Details: wText(t.detail), 'On the player': wText(t.folder), 'New files': wText(t.source), Was: wText(t.was), Result: wText(t.result), 'From the skill': wText(saidLine(t.said)),
  Added: wDate(t.added), 'Done on': wDate(t.doneOn), 'App ID': wText(t.id),
})

/* ── reading ─────────────────────────────────────────────────────────────── */
const plain = (list: unknown) => (Array.isArray(list) ? list.map((x: any) => x?.plain_text ?? x?.text?.content ?? '').join('') : '')
const text = (p: any) => plain(p?.rich_text)
const title = (p: any) => plain(p?.title)
const date = (p: any): string => String(p?.date?.start ?? '').slice(0, 10)
const names = (p: any): string[] => (p?.multi_select ?? []).map((o: any) => o.name)
const keyOf = <K extends string>(map: Record<K, string>, name: string | undefined, or: K): K => (Object.keys(map) as K[]).find((k) => map[k].toLowerCase() === name?.toLowerCase()) ?? or
const category = (p: any): Category | '' => (CATEGORIES as readonly string[]).find((c) => c === p?.select?.name) as Category ?? ''
const troubles = (p: any): Trouble[] => { const n = names(p); return (Object.keys(TROUBLE) as Trouble[]).filter((t) => n.includes(TROUBLE[t].filter)) }

export interface Page { id: string; properties: Props; archived?: boolean; in_trash?: boolean }
/** Null for a row the app didn't make: without a folder there is nothing to tie it to. */
export function albumFromPage(page: Page): { album: Album; coverUrl: string } | null {
  const p = page.properties
  const folder = text(p.Folder)
  if (!folder) return null
  const [open, fine] = [troubles(p['Needs a look']), troubles(p['Marked fine'])]
  const file = p.Cover?.files?.[0]
  const seen = date(p['Last read'])
  const [from, unread, published] = [date(p['Files from']), text(p['Unreadable files']).split('\n').filter(Boolean), publishedFrom(text(p['Published list']))]
  return {
    coverUrl: file?.file?.url ?? file?.external?.url ?? '',
    album: {
      id: text(p['App ID']), folder, category: category(p.Category) || 'Album', artist: text(p.Artist), title: title(p.Name), year: p.Year?.number ? String(p.Year.number) : '',
      genre: text(p.Genre), tracks: tracksFrom(text(p['Track list'])), missing: text(p['Missing tracks']).split(', ').filter(Boolean),
      tagTrouble: text(p['Tag trouble']).split('. ').filter(Boolean), hasCover: !open.includes('cover') && !fine.includes('cover'),
      bytes: (p['Size MB']?.number ?? 0) * 1048576, firstSeen: date(p['First seen']) || seen, lastSeen: seen, gone: p['On the player']?.checkbox ? null : date(p['Left on']) || seen,
      note: text(p.Note), fine, notionId: page.id,
      ...(from ? { filesFrom: from } : {}), ...(unread.length ? { unread } : {}), ...(published ? { published } : {}),
    },
  }
}
/** Any row in To do counts, also one you typed there yourself with only a name. */
export function todoFromPage(page: Page, today: string): Todo {
  const p = page.properties
  const [artist, album] = [text(p.Artist), text(p.Album)]
  const typed = !artist && !album ? title(p.Name) : ''
  const said = saidFrom(text(p['From the skill']))
  return {
    id: text(p['App ID']), kind: p.What?.select?.name === WAS_REMOVE ? 'remove' : keyOf(KIND_NAME, p.What?.select?.name, 'ask'), state: keyOf(STATE_NAME, p.Status?.select?.name, 'looking'),
    artist, title: album, year: p.Year?.number ? String(p.Year.number) : '', category: category(p.Category), folder: text(p['On the player']), source: text(p['New files']),
    detail: text(p.Details) || typed, was: text(p.Was), added: date(p.Added) || today, doneOn: date(p['Done on']) || null, result: text(p.Result), notionId: page.id, ...(said ? { said } : {}),
  }
}
export { TIERS }
