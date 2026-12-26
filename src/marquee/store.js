// Config and which client the app talks to.
//
// Same contract as Radar-B and Wanderlist: a saved Notion token means live, no
// token means fixtures (demo). Storage goes through src/shared/storage.js's
// guarded helpers — Safari private mode throws on setItem, and an unguarded write
// inside a React effect is an uncaught render error.

import { readJson, writeJson, removeJson } from '../shared/storage'
import { parseNotionId } from '../shared/notionId'
import { sharedElsewhere } from '../city/settings.js'
import { createNotionClient, VENUES_DATABASE_ID, FINDINGS_DATABASE_ID } from './notionClient.js'
import { createFixtureClient } from './fixtures.js'

const TOKEN_KEY = 'marquee_token'
const VENUES_DB_KEY = 'marquee_venues_db'
const FINDINGS_DB_KEY = 'marquee_findings_db'
const PREFS_KEY = 'marquee_prefs'
const TRIAGE_KEY = 'marquee_triage'
const TOLD_KEY = 'marquee_hidden_told'
const DISMISSED_CHANGES_KEY = 'marquee_dismissed_changes'
const WATCHLIST_KEY = 'marquee_watchlist'
const CACHE_KEY = 'marquee_cache'

export function getToken() { return readJson(TOKEN_KEY, '') }
export function setToken(token) { writeJson(TOKEN_KEY, String(token || '').trim()) }
export function clearToken() { removeJson(TOKEN_KEY) }
export function isLive() { return Boolean(getToken()) }

function idSetting(key, fallback) {
  return {
    get: () => readJson(key, '') || fallback,
    set: (raw) => {
      const id = parseNotionId(raw)
      if (id) writeJson(key, id)
      else removeJson(key)
      return id
    },
  }
}

export const venuesDb = idSetting(VENUES_DB_KEY, VENUES_DATABASE_ID)
/** Wanderlist's Findings — read for dedupe, written when you keep something.
 *  Overridable because the integration may be pointed at a copy of the DB. */
export const findingsDb = idSetting(FINDINGS_DB_KEY, FINDINGS_DATABASE_ID)

export const DEFAULT_PREFS = {
  theme: 'system',
  hideSoldOut: false,
  showIgnored: false,
  keepToday: false,
  notifyEnabled: false,
  notifyAllKinds: false,
  notifyQuietHours: false,
  viewMode: 'list',
  swipeEnabled: true,
  compactList: false,
  fullscreen: false,
}

export function loadPrefs() {
  // Compact rows are one choice for the three city apps; one that never had it takes the others'.
  return { ...DEFAULT_PREFS, compactList: sharedElsewhere('compact', 'marquee') ?? false, ...readJson(PREFS_KEY, {}) }
}

export function savePrefs(prefs) {
  writeJson(PREFS_KEY, { ...DEFAULT_PREFS, ...prefs })
}

/** Venues and Wanderlist's rows as last read, so the app opens on them while it reads them again. Kept
 *  with the database they came from, and never used for the demo. */
const cacheOf = () => (isLive() ? `${venuesDb.get()}:${findingsDb.get()}` : null)
export function loadCache() {
  const c = readJson(CACHE_KEY, null)
  return c && c.of === cacheOf() ? c : {}
}
export function saveCache(patch) {
  const of = cacheOf()
  if (of) writeJson(CACHE_KEY, { ...loadCache(), ...patch, of })
}

/** Per-production triage — which is now ONLY about ignoring.
 *
 *  This is the browser's copy; Notion has the same list on the venues' own rows (hidden.js), so
 *  your other devices know of it. It was local on purpose until 2026-12-26.
 *
 *  "Saved" used to live here too, and was wrong in three directions: a row added
 *  from Wanderlist never showed here, a row deleted there stayed flagged forever,
 *  and nothing stopped a second copy being written. Wanderlist's Findings is the
 *  source of truth for saved — see findings.js. Any stale `saved` entries from
 *  the old scheme are dropped on read rather than migrated. */
