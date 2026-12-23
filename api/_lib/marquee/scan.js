// Scanning one venue: fetch what its adapter asks for, parse it, and decide
// whether the result can be believed.
//
// The believing is the important half. A parser that silently returns zero is
// worse than one that throws — that is how scrapers rot without anyone noticing —
// so every result goes through `assess()` before it is allowed to look like "this
// venue has nothing on". See MARQUEE.md §6.

import { dedupe, pageText } from './shared.js'
import { getAdapter } from './registry.js'
import { loadDetails, saveDetails, isFresh, kvStore, DEFAULT_TTL_MS } from './detailCache.js'
import { KIND, kindOfError, kindOfStatus, jsRendered, inspectEvents, validDate } from './health.js'

export const STATUS = {
  OK: 'ok',
  EMPTY: 'empty',              // parsed fine, genuinely nothing listed
  PARSER_BROKEN: 'parser-broken',
  THROTTLED: 'throttled',
  UNREACHABLE: 'unreachable',
  UNSUPPORTED: 'unsupported',
}

const USER_AGENT = 'MarqueeBot/1.0 (+https://app-playground.vercel.app; personal venue watcher; 1 request/day)'

/**
 * How far ahead a venue's events are kept, in days from the day of the check.
 *
 * A cinema publishes dozens of showings a week for weeks running — far more
 * advance notice than anyone actually plans a trip to the pictures around — so
 * `movie` gets a short leash. Everything else (a theatre's run, a concert
 * season) genuinely benefits from seeing further out and keeps the long one.
 *
 * This is a blanket rule keyed on the venue's Category Default, not a per-venue
 * setting: add a fifth cinema next year and it is limited automatically,
 * without anyone having to remember a checkbox.
 */
export const HORIZON_DAYS = 120
export const MOVIE_HORIZON_DAYS = 10

export function horizonFor(venue) {
  return venue?.category === 'movie' ? MOVIE_HORIZON_DAYS : HORIZON_DAYS
}

/**
 * Is this result trustworthy enough to diff against?
 *
 * Three assertions, all cheap, all aimed at the same failure: a site redesign that
 * leaves the fetch succeeding and the parser matching nothing.
 *
 *   1. The page had a real body (a 200 with 400 bytes is a placeholder).
 *   2. The parser found at least the adapter's declared floor.
 *   3. At least one event has a parseable date.
 *
 * (3) is the one that catches a date-format change, which is otherwise invisible:
 * every row would parse, every row would be dropped for want of an identity, and
 * the venue would quietly report zero forever.
 */
/**
 * Did the site hand us an interlude instead of a page?
 *
 * teatrulmetropolis.ro sits behind bot protection that, from some networks,
 * answers with a JS challenge — "One moment, please…", 11KB, and an HTTP
 * **200** — while a browser (and this app's own egress, as of §9.61) gets the
 * real programme. Parsed, that challenge yields nothing, and the health gate's
 * ordinary verdict for nothing is "its markup has probably changed" — which
 * would send someone to rewrite a reader that is perfectly fine.
 *
 * It is the same category of thing as a rate limiter, so it reports as one:
 * the site is not broken and neither are we, we are simply being held at the
 * door. Deliberately generic wording rather than one vendor's, and only ever
 * consulted when the parse already came back empty — a show actually called
 * "Just a moment" must not take its venue down.
 */
const BOT_CHECK = /One moment, please|Checking your browser|Just a moment\b|Enable JavaScript and cookies to continue|DDoS-?Guard|cf-browser-verification/i

/**
 * What a thrown fetch actually said.
 *
 * Node's fetch reports every transport failure as `TypeError: fetch failed` and
 * puts the real reason one level down, in `cause`. Reading only `err.message`
 * meant DNS gone, connection reset, certificate expired and redirect loop all
 * read identically in the Venues tab — "Could not reach the page: fetch
 * failed." — which names no fault and suggests no next step. Teatrul
 * Excelsior spent a day saying exactly that (§9.93) while the site was
 * perfectly up.
 *
 * The outer message is kept rather than replaced: `cause` alone can be as bare
 * as `ECONNRESET`, and "fetch failed (ECONNRESET)" is the pair that reads.
 */
export function failureReason(err) {
  const own = err?.message
  const cause = err?.cause?.message
  if (!own) return cause || 'fetch failed'
  if (!cause || cause === own) return own
  return `${own} (${cause})`
}

/** A site that bounced us in a circle rather than answering.
 *
 *  Excelsior put Queue-it — a ticket-rush waiting room — on every page of
 *  teatrul-excelsior.ro for the FNT on-sale (§9.93). It 302s to
 *  `royaltickets.queue-it.net`, sets its pass, and sends the visitor back; with
 *  no cookie jar the site never sees the pass and sends us round again, until
 *  undici gives up with `redirect count exceeded`. */
const REDIRECT_LOOP = /redirect count exceeded|too many redirects/i

/** Waiting rooms, by the host they park you at.
 *
 *  Matched on the registrable name so a tenant subdomain
 *  (`royaltickets.queue-it.net`) and a region (`queue-it.net` vs a future
 *  `.com`) both land. Queue-it is the one actually seen here; the others are
 *  the same product from the same shelf, and a venue's ticketing provider is
 *  exactly the sort of thing that gets swapped between seasons. */
