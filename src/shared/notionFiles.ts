import { notionProxy } from './notionClient'
import { createRequestQueue } from './requestQueue'

/**
 * What an app needs to keep a file of its own on a page in Notion: paced calls through the relay, the
 * upload and the way back, gzip. The Long Listen (its notion/copy.ts) and `notionCopy.ts` are built on it.
 */
export type Call = { path: string; method: 'GET' | 'POST' | 'PATCH'; body?: unknown }
/** One Notion API call, made with the listener's own token through the shared /api/notion relay. */
export type NotionCall = <T = Record<string, unknown>>(call: Call) => Promise<T>

export function relayCaller(token: string): NotionCall {
  return async <T,>(c: Call) => (await pacedRelay(token, c.path, c.method, c.body)) as T
}

/**
 * Every call made here waits its turn: the relay takes 20 in ten seconds. A restore of The Long Listen has every row
 * checked again (205 in the main hall on 23 December 2026), and unpaced it was refused at the 21st, every time.
 * Six tries outlast the relay's ten seconds, should another app or device be using them.
 */
const relayQueue = createRequestQueue({ maxAttempts: 6 })
export async function pacedRelay(...args: Parameters<typeof notionProxy>): Promise<Record<string, unknown>> {
  const [, path, method] = args
  // Something added may have gone in though the answer was lost: only a refusal (429) is safe to send again.
  const adds = method === 'POST' ? !path.endsWith('/query') : path.endsWith('/children')
  const { answer, error } = await relayQueue(async (): Promise<{ answer?: Record<string, unknown>; error?: unknown }> => {
    try { return { answer: await notionProxy(...args) } } catch (e) {
      if (adds && (e as { status?: number }).status !== 429) return { error: e }
      throw e
    }
  })
  if (!answer) throw error
  return answer
}

/** Notion caps a rich-text item at 2000 characters. */
export function richText(text: string, opts: { italic?: boolean; bold?: boolean; link?: string } = {}) {
  const chunks: string[] = []
  for (let i = 0; i < text.length; i += 1900) chunks.push(text.slice(i, i + 1900))
  return (chunks.length ? chunks : ['']).map((content) => ({
    type: 'text',
    text: { content, ...(opts.link ? { link: { url: opts.link } } : {}) },
    annotations: { italic: Boolean(opts.italic), bold: Boolean(opts.bold) },
  }))
}

/** Short stable hash, to skip rewriting what hasn't changed. */
export function hash(value: unknown): string {
  const s = JSON.stringify(value)
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

/** Notion's version that knows uploaded files. */
export const FILES_VERSION = '2025-09-03'
/** Vercel takes and gives 4.5 MB a request; Notion's free plan 5 MB a file. A year of the main hall is about 1 MB. */
export const MAX_FILE_BYTES = 4 * 1024 * 1024

/** Every block directly on a page. */
export async function children(call: NotionCall, id: string): Promise<Record<string, any>[]> {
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

export async function squeeze(json: string): Promise<{ blob: Blob; type: string; ext: string }> {
  if (typeof CompressionStream === 'undefined') return { blob: new Blob([json], { type: 'application/json' }), type: 'application/json', ext: '.json' }
  const bytes = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
  return { blob: new Blob([bytes], { type: 'application/gzip' }), type: 'application/gzip', ext: '.json.gz' }
}

export async function unsqueeze(buf: ArrayBuffer): Promise<string> {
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
