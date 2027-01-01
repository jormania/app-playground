import { children, FILES_VERSION, pacedRelay, relayCaller, relayFiles, type NotionCall } from './notionFiles'

/**
 * An app's own databases on one page in Notion, found by name, made if they aren't there, and read and written row
 * by row. What the rows mean, and how two devices agree, is each app's own (Liner Notes' and Marginalia's store/).
 */
export interface TableLink { call: NotionCall; page: string; /** Put a picture on a row, in its column `Cover`. */ attach: (row: string, picture: Blob) => Promise<void> }
export function linkTo(token: string, page: string): TableLink {
  const files = relayFiles(token)
  return {
    call: relayCaller(token), page,
    attach: async (row, picture) => {
      // Notion goes by the name's ending, which has to say what it is.
      const [name, type] = picture.type === 'image/webp' ? ['cover.webp', 'image/webp'] : picture.type === 'image/png' ? ['cover.png', 'image/png'] : ['cover.jpg', 'image/jpeg']
      const id = await files.send(picture, name, type)
      await pacedRelay(token, `pages/${row}`, 'PATCH', { properties: { Cover: { files: [{ type: 'file_upload', name, file_upload: { id } }] } } }, FILES_VERSION)
    },
  }
}

/* ── columns ─────────────────────────────────────────────────────────────── */
/** `relation` names another of the app's databases, which has to come before this one. */
export type Column = 'title' | 'rich_text' | 'number' | 'date' | 'checkbox' | 'files' | { select: string[] } | { multi_select: string[] } | { relation: string }
export const define = (c: Column, colours: Record<string, string> = {}, ids: Record<string, string> = {}): Record<string, unknown> => {
  if (typeof c === 'string') return { [c]: {} }
  if ('relation' in c) return { relation: { database_id: ids[c.relation], type: 'single_property', single_property: {} } }
  const [[type, names]] = Object.entries(c) as [string, string[]][]
  return { [type]: { options: names.map((name) => ({ name, ...(colours[name] ? { color: colours[name] } : {}) })) } }
}
const typeOf = (c: Column) => (typeof c === 'string' ? c : Object.keys(c)[0])

/* ── writing ─────────────────────────────────────────────────────────────── */
type Value = Record<string, unknown>
export type Props = Record<string, any>
/** 2,000 characters an item, a hundred items a call: 190,000 is the longest a text can be. */
export const wText = (s: string): Value => {
  const rich_text = []
  for (let i = 0; i < s.length && rich_text.length < 100; i += 1900) rich_text.push({ type: 'text', text: { content: s.slice(i, i + 1900) } })
  return { rich_text }
}
export const wTitle = (s: string): Value => ({ title: [{ type: 'text', text: { content: s.slice(0, 1900) } }] })
export const wNum = (n: number | null): Value => ({ number: n })
export const wSel = (name: string): Value => ({ select: name ? { name } : null })
export const wMulti = (names: string[]): Value => ({ multi_select: names.map((name) => ({ name })) })
export const wDate = (d: string | null | undefined): Value => ({ date: d ? { start: d } : null })
export const wTick = (on: boolean): Value => ({ checkbox: on })
export const wRel = (ids: string[]): Value => ({ relation: ids.map((id) => ({ id })) })

/* ── reading ─────────────────────────────────────────────────────────────── */
export interface Page { id: string; properties: Props; archived?: boolean; in_trash?: boolean }
const plain = (list: unknown) => (Array.isArray(list) ? list.map((x: any) => x?.plain_text ?? x?.text?.content ?? '').join('') : '')
export const text = (p: any) => plain(p?.rich_text)
export const title = (p: any) => plain(p?.title)
export const date = (p: any): string => String(p?.date?.start ?? '').slice(0, 10)
export const names = (p: any): string[] => (p?.multi_select ?? []).map((o: any) => o.name)
export const chosen = (p: any): string => p?.select?.name ?? ''
export const fileUrl = (p: any): string => { const f = p?.files?.[0]; return f?.file?.url ?? f?.external?.url ?? '' }

