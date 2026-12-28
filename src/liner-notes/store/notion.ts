import type { Album, Library, Todo, Trouble } from '../domain'
import { children, FILES_VERSION, hash, pacedRelay, relayCaller, relayFiles, type NotionCall } from '../../shared/notionFiles'
import { openTroubles, twiceOver } from '../lib/checks'
import { dayOf } from '../lib/merge'
import { later } from '../lib/published'
import { albumFromPage, COLUMNS, DATABASES, define, factProps, noteProps, todoFromPage, todoProps, type Page, type Props, type Which } from './schema'

/**
 * Notion holds a full copy: a row an album, a row a to-do. This device's own copy is the one the app
 * works from, so everything here is "bring in what changed there, then send what changed here", and can
 * stop anywhere and be run again.
 */
export interface Link { call: NotionCall; page: string; /** Put a picture on a row. */ attach: (row: string, picture: Blob) => Promise<void> }
export function linkTo(token: string, page: string): Link {
  const files = relayFiles(token)
  return {
    call: relayCaller(token), page,
    attach: async (row, picture) => {
      const id = await files.send(picture, 'cover.jpg', 'image/jpeg')
      await pacedRelay(token, `pages/${row}`, 'PATCH', { properties: { Cover: { files: [{ type: 'file_upload', name: 'cover.jpg', file_upload: { id } }] } } }, FILES_VERSION)
    },
  }
}
export type Ids = Record<Which, string>
/** Said under the name of the albums database, for a person there and for this app on another device. */
export interface LastRead { at: string; bytes: number }
export const sayRead = (r: LastRead, albums: number) => `Player last read ${r.at.slice(0, 16)}Z: ${albums} albums, ${(r.bytes / 1e9).toFixed(1)} GB.`
export function readSaid(text: string): LastRead | null {
  const m = /last read (\d{4}-\d\d-\d\dT\d\d:\d\d)Z.*?([\d.]+) GB/.exec(text)
  return m ? { at: `${m[1]}:00.000Z`, bytes: Number(m[2]) * 1e9 } : null
}

/** Which of the two a database is, by its name: a copy of the template may call them a little differently. */
const which = (name: string): Which | null => (/to.?do/i.test(name) ? 'todos' : /albums/i.test(name) ? 'albums' : null)

export async function look({ call, page }: Link): Promise<Partial<Ids>> {
  const found: Partial<Ids> = {}
  for (const b of await children(call, page)) {
    const w = b.type === 'child_database' ? which(b.child_database?.title ?? '') : null
    if (w && !found[w]) found[w] = String(b.id)
  }
  return found
}

/** The databases, made if they aren't there, with any column that is missing. Nothing that is there is changed. */
export async function setUp(link: Link): Promise<{ ids: Ids; said: string }> {
  const found = await look(link)
  let said = ''
  for (const w of Object.keys(DATABASES) as Which[]) {
    const id = found[w]
    if (!id) {
      const made = await link.call<{ id: string }>({ path: 'databases', method: 'POST', body: {
        parent: { type: 'page_id', page_id: link.page }, title: [{ type: 'text', text: { content: DATABASES[w] } }], is_inline: false,
        properties: Object.fromEntries(Object.entries(COLUMNS[w]).map(([k, c]) => [k, define(c)])),
      } })
      found[w] = made.id
      continue
    }
    const { properties, description } = await link.call<{ properties: Record<string, { type: string }>; description?: { plain_text?: string }[] }>({ path: `databases/${id}`, method: 'GET' })
    if (w === 'albums') said = (description ?? []).map((d) => d.plain_text ?? '').join('')
    const add: Record<string, unknown> = {}
    for (const [k, c] of Object.entries(COLUMNS[w])) {
      if (!properties[k] && c !== 'title') add[k] = define(c)
      // The title column is always there, perhaps under another name.
      if (!properties[k] && c === 'title') { const t = Object.keys(properties).find((x) => properties[x].type === 'title'); if (t) add[t] = { name: k } }
      const type = typeof c === 'string' ? c : Object.keys(c)[0]
      if (properties[k] && properties[k].type !== type) throw new Error(`In “${DATABASES[w]}” the column “${k}” should be of type ${type.replace('_', ' ')}. Change it back in Notion, or rename it and the app adds its own.`)
    }
    if (Object.keys(add).length) await link.call({ path: `databases/${id}`, method: 'PATCH', body: { properties: add } })
  }
  return { ids: found as Ids, said }
}
export const tell = (link: Link, ids: Ids, said: string) => link.call({ path: `databases/${ids.albums}`, method: 'PATCH', body: { description: [{ type: 'text', text: { content: said } }] } })

