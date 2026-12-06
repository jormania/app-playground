// Live data client. The browser can't call api.notion.com directly (no CORS), so
// every call goes through this site's same-origin proxy (/api/notion), which
// relays it server-side with the BYO token the caller supplies — identical
// plumbing to Wanderlist / Journal of Delights. Classic database endpoints
// (Notion-Version 2022-06-28, pinned in the proxy) so a user only needs a token
// + a database URL.
import { toThread, toNotionProps } from './notion.js'
// The relay call itself is shared (R-003, first slice) — eleven other app
// clients still carry their own copy of it, one per run. PROXY_URL is
// re-exported so this module's API is unchanged.
import { notionProxy, PROXY_URL } from '../../shared/notionClient.ts'

export { PROXY_URL }

const proxy = notionProxy

// Search's `filter.in_trash` (July 2026) is documented against this version only,
// so the trash listing asks for it explicitly; every other call stays on the
// proxy's pinned classic version. See LOOM.md → "Recently unravelled".
export const TRASH_VERSION = '2026-03-11'
// Search pages through the whole workspace's trash, newest first. Ten pages of
// 100 is far past what 30 days of one person's deletions could hold; the cap
// only stops a runaway loop.
const TRASH_MAX_PAGES = 10

const bareId = id => String(id || '').replace(/-/g, '').toLowerCase()

export function createNotionClient(token, { databaseId, fetchImpl } = {}) {
  // fetchImpl is only an injection seam for tests; production uses the proxy.
  const call = fetchImpl
    ? (path, method, body, version) => fetchImpl(token, path, method, body, version)
    : (path, method, body, version) => proxy(token, path, method, body, version)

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

    // Query the whole database, following pagination so a long board is never
    // silently truncated at the 100-row page size. We let the app sort by
    // Order/day rather than asking Notion to.
    async listThreads() {
      const results = []
      let cursor
      do {
        const page = await call(`databases/${databaseId}/query`, 'POST', {
          page_size: 100,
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

    // Patch only the fields present in `patch`, so a reorder writes just Order.
    async updateThread(id, patch) {
      const page = await call(`pages/${id}`, 'PATCH', { properties: patchProps(patch) })
      return toThread(page)
    },

    // Notion has no hard delete via this API surface — archiving removes it from
    // the board (and the app's next query) exactly like a delete.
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
  }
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