/* ── the databases ───────────────────────────────────────────────────────── */
export interface Tables<W extends string> {
  names: Record<W, string>
  columns: Record<W, Record<string, Column>>
  colours?: Record<string, string>
  /** Columns that had another name before, by their name now: renamed where they still have it, with what is in them. */
  before?: Partial<Record<W, Record<string, string>>>
  /** Which of them a database on the page is, by its name: a copy of the template may call them a little differently. */
  which: (name: string) => W | null
}
export async function findTables<W extends string>({ call, page }: TableLink, { which }: Pick<Tables<W>, 'which'>): Promise<Partial<Record<W, string>>> {
  const found: Partial<Record<W, string>> = {}
  for (const b of await children(call, page)) {
    const w = b.type === 'child_database' ? which(b.child_database?.title ?? '') : null
    if (w && !found[w]) found[w] = String(b.id)
  }
  return found
}
/** The databases, made if they aren't there, with any column that is missing. Nothing that is there is changed. `said`: what stands under each one's name. */
export async function setUpTables<W extends string>(link: TableLink, t: Tables<W>): Promise<{ ids: Record<W, string>; said: Partial<Record<W, string>> }> {
  const found = await findTables(link, t) as Record<W, string>
  const said: Partial<Record<W, string>> = {}
  for (const w of Object.keys(t.names) as W[]) {
    const id = found[w]
    const make = (c: Column) => define(c, t.colours, found)
    if (!id) {
      const made = await link.call<{ id: string }>({ path: 'databases', method: 'POST', body: {
        parent: { type: 'page_id', page_id: link.page }, title: [{ type: 'text', text: { content: t.names[w] } }], is_inline: false,
        properties: Object.fromEntries(Object.entries(t.columns[w]).map(([k, c]) => [k, make(c)])),
      } })
      found[w] = made.id
      continue
    }
    const { properties, description } = await link.call<{ properties: Record<string, { type: string }>; description?: { plain_text?: string }[] }>({ path: `databases/${id}`, method: 'GET' })
    said[w] = (description ?? []).map((d) => d.plain_text ?? '').join('')
    const add: Record<string, unknown> = {}
    for (const [k, c] of Object.entries(t.columns[w])) {
      const old = t.before?.[w]?.[k]
      if (!properties[k] && old && properties[old]?.type === typeOf(c)) { add[old] = { name: k }; continue }
      if (!properties[k] && c !== 'title') add[k] = make(c)
      // The title column is always there, perhaps under another name.
      if (!properties[k] && c === 'title') { const had = Object.keys(properties).find((x) => properties[x].type === 'title'); if (had) add[had] = { name: k } }
      if (properties[k] && properties[k].type !== typeOf(c)) throw new Error(`In “${t.names[w]}” the column “${k}” should be of type ${typeOf(c).replace('_', ' ')}. Change it back in Notion, or rename it and the app adds its own.`)
    }
    if (Object.keys(add).length) await link.call({ path: `databases/${id}`, method: 'PATCH', body: { properties: add } })
  }
  return { ids: found, said }
}
/** Said under the name of a database, for a person there and for the app on another device. */
export const describe = (link: TableLink, id: string, said: string) => link.call({ path: `databases/${id}`, method: 'PATCH', body: { description: [{ type: 'text', text: { content: said } }] } })

export async function rows({ call }: TableLink, id: string): Promise<Page[]> {
  const out: Page[] = []
  let start_cursor: string | undefined
  do {
    const r = await call<{ results: Page[]; has_more?: boolean; next_cursor?: string }>({ path: `databases/${id}/query`, method: 'POST', body: { page_size: 100, ...(start_cursor ? { start_cursor } : {}) } })
    out.push(...r.results)
    start_cursor = r.has_more ? r.next_cursor : undefined
  } while (start_cursor)
  return out
}
/** Notion said no to this one, not to everything: go on with the rest. */
export const itsOwnFault = (e: unknown) => { const s = (e as { status?: number }).status; return s === 400 || s === 404 || s === 409 }
/** More than this missing at once was cleared out on purpose, and isn't asked about one by one. */
const ASK_AFTER = 20
/** A query answers from an index that runs a little behind: a row written a second ago may not be in it. Before one is taken for deleted, it is asked for itself. */
export async function late({ call }: TableLink, there: Page[], held: string[]): Promise<Page[]> {
  const seen = new Set(there.map((p) => p.id))
  const lost = held.filter((id) => !seen.has(id))
  if (lost.length > ASK_AFTER) return []
  const out: Page[] = []
  for (const id of lost) {
    const p = await call<Page>({ path: `pages/${id}`, method: 'GET' }).catch((e) => { if (itsOwnFault(e)) return null; throw e })
    if (p && !p.archived && !p.in_trash) out.push(p)
  }
  return out
}
/** Write a row, new where it has none yet, and answer with its id. */
export const writeRow = async ({ call }: TableLink, db: string, notionId: string | undefined, properties: Props): Promise<string> => (notionId
  ? (await call({ path: `pages/${notionId}`, method: 'PATCH', body: { properties } }), notionId)
  : (await call<{ id: string }>({ path: 'pages', method: 'POST', body: { parent: { database_id: db }, properties } })).id)
/** To Notion's trash. */
export const trashRow = ({ call }: TableLink, id: string) => call({ path: `pages/${id}`, method: 'PATCH', body: { archived: true } })
export async function discard(link: TableLink, ids: string[]): Promise<void> {
  for (const id of ids) await trashRow(link, id).catch((e) => { if (!itsOwnFault(e)) throw e })
}
export interface Refused { id: string; name: string; why: string }
