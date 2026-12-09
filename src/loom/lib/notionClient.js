// Live data client. The browser can't call api.notion.com directly (no CORS), so
// every call goes through this site's same-origin proxy (/api/notion), which
// relays it server-side with the BYO token the caller supplies — identical
// plumbing to Wanderlist / Journal of Delights. Classic database endpoints
// (Notion-Version 2022-06-28, pinned in the proxy) so a user only needs a token
// + a database URL.
//
// Every call is paced and retried through one shared request queue
// (src/shared/requestQueue.ts): a rhythm cast or a draft is a burst of creates,
// and the relay allows 20 requests per 10 s while Notion itself averages ~3/s.
// Without the queue a 21-thread cast landed part-done (LOOM_AUDIT.md P0-4).
import { toThread, toNotionProps } from './notion.js'
// The relay call itself is shared (R-003, first slice). PROXY_URL is
// re-exported so this module's API is unchanged.
import { notionProxy, PROXY_URL } from '../../shared/notionClient.ts'
import { createRequestQueue } from '../../shared/requestQueue.ts'
import { addDays, dateKey, startOfWeek } from './model.js'

export { PROXY_URL }

const proxy = notionProxy

// One queue for the whole page, so a client rebuilt by a reload or a Settings
// save never runs a second, unpaced stream beside the first.
const sharedQueue = createRequestQueue()

// Search's `filter.in_trash` (July 2026) is documented against this version only,
// so the trash listing asks for it explicitly; every other call stays on the
// proxy's pinned classic version. See LOOM.md → "Recently unravelled".
export const TRASH_VERSION = '2026-03-11'
// Search pages through the whole workspace's trash, newest first. Ten pages of
// 100 is far past what 30 days of one person's deletions could hold; the cap
// only stops a runaway loop.
const TRASH_MAX_PAGES = 10

// How far back the board loads dated, woven threads. Everything undated and
// everything still open is always loaded; only finished history older than this
// stays in Notion. Twelve weeks is the Tapestry's longest range, plus a week of
// slack so "the past seven days" never reads a half-loaded week.
export const HISTORY_WEEKS = 13

const bareId = id => String(id || '').replace(/-/g, '').toLowerCase()

// The windowed load filter: undated, OR dated within the window, OR still open.
// Uses only the five documented properties, so no schema change.
export function windowFilter(now = new Date(), weeks = HISTORY_WEEKS) {
  const since = dateKey(addDays(startOfWeek(now), -7 * weeks))
  return {
    or: [
      { property: 'Day', date: { is_empty: true } },
      { property: 'Day', date: { on_or_after: since } },
      { property: 'Done', checkbox: { equals: false } },
    ],
  }
}