export function loadTriage() {
  const raw = readJson(TRIAGE_KEY, {})
  const out = {}
  for (const [id, state] of Object.entries(raw)) {
    if (state === 'ignored') out[id] = state
  }
  return out
}
export function saveTriage(triage) { writeJson(TRIAGE_KEY, triage ?? {}) }
/** The hidden shows Notion has been told of (hidden.js), kept with the database that was told: another
 *  one knows of none, and must be sent them all rather than be believed that they were brought back. */
export function loadToldHidden() {
  const kept = readJson(TOLD_KEY, null)
  return kept && kept.of === cacheOf() && Array.isArray(kept.ids) ? kept.ids : []
}
export function saveToldHidden(ids) { writeJson(TOLD_KEY, { of: cacheOf(), ids: [...new Set(ids)] }) }

/**
 * Productions you asked to be told about if they come back — the sold-out
 * card's own action (§9.63).
 *
 * Keyed by `productionId` (venue::title) rather than by showing, and that is
 * the whole point: the night you couldn't get into will PASS, dropping out of
 * every scan and every snapshot, while the thing you actually want — that
 * production, at that venue, on some future date — has no key yet. A watch on
 * the showing would expire exactly when it started to matter.
 *
 * Each entry carries enough to render a row on its own (title, venue), because
 * a watched production with nothing currently listed cannot be looked up in a
 * programme that no longer mentions it. That is the case the Watching view
 * exists to show, so it cannot depend on the production still being there.
 *
 * This is the browser's copy. Notion has the same list, on the venues' own rows
 * (watch.js), so that the evening email and your other devices know of it.
 */
export function loadWatchlist() {
  const raw = readJson(WATCHLIST_KEY, {})
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out = {}
  for (const [id, entry] of Object.entries(raw)) {
    if (entry && typeof entry === 'object' && entry.title && entry.venue) {
      out[id] = {
        title: String(entry.title),
        venue: String(entry.venue),
        watchedAt: entry.watchedAt ?? null,
        // The date that was sold out when you started watching — shown as
        // "you missed 12 Sept" rather than left as a bare title.
        missedDate: entry.missedDate ?? null,
        // Notion has it too (watch.js).
        ...(entry.synced ? { synced: true } : {}),
      }
    }
  }
  return out
}

export function saveWatchlist(watchlist) { writeJson(WATCHLIST_KEY, watchlist ?? {}) }

/** Which "what changed" entries (as `kind:key` signatures) have already been
 *  shown and dismissed — persisted so a later check that finds nothing NEW
 *  doesn't resurface them, rather than the strip resetting itself on every
 *  successful scan regardless of whether the diff actually changed.
 *
 *  Capped rather than left to grow forever: a signature is one-shot (the same
 *  showing doesn't transition "tickets opened" twice), so nothing past a few
 *  hundred entries is ever consulted again — keeping only the most recent
 *  bounds the storage without needing to know which ones are still "live". */
const MAX_DISMISSED = 300

export function loadDismissedChanges() {
  const raw = readJson(DISMISSED_CHANGES_KEY, [])
  return Array.isArray(raw) ? raw : []
}
export function saveDismissedChanges(keys) {
  writeJson(DISMISSED_CHANGES_KEY, (keys ?? []).slice(-MAX_DISMISSED))
}

/** The client the app should use right now. Demo until a token exists. */
export function getClient() {
  return clientFor(getToken(), venuesDb.get(), findingsDb.get())
}

/** A client for credentials that have NOT been saved yet — what Settings' "Test
 *  connection" has to use. Testing through `getClient()` tested whatever was
 *  already stored, so pasting a token and pressing Test reported on the OLD one:
 *  a fresh token read as broken, and a revoked one read as fine, both at exactly
 *  the moment someone is trying to find out which. */
export function clientFor(rawToken, venuesId, findingsId) {
  const token = String(rawToken || '').trim()
  if (!token) return createFixtureClient()
  return createNotionClient(token, {
    venuesDatabaseId: parseNotionId(venuesId) || venuesDb.get(),
    findingsDatabaseId: parseNotionId(findingsId) || findingsDb.get(),
  })
}