async function rows({ call }: Link, id: string): Promise<Page[]> {
  const out: Page[] = []
  let start_cursor: string | undefined
  do {
    const r = await call<{ results: Page[]; has_more?: boolean; next_cursor?: string }>({ path: `databases/${id}/query`, method: 'POST', body: { page_size: 100, ...(start_cursor ? { start_cursor } : {}) } })
    out.push(...r.results)
    start_cursor = r.has_more ? r.next_cursor : undefined
  } while (start_cursor)
  return out
}

/** `twins`: rows that say again what another says, to be thrown away. */
export interface Pulled { albums: { album: Album; coverUrl: string }[]; todos: Todo[]; twins: string[] }
/** More than this missing at once was cleared out on purpose, and isn't asked about one by one. */
const ASK_AFTER = 20
/** A query answers from an index that runs a little behind: a row written a second ago may not be in it. Before one is taken for deleted, it is asked for itself. */
async function late({ call }: Link, there: Page[], held: string[]): Promise<Page[]> {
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
export async function pull(link: Link, ids: Ids, today = dayOf(new Date()), held?: Library): Promise<Pulled> {
  const [a, t] = [await rows(link, ids.albums), await rows(link, ids.todos)]
  const known = (xs: { notionId?: string }[]) => xs.flatMap((x) => (x.notionId ? [x.notionId] : []))
  if (held) { a.push(...await late(link, a, known(held.albums))); t.push(...await late(link, t, known(held.todos))) }
  const { stay, twins } = oneRowEach(a.flatMap((p) => { const x = albumFromPage(p); return x ? [x] : [] }))
  return { albums: stay, todos: t.map((p) => todoFromPage(p, today)), twins }
}
/** One album in two rows, from when two tabs could send at the same moment. What a person wrote, then a cover, says which stays, and every device picks the same one. */
function oneRowEach(all: Pulled['albums']): { stay: Pulled['albums']; twins: string[] } {
  const by = new Map<string, Pulled['albums']>()
  for (const x of all) { const k = `${x.album.id} ${folderKey(x.album.folder)}`; by.set(k, [...(by.get(k) ?? []), x]) }
  const own = (x: Album) => (x.note || x.fine.length ? hash([x.note, [...x.fine].sort()]) : '')
  const weight = (x: Pulled['albums'][number]) => `${own(x.album) ? 0 : 1}${x.coverUrl ? 0 : 1}${x.album.notionId}`
  const twins = [...by.values()].flatMap((xs) => {
    const [first, ...rest] = [...xs].sort((a, b) => weight(a).localeCompare(weight(b)))
    return first.album.id ? rest.filter((x) => !own(x.album) || own(x.album) === own(first.album)).map((x) => x.album.notionId!) : []
  })
  return { stay: all.filter((x) => !twins.includes(x.album.notionId!)), twins }
}
export async function discard({ call }: Link, rows_: string[]): Promise<void> {
  for (const id of rows_) await call({ path: `pages/${id}`, method: 'PATCH', body: { archived: true } }).catch((e) => { if (!itsOwnFault(e)) throw e })
}

const folderKey = (s: string) => s.normalize('NFC').toLowerCase()
/**
 * What Notion holds, brought into what is here. Your note and what you marked fine follow Notion unless
 * they were changed here since; what an album *is* follows the later reading of the player.
 */
export function absorb(lib: Library, { albums, todos }: Pick<Pulled, 'albums' | 'todos'>): Library {
  const row = new Map(albums.map((x) => [x.album.notionId!, x.album]))
  const byFolder = new Map([...albums].reverse().map((x) => [folderKey(x.album.folder), x.album]))
  const used = new Set<string>()
  const mine = lib.albums.flatMap((a): Album[] => {
    if (a.dropped && (!a.notionId || !row.has(a.notionId))) return []
    const r = (a.notionId && row.get(a.notionId)) || byFolder.get(folderKey(a.folder))
    if (!r) {
      if (!a.notionId) return [a]
      // Its row was deleted in Notion. What has left the player goes with it; what is there gets a new one.
      return a.gone ? [] : [{ ...a, notionId: undefined, unsent: { facts: true, ...(a.note || a.fine.length ? { note: true as const } : {}), ...(a.hasCover ? { cover: true as const } : {}) } }]
    }
    used.add(r.notionId!)
    if (a.dropped) return [a]
    const theirs = r.lastSeen > a.lastSeen || (r.gone && !a.gone && r.gone > a.lastSeen)
    // Either device may have asked the catalogue: the later answer stands, whoever read the player last.
    const published = later(r.published, a.published)
    const mineToTell = published === a.published && !!published && (r.published?.on !== published.on || r.published.id !== published.id)
    const base: Album = theirs ? { ...r, id: a.id, note: a.note, fine: a.fine, unsent: a.unsent?.note ? { note: true } : undefined } : { ...a, notionId: r.notionId }
    const out: Album = { ...base, published, ...(mineToTell ? { unsent: { ...base.unsent, facts: true as const } } : {}) }
    return [a.unsent?.note ? out : { ...out, note: r.note, fine: r.fine }]
  })
  const taken = new Set(mine.map((a) => a.id))
  const fresh = [...byFolder.values()].reverse().filter((r) => !used.has(r.notionId!) && !mine.some((a) => a.notionId === r.notionId)).map((r) => ({ ...r, id: r.id && !taken.has(r.id) ? r.id : `a${hash(r.notionId)}` }))

  const there = new Map(todos.map((t) => [t.notionId!, t]))
  const byId = new Map(todos.filter((t) => t.id).map((t) => [t.id, t]))
  const kept = lib.todos.flatMap((t): Todo[] => {
    const r = (t.notionId && there.get(t.notionId)) || byId.get(t.id)
    if (!r) return t.notionId && !t.unsent ? [] : [t.notionId ? { ...t, notionId: undefined, unsent: true } : t]
    there.delete(r.notionId!)
    return [t.unsent || t.dropped ? { ...t, notionId: r.notionId } : { ...r, id: t.id }]
  }).filter((t) => !(t.dropped && !t.notionId))
  const mineIds = new Set(kept.map((t) => t.id))
  // Two rows can carry the same App ID: the second gets one of its own.
  const news = [...there.values()].map((t) => {
    const own = t.id && !mineIds.has(t.id) ? t : { ...t, id: `t${hash(t.notionId)}`, unsent: true as const }
    mineIds.add(own.id)
    return own
  })
  return { ...lib, albums: [...mine, ...fresh], todos: oneEach([...kept, ...news]) }
}
/**
 * The same open job in two rows, word for word: two tabs once sent it at the same moment. One stays and the
 * other's row goes to Notion's trash. Every device picks the same one, or each would throw out the other's.
 */
function oneEach(todos: Todo[]): Todo[] {
  const words = (t: Todo) => hash([t.kind, t.state, t.artist, t.title, t.year, t.category, t.folder, t.source, t.detail])
  const stays = new Map<string, string>()
  const open = (t: Todo) => !!t.notionId && !t.dropped && t.state !== 'done'
  for (const t of todos) if (open(t)) { const k = words(t); const had = stays.get(k); if (!had || t.notionId! < had) stays.set(k, t.notionId!) }
  return todos.map((t) => (open(t) && stays.get(words(t)) !== t.notionId ? { ...t, dropped: true as const } : t))
}

/** Another Notion page than the one these were sent to: nothing is known of it yet, so everything is sent. */
export const elsewhere = (lib: Library): Library => ({
  ...lib,
  albums: lib.albums.filter((a) => !a.dropped).map((a) => ({ ...a, notionId: undefined, unsent: { facts: true, note: true, ...(a.hasCover ? { cover: true as const } : {}) } })),
  todos: lib.todos.filter((t) => !t.dropped).map((t) => ({ ...t, notionId: undefined, unsent: true })),
})
export const unsentIn = (lib: Library) => ({
  albums: lib.albums.filter((a) => a.dropped || a.unsent && Object.keys(a.unsent).length),
  todos: lib.todos.filter((t) => t.unsent || t.dropped),
})
export const countUnsent = (lib: Library) => { const u = unsentIn(lib); return u.albums.length + u.todos.length }

export interface Refused { id: string; name: string; why: string }
export interface Pushing {
  library: () => Library
  /** The row was written with `sent`; whatever changed here meanwhile is still to be sent. */
  albumSent: (id: string, notionId: string | null, sent: Album) => void
  todoSent: (id: string, notionId: string | null, sent: Todo) => void
  cover: (id: string) => Promise<Blob | null>
  onProgress?: (done: number, total: number) => void
  signal?: AbortSignal
}
/** Notion said no to this one, not to everything: go on with the rest. */
const itsOwnFault = (e: unknown) => { const s = (e as { status?: number }).status; return s === 400 || s === 404 || s === 409 }

export async function push(link: Link, ids: Ids, p: Pushing): Promise<Refused[]> {
  const refused: Refused[] = []
  const first = unsentIn(p.library())
  const total = first.albums.length + first.todos.length + first.albums.filter((a) => a.unsent?.cover).length
  let done = 0
  const tick = () => p.onProgress?.(++done, total)
  const write = async (db: string, notionId: string | undefined, properties: Props) => (notionId
    ? (await link.call({ path: `pages/${notionId}`, method: 'PATCH', body: { properties } }), notionId)
    : (await link.call<{ id: string }>({ path: 'pages', method: 'POST', body: { parent: { database_id: db }, properties } })).id)
  const careful = async (id: string, name: string, fn: () => Promise<void>) => {
    p.signal?.throwIfAborted()
    try { await fn() } catch (e) { if (!itsOwnFault(e)) throw e; refused.push({ id, name, why: (e as Error).message }) }
    tick()
  }

  for (const { id } of first.todos) {
    const t = p.library().todos.find((x) => x.id === id)
    if (!t) { tick(); continue }
    await careful(id, [t.artist, t.title].filter(Boolean).join(', ') || t.detail, async () => {
      if (t.dropped) { if (t.notionId) await link.call({ path: `pages/${t.notionId}`, method: 'PATCH', body: { archived: true } }); p.todoSent(id, null, t); return }
      p.todoSent(id, await write(ids.todos, t.notionId, todoProps(t)), t)
    })
  }
  const albumOf = (id: string) => p.library().albums.find((x) => x.id === id)
  // Every album's facts first, so the list in Notion is whole early; the pictures after.
  for (const { id } of first.albums) {
    const a = albumOf(id)
    if (a?.dropped) { await careful(id, a.title, async () => { if (a.notionId) await link.call({ path: `pages/${a.notionId}`, method: 'PATCH', body: { archived: true } }); p.albumSent(id, null, a) }); continue }
    if (!a?.unsent || !(a.unsent.facts || a.unsent.note || !a.notionId)) { tick(); continue }
    const open = openTroubles(a, twiceOver(p.library().albums)).map((c) => c.id as Trouble)
    await careful(id, a.title, async () => {
      const properties = { ...(a.unsent!.facts || !a.notionId ? factProps(a, open) : {}), ...(a.unsent!.note || !a.notionId ? noteProps(a, open) : {}) }
      p.albumSent(id, await write(ids.albums, a.notionId, properties), { ...a, unsent: { facts: a.unsent!.facts, note: a.unsent!.note } })
    })
  }
  for (const { id } of first.albums.filter((a) => a.unsent?.cover)) {
    const a = albumOf(id)
    if (!a?.unsent?.cover || !a.notionId) { tick(); continue }
    await careful(id, `${a.title}, its cover`, async () => {
      const blob = await p.cover(id)
      if (blob) await link.attach(a.notionId!, blob)
      p.albumSent(id, a.notionId!, { ...a, unsent: { cover: true } })
    })
  }
  return refused
}

/** Clear what was sent and still is as it was sent. */
export function markAlbum(now: Album, notionId: string, sent: Album): Album {
  const left = { ...now.unsent }
  if (sent.unsent?.facts && sameFacts(now, sent)) delete left.facts
  if (sent.unsent?.note && now.note === sent.note && hash(now.fine) === hash(sent.fine)) delete left.note
  if (sent.unsent?.cover) delete left.cover
  return { ...now, notionId, unsent: Object.keys(left).length ? left : undefined }
}
const sameFacts = (a: Album, b: Album) => a.lastSeen === b.lastSeen && a.gone === b.gone && hash(a.tracks) === hash(b.tracks) && a.folder === b.folder && a.filesFrom === b.filesFrom && hash(a.published ?? 0) === hash(b.published ?? 0) && hash(a.unread ?? []) === hash(b.unread ?? [])
const bare = (t: Todo) => hash({ ...t, unsent: 0, notionId: 0 })
export const markTodo = (now: Todo, notionId: string, sent: Todo): Todo => ({ ...now, notionId, unsent: bare(now) === bare(sent) ? undefined : true })
