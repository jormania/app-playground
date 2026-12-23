// Marquee's one serverless function: read the venues the client sends, fetch and
// parse each one's programme page, hand back normalized events.
//
// **This is the only endpoint Marquee will ever add.** Vercel Hobby caps the whole
// repo at 12 serverless functions and this takes it back to 12 — a per-venue
// fetcher literally cannot deploy. New venues cost an adapter module under
// api/_lib/marquee/, which is free. See MARQUEE.md §2.
//
// Stateless, exactly like api/clickdeck-studio-search.js: the client owns the
// venue list (it lives in Notion, read by the browser) and owns the diff against
// its own last snapshot. This endpoint holds nothing between calls.
//
// It does not touch Notion, and it holds no secret — there is nothing here worth
// stealing, so the gate is the ordinary origin + rate-limit pair every
// browser-facing endpoint in this repo uses.
//
// `?mode=cron` is the one exception: a GET diagnostic for the SCHEDULED check
// that actually runs from inside api/wanderlist-remind.js (see that file, and
// api/_lib/marquee/serverScan.js) — this is not where it's triggered from, only
// a way to run it on demand and see what it found, gated like a cron call
// (CRON_SECRET) or a manual one (your own Notion token).
import { originAllowed, rateLimited, clientIp } from './_shared.js'
import { scanVenue, STATUS, horizonFor } from './_lib/marquee/scan.js'
import { runScheduledCheck } from './_lib/marquee/serverScan.js'
import { dropCovered } from './_lib/marquee/touring.js'
import { judge, trustOf } from './_lib/marquee/health.js'
import { loadHealth, saveHealth, addEntry, entryOf, venueKey, pickHealth } from './_lib/marquee/history.js'
import { getAdapter } from './_lib/marquee/registry.js'

// Seven venues, a handful of pages each, one at a time — comfortably past the
// default budget when a site is slow. Same reasoning as clickdeck-pricing.
export const maxDuration = 300

// A scan is a fan-out of outbound fetches; this is what stops a hand-rolled
// request asking for two hundred venues at once.
const MAX_VENUES = 25

/** The source test (§9.98) reads at most this many production pages — enough
 *  to see whether posters and prices come through, never a full scan's worth. */
const TEST_DETAIL_BUDGET = 3
/** A test answers within this per request, or reports that it didn't. */
const TEST_TIMEOUT_MS = 10000
/** How many example events a test hands back. */
const TEST_SAMPLES = 5

/** A store that remembers nothing and reads nothing — the source test must
 *  neither be helped by the detail cache (it would hide a broken detail page)
 *  nor write into it (a draft URL is not a venue yet). */
const NO_STORE = { get: async () => null, set: async () => true }

/**
 * `POST { mode: 'test', venue }` — can this source be read, before (or
 * without) saving it?
 *
 * Bounded on purpose. The listing is fetched once, at most three production
 * pages behind it, no seat-count hop, no cache, a ten-second leash per
 * request. What comes back is the answer a person needs to decide: did the
 * site answer, with what, which reader read it, how many events and a few
 * examples, which fields came through, what the page publishes as schema.org,
 * and a verdict (`ready` / `uncertain` / `no`) with its reasons.
 */
async function handleTest(venue, res, now) {
  if (!venue?.url || !venue?.adapter) {
    res.status(400).json({ message: 'Send { mode: "test", venue: { url, adapter } }.' })
    return
  }
  const adapter = getAdapter(venue.adapter)
  const result = await scanVenue({ ...venue, name: venue.name || 'Draft venue' }, {
    now,
    horizonDays: horizonFor(venue),
    timeoutMs: TEST_TIMEOUT_MS,
    detailStore: NO_STORE,
    detailBudget: TEST_DETAIL_BUDGET,
    enrich: false,
    diagnostics: true,
  })
  res.status(200).json({
    testedAt: now.toISOString(),
    reader: adapter
      ? { id: adapter.id, generic: adapter.id === 'jsonld', minItems: adapter.minItems ?? 1 }
      : null,
    status: result.status,
    kind: result.kind ?? null,
    detail: result.detail ?? null,
    http: result.http,
    ms: result.ms,
    requests: result.requests,
    trace: result.trace ?? [],
    structured: result.structured ?? null,
    parsed: result.parsed ?? null,
    events: result.events.length,
    quality: result.quality ?? null,
    // A bounded test reads only a few production pages, so a poster or price
    // missing here may simply be behind the budget. Said, not hidden.
    detailLimited: Boolean(result.cache?.queued),
    samples: result.events.slice(0, TEST_SAMPLES).map((e) => ({
      title: e.title, date: e.date, time: e.time ?? null, hall: e.hall ?? null,
      price: e.price ?? null, image: Boolean(e.image), ticketState: e.ticketState, link: e.link ?? null,
    })),
    trust: trustOf(result),
  })
}

