// Live data client. The browser CANNOT call api.notion.com directly — Notion
// sends no CORS headers and offers no browser-access opt-in (unlike Anthropic's
// `anthropic-dangerous-direct-browser-access`). So every call goes to our own
// same-origin proxy (/api/notion), which forwards it server-side. The token is
// supplied by the caller (client-side BYO model, like Touch Grass's Anthropic
// key) in a header the proxy relays as `Authorization: Bearer`.
//
// We use the classic database endpoints (Notion-Version 2022-06-28, set in the
// proxy) so a user only needs a token and the database URL — no hunting for an
// internal "data source id". Anyone can point the app at their own copy.
import { toEntry, toNotionProps } from './notion.js'
// The relay call itself is shared (R-003); this module keeps its own database
// ids, mappers and client shape. PROXY_URL is re-exported so the API is unchanged.
import { notionProxy, PROXY_URL } from '../shared/notionClient.ts'

// Gabriel's database — the out-of-the-box default. Any user overrides it in
// settings with their own (duplicated or freshly built) database.
export const DEFAULT_DATABASE_ID = 'cf04e03098294448a206d9a4e66f7187'
export { PROXY_URL }
export const UPLOAD_URL = '/api/notion-upload'

// The file upload feature postdates the classic version the rest of the app is
// pinned to (see api/notion.js) — only the three calls below need to opt into it.
const NOTION_FILES_VERSION = '2025-09-03'

const proxy = notionProxy

// Sends photo bytes to the dedicated multipart relay (api/notion.js only speaks
// JSON — see its and notion-upload.js's header comments for why this is separate).
async function sendPhotoBytes(token, uploadId, blob, filename) {
  const res = await fetch(`${UPLOAD_URL}?id=${encodeURIComponent(uploadId)}`, {
    method: 'POST',
    headers: {
      'x-notion-token': token,
      'content-type': blob.type || 'image/jpeg',
      'x-filename': encodeURIComponent(filename),
    },
    body: blob,
  })
  let data = {}
  try { data = await res.json() } catch { /* non-JSON error body */ }
  if (!res.ok) {
    const msg = data?.message || data?.error || `Photo upload failed (${res.status})`
    throw new Error(msg)
  }
  return data
}

// "Slow down" and "try again" — a rate limit (Notion's own, or the relay's 20 calls per
// 10 s per IP) or a passing server fault. Anything else is an answer to respect.
export function isTransientStatus(status) {
  return status === 429 || status === 502 || status === 503 || status === 504
}

// The content an update would overwrite. Two copies that agree here are the same delight,
// whatever Notion's last_edited_time says (it is rounded to the minute, and a photo change
// moves it too).
function sameContent(a, b) {
  const list = (x) => JSON.stringify([...(x || [])].sort())
  return (a.title || '') === (b.title || '') && (a.date || null) === (b.date || null) &&
    (a.entry || '') === (b.entry || '') && list(a.tags) === list(b.tags) && list(a.people) === list(b.people)
}

/** Thrown by updateEntry when the page changed in Notion since `base` was read. */
export class ConflictError extends Error {
  constructor(remote) {
    super('This delight was changed elsewhere since you opened it.')
    this.name = 'ConflictError'
    this.code = 'conflict'
    this.remote = remote
  }
}

const wait = (ms) => new Promise(r => setTimeout(r, ms))

export function createNotionClient(token, { databaseId = DEFAULT_DATABASE_ID, fetchImpl, sleep = wait, retries = 3 } = {}) {
  // fetchImpl is only an injection seam for tests; production uses global fetch.
  // version is omitted from the call unless a caller passes one, so existing
  // fetchImpl-based tests asserting exact call arguments are unaffected.
  const once = fetchImpl
    ? (path, method, body, version) => (version === undefined
        ? fetchImpl(token, path, method, body)
        : fetchImpl(token, path, method, body, version))
    : (path, method, body, version) => proxy(token, path, method, body, version)
  // A transient answer is retried with backoff (Notion's Retry-After when it gives one).
  // A long journal pages through the database 100 rows a call; past ~2,000 delights the
  // load ran into the relay's rate limit and failed outright.
  async function call(path, method, body, version) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await once(path, method, body, version)
      } catch (err) {
        if (attempt >= retries || !isTransientStatus(err?.status)) throw err
        await sleep(err.retryAfter ? err.retryAfter * 1000 : 1000 * 2 ** attempt)
      }
    }
  }

  return {
    mode: 'live',
    databaseId,

    // Query the database, following pagination so we never silently truncate a
    // long journal at the 100-row page size.
    async listEntries() {
      const results = []
      let cursor
      do {
        const page = await call(`databases/${databaseId}/query`, 'POST', {
          sorts: [{ property: 'Date', direction: 'descending' }],
          page_size: 100,
          ...(cursor ? { start_cursor: cursor } : {}),
        })
        results.push(...(page.results || []))
        cursor = page.has_more ? page.next_cursor : undefined
      } while (cursor)
      return results.map(toEntry)
    },

    async createEntry(entry) {
      const page = await call('pages', 'POST', {
        parent: { database_id: databaseId },
        properties: toNotionProps(entry),
      })
      return toEntry(page)
    },

    // `base` is the copy the edit started from. When given, Notion's current copy is read
    // first and the write refused (ConflictError, carrying the remote copy) if it no longer
    // matches — an edit made on another device, or in Notion itself, is never overwritten
    // silently. `force` writes regardless (the writer chose "keep mine").
    async updateEntry(id, entry, { base, force = false } = {}) {
      if (base && !force) {
        const current = toEntry(await call(`pages/${id}`, 'GET'))
        if (!sameContent(current, base) && !sameContent(current, entry)) throw new ConflictError(current)
      }
      const page = await call(`pages/${id}`, 'PATCH', { properties: toNotionProps(entry) })
      return toEntry(page)
    },

    // The delights Notion holds for one date (normally none or one). Used to tell whether a
    // create whose answer never arrived actually landed, before sending it again.
    async findOnDate(date) {
      const page = await call(`databases/${databaseId}/query`, 'POST', {
        filter: { property: 'Date', date: { equals: date } },
        page_size: 10,
      })
      return (page.results || []).map(toEntry)
    },

    // A cheap reachability check for the settings "Test connection" button:
    // one tiny query. Resolves with whether at least one entry exists; rejects
    // (with Notion's message) if the token is wrong or the DB isn't shared.
    async probe() {
      const page = await call(`databases/${databaseId}/query`, 'POST', { page_size: 1 })
      return { ok: true, hasEntries: (page.results || []).length > 0 }
    },

    // Two Notion calls: register the upload, then send the bytes. Returns a
    // { ref, name } the caller holds onto and later passes to attachPhoto — this
    // doesn't touch any page, so it works before a new entry even has an id.
    async uploadPhoto(blob, filename) {
      const created = await call('file_uploads', 'POST',
        { mode: 'single_part', filename, content_type: blob.type || 'image/jpeg' },
        NOTION_FILES_VERSION)
      await sendPhotoBytes(token, created.id, blob, filename)
      return { ref: created.id, name: filename }
    },

    async attachPhoto(pageId, photo) {
      const page = await call(`pages/${pageId}`, 'PATCH', {
        properties: { Photo: { files: [{ type: 'file_upload', file_upload: { id: photo.ref }, name: photo.name }] } },
      }, NOTION_FILES_VERSION)
      return toEntry(page)
    },

    async removePhoto(pageId) {
      const page = await call(`pages/${pageId}`, 'PATCH',
        { properties: { Photo: { files: [] } } },
        NOTION_FILES_VERSION)
      return toEntry(page)
    },
  }
}