const WAITING_ROOM_HOSTS = /(^|\.)(queue-it\.net|queue-fair\.net|nkchk\.com)$/i

/** Is this URL a waiting room's front door? */
export function isWaitingRoomUrl(url) {
  try {
    return WAITING_ROOM_HOSTS.test(new URL(String(url)).hostname)
  } catch {
    return false
  }
}

/**
 * One cheap question, asked only when a request already failed: *where* were we
 * being sent?
 *
 * Reading the loop off `redirect count exceeded` alone is a race, and the
 * scheduled check is where it would be lost. Exhausting twenty redirects took
 * 5–6.5s against a 15s budget when this was written, but `serverScan` narrows
 * the per-request timeout to whatever is left of the cron's own time (§9.89), so
 * late in a run the abort fires first and the venue reads `no answer within 3s`
 * — indistinguishable from a dead host. A queue that slows down under the load
 * it exists to manage does the same thing.
 *
 * So on either failure, ask once with `redirect: 'manual'` and read the
 * `location` header. One hop, no loop, and the answer is positive evidence —
 * "this site is sending us to queue-it.net" — rather than an inference from
 * having given up. Its own failure is not interesting: we already have a
 * failure, and this only ever upgrades the description of one.
 *
 * Kept on a short leash, and never a longer one than the request it is
 * explaining. A waiting room's 302 is a header and no body — it comes back in
 * a few hundred milliseconds or it is not what is happening — while the budget
 * this is spending belongs to every venue after this one in the loop, and on
 * the scheduled path to Wanderlist's evening email (§9.89).
 */
export const PROBE_TIMEOUT_MS = 2000

