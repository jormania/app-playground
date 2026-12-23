import type { Repo } from '../store/repo'
import { PREFIX, checkBackup } from '../store/repo'
import type { Room } from '../app/room'
import { hash, pacedRelay, richText, type NotionCall } from './mirror'

/**
 * The whole journey, kept in Notion (the owner's ask, 23 December 2026). The notebook is for reading and can't
 * be restored from; this is the app's own backup file, gzipped, on a page called "Backup" inside the room's
 * notebook. Each room has its own page and its own file, and a file goes back only into its own room.
 *
 * One line of copies, one device at a time: a device adds a copy only if it wrote the newest one or restored
 * from it. Otherwise another device has carried on since, and this one waits (`elsewhere`) — for the copy,
 * and for the notebook, which it would set back to how things were here. A copy is added before an old one goes.
 */
export const COPY_PAGE_TITLE = 'Backup'
export const COPY_MARK = 'notion:copy'
const FILES_VERSION = '2025-09-03'
const KEEP = 3
/** Vercel takes and gives 4.5 MB a request; Notion's free plan 5 MB a file. A year of the main hall is about 1 MB. */
const MAX_BYTES = 4 * 1024 * 1024

export interface Copy { id: string; at: string; weeks: number; key: string; url?: string }
interface CopyMark { page: string; parent: string; block?: string; made?: string; key?: string }
export interface CopyState { kind: 'none' | 'ours' | 'elsewhere'; copies: Copy[]; page?: string; key: string }

type Rows = Record<string, unknown>

/**
 * What makes one journey differ from another. Not what the app does by itself on any device: marks about
 * Notion, when a row was written, Spotify's details refreshed. Which page a row is on counts, or a restore
 * from the copy would write that row a second time.
 */
export function journeyKey(records: Rows): string {
  const rows = Object.keys(records).sort().flatMap((k): unknown[] => {
    const v = records[k] as Rows
    if (k.startsWith(`${PREFIX}mark:notion:`) || k.startsWith(`${PREFIX}album:`)) return []
    if (k.startsWith(`${PREFIX}notion:`)) return [[k, v.pageId]]
    if (k.startsWith(`${PREFIX}recording:`)) return [[k, v.workId, v.albumId, v.verification]]
    return [[k, v]]
  })
  return `${rows.length}-${hash(rows)}`
}

const weeksIn = (records: Rows) => Object.keys(records).filter((k) => k.startsWith(`${PREFIX}week:`)).length

async function children(call: NotionCall, id: string): Promise<Record<string, any>[]> {
  const out: Record<string, any>[] = []
  let cursor: string | undefined
  do {
    const res = await call<{ results?: Record<string, any>[]; has_more?: boolean; next_cursor?: string }>({
      path: `blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`, method: 'GET',
    })
    out.push(...(res.results ?? []))
    cursor = res.has_more ? res.next_cursor : undefined
  } while (cursor)
  return out
}

/** The copies on a Backup page, oldest first. Anything else written there is left alone. */
function copiesIn(blocks: Record<string, any>[]): Copy[] {
  return blocks.filter((b) => b.type === 'file').flatMap((b) => {
    const caption = ((b.file?.caption ?? []) as { plain_text?: string; text?: { content?: string } }[]).map((t) => t.plain_text ?? t.text?.content ?? '').join('')
    const m = /(\d+) weeks? · (\S+)$/.exec(caption)
    return m ? [{ id: b.id as string, at: String(b.created_time ?? ''), weeks: Number(m[1]), key: m[2]!, url: b.file?.file?.url as string | undefined }] : []
  })
}

