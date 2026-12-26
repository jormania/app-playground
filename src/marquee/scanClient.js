// Talking to /api/marquee-scan, and remembering what the last scan saw.
//
// The endpoint is stateless: this client sends the venue list, gets back parsed
// events, and owns the diff against its own snapshot. That is the same division of
// labour as Click Deck's studio search — the server parses, the browser decides
// what is news.

import { readJson, writeJson } from '../shared/storage'
import { toSnapshot, diff, withoutRepeats } from './changes.js'
import { scanPayload } from './programme.js'

const SNAPSHOT_KEY = 'marquee_snapshot'
const LAST_SCAN_KEY = 'marquee_last_scan'

export const SCAN_URL = '/api/marquee-scan'

export function loadSnapshot() { return readJson(SNAPSHOT_KEY, null) }
export function saveSnapshot(snapshot) { writeJson(SNAPSHOT_KEY, snapshot) }

/** The last scan's full results, so reopening the app shows the programme without
 *  re-fetching seven venues. */
export function loadLastScan() { return readJson(LAST_SCAN_KEY, null) }
export function saveLastScan(scan) { writeJson(LAST_SCAN_KEY, scan) }

/**
 * Run a scan and work out what changed.
 *
 * Returns `{ scannedAt, venues, events, changes, hadSnapshot }`. `watching` is the
 * set of watched productionIds — passed straight through to `diff`, which is the
 * only reason a return can be told apart from any other new listing.
 *
 * The snapshot is advanced only for venues that actually answered — see `diff`'s rule 2: letting a
 * throttled venue clear its own events would report the whole programme as
 * cancelled and then, next scan, as brand new.
 */
export async function runScan(venues, { fetchImpl = fetch, now = new Date(), watching = null } = {}) {
  const payload = scanPayload(venues)
  if (payload.length === 0) {
    return { scannedAt: now.toISOString(), venues: [], events: [], changes: [], hadSnapshot: true, nothingToScan: true }
  }

  const res = await fetchImpl(SCAN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    // `record`: add this check to each venue's recent history (§9.98). Only
    // Marquee's own check asks; Long Listen and the notification worker don't.
    body: JSON.stringify({ venues: payload, record: true }),
  })
  let data = {}
  try { data = await res.json() } catch { /* non-JSON error body */ }
  if (!res.ok) throw new Error(data?.message || `The scan failed (${res.status}).`)

  // A suspect partial read (health.partial, §9.98) is shown but does not count
  // as a full answer: its missing showings are carried, never called cancelled.
  const answered = (data.venues ?? []).filter((v) => (v.status === 'ok' || v.status === 'empty') && !v.health?.partial)
  const answeredNames = answered.map((v) => v.venue)

  const previous = loadSnapshot()
  const current = { ...toSnapshot(data.events, data.scannedAt), answeredVenues: answeredNames }
  const { changes: found, hadSnapshot } = diff(previous, current, { now, watching })
  const changes = withoutRepeats(found, previous, venues)

  // Carry forward what a silent venue last showed, so its programme doesn't
  // vanish from the app (and from the next diff) because of one bad request.
  const carried = { ...current.events }
  if (previous) {
    for (const [key, event] of Object.entries(previous.events ?? {})) {
      if (!carried[key] && !answeredNames.includes(event.venue)) carried[key] = event
    }
  }
  saveSnapshot({ scannedAt: current.scannedAt, events: carried })

  // Carried on the scan itself, not held in component state: "nothing new since
  // Tuesday" is a claim about the gap between two checks, and a reload used to
  // lose the earlier end of it and fall back to reporting the gap as ending at
  // the check you are looking at ("nothing new since earlier today", after a
  // check that ran a week ago).
  const scan = {
    scannedAt: data.scannedAt,
    previousScanAt: previous?.scannedAt ?? null,
    venues: data.venues ?? [],
    events: data.events ?? [],
    changes,
    hadSnapshot,
  }
  saveLastScan(scan)
  return scan
}

/**
 * "Test source" (§9.98): a bounded read of one venue's page, before or without
 * saving it. Resolves to the endpoint's report — status, kind, HTTP status,
 * events found, a few examples, field coverage, what the page publishes as
 * schema.org, and a `trust` verdict. Throws only when the endpoint itself
 * could not be reached; a source that cannot be read is a normal answer.
 */
export async function testSource(venue, { fetchImpl = fetch } = {}) {
  const res = await fetchImpl(SCAN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      mode: 'test',
      venue: { name: venue.name || null, url: venue.url, adapter: venue.adapter, config: venue.config ?? null, category: venue.category ?? null },
    }),
  })
  let data = {}
  try { data = await res.json() } catch { /* non-JSON error body */ }
  if (!res.ok) throw new Error(data?.message || `The test could not run (${res.status}).`)
  return data
}

/** Each venue's recent check history, keyed by its programme URL. Best-effort:
 *  history is context, so any failure resolves to an empty map. */
export async function loadVenueHealth(urls, { fetchImpl = fetch } = {}) {
  const list = (urls ?? []).filter(Boolean)
  if (!list.length) return {}
  try {
    const res = await fetchImpl(SCAN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'health', urls: list }),
    })
    if (!res.ok) return {}
    const data = await res.json()
    return data?.health && typeof data.health === 'object' ? data.health : {}
  } catch {
    return {}
  }
}
