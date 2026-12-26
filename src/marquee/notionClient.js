// Live data client for the venue list.
//
// Same plumbing as Radar-B and Wanderlist: the browser can't call api.notion.com
// (no CORS), so everything goes through this site's stateless /api/notion relay
// with a BYO token — and deliberately NO new serverless function (Vercel Hobby
// caps this repo at 12 across all apps; see CLAUDE.md and MARQUEE.md §2).
//
// Removing a venue ARCHIVES its Notion page rather than deleting it. Notion's
// trash keeps it recoverable, the row's notes survive a mistake, and the app
// never has to implement an undo of its own.

import { fromVenuePage, toVenueProps, statusProps, scanResultProps, watchingProps, hiddenProps } from './notion.js'
import { parseWatches, watchLines } from './watch.js'
import { hiddenLines, parseHidden } from './hidden.js'
import { toFindingsPage, fromFindingsRow } from './wanderlist.js'
import { addFinding, FINDINGS_DATABASE_ID } from '../shared/findings.js'
// The relay call itself is shared (R-003); this module keeps its own database
// ids, mappers and client shape. PROXY_URL is re-exported so the API is unchanged.
import { PROXY_URL } from '../shared/notionClient.ts'
import { patientProxy } from '../shared/patient'

export { PROXY_URL }

/** "Marquee — Watched Venues", under Dev → App Databases → Wanderlist, Radar-B & Marquee. The default once a
 *  token is set; overridable in Settings for anyone starting from the template. */
export const VENUES_DATABASE_ID = '7c2ed57e41b74660868f014e9965ff19'

export { FINDINGS_DATABASE_ID }

const proxy = patientProxy

export function createNotionClient(token, { venuesDatabaseId = VENUES_DATABASE_ID, findingsDatabaseId = FINDINGS_DATABASE_ID, fetchImpl } = {}) {
  const call = fetchImpl
    ? (path, method, body) => fetchImpl(token, path, method, body)
    : (path, method, body) => proxy(token, path, method, body)

  return {
    mode: 'live',
    venuesDatabaseId,
    findingsDatabaseId,

    async listVenues() {
      const out = []
      let cursor
      do {
        const page = await call(`databases/${venuesDatabaseId}/query`, 'POST', {
          page_size: 100,
          ...(cursor ? { start_cursor: cursor } : {}),
        })
        out.push(...(page.results || []).map(fromVenuePage))
        cursor = page.has_more ? page.next_cursor : undefined
      } while (cursor)
      return out
    },

    async addVenue(venue) {
      const page = await call('pages', 'POST', {
        parent: { database_id: venuesDatabaseId },
        properties: toVenueProps(venue),
      })
      return fromVenuePage(page)
    },

    async updateVenue(venue) {
      if (!venue?.id) throw new Error('That venue has no Notion row yet.')
      const page = await call(`pages/${venue.id}`, 'PATCH', { properties: toVenueProps(venue) })
      return fromVenuePage(page)
    },

    /** Pause / resume. One column, so it can't disturb anything else on the row. */
    async setStatus(id, status) {
      const page = await call(`pages/${id}`, 'PATCH', { properties: statusProps(status) })
      return fromVenuePage(page)
    },

    async removeVenue(id) {
      await call(`pages/${id}`, 'PATCH', { archived: true })
      return { id, archived: true }
    },

    /** Undo for `removeVenue`: the row comes back out of Notion's trash as it was. */
    async restoreVenue(id) {
      const page = await call(`pages/${id}`, 'PATCH', { archived: false })
      return fromVenuePage(page)
    },

    /** Add one watch to a venue's row, or call it off (`entry` null). The row is read again first, so a
     *  watch added on another device since is kept. */
    async setWatch(id, watchId, entry) {
      const venue = fromVenuePage(await call(`pages/${id}`, 'GET'))
      const watches = parseWatches(venue.name, venue.watching)
      if (entry) watches[watchId] = entry
      else delete watches[watchId]
      return fromVenuePage(await call(`pages/${id}`, 'PATCH', { properties: watchingProps(watchLines(venue.name, Object.entries(watches))) }))
    },

    /** Hide shows on a venue's row, or bring them back: `{ [showId]: title | null }`. Read again first, as above. */
    async setHidden(id, changes) {
      const venue = fromVenuePage(await call(`pages/${id}`, 'GET'))
      const shows = { ...parseHidden(venue.name, venue.hidden), ...changes }
      const left = Object.fromEntries(Object.entries(shows).filter(([, title]) => title !== null))
      return fromVenuePage(await call(`pages/${id}`, 'PATCH', { properties: hiddenProps(hiddenLines(venue.name, left)) }))
    },

    async recordScan(id, { checkedAt, result }) {
      const page = await call(`pages/${id}`, 'PATCH', { properties: scanResultProps({ checkedAt, result }) })
      return fromVenuePage(page)
    },

    /** Read Wanderlist's Findings so Marquee can tell what is already kept.
     *
     *  Only the fields the matcher needs — this is a dedupe index, not a second
     *  copy of Wanderlist. Rows are read in full (paginated) rather than filtered
     *  server-side: Notion cannot filter on "title looks like this", and the
     *  database is a personal backlog, not a warehouse. */
    async listFindings() {
      const out = []
      let cursor
      do {
        const page = await call(`databases/${findingsDatabaseId}/query`, 'POST', {
          page_size: 100,
          ...(cursor ? { start_cursor: cursor } : {}),
        })
        out.push(...(page.results || []).map(fromFindingsRow))
        cursor = page.has_more ? page.next_cursor : undefined
      } while (cursor)
      return out
    },

    /** The keep handoff: a new row in Wanderlist's Findings, and nothing of it
     *  kept here. */
    async saveToWanderlist(draft) {
      const page = await addFinding(call, toFindingsPage(draft, findingsDatabaseId))
      return { id: page.id, url: page.url ?? null }
    },

    /** Undo for the toast that follows a keep — archives the row `saveToWanderlist`
     *  just created. Same shape as `removeVenue`: Notion's trash is the real undo,
     *  this just fires it within the few seconds the toast is on screen. */
    async unsaveFromWanderlist(id) {
      await call(`pages/${id}`, 'PATCH', { archived: true })
      return { id, archived: true }
    },

    /** Reachability check for Settings → "Test connection".
     *
     *  Both databases are probed SEPARATELY, because they fail separately and
     *  mean different things: without Venues there is nothing to check, while
     *  without Findings the app still works but cannot dedupe or keep. Reporting
     *  one combined "connected" hid a missing Findings share until the first
     *  failed save. */
    async probe() {
      const result = { venues: { ok: false }, findings: { ok: false } }
      try {
        const page = await call(`databases/${venuesDatabaseId}/query`, 'POST', { page_size: 1 })
        result.venues = { ok: true, hasRows: (page.results || []).length > 0 }
      } catch (err) {
        result.venues = { ok: false, error: err?.message || 'Could not read the venues database.' }
      }
      try {
        const page = await call(`databases/${findingsDatabaseId}/query`, 'POST', { page_size: 1 })
        result.findings = { ok: true, hasRows: (page.results || []).length > 0 }
      } catch (err) {
        result.findings = { ok: false, error: err?.message || 'Could not read Wanderlist’s Findings.' }
      }
      result.ok = result.venues.ok
      result.hasRows = Boolean(result.venues.hasRows)
      return result
    },
  }
}
