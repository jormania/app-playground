// Live data client. The browser can't call api.notion.com directly (no CORS), so
// every call goes through this site's same-origin relay (/api/notion) with the BYO
// token the caller supplies — identical plumbing to Wanderlist and Journal of
// Delights, and deliberately NO new serverless function (Vercel Hobby caps this
// repo at 12 across all apps, and it is already at 12 — see CLAUDE.md).
//
// Radar-B reads three things and writes one:
//   READ  📡 Radar          — the normalized event rows /recommend in Bucharest writes
//   READ  🗓️ Suggested events — the existing weekly page, for article-level provenance
//   READ  Findings          — Wanderlist, so an already-saved event is never re-offered
//   WRITE Findings          — the save handoff
//   WRITE Radar             — ONLY `Dismissed` / `Dismissed At`, never content
//
// Radar-B never writes Radar rows. Two writers to one table is how the existing
// Notion workflow gets damaged by accident; the skill owns that table.

import { fromRadarPage, fromFindingsPage, parseSuggestedPage, dismissalProps } from './notion.js'
import { toFindingsPage } from './wanderlist.js'
import { addFinding, FINDINGS_DATABASE_ID } from '../shared/findings.js'
// The relay call itself is shared (R-003); this module keeps its own database
// ids, mappers and client shape. PROXY_URL is re-exported so the API is unchanged.
import { PROXY_URL } from '../shared/notionClient.ts'
import { patientProxy } from '../shared/patient'

export { PROXY_URL }
/** The 📡 Radar database — the event-level companion to the Suggested events page,
 *  written by the same skill. It lives under App Databases, with every other app's.
 *  The out-of-the-box default once a token is set; overridable in Settings. */
export const RADAR_DATABASE_ID = 'fbe904166c9e40fcbf723417e15a17bf'
/** The existing 🗓️ Suggested events page, as referenced by the skill. */
export const SUGGESTED_PAGE_ID = '377d3e6d60db81a688e1c81e0604a9a0'
export { FINDINGS_DATABASE_ID }

const proxy = patientProxy

/** Notion pages per query before giving up. 100 rows a page: far beyond any real
 *  Radar or Findings table, and a hard stop if a cursor ever comes back unchanged. */
export const MAX_PAGES = 50

/**
 * What a failed Notion call means for the person fixing it. The relay passes
 * Notion's status through (shared/notionClient.ts); a network failure has none.
 *   401 — the token itself is wrong or revoked.
 *   404 — Notion's answer for a database or page that exists but was never shared
 *         with this integration, as well as for one that doesn't exist.
 *   400 — usually an id that names the wrong kind of thing (a page given as a database).
 */
export function classifyError(err) {
  const s = err?.status
  if (s === 401) return 'unauthorized'
  if (s === 403) return 'forbidden'
  if (s === 404) return 'notShared'
  if (s === 400) return 'invalid'
  if (s === 429) return 'rateLimited'
  if (!s) return 'network'
  return 'server'
}