/** Where this device stands beside the copies in Notion. Reads only. `notebook` is the room's own page. */
export async function copyState(call: NotionCall, repo: Repo, notebook: string): Promise<CopyState> {
  const key = journeyKey((await repo.exportAll()).records)
  const mark = (await repo.marks.get(COPY_MARK))?.value as CopyMark | undefined
  // Looked up by title each time: a page moved to the trash still answers by its id.
  const page = (await children(call, notebook)).find((b) => b.type === 'child_page' && String(b.child_page?.title ?? '').trim() === COPY_PAGE_TITLE)?.id as string | undefined
  if (!page) return { kind: 'none', copies: [], key }
  const copies = copiesIn(await children(call, page))
  const newest = copies.at(-1)
  if (!newest) return { kind: 'none', copies, page, key }
  const own = mark?.parent === notebook ? mark : undefined
  const known = Boolean(own?.block && copies.some((c) => c.id === own.block))
  const ours = newest.key === key
    || (known ? newest.id === own?.block
      // The newest was deleted by hand in Notion: an older one is no other device's.
      : Boolean(own?.made && newest.at < own.made))
  return { kind: ours ? 'ours' : 'elsewhere', copies, page, key }
}

/** When the copy this device wrote, or restored from, was saved: not when it was restored. */
export async function copySavedAt(repo: Repo): Promise<string | undefined> {
  const mark = await repo.marks.get(COPY_MARK)
  return (mark?.value as CopyMark | undefined)?.made ?? mark?.at
}

/** Another device saved a newer copy: nothing was written. */
export class CopyElsewhere extends Error {
  constructor(readonly copy: Copy) {
    super('Notion has a copy of this journey saved from another device. Nothing was written.')
    this.name = 'CopyElsewhere'
  }
}

async function squeeze(json: string): Promise<{ blob: Blob; type: string; ext: string }> {
  if (typeof CompressionStream === 'undefined') return { blob: new Blob([json], { type: 'application/json' }), type: 'application/json', ext: '.json' }
  const bytes = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
  return { blob: new Blob([bytes], { type: 'application/gzip' }), type: 'application/gzip', ext: '.json.gz' }
}

async function unsqueeze(buf: ArrayBuffer): Promise<string> {
  const head = new Uint8Array(buf, 0, Math.min(2, buf.byteLength))
  if (head[0] !== 0x1f || head[1] !== 0x8b) return new TextDecoder().decode(buf)
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
}

/** The two calls that carry a file, which the relay's JSON can't. Passed in, so tests need no network. */
export interface Files {
  /** Upload, and answer with the upload's id. */
  send: (blob: Blob, name: string, type: string) => Promise<string>
  append: (page: string, children: unknown[]) => Promise<{ id: string; created_time?: string } | undefined>
  read: (url: string) => Promise<ArrayBuffer>
}

