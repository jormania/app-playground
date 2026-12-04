// A short memory of how each venue's recent checks went (MARQUEE.md §9.98).
//
// Notion's `Last Result` holds one line, and one line cannot answer "when did
// this last work", "how often has it failed", or "is 3 events today unusual for
// this venue". Those need a few rows of history, so they live here: one KV key
// in the same Upstash store `detailCache.js` and the scheduled snapshot already
// use, holding the last ten outcomes per venue — a status, a kind, a count, a
// few coverage percentages and a short detail. Never a page body, never an
// event list. Twenty-odd venues × ten entries is a few tens of kilobytes.
//
// Not Notion, on purpose: the venue database is the user's interface and a
// schema change there (a history relation, a log table) would be a migration
// for every reader of it, Radar-B's exclusion step included. Not the venue's
// `Notes`, ever — §9.66.
//
// Written by both scanners: the app's own check (through the endpoint, only
// when it asks to be recorded) and the scheduled one. Long Listen's calls do
// not ask, so they leave no trace here. Best-effort throughout: a store that
// refuses a write costs tomorrow's comparison, never today's check.

import { kvGet, kvSet } from '../kv.js'

export const HEALTH_KEY = 'marquee:health'
export const MAX_ENTRIES = 10
/** A venue nobody has checked for this long has been removed or renamed;
 *  dropping it keeps the record bounded without a delete path. */
const STALE_DAYS = 120

export const kvHealthStore = { get: kvGet, set: kvSet }

/** One programme page, however its URL was typed: scheme, `www.`, a trailing
 *  slash and letter case never make two venues. Matches `sameProgramme` in
 *  src/marquee/venues.js closely enough for both sides to agree. */
export function venueKey(url) {
  try {
    const u = new URL(/^https?:\/\//i.test(String(url)) ? String(url) : `https://${url}`)
    return `${u.hostname.toLowerCase().replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '').toLowerCase()}${u.search}`
  } catch {
    return String(url ?? '').trim().toLowerCase()
  }
}

/** The compact line one check leaves behind. */
export function entryOf(result, { at, judged = null } = {}) {
  const detail = result?.detail ? String(result.detail).slice(0, 200) : null
  return {
    at: at ?? new Date().toISOString(),
    status: result?.status ?? null,
    kind: result?.kind ?? null,
    verdict: judged?.verdict ?? null,
    http: result?.http ?? null,
    events: result?.events?.length ?? 0,
    parsed: result?.parsed ?? null,
    coverage: result?.quality?.coverage ?? null,
    ms: result?.ms ?? null,
    requests: result?.requests ?? null,
    adapter: result?.adapter ?? null,
    detail: judged?.note ? String(judged.note).slice(0, 200) : detail,
    // Whether this check left the venue's previous programme standing rather
    // than replacing it — true for every failure and every suspect read.
    carried: !(result?.status === 'ok' || result?.status === 'empty') || Boolean(judged?.partial),
  }
}

/** Fold one entry into a venue's record, newest first, bounded. */
export function addEntry(record, entry, { name = null } = {}) {
  const prev = record ?? {}
  const entries = [entry, ...(prev.entries ?? [])].slice(0, MAX_ENTRIES)
  const read = entry.status === 'ok' || entry.status === 'empty'
  const tried = entry.kind !== 'skipped'
  return {
    name: name ?? prev.name ?? null,
    entries,
    lastAttemptAt: tried ? entry.at : (prev.lastAttemptAt ?? null),
    lastOkAt: read ? entry.at : (prev.lastOkAt ?? null),
    lastOkEvents: read ? entry.events : (prev.lastOkEvents ?? null),
  }
}

/** Failures in a row at the head of the record — what "repeated failures"
 *  means on a venue row. A skip is not a failure and does not break a run. */
export function failureStreak(record) {
  let n = 0
  for (const e of record?.entries ?? []) {
    if (e.kind === 'skipped') continue
    if (e.status === 'ok' || e.status === 'empty') break
    n++
  }
  return n
}

export async function loadHealth({ store = kvHealthStore } = {}) {
  try {
    const value = await store.get(HEALTH_KEY)
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

/** Write the whole map back, minus venues that have gone quiet. */
export async function saveHealth(map, { store = kvHealthStore, now = new Date() } = {}) {
  const cutoff = new Date(now.getTime() - STALE_DAYS * 86400000).toISOString()
  const kept = Object.fromEntries(Object.entries(map ?? {}).filter(([, r]) => (r?.entries?.[0]?.at ?? '') >= cutoff))
  try { return await store.set(HEALTH_KEY, kept) } catch { return false }
}

/** Only the venues asked about — the endpoint never hands out the whole map. */
export function pickHealth(map, urls) {
  const out = {}
  for (const url of urls ?? []) {
    const key = venueKey(url)
    if (map?.[key]) out[url] = map[key]
  }
  return out
}