export async function probeWaitingRoom(url, fetchImpl, timeoutMs = PROBE_TIMEOUT_MS) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null
  try {
    const res = await fetchImpl(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'text/html,*/*' },
      redirect: 'manual',
      ...(controller ? { signal: controller.signal } : {}),
    })
    const location = res?.headers?.get?.('location')
    if (!location) return null
    const to = new URL(location, url)
    return isWaitingRoomUrl(to.href) ? to.hostname : null
  } catch {
    return null
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export function looksLikeWaitingRoom(page) {
  if (page?.waitingRoom) return true
  return page?.status === 0 && REDIRECT_LOOP.test(page?.error ?? '')
}

export function looksLikeBotCheck(pages) {
  return (pages ?? []).some((p) => typeof p.body === 'string' && BOT_CHECK.test(p.body))
}

export function assess(adapter, pages, events) {
  const bytes = pages.reduce((n, p) => n + (p.body?.length ?? (p.json ? JSON.stringify(p.json).length : 0)), 0)
  if (bytes < 500) {
    return { status: STATUS.PARSER_BROKEN, kind: KIND.EMPTY_BODY, detail: 'The page came back essentially empty.' }
  }
  // **Zero events has two causes and this gate cannot tell them apart.** The
  // reader may have broken, or the programme may simply not be on the page any
  // more. For two months the message asserted the first — "its markup has
  // probably changed" — and it was right every time until Teatrul Odeon, where
  // it was wrong: the theatre had moved its whole programme into a third-party
  // widget that renders in the browser, so nothing we fetch contains it and
  // nothing about our reader needs rewriting (§9.95).
  //
  // So the message names both readings and asserts neither. The STATUS stays
  // `parser-broken`, because that is the one that puts a venue in front of a
  // human, and an unknown dressed as "nothing on" would hide exactly the
  // breakage this gate exists to catch.
  if (events.length === 0) {
    return {
      status: STATUS.PARSER_BROKEN,
      kind: KIND.PARSER,
      detail: 'No events could be read from the page — either its markup changed, or the programme is no longer published on it.',
    }
  }
  if (events.length < (adapter.minItems ?? 1)) {
    return {
      status: STATUS.PARSER_BROKEN,
      kind: KIND.BELOW_FLOOR,
      detail: `Only ${events.length} event${events.length === 1 ? '' : 's'} could be read, fewer than the ${adapter.minItems} this venue normally lists.`,
    }
  }
  if (!events.some((e) => e.date)) {
    return { status: STATUS.PARSER_BROKEN, kind: KIND.NO_DATES, detail: 'No event had a readable date — the date format has probably changed.' }
  }
  // A date that is present but is not a date. `makeEvent` only asks for
  // something truthy, so "2026-9-12" (Odeon's un-padded JSON-LD, §1b) or a
  // month name that slipped through would pass the check above and then
  // compare as a string against today — filed in the wrong place, or kept
  // forever. When most of a read is like that, the date format changed.
  const invalid = events.filter((e) => !validDate(e.date)).length
  if (invalid > events.length / 2) {
    return { status: STATUS.PARSER_BROKEN, kind: KIND.NO_DATES, detail: `${invalid} of ${events.length} events had a date that could not be read — the date format has probably changed.` }
  }
  return { status: STATUS.OK, detail: null }
}

/**
 * How long one request is given before it is abandoned.
 *
 * Every fetch in a scan is sequential and a scan can run to ~80 of them (TNB's
 * per-production poster hop is the big one), so a single site that accepts a
 * connection and then never answers doesn't just delay that venue — it holds the
 * whole function until the platform kills it, taking every venue after it in the
 * loop with it. Worse, the scheduled check runs INSIDE Wanderlist's reminder
 * cron, so an unbounded hang there costs the evening email too.
 *
 * Generous enough that a slow-but-working site still succeeds; a value is still
 * a value, so a timeout reads as "unreachable" for that one venue and the scan
 * carries on.
 */
export const REQUEST_TIMEOUT_MS = 15000

/**
 * How many detail pages one scan may read for a cacheable adapter.
 *
 * The number that decides whether the cache can warm up at all — see the loop
 * described at its use site below. Twelve is a judgement, not a measurement:
 * sixty-one at once demonstrably trips tnb.ro's limiter and one at a time would
 * take two months to fill a season, so it sits an order of magnitude under the
 * thing that broke and still fills TNB in about five scans. Worth revisiting
 * the first time a venue tolerates more, or tolerates less.
 */
export const DETAIL_BUDGET_PER_SCAN = 12

/** How many pages of one listing `nextPage` may walk, the first included. Five
 *  iabilet pages are 120 rows; the longest programme seen has three (§9.106). */
export const MAX_LISTING_PAGES = 5

/** How many times `enrich` may be asked for more requests. Two is what the
 *  deepest chain here needs (oveit.js); the third round is where an adapter
 *  that keeps asking gets stopped. */
const MAX_ENRICH_ROUNDS = 3

/** Fetch one request an adapter asked for. Never throws: a failure is a value, so
 *  one dead venue can't take the whole scan down with it. */
async function fetchOne(request, fetchImpl, timeoutMs = REQUEST_TIMEOUT_MS) {
  const started = Date.now()
  const page = await fetchOneRaw(request, fetchImpl, timeoutMs)
  // How long the request took, for the diagnostics a venue's history and the
  // source test show. Not used to decide anything.
  page.ms = Date.now() - started
  return page
}

async function fetchOneRaw(request, fetchImpl, timeoutMs) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null
  try {
    const res = await fetchImpl(request.url, {
      // GET unless an adapter says otherwise. Only one hop anywhere in Marquee
      // needs a POST — Excelsior's seat-count lookup (§9.68), whose ticketing
      // back-end takes a form-encoded body — and it stays opt-in per request so
      // no adapter has to think about a method it never uses.
      ...(request.method ? { method: request.method } : {}),
      ...(request.body != null ? { body: request.body } : {}),
      headers: {
        'user-agent': USER_AGENT,
        accept: request.json ? 'application/json' : 'text/html,*/*',
        ...(request.body != null ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
        // Ask only for what changed. §6 has claimed conditional requests as
        // politeness since the first draft; this is where it became true.
        //
        // Sent ONLY where a 304 has somewhere to land — a detail page whose
        // extracted record is already in the cache (see detailCache.js). A
        // blanket `If-Modified-Since` would be a trap on the listing page,
        // where a 304 means an empty body and an empty body means no
        // programme; a venue would report as broken for the crime of not
        // having changed since breakfast.
        ...(request.conditional?.etag ? { 'if-none-match': request.conditional.etag } : {}),
        ...(request.conditional?.lastModified ? { 'if-modified-since': request.conditional.lastModified } : {}),
      },
      redirect: 'follow',
      ...(controller ? { signal: controller.signal } : {}),
    })
    // "Nothing has changed since you last read this" — the answer a conditional
    // request exists to get, and the cheapest possible one for both ends. It is
    // not a failure and it is not a page: it carries no body by definition, so
    // it is returned as its own kind of result and the caller reuses what it
    // already had. Checked before the `!res.ok` branch below because a 304 is
    // not "ok", and salvaging a body from it would salvage an empty string.
    if (res.status === 304) {
      return { url: request.url, tag: request.tag ?? null, ok: false, notModified: true, status: 304, optional: request.optional === true }
    }
    const contentType = res.headers?.get?.('content-type') ?? null
    if (!res.ok) {
      // A non-2xx can still carry the entire page. teatrulmetropolis.ro serves
      // its complete programme — 18 showings, posters, ticket links — under an
      // HTTP 500 (§9.61): a WordPress error somewhere flips the status line
      // while the template renders happily to the end. A browser shows it and
      // nobody there notices; a reader that trusts the status line loses a
      // venue that is, in every way that matters here, publishing.
      //
      // So keep the body and let `scanVenue` put it to the health gate, which
      // judges the CONTENT and is a far better arbiter of "did we really read
      // this venue" than the status line ever was. HTML only: a feed that
      // errors returns an error document, not a feed, and `res.json()` would
      // throw on it anyway.
      const body = request.json ? undefined : await res.text().catch(() => undefined)
      return { url: request.url, tag: request.tag ?? null, ok: false, status: res.status, contentType, body, optional: request.optional === true }
    }
    if (request.json) {
      // A feed that answers 200 with something that is not JSON — a
      // challenge page, a maintenance notice, a truncated body. It used to
      // throw out of `res.json()` into the transport-failure branch below and
      // be reported as "Could not reach the page: Unexpected token <", which
      // names the wrong layer: the server answered, its answer was not a feed.
      try {
        return { url: request.url, tag: request.tag ?? null, ok: true, status: res.status, contentType, json: await res.json() }
      } catch (err) {
        return { url: request.url, tag: request.tag ?? null, ok: false, status: res.status, contentType, malformed: true, error: err?.message ?? 'not JSON', optional: request.optional === true }
      }
    }
    // A response that is not text and not JSON. seats.io serves its seat maps
    // as bytes (`application/vnd.seatsio` — every byte of the JSON shifted by a
    // constant, see seatsio.js), and `res.text()` would decode those through
    // UTF-8 and lose them. The adapter does the decoding; this layer only
    // declines to mangle it on the way in.
    if (request.binary) {
      return { url: request.url, tag: request.tag ?? null, ok: true, status: res.status, bytes: new Uint8Array(await res.arrayBuffer()) }
    }
    // The two validators come back with the page so a cached record can quote
    // them next time. Read off the HTML path only, which is the only one any
    // cached detail page uses today; a JSON or binary source that ever wants
    // the same treatment can have it here.
    return {
      url: request.url,
      tag: request.tag ?? null,
      ok: true,
      status: res.status,
      contentType,
      etag: res.headers?.get?.('etag') ?? null,
      lastModified: res.headers?.get?.('last-modified') ?? null,
      body: await res.text(),
    }
  } catch (err) {
    const timedOut = err?.name === 'AbortError' || err?.name === 'TimeoutError'
    const error = timedOut ? `no answer within ${Math.round(timeoutMs / 1000)}s` : failureReason(err)
    // The two failures a waiting room can produce, and the only two worth one
    // more request to tell apart from a dead site. An `optional` page is never
    // probed: it cannot change the venue's status, so the answer would be spent
    // on nothing.
    const mightBeQueued = !request.optional && (timedOut || REDIRECT_LOOP.test(error))
    return {
      url: request.url,
      tag: request.tag ?? null,
      ok: false,
      status: 0,
      error,
      waitingRoom: mightBeQueued
        ? await probeWaitingRoom(request.url, fetchImpl, Math.min(PROBE_TIMEOUT_MS, timeoutMs))
        : null,
      optional: request.optional === true,
    }
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/**
 * Scan one venue end to end.
 *
 * Returns `{ venueId, venue, status, detail, events, checkedAt }` — always, for
 * every outcome. The caller renders the status; nothing here decides what the user
 * sees beyond naming what happened.
 */
export async function scanVenue(venue, {
  now = new Date(),
  fetchImpl = fetch,
  horizonDays = HORIZON_DAYS,
  timeoutMs = REQUEST_TIMEOUT_MS,
  // The detail-page cache's store and its freshness window, both injectable so
  // a test can exercise a warm cache without a Redis anywhere near it. The
  // default store is the real KV, which is itself a no-op when unconfigured.
  detailStore = kvStore,
  detailTtlMs = DEFAULT_TTL_MS,
  detailBudget = DETAIL_BUDGET_PER_SCAN,
  // The source test (§9.98) turns the third hop off: seat counts are a
  // nicety, cost a request per showing, and say nothing about whether the
  // venue can be read. A real scan always runs it.
  enrich = true,
  // Hand back a per-request trace (URL, status, size, content type, time) so
  // the test can show what was actually asked and answered. Off for real
  // scans, whose results are posted to the browser for every venue.
  diagnostics = false,
} = {}) {
  const startedAt = Date.now()
  const adapter = getAdapter(venue.adapter)
  const checkedAt = now.toISOString().slice(0, 10)
  const base = { venueId: venue.id ?? null, venue: venue.name, adapter: venue.adapter, checkedAt }

  if (!adapter) {
    return { ...base, status: STATUS.UNSUPPORTED, kind: KIND.UNSUPPORTED, detail: 'No reader is registered for this venue.', events: [] }
  }

  // Every request this scan makes, in order — counted for the venue's history
  // (one expensive venue should be visible as one) and traced for the test.
  const trace = []
  const get = async (request) => {
    const page = await fetchOne(request, fetchImpl, timeoutMs)
    trace.push(page)
    return page
  }
  // What every result carries besides its verdict: the listing's HTTP status,
  // how long the venue took and how many requests it cost.
  const finish = (result) => ({
    ...result,
    http: trace[0]?.status ?? null,
    ms: Date.now() - startedAt,
    requests: trace.length,
    ...(diagnostics
      ? {
        trace: trace.map((p) => ({
          url: p.url,
          status: p.status,
          ok: p.ok,
          bytes: typeof p.body === 'string' ? p.body.length : (p.json ? JSON.stringify(p.json).length : (p.bytes?.length ?? 0)),
          contentType: p.contentType ?? null,
          ms: p.ms ?? null,
          error: p.error ?? null,
          notModified: Boolean(p.notModified),
          optional: Boolean(p.optional),
        })),
        // What the first page publishes as schema.org, whatever reader is
        // assigned — the honest answer to "would the generic reader work
        // here", and the first thing §1b's checklist says to look at.
        structured: structuredDataOf(trace[0]?.body),
      }
      : {}),
  })

  const pages = []
  for (const request of adapter.requests(venue, { now })) {
    pages.push(await get(request))
  }

  // An `optional` request is an enrichment source (metropolis.js's mystage
  // secondary, §9.62) — it can add a price to a showing but must never be
  // able to take its venue down. mystage having a bad afternoon would
  // otherwise report Metropolis as unreachable while the theatre's own
  // programme sat there, perfectly readable. Its failure leaves a page with
  // no body, and the adapter simply finds nothing in it.
  const failed = pages.find((p) => !p.ok && !p.optional)
  // A rate limiter is not a broken site. Filarmonica's feed refuses bursts with
  // a 403 seconds after answering happily; calling that "parser broken" would
  // send someone hunting a markup change that never happened. It is also the one
  // failure never worth parsing through: a rate-limit page is not a programme.
  const rateLimited = failed ? (adapter.throttleStatuses ?? [429]).includes(failed.status) : false
  // A waiting room is the same kind of answer as a rate limiter — we are being
  // held at the door, the venue is fine — so it reports as one, which also means
  // the venue's known events are carried forward instead of reading as a whole
  // programme that vanished overnight (changes.js, notify.js).
  const waitingRoom = failed ? looksLikeWaitingRoom(failed) : false
  const throttled = rateLimited || waitingRoom
  // Everything else that came back with a body still gets read, and stands or
  // falls on the health gate (§9.61 — see fetchOne). A status line is a claim
  // about the request; the gate is a measurement of what arrived.
  // An optional page sits out this decision as well as the one above: it has
  // no say in whether the VENUE is readable, so a mystage secondary that came
  // back empty must not veto the salvage of a main page that arrived whole.
  const readableAnyway = Boolean(failed) && !throttled
    && pages.every((p) => p.ok || p.optional || Boolean(p.body))

  // A feed that answered with something other than JSON. Never parsed
  // through: there is nothing to parse. Reported as the reader's problem only
  // when the answer was not a web page — an HTML answer to a JSON request is
  // far more often a challenge or an error page than a changed feed.
  if (failed?.malformed && !throttled) {
    const html = /html/i.test(failed.contentType ?? '')
    return finish({
      ...base,
      status: html ? STATUS.UNREACHABLE : STATUS.PARSER_BROKEN,
      kind: KIND.MALFORMED_FEED,
      detail: html
        ? `The feed answered with a web page instead of data (HTTP ${failed.status}) — usually a bot check or an error page in front of it.`
        : `The feed answered HTTP ${failed.status} but its data could not be read (${failed.error}).`,
      events: [],
    })
  }

  if (failed && !readableAnyway) {
    const kind = waitingRoom ? (failed.waitingRoom ? KIND.WAITING_ROOM : KIND.REDIRECT_LOOP)
      : rateLimited ? KIND.RATE_LIMITED
      : failed.status ? kindOfStatus(failed.status)
      : kindOfError(failed.error)
    return finish({
      ...base,
      kind,
      status: throttled ? STATUS.THROTTLED : STATUS.UNREACHABLE,
      detail: waitingRoom
        ? (failed.waitingRoom
          // **No prediction about when it lifts.** The first version of this
          // line said "it lifts when the on-sale rush does", which was a guess
          // dressed as reassurance: Excelsior's queue went up for the FNT
          // on-sale in October 2026 and was still on every path two months
          // later, `robots.txt` and the REST API included (§9.97). A queue in
          // front of a sitemap is not managing a rush. So this says what is
          // true — the door is shut and nothing here is broken — and leaves
          // "for how long" to whoever reads the venue's own Notes.
          ? `The venue’s site is behind a ticket queue (${failed.waitingRoom}), which answers every page instead of the programme. Nothing is broken here.`
          : 'The site sent us round a redirect loop instead of the page — usually a ticket queue or cookie wall in front of it, not a markup change.')
        : rateLimited
        ? `The venue’s server is rate-limiting us (${failed.status}). Try again in a few minutes.`
        : failed.status
          ? statusSentence(failed.status)
          : `Could not reach the page: ${failed.error}.`,
      events: [],
    })
  }

  // A listing whose pages each name only the next one (iabilet, §9.106). Walked
  // here and not in `follow`, because these pages ARE the programme and `follow`
  // spends a caching adapter's requests from a budget meant for detail pages.
  // One that fails costs its own shows, never the venue, and is remembered:
  // what it would have listed is unread, not cancelled.
  let missedPage = false
  if (typeof adapter.nextPage === 'function') {
    const seen = new Set(pages.map((p) => p.url))
    let last = pages[0]
    for (let n = 1; n < MAX_LISTING_PAGES; n++) {
      const request = adapter.nextPage(last, { venue, now })
      if (!request || seen.has(request.url)) break
      seen.add(request.url)
      last = await get(request)
      if (!adapter.isListingPage(last, { venue, now })) {
        missedPage = true
        break
      }
      pages.push(last)
    }
  }

  // Extra pages (eventbook's pagination) are discovered from the first response.
  //
  // For an adapter that declares `extractDetail`, this hop is also where the
  // detail cache earns its keep: a URL whose record is still fresh is not
  // requested at all, and a stale one is re-requested conditionally, so the
  // common case for TNB drops from ~61 requests per scan to nearly none. An
  // adapter without `extractDetail` (eventbook's pagination, excelsior — whose
  // `enrich` hop reads the detail pages themselves and so still needs them in
  // hand) takes the unchanged path.
  let details = null
  // What this scan actually did with the detail cache, so the app can SAY so.
  //
  // Three questions kept needing a Vercel query, a code trace and a simulation
  // to answer — is the cache on, did it store anything, is it still filling —
  // when the scan itself knew all three at the time and threw them away
  // (§9.79). `fromCache` is pages answered out of the saved copy without any
  // request, `fetched` is pages actually downloaded this scan (a 304 counts: a
  // request went out, even though its answer was "use what you have"), and
  // `queued` is pages due for a re-read that hit §9.78's budget and wait for
  // the next check.
  let cache = null
  if (typeof adapter.follow === 'function') {
    const cacheable = typeof adapter.extractDetail === 'function'
    // An adapter may shorten its own memory, and one that caches a START TIME
    // should: a poster or a synopsis is stable for a season, while an hour is
    // the thing you actually act on, and a stale one sends you to the wrong
    // door. Never longer than the scan's own ceiling — an adapter can ask to be
    // re-read sooner, never to be trusted for longer (§9.88).
    const ttlMs = Number.isFinite(adapter.detailTtlMs)
      ? Math.min(adapter.detailTtlMs, detailTtlMs)
      : detailTtlMs
    const remembered = cacheable ? await loadDetails(adapter.id, { store: detailStore }) : {}
    const held = {}
    const requests = adapter.follow(pages, { venue, now })
    let fromCache = 0
    let fetched = 0
    let queued = 0

    // How many detail pages this scan is allowed to read, and WHICH — the fix
    // for the trap §9.78 found the hard way.
    //
    // The cache only fills on a scan whose listing got through, and that same
    // scan was then firing all 61 of TNB's detail requests at once, which is
    // precisely what trips the limiter again. Blocked, one request, nothing
    // stored, cache still cold; block lapses, 61 requests, blocked again. The
    // cache could never reach a warm state at the venue it was built for.
    //
    // So a scan refreshes a BUDGET of pages, oldest record first (never fetched
    // counts as oldest), and carries every other production on the record it
    // already has. A cold cache fills over a handful of scans instead of one
    // burst, and a warm one only ever re-reads the few that came due.
    //
    // Only for cacheable adapters: eventbook's pagination and oveit's feed
    // pages ARE the programme, and skipping one there would silently drop a
    // day's showings rather than a poster.
    const due = cacheable
      ? requests
        .filter((r) => !(remembered[r.url] && isFresh(remembered[r.url], now, ttlMs)))
        .sort((a, b) => String(remembered[a.url]?.fetchedAt ?? '').localeCompare(String(remembered[b.url]?.fetchedAt ?? '')))
        .slice(0, detailBudget)
        .map((r) => r.url)
      : null
    const budgeted = due === null ? null : new Set(due)

    for (const request of requests) {
      const entry = cacheable ? remembered[request.url] : null

      // The whole point: a fresh record answers the question the request was
      // going to ask, so the request is never made.
      if (entry && isFresh(entry, now, ttlMs)) {
        held[request.url] = entry
        fromCache++
        continue
      }

      // Due, but out of budget this time. Keep what we know (without touching
      // its age, so it stays at the front of the queue next scan) and move on.
      if (budgeted && !budgeted.has(request.url)) {
        if (entry) {
          held[request.url] = entry
          fromCache++
        } else {
          queued++
        }
        continue
      }

      if (cacheable) fetched++
      const page = await get(
        entry ? { ...request, conditional: { etag: entry.etag, lastModified: entry.lastModified } } : request,
      )

      // Stale by our clock, unchanged by the site's. Keep the record and reset
      // its age, which is what stops a page that genuinely never changes from
      // being re-read every week forever.
      if (page.notModified && entry) {
        held[request.url] = { ...entry, fetchedAt: now.toISOString() }
        continue
      }

      // Same rule as the first hop: a page that arrived is a page that can be
      // read, whatever its status line said. A site erroring on its listing
      // errors on its detail pages too, and dropping those would cost the
      // posters and descriptions they were fetched for.
      if (page.ok || page.body) {
        // An adapter that throws in here loses one production's poster, not
        // its venue — the same defence `enrich` gets below.
        let data = null
        if (cacheable) {
          try { data = adapter.extractDetail(page, { venue, now }) ?? null } catch { data = null }
        }

        // A challenge is not a detail page, and must not be treated as one —
        // neither parsed nor remembered.
        //
        // Found in production (§9.78): when TNB's limiter tripped partway
        // through a burst, the challenge pages that followed were stored as
        // real records and trusted for a week, with "One moment, please. Enable
        // JavaScript and cookies to continue" filed as the production's own
        // SYNOPSIS. Dropping the page rather than parsing it fixes the same lie
        // one scan wide, which predates the cache entirely.
        //
        // But the test cannot be `looksLikeBotCheck` alone, and finding out why
        // is what the first attempt at this got wrong: §9.61 chose deliberately
        // generic wording and defended it by consulting the check ONLY once the
        // parse had already come back empty, so that a show actually called
        // "Just a Moment" could never take its venue down. Asking the question
        // unconditionally here threw that guard away — and a test with a real
        // play of that name proved it, rejecting a perfectly good page.
        //
        // So the same defence, in the shape this hop needs: a challenge is a
        // page that reads like one AND yielded nothing but its own boilerplate.
        // A real "Just a Moment" has a poster and a price; the interstitial has
        // only the sentence that gives it away.
        const onlyBoilerplate = data != null && Object.values(data).every(
          (v) => v == null || v === '' || (typeof v === 'string' && looksLikeBotCheck([{ body: v }])),
        )
        if (onlyBoilerplate && looksLikeBotCheck([page])) {
          // The last good record stays, un-rejuvenated, so the production keeps
          // its real poster and this page is re-read next scan.
          if (entry) held[request.url] = entry
          continue
        }

        pages.push(page)
        if (cacheable) {
          if (data) {
            held[request.url] = { url: request.url, data, etag: page.etag ?? null, lastModified: page.lastModified ?? null, fetchedAt: now.toISOString() }
          }
        }
      } else if (entry) {
        // The page failed and we still hold yesterday's record. Keeping it
        // (without touching `fetchedAt`, so it stays due for a re-read) means a
        // bot check or a 502 on one production costs that production nothing at
        // all, rather than silently stripping its poster and price.
        held[request.url] = entry
      }
      // A failed page 4 is not worth failing the venue over — the pages that did
      // arrive are still real events, and the health gate still has to pass.
    }

    if (cacheable) {
      details = Object.fromEntries(Object.entries(held).map(([url, e]) => [url, e.data]))
      // Best-effort, and deliberately not awaited for its verdict beyond this:
      // a store that refuses the write costs the next scan its shortcut.
      await saveDetails(adapter.id, held, { store: detailStore })
      cache = { fromCache, fetched, queued }
    }
  }

  // A THIRD hop, for adapters that can only ask their real question once the
  // second one has answered. Excelsior's seat counts (§9.68) are the only user:
  // which showings are on sale is a fact of the detail pages `follow` just
  // fetched, and each one's remaining seats live behind its own ticketing call.
  //
  // Strictly an enrichment, and defended as one, because "how many seats" is a
  // nicety and "is this venue readable at all" is the product: it runs after
  // the health decisions above, a page that fails is simply dropped, and an
  // adapter that throws in here loses its counts rather than its venue.
  if (enrich && typeof adapter.enrich === 'function') {
    // Called until it stops asking, because one round is not always enough to
    // reach the answer. Excelsior needs a single round (a ticketing call per
    // showing). Oveit needs two: the first learns which seating chart each
    // concert uses, and only the chart named in ITS answer can be fetched in
    // the second (§9.71). The adapter sees every page fetched so far and is
    // expected not to ask twice for the same URL; the round cap is the backstop
    // if it ever does, since this hop runs inside Wanderlist's evening cron too.
    const asked = new Set()
    for (let round = 0; round < MAX_ENRICH_ROUNDS; round++) {
      let extra = []
      try { extra = adapter.enrich(pages, { venue, now, round }) ?? [] } catch { extra = [] }
      // An adapter that answers the same way every round (excelsior's enrich
      // reads the detail pages it was given and has no idea a second round
      // happened) is asking for what it already has. Filtering those out is
      // what ends the loop for it, rather than making every adapter learn to
      // recognise its own answers. The signature is what identifies a request:
      // Excelsior's seat lookups are one URL POSTed with a different body each
      // time.
      const fresh = extra.filter((r) => !asked.has(`${r.method ?? 'GET'} ${r.url} ${r.body ?? ''}`))
      if (fresh.length === 0) break
      for (const request of fresh) {
        asked.add(`${request.method ?? 'GET'} ${request.url} ${request.body ?? ''}`)
        const page = await get({ ...request, optional: true })
        if (page.ok) pages.push(page)
      }
    }
  }

  let events
  let raw
  try {
    raw = adapter.parse(pages, { venue, now, details })
    events = dedupe(raw)
  } catch (err) {
    return finish({ ...base, status: STATUS.PARSER_BROKEN, kind: KIND.PARSER, detail: `The reader threw: ${err.message}`, events: [] })
  }
  const quality = inspectEvents(raw, events, { now })

  const verdict = assess(adapter, pages, events)
  // Fewer events than the venue's floor, but some, each with a readable date:
  // read on as a suspect partial read rather than thrown away (below), unless
  // the page turns out to be a bot check or a failed status line first.
  const belowFloor = verdict.kind === KIND.BELOW_FLOOR
  if (verdict.status !== STATUS.OK) {
    // Both of these say the same thing in different words: what came back was
    // not this venue's programme, so do not blame this venue's markup for it.
    // Checked most-specific first — a bot check is a better answer than the
    // status line it happened to arrive under.
    if (looksLikeBotCheck(pages)) {
      return finish({
        ...base,
        status: STATUS.THROTTLED,
        kind: KIND.BOT_CHECK,
        detail: 'The site served a bot check instead of the page. Nothing is broken here; try again later.',
        events: [],
      })
    }
    // A page we only read because we ignored its status line, that then failed
    // the gate, is a site that is down — not markup that changed. Reporting
    // "its markup has probably changed" here would send someone to rewrite a
    // reader that is fine, which is the exact false alarm the gate exists to
    // avoid making.
    if (failed) {
      return finish({ ...base, status: STATUS.UNREACHABLE, kind: kindOfStatus(failed.status), detail: statusSentence(failed.status), events: [] })
    }
    // Nothing readable, and the page is the kind that draws its programme in
    // the browser. Still `parser-broken` — it still needs a person — but the
    // sentence now points at the cause instead of at our reader (§9.95, §9.98).
    // Only asked once the read is already empty, like the bot check above.
    const rendered = events.length === 0 ? jsRendered(pages) : null
    // The reader knows this page, and it says there is nothing on. Read, then, and empty.
    if (events.length === 0 && adapter.nothingListed?.(pages)) {
      return finish({ ...base, cache, status: STATUS.EMPTY, kind: KIND.NOTHING_LISTED, detail: 'The page loads as usual, with no shows listed on it at the moment.', events: [], quality })
    }
    // What the page did say, for the server log only: it is what tells a programme with
    // nothing on it from a layout that changed, and a site can't always be opened from here.
    if (events.length === 0 && typeof pages[0]?.body === 'string') console.warn(`[marquee] ${adapter.id}: nothing read. The page says: ${pageText(pages[0].body).slice(0, 1500)}`)
    if (rendered) {
      return finish({
        ...base,
        status: STATUS.PARSER_BROKEN,
        kind: KIND.JS_RENDERED,
        detail: rendered.host
          ? `The page loads its programme in the browser from ${rendered.host}, so none of it is in what the site sends us. A reader cannot see it here; look for the venue’s ticketing site or a feed instead.`
          : 'The page is an empty shell that a browser fills in with JavaScript, so none of the programme is in what the site sends us. Look for the venue’s ticketing site or a feed instead.',
        events: [],
      })
    }
    // Too few, not none. This used to throw the read away with the rest of the
    // gate's failures, so a theatre with three nights left before its winter
    // break (Teatrul Metropolis, 2026-12-16) lost all three AND showed a red
    // "not readable". The events are kept now and the venue is warned about
    // as a partial read (health.js `judge`): shown, flagged, and never taken
    // as a full answer, so nothing it no longer lists is called cancelled.
    if (!belowFloor) return finish({ ...base, kind: verdict.kind ?? KIND.PARSER, ...verdict, events: [], quality })
  }

  // Past showings and anything absurdly far out are dropped AFTER the health gate,
  // so a programme full of last month's dates still reads as "parser fine, nothing
  // upcoming" rather than as a broken reader.
  const todayKey = now.toISOString().slice(0, 10)
  const horizon = new Date(now.getTime() + horizonDays * 86400000).toISOString().slice(0, 10)
  const upcoming = events
    .filter((e) => validDate(e.date) && e.date >= todayKey && e.date <= horizon)
    .sort((a, b) => (a.date === b.date ? String(a.time).localeCompare(String(b.time)) : a.date.localeCompare(b.date)))

  // Before the floor: with a page missing, that is why there are few.
  if (missedPage) {
    return finish({
      ...base,
      cache,
      status: upcoming.length ? STATUS.OK : STATUS.EMPTY,
      kind: KIND.PAGE_MISSED,
      parsed: events.length,
      quality: inspectEvents(raw, upcoming, { now }),
      detail: 'A later page of this venue’s programme did not load, so its furthest shows may be missing today.',
      ...(failed ? { servedStatus: failed.status } : {}),
      events: upcoming,
    })
  }

  if (belowFloor) {
    return finish({
      ...base,
      cache,
      status: upcoming.length ? STATUS.OK : STATUS.EMPTY,
      kind: KIND.BELOW_FLOOR,
      parsed: events.length,
      quality: inspectEvents(raw, upcoming, { now }),
      detail: `Only ${events.length} event${events.length === 1 ? '' : 's'} could be read, fewer than the ${adapter.minItems} this venue normally lists — shown anyway. A short programme, or a reader that is starting to miss some.`,
      ...(failed ? { servedStatus: failed.status } : {}),
      events: upcoming,
    })
  }

  return finish({
    ...base,
    cache,
    status: upcoming.length ? STATUS.OK : STATUS.EMPTY,
    kind: upcoming.length ? null : KIND.EMPTY,
    // How much the reader understood before the horizon cut — the evidence
    // that tells "healthy, nothing upcoming" (CNDB on 2026-12-04: 78 entries
    // read, every one already past) from a reader that found nothing at all.
    parsed: events.length,
    quality: inspectEvents(raw, upcoming, { now }),
    detail: upcoming.length
      ? null
      : events.length
        ? `Nothing upcoming is listed right now — the page was read (${events.length} entr${events.length === 1 ? 'y' : 'ies'}, all past or beyond the next ${horizonDays} days).`
        : 'Nothing upcoming is listed right now.',
    // Read fine, but the site said otherwise — carried through to the venue's
    // Last Result (`summarize`) so a misconfigured site is on the record
    // rather than silently papered over. It is the venue's bug to fix, not
    // ours to hide: a 500 today is a site one PHP error away from serving a
    // blank page tomorrow.
    ...(failed ? { servedStatus: failed.status } : {}),
    events: upcoming,
  })
}

/** How much schema.org a page carries: `ld+json` blocks, and Event objects
 *  (any `…Event` subtype — TheaterEvent, MusicEvent, ScreeningEvent) inside
 *  them. Counted, not parsed: this is a diagnostic, not a reader. */
export function structuredDataOf(body) {
  if (typeof body !== 'string') return null
  const blocks = body.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) ?? []
  const events = blocks.join(' ').match(/"@type"\s*:\s*(?:\[\s*)?"(?:[A-Za-z]*Event)"/g) ?? []
  return { ldBlocks: blocks.length, ldEvents: events.length }
}

/** What a status we could not read through means, in a sentence that says
 *  what to do about it where there is something to do. */
export function statusSentence(status) {
  if (status === 404 || status === 410) return `The page answered ${status} — it no longer exists at this address. Check the venue’s site for where the programme moved, and edit the URL.`
  if (status === 401 || status === 403) return `The page answered ${status} — the site refused the request. That is usually deliberate on the site’s side, not a fault here.`
  if (status >= 500) return `The page answered ${status} — the venue’s site is having trouble. Usually temporary.`
  return `The page answered ${status}.`
}