export function relayFiles(token: string): Files {
  return {
    send: async (blob, name, type) => {
      const made = await pacedRelay(token, 'file_uploads', 'POST', { mode: 'single_part', filename: name, content_type: type }, FILES_VERSION)
      const res = await fetch(`/api/notion-upload?id=${encodeURIComponent(String(made.id))}`, {
        method: 'POST', headers: { 'x-notion-token': token, 'content-type': type, 'x-filename': encodeURIComponent(name) }, body: blob,
      })
      if (!res.ok) throw new Error(`Notion didn’t take the file (${res.status}).`)
      return String(made.id)
    },
    append: async (page, blocks) => {
      const res = await pacedRelay(token, `blocks/${page}/children`, 'PATCH', { children: blocks }, FILES_VERSION)
      return (res.results as { id: string; created_time?: string }[] | undefined)?.at(-1)
    },
    read: async (url) => {
      const res = await fetch(`/api/notion-photo-proxy?url=${encodeURIComponent(url)}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(`The copy couldn’t be read (${res.status}).`)
      return res.arrayBuffer()
    },
  }
}

let chain: Promise<unknown> = Promise.resolve()

/**
 * Save the journey to Notion if it has changed since the last copy. Answers whether one was saved.
 * One at a time, across tabs where the browser has Web Locks. An empty journey is never saved.
 */
export function keepCopy(call: NotionCall, files: Files, repo: Repo, notebook: string, room: Room, opts: { takeOver?: boolean } = {}): Promise<boolean> {
  const run = async () => {
    const locks = (globalThis.navigator as Navigator | undefined)?.locks
    const once = () => keepOnce(call, files, repo, notebook, room, opts.takeOver === true)
    return locks ? await locks.request(`long-listen:notion-copy:${room}`, once) : once()
  }
  const next = chain.then(run, run)
  chain = next.catch(() => undefined)
  return next
}

async function keepOnce(call: NotionCall, files: Files, repo: Repo, notebook: string, room: Room, takeOver: boolean): Promise<boolean> {
  const generation = repo.generation
  const mark = (await repo.marks.get(COPY_MARK))?.value as CopyMark | undefined
  const backup = await repo.exportAll(room)
  const key = journeyKey(backup.records)
  const weeks = weeksIn(backup.records)
  if (!weeks || (!takeOver && mark?.parent === notebook && mark.key === key)) return false
  const state = await copyState(call, repo, notebook)
  const newest = state.copies.at(-1)
  if (state.kind === 'elsewhere' && !takeOver) throw new CopyElsewhere(newest!)
  const remember = (page: string, c: { id: string; at: string }) => repo.marks.put({
    id: COPY_MARK, at: new Date().toISOString(), value: { page, parent: notebook, block: c.id, made: c.at, key } satisfies CopyMark,
  })
  if (newest?.key === key) { await remember(state.page!, newest); return false }

  const { blob, type, ext } = await squeeze(JSON.stringify(backup))
  if (blob.size > MAX_BYTES) throw new Error('The journey is too large to copy to Notion. Save a backup file instead.')
  const name = `the-long-listen-${room === 'side' ? 'side-room-' : ''}${backup.exportedAt.slice(0, 10)}${ext}`
  const upload = await files.send(blob, name, type)
  // A fresh start or a restore meanwhile: this is no longer the journey here.
  if (repo.generation !== generation) return false
  let page = state.page
  if (!page) {
    page = (await call<{ id: string }>({
      path: 'pages', method: 'POST',
      body: {
        parent: { type: 'page_id', page_id: notebook }, properties: { title: { title: richText(COPY_PAGE_TITLE) } },
        children: [{ object: 'block', type: 'paragraph', paragraph: { rich_text: richText('Kept by The Long Listen: the whole journey of this room, to restore on another device from the app’s Settings. The newest is last. Please leave the files as they are.') } }],
      },
    })).id
  }
  const block = await files.append(page, [{
    type: 'file',
    file: { type: 'file_upload', file_upload: { id: upload }, caption: richText(`${room === 'side' ? 'Side room' : 'Main hall'} · ${weeks} ${weeks === 1 ? 'week' : 'weeks'} · ${key}`) },
  }])
  if (!block?.id) throw new Error('Notion didn’t confirm the copy.')
  if (repo.generation === generation) await remember(page, { id: block.id, at: block.created_time ?? new Date().toISOString() })
  // Only now do old ones go, and never one that holds a longer journey than this: a fresh start's, or another device's.
  for (const old of state.copies.slice(0, Math.max(0, state.copies.length + 1 - KEEP))) {
    if (old.weeks > weeks) continue
    await call({ path: `blocks/${old.id}`, method: 'PATCH', body: { archived: true } }).catch(() => undefined)
  }
  return true
}

/** The newest copy that can be read, checked for this room. Reads only: nothing here has changed when it throws. */
export async function readCopy(call: NotionCall, files: Files, repo: Repo, notebook: string, room: Room): Promise<{ data: unknown; copy: Copy; accept: () => Promise<void> }> {
  const state = await copyState(call, repo, notebook)
  for (const copy of [...state.copies].reverse()) {
    if (!copy.url) continue
    let data: unknown
    // Offline or refused is not a spoiled file: only one that arrived and can't be read is passed over.
    const bytes = await files.read(copy.url)
    try { data = JSON.parse(await unsqueeze(bytes)) } catch { continue }
    if (checkBackup(data, room) || journeyKey((data as { records: Rows }).records) !== copy.key) continue
    const newest = state.copies.at(-1)!
    return {
      data, copy,
      // Once restored, this device carries on from here. Rows written since the copy are its own line's, so the look the restore asks for isn't needed.
      accept: async () => {
        await repo.marks.put({ id: COPY_MARK, at: new Date().toISOString(), value: { page: state.page!, parent: notebook, block: newest.id, made: newest.at, key: copy.key } satisfies CopyMark })
        await repo.marks.delete('notion:look')
      },
    }
  }
  throw new Error('No copy in Notion could be read. Nothing here was changed.')
}
