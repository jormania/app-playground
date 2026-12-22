// Config, local state, and which client the app talks to.
//
// Same contract as Wanderlist: a saved Notion token means live, no token means
// fixtures (demo). Storage goes through src/shared/storage.js's guarded helpers —
// Safari private mode throws on setItem, and an unguarded write inside a React
// effect is an uncaught render error.

import { readJson, writeJson, removeJson } from '../shared/storage'
import { parseNotionId } from '../shared/notionId'
import { createNotionClient, SUGGESTED_PAGE_ID, FINDINGS_DATABASE_ID, RADAR_DATABASE_ID } from './notionClient.js'
import { createFixtureClient } from './fixtures.js'
import { DEFAULT_INTAKE, readView } from './search.js'
import { sharedElsewhere } from '../city/settings.js'
import { DEFAULT_LANG, isLang } from './i18n.js'

const TOKEN_KEY = 'radarb_token'
const RADAR_DB_KEY = 'radarb_radar_db'
const FINDINGS_DB_KEY = 'radarb_findings_db'
const SUGGESTED_KEY = 'radarb_suggested_page'
const PREFS_KEY = 'radarb_prefs'
const LOCAL_KEY = 'radarb_local'
const CACHE_KEY = 'radarb_cache'
const CHANGES_SNAPSHOT_KEY = 'radarb_changes_snapshot'
const LAST_CHANGES_KEY = 'radarb_last_changes'
const DISMISSED_CHANGES_KEY = 'radarb_dismissed_changes'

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

export const radarDb = idSetting(RADAR_DB_KEY, RADAR_DATABASE_ID)
export const findingsDb = idSetting(FINDINGS_DB_KEY, FINDINGS_DATABASE_ID)
export const suggestedPage = idSetting(SUGGESTED_KEY, SUGGESTED_PAGE_ID)

// ── View prefs ────────────────────────────────────────────────────────────────
// The last lens persists so the app reopens where you left it. The search query
// deliberately does NOT — a stale search on reload is more confusing than helpful.
// `swipe`: the card swipe gestures (left hides, right opens the Wanderlist save).
// `fullscreen`: off unless asked for. It used to be always on, and read as the page
// jumping into app mode on its own (src/shared/fullscreen.ts).
export const DEFAULT_PREFS = { view: 'ahead', theme: 'system', lang: DEFAULT_LANG, swipe: true, fullscreen: false, compact: false, intake: { ...DEFAULT_INTAKE } }
export function loadPrefs() {
  const raw = readJson(PREFS_KEY, {})
  // `intake` is merged key-by-key rather than replaced wholesale, so a toggle
  // added in a later version defaults ON for someone with saved prefs instead of
  // arriving as `undefined` (which reads as "off" and silently widens the pool).
  return {
    ...DEFAULT_PREFS,
    // Compact rows are one choice for the three city apps; one that never had it takes the others'.
    compact: sharedElsewhere('compact', 'radar') ?? false,
    ...raw,
    view: readView(raw.view),
    // Guard the language too: an unknown id (a hand-edited value, or one from a
    // future version) must fall back rather than render every string as its key.
    lang: isLang(raw.lang) ? raw.lang : DEFAULT_LANG,
    intake: { ...DEFAULT_INTAKE, ...(raw.intake ?? {}) },
  }
}
export function savePrefs(prefs) {
  writeJson(PREFS_KEY, { ...DEFAULT_PREFS, ...prefs, intake: { ...DEFAULT_INTAKE, ...(prefs.intake ?? {}) } })
}

// ── Local interaction state ───────────────────────────────────────────────────
// The ONLY personalization in v1, and deliberately non-inferential: what you have
// opened, what you have dismissed, and when each event first appeared. It powers
// "new to you" and sinks dismissed events. It builds no taste model and leaves the
// device — see RADAR_B.md §8. The raw signal is recorded now so that a real
// recommender, if it ever earns its keep, has history to work from.
export const EMPTY_LOCAL = { seen: [], dismissed: [], firstSeen: {} }

export function loadLocal() {
  const raw = readJson(LOCAL_KEY, EMPTY_LOCAL)
  return {
    seen: Array.isArray(raw.seen) ? raw.seen : [],
    dismissed: Array.isArray(raw.dismissed) ? raw.dismissed : [],
    firstSeen: raw.firstSeen && typeof raw.firstSeen === 'object' ? raw.firstSeen : {},
  }
}

export function saveLocal(local) { writeJson(LOCAL_KEY, local) }

/** Stamp any event id we haven't seen before with the moment it entered the pool.
 *  Trimmed to the ids currently present, so the record can't grow without bound. */
export function stampFirstSeen(local, ids) {
  const now = Date.now()
  const firstSeen = {}
  for (const id of ids) firstSeen[id] = local.firstSeen[id] ?? now
  return { ...local, firstSeen }
}

// ── Offline read cache ────────────────────────────────────────────────────────
// One snapshot of the last successful fetch, so opening the app on the metro shows
// the last known week instead of an empty screen. Read-only: Radar-B's single write
// (save to Wanderlist) needs the network and says so rather than queueing.
export function readCache() { return readJson(CACHE_KEY, null) }
export function writeCache(snapshot) { writeJson(CACHE_KEY, { ...snapshot, cachedAt: Date.now() }) }

// ── "What's new" diff state ──────────────────────────────────────────────────
// Same shape as Marquee's scanClient.js: a snapshot of the pool as of the last
// refresh (for changes.js's `diff` to compare against), the last computed diff
// result itself (so reopening the app shows the banner without waiting on a
// fetch), and which change signatures have already been dismissed.
export function loadChangesSnapshot() { return readJson(CHANGES_SNAPSHOT_KEY, null) }
export function saveChangesSnapshot(snapshot) { writeJson(CHANGES_SNAPSHOT_KEY, snapshot) }

export function loadLastChanges() { return readJson(LAST_CHANGES_KEY, null) }
export function saveLastChanges(result) { writeJson(LAST_CHANGES_KEY, result) }

export function loadDismissedChanges() { return readJson(DISMISSED_CHANGES_KEY, []) }
export function saveDismissedChanges(keys) { writeJson(DISMISSED_CHANGES_KEY, keys) }

/** Settings → "Test connection": the per-resource diagnosis (notionClient.js),
 *  run against what's typed in the form, not what's saved. */
export async function testConnection(token, radarRaw, findingsRaw, suggestedRaw) {
  const client = createNotionClient(String(token || '').trim(), {
    // An empty field saves as "use the default" (idSetting), so it's tested as one.
    radarDatabaseId: parseNotionId(radarRaw) || RADAR_DATABASE_ID,
    findingsDatabaseId: parseNotionId(findingsRaw) || FINDINGS_DATABASE_ID,
    suggestedPageId: parseNotionId(suggestedRaw) || SUGGESTED_PAGE_ID,
  })
  return client.diagnose()
}

/** Build the active client fresh on demand, so just-saved settings take effect
 *  without a reload. */
export function getClient() {
  const token = getToken()
  if (!token) return createFixtureClient()
  return createNotionClient(token, {
    radarDatabaseId: radarDb.get(),
    findingsDatabaseId: findingsDb.get(),
    suggestedPageId: suggestedPage.get(),
  })
}