export function createNotionClient(token, {
  radarDatabaseId = RADAR_DATABASE_ID,
  findingsDatabaseId = FINDINGS_DATABASE_ID,
  suggestedPageId = SUGGESTED_PAGE_ID,
  fetchImpl,
} = {}) {
  const call = fetchImpl
    ? (path, method, body) => fetchImpl(token, path, method, body)
    : (path, method, body) => proxy(token, path, method, body)

  // Every page of a query, each row mapped on its own: a row the mapper can't
  // read is skipped (and counted on the result as `skipped`), never allowed to
  // throw away the rows around it. A failed REQUEST still throws — half a table
  // presented as the whole one would be worse than the error.
  async function queryAll(databaseId, map) {
    const out = []
    let skipped = 0
    let cursor
    const seen = new Set()
    for (let n = 0; n < MAX_PAGES; n++) {
      const page = await call(`databases/${databaseId}/query`, 'POST', {
        page_size: 100,
        ...(cursor ? { start_cursor: cursor } : {}),
      })
      for (const row of Array.isArray(page?.results) ? page.results : []) {
        try { out.push(map(row)) } catch { skipped++ }
      }
      cursor = page?.has_more && page.next_cursor ? page.next_cursor : undefined
      if (!cursor || seen.has(cursor)) break
      seen.add(cursor)
    }
    if (skipped) out.skipped = skipped
    return out
  }

  // One resource's check, reported rather than thrown.
  async function check(resource, fn) {
    try {
      return { resource, ok: true, ...(await fn()) }
    } catch (err) {
      return { resource, ok: false, kind: classifyError(err), status: err?.status ?? null, message: String(err?.message ?? err) }
    }
  }

  return {
    mode: 'live',
    radarDatabaseId,
    findingsDatabaseId,

    /** Radar rows. Absent database id = Radar simply isn't configured yet; the app
     *  still works off Findings + the Suggested page rather than erroring out. */
    async listEvents() {
      if (!radarDatabaseId) return []
      return queryAll(radarDatabaseId, fromRadarPage)
    },

    /** Wanderlist's Findings, mapped into the same event shape so a saved item
     *  takes part in dedupe as just another mention of an event. */
    async listSaved() {
      return queryAll(findingsDatabaseId, fromFindingsPage)
    },

    /** The 🗓️ Suggested events page's block children — read for WHICH ARTICLES fed
     *  the current refresh, the one thing that page uniquely holds. */
    async getSuggested() {
      if (!suggestedPageId) return { refreshedAt: null, links: [] }
      const blocks = []
      let cursor
      do {
        const page = await call(
          `blocks/${suggestedPageId}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`,
          'GET',
        )
        const results = page.results || []
        // Table rows are children of the table block, not of the page, and they
        // are spliced in RIGHT AFTER their own table so the array stays in
        // document order. Pushing every top-level block first and appending all
        // the rows afterwards detached each table from the heading above it,
        // which left parseSuggestedPage no way to tell the current weekend's
        // sources from the archived ones below.
        for (const block of results) {
          blocks.push(block)
          if (block.type === 'table' && block.has_children) {
            const rows = await call(`blocks/${block.id}/children?page_size=100`, 'GET')
            blocks.push(...(rows.results || []))
          }
        }
        cursor = page.has_more ? page.next_cursor : undefined
      } while (cursor)
      return parseSuggestedPage(blocks)
    },

    /** Dismiss (or un-dismiss) an event, on the Radar row so it syncs to every
     *  device. Touches the two user-state columns and nothing else — see
     *  notion.js's header for why that exception exists. */
    async setDismissed(radarId, dismissed) {
      if (!radarId) throw new Error('Evenimentul nu are un rând în Radar, deci nu poate fi ascuns pe toate dispozitivele.')
      const page = await call(`pages/${radarId}`, 'PATCH', { properties: dismissalProps(dismissed) })
      return fromRadarPage(page)
    },

    async saveToWanderlist(draft) {
      const page = await addFinding(call, toFindingsPage(draft, findingsDatabaseId))
      return fromFindingsPage(page)
    },

    /** Undo for a keep: the row it made goes to Notion's trash. */
    async unsaveFromWanderlist(id) {
      await call(`pages/${id}`, 'PATCH', { archived: true })
    },

    /**
     * Settings → "Test connection": each thing Radar-B reads, checked on its own,
     * so the answer says WHICH one is wrong instead of the first error found.
     * Read-only: four GETs/queries of one row each.
     *   auth      — `users/me`: is the token a live integration token at all?
     *   radar     — the Radar database (optional: unset means "not configured")
     *   findings  — Wanderlist's Findings database
     *   suggested — the Suggested events page (optional, like Radar)
     * When the token itself is refused, the other three can't say anything about
     * their own access, so they're reported as `skipped` rather than as three
     * more copies of the same 401.
     */
    async diagnose() {
      const auth = await check('auth', async () => {
        const me = await call('users/me', 'GET')
        return { name: me?.bot?.workspace_name ?? me?.name ?? null }
      })
      const resources = [
        ['radar', radarDatabaseId, (id) => call(`databases/${id}/query`, 'POST', { page_size: 1 })],
        ['findings', findingsDatabaseId, (id) => call(`databases/${id}/query`, 'POST', { page_size: 1 })],
        ['suggested', suggestedPageId, (id) => call(`blocks/${id}/children?page_size=1`, 'GET')],
      ]
      const rest = await Promise.all(resources.map(([resource, id, read]) => {
        if (!id) return { resource, ok: null, kind: 'notConfigured' }
        if (auth.ok === false && auth.kind === 'unauthorized') return { resource, ok: null, kind: 'skipped' }
        return check(resource, async () => {
          const page = await read(id)
          return { empty: !(Array.isArray(page?.results) && page.results.length) }
        })
      }))
      const checks = [auth, ...rest]
      // Usable = the token works and Findings answers; Radar and Suggested are
      // optional sources the app already does without (partial failure).
      const findings = rest.find((c) => c.resource === 'findings')
      return { ok: checks.every((c) => c.ok !== false), usable: auth.ok === true && findings.ok === true, checks }
    },

    /** Cheap reachability check (kept for callers of the old single-probe API). */
    async probe() {
      const target = radarDatabaseId || findingsDatabaseId
      const page = await call(`databases/${target}/query`, 'POST', { page_size: 1 })
      return { ok: true, hasRows: (page.results || []).length > 0 }
    },
  }
}