function safeParse(str) {
  try { return JSON.parse(str) } catch { return {} }
}

/** `GET /api/marquee-scan?mode=cron` — run the scheduled check right now and
 *  return what it found, without waiting for the evening email. Authorised
 *  the same two ways as wanderlist-remind's own cron path: Vercel's
 *  `CRON_SECRET`, or a manual call carrying the real Notion token. */
async function handleCronDiagnostic(req, res) {
  const secret = process.env.CRON_SECRET
  const token = process.env.MARQUEE_NOTION_TOKEN
  const q = (req.query && (req.query.secret || req.query.key)) || ''
  const auth = req.headers.authorization || ''
  const bySecret = Boolean(secret) && (auth === `Bearer ${secret}` || q === secret)
  const byToken = Boolean(token) && req.headers['x-notion-token'] === token
  if (!bySecret && !byToken) {
    res.status(401).json({ message: 'Unauthorised.' })
    return
  }
  try {
    const result = await runScheduledCheck(new Date())
    res.status(200).json(result)
  } catch (err) {
    res.status(502).json({ message: `Scheduled check failed: ${err.message}` })
  }
}

export default async function handler(req, res) {
  if (req.query && req.query.mode === 'cron') {
    await handleCronDiagnostic(req, res)
    return
  }

  if (req.method !== 'POST') {
    res.status(405).json({ message: 'Use POST to /api/marquee-scan.' })
    return
  }
  if (!originAllowed(req.headers.origin)) {
    res.status(403).json({ message: 'Origin not allowed.' })
    return
  }
  if (rateLimited(clientIp(req))) {
    res.status(429).json({ message: 'Too many requests — try again shortly.' })
    return
  }

  const payload = typeof req.body === 'string' ? safeParse(req.body) : (req.body || {})

  if (payload.mode === 'test') {
    await handleTest(payload.venue, res, new Date())
    return
  }
  // `POST { mode: 'health', urls }` — the recent history of the venues named,
  // and only those: the map is never handed out whole.
  if (payload.mode === 'health') {
    const urls = Array.isArray(payload.urls) ? payload.urls.slice(0, MAX_VENUES * 2).map(String) : []
    res.status(200).json({ health: pickHealth(await loadHealth(), urls) })
    return
  }

  const venues = Array.isArray(payload.venues) ? payload.venues.slice(0, MAX_VENUES) : []
  if (venues.length === 0) {
    res.status(400).json({ message: 'Send { venues: [...] } — at least one venue to check.' })
    return
  }

  const now = new Date()
  // Each venue's recent history, so today's read can be judged against it —
  // "3 events" means something different from a venue that usually lists 30
  // (health.js `judge`). Every caller gets the verdict; only Marquee's own
  // check (`record: true`) adds to the history, so Long Listen's two-venue
  // calls and the notification worker's background reads leave no trace.
  const health = await loadHealth()
  const record = payload.record === true
  const results = []
  // Sequential on purpose: seven venues is not worth a concurrency story, and one
  // request at a time is the polite way to read someone else's site.
  for (const venue of venues) {
    if (!venue?.url || !venue?.adapter) {
      results.push({
        venueId: venue?.id ?? null,
        venue: venue?.name ?? 'Unknown venue',
        status: STATUS.UNSUPPORTED,
        detail: 'That venue has no programme URL or no reader.',
        events: [],
        checkedAt: now.toISOString().slice(0, 10),
      })
      continue
    }
    const result = await scanVenue(venue, { now, horizonDays: horizonFor(venue) })
    const key = venueKey(venue.url)
    result.health = judge(result, health[key])
    if (record) health[key] = addEntry(health[key], entryOf(result, { at: now.toISOString(), judged: result.health }), { name: venue.name })
    results.push(result)
  }
  if (record) await saveHealth(health, { now })
  dropCovered(results, venues)

  res.status(200).json({
    scannedAt: now.toISOString(),
    venues: results,
    events: results.flatMap((r) => r.events),
  })
}