export function createNotionClient(token, { databaseId, fetchImpl, enqueue, now } = {}) {
  // fetchImpl is only an injection seam for tests; production uses the proxy.
  // Tests that inject a fetch get an unpaced pass-through unless they hand in a
  // queue of their own.
  const run = enqueue || (fetchImpl ? (task => task()) : sharedQueue)
  const send = fetchImpl
    ? (path, method, body, version) => fetchImpl(token, path, method, body, version)
    : (path, method, body, version) => proxy(token, path, method, body, version)
  // A failure with no HTTP status came from the transport (offline, DNS, a cut
  // connection): mark it, so errors.js can tell it from a bug in Loom itself.
  const raw = (...args) => Promise.resolve().then(() => send(...args)).catch(err => {
    if (err && typeof err === 'object' && typeof err.status !== 'number') {
      try { err.network = true } catch { /* frozen error */ }
    }
    throw err
  })
  const call = (path, method, body, version) => run(() => raw(path, method, body, version))

  // One run of the trash search at a given API version (undefined = the proxy's
  // classic default), following pagination.
  async function searchTrash(version) {
    const results = []
    let cursor
    let pages = 0
    do {
      const page = await call('search', 'POST', {
        filter: { property: 'object', value: 'page', in_trash: true },
        sort: { timestamp: 'last_edited_time', direction: 'descending' },
        page_size: 100,
        ...(cursor ? { start_cursor: cursor } : {}),
      }, version)
      results.push(...(page.results || []))
      cursor = page.has_more ? page.next_cursor : undefined
      pages += 1
    } while (cursor && pages < TRASH_MAX_PAGES)
    return results
  }

  return {
    mode: 'live',
    databaseId,

    // Query the board, following pagination so it is never silently truncated at
    // the 100-row page size. Windowed (see windowFilter): finished history older
    // than HISTORY_WEEKS stays in Notion, so launch time stops growing with every
    // week of rhythm instances. We let the app sort by Order/day.
    async listThreads() {
      const results = []
      let cursor
      do {
        const page = await call(`databases/${databaseId}/query`, 'POST', {
          page_size: 100,
          filter: windowFilter(now ? now() : new Date()),
          ...(cursor ? { start_cursor: cursor } : {}),
        })
        results.push(...(page.results || []))
        cursor = page.has_more ? page.next_cursor : undefined
      } while (cursor)
      return results.map(toThread)
    },

    async createThread(thread) {
      const page = await call('pages', 'POST', {
        parent: { database_id: databaseId },
        properties: toNotionProps(thread),
      })
      return toThread(page)
    },

    // Before an offline create is replayed: did an earlier attempt land after
    // all (its answer lost on the way back)? Looks for a row with the same
    // title and day created since the attempt began. Returns it, or null.
    async findCreated({ title, day, since }) {
      const and = [{ property: 'Name', title: { equals: String(title || '') } }]
      and.push(day ? { property: 'Day', date: { equals: day } } : { property: 'Day', date: { is_empty: true } })
      if (since) and.push({ timestamp: 'created_time', created_time: { on_or_after: since } })
      // Two candidates means another device made the same thread meanwhile:
      // adopting either could be wrong, so create afresh instead.
      const page = await call(`databases/${databaseId}/query`, 'POST', { page_size: 2, filter: { and } })
      const hits = page.results || []
      return hits.length === 1 ? toThread(hits[0]) : null
    },

    // Patch only the fields present in `patch`, so a reorder writes just Order.
    async updateThread(id, patch) {
      const page = await call(`pages/${id}`, 'PATCH', { properties: patchProps(patch) })
      return toThread(page)
    },

    // Notion has no hard delete via this API surface — archiving removes it from
    // the board (and the app's next query) exactly like a delete. `archived` is
    // the field on the classic version every PATCH here uses; Notion-Version
    // 2026-03-11 renamed it `in_trash`. If PATCH ever moves off the classic
    // version, this and restoreThread switch together (notionClient.test.js
    // pins the pair).
    async removeThread(id) {
      await call(`pages/${id}`, 'PATCH', { archived: true })
      return { ok: true }
    },

    // Restore an unravelled thread from Notion's trash. Same field the delete
    // above sets, flipped back — works whether the row was trashed here or in
    // Notion itself, for as long as Notion still holds it (30 days).
    async restoreThread(id) {
      const page = await call(`pages/${id}`, 'PATCH', { archived: false })
      return toThread(page)
    },

    // The rows of THIS database currently in Notion's trash, newest first.
    // Search can only list the whole workspace's trash, so the results are
    // narrowed to pages whose parent is this database. Two guards make an
    // older API version safe to fall back to: if the current version is
    // refused (400), the classic one is tried, and every result must itself
    // say it is trashed — a version that ignored the filter would otherwise
    // hand back live rows as "deleted".
    async listTrashed() {
      let pages
      try {
        pages = await searchTrash(TRASH_VERSION)
      } catch (err) {
        if (err?.status !== 400) throw err
        pages = await searchTrash(undefined)
      }
      const want = bareId(databaseId)
      return pages
        .filter(p => p && p.object !== 'data_source' && p.object !== 'database')
        .filter(p => p.in_trash === true || p.archived === true)
        .filter(p => bareId(p.parent?.database_id) === want)
        .map(p => ({ ...toThread(p), trashedAt: p.last_edited_time || null }))
    },

    // Cheap reachability check for Settings → "Test connection".
    async probe() {
      const page = await call(`databases/${databaseId}/query`, 'POST', { page_size: 1 })
      return { ok: true, hasEntries: (page.results || []).length > 0 }
    },

    // ── Synced settings (optional) ─────────────────────────────────────────────
    // Rhythms, drafts and skein order can live on one Notion page the user
    // shares with the integration, in a single JSON code block. No database
    // property changes. See lib/configSync.js.
    async readConfigBlock(pageId) {
      const page = await call(`blocks/${pageId}/children?page_size=100`, 'GET')
      const block = (page.results || []).find(b => b.type === 'code')
      if (!block) return { blockId: null, text: '' }
      const text = (block.code?.rich_text || []).map(r => r.plain_text ?? r.text?.content ?? '').join('')
      return { blockId: block.id, text }
    },
    async writeConfigBlock(pageId, blockId, text) {
      const rich_text = chunk(text).map(content => ({ type: 'text', text: { content } }))
      if (blockId) {
        await call(`blocks/${blockId}`, 'PATCH', { code: { rich_text, language: 'json' } })
        return blockId
      }
      const res = await call(`blocks/${pageId}/children`, 'PATCH', {
        children: [{ object: 'block', type: 'code', code: { rich_text, language: 'json' } }],
      })
      return (res.results || [])[0]?.id || null
    },
  }
}

function chunk(text, size = 2000) {
  const out = []
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size))
  return out.length ? out : ['']
}

// Build a properties payload for just the fields in `patch` — full props from
// toNotionProps, then pruned to the keys the patch actually touches. This keeps
// a lone Order or Done write from clobbering the title with an empty string.
const FIELD_TO_PROP = { title: 'Name', skein: 'Skein', day: 'Day', order: 'Order', done: 'Done' }
function patchProps(patch) {
  const full = toNotionProps(patch)
  const out = {}
  for (const [field, prop] of Object.entries(FIELD_TO_PROP)) {
    if (Object.prototype.hasOwnProperty.call(patch, field)) out[prop] = full[prop]
  }
  return out
}
