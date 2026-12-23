// Venue health: what kind of failure this was, how good a successful read
// looks, and what a venue's own recent history says about today's result
// (MARQUEE.md §9.98).
//
// Pure functions only. `scan.js` calls the classifiers while it still has the
// pages in hand; `history.js` stores the bounded record these verdicts are
// computed from; the endpoint and the scheduled check decide what to do with
// a verdict. Nothing here fetches, and nothing here writes.
//
// The STATUS vocabulary in scan.js is unchanged on purpose. `ok`, `empty`,
// `throttled`, `unreachable`, `parser-broken` and `unsupported` are read by the
// app, the evening email, the notification worker, the Radar-B exclusion and
// Long Listen. A finer reading rides beside the status as `kind` (what
// happened to the request) and `verdict` (what that means for the venue), so
// every existing reader keeps working and the venue list can say more.

/** What happened, at the level a person can act on. One per non-ok result. */
export const KIND = {
  BOT_CHECK: 'bot-check',
  WAITING_ROOM: 'waiting-room',
  RATE_LIMITED: 'rate-limited',
  ACCESS_DENIED: 'access-denied',   // 401/403 that is not a challenge page
  NOT_FOUND: 'not-found',           // 404/410 — the URL itself is wrong now
  SERVER_ERROR: 'server-error',     // 5xx with nothing readable in it
  HTTP_ERROR: 'http-error',         // any other non-2xx
  TIMEOUT: 'timeout',
  DNS: 'dns',
  CONNECTION: 'connection',         // refused, reset, closed — the door shut at the socket
  TLS: 'tls',
  REDIRECT_LOOP: 'redirect-loop',
  NETWORK: 'network',               // a transport failure we could not name
  JS_RENDERED: 'js-rendered',       // the page draws its programme in the browser
  MALFORMED_FEED: 'malformed-feed', // asked for JSON, got something else
  EMPTY_BODY: 'empty-body',
  PARSER: 'parser',                 // a page arrived and nothing could be read
  BELOW_FLOOR: 'below-floor',       // fewer events than the adapter's minItems
  NO_DATES: 'no-dates',
  EMPTY: 'empty',                   // read fine, nothing upcoming
  PAGE_MISSED: 'page-missed',       // read, but a later page of the listing did not load
  NOTHING_LISTED: 'nothing-listed', // the venue's own page, with its list blank
  UNSUPPORTED: 'unsupported',
  SKIPPED: 'skipped',               // the scheduled run chose not to ask (budget or backoff)
}

/** The site refused us as a visitor rather than failing as a server. These are
 *  the failures that repeat night after night and are not ours to fix, so they
 *  are the ones the scheduled check backs off from (`backoffFor`). */
export const ACCESS_KINDS = new Set([
  KIND.BOT_CHECK, KIND.WAITING_ROOM, KIND.ACCESS_DENIED, KIND.CONNECTION, KIND.REDIRECT_LOOP,
])

/** Worth one more try later in the same run: the site may simply have been
 *  slow or briefly down. Never a refusal, and never a rate limit — asking a
 *  limiter again in the same minute is exactly what it is there to stop. */
export const TRANSIENT_KINDS = new Set([
  KIND.TIMEOUT, KIND.SERVER_ERROR, KIND.NETWORK, KIND.DNS,
])

/** A thrown fetch's message (from `failureReason`) to a kind. Node puts the
 *  useful part in `cause`, which `failureReason` already pairs with the outer
 *  message, so the codes below are all visible in the one string. */
export function kindOfError(error) {
  const text = String(error ?? '')
  if (/^no answer within/i.test(text) || /\b(AbortError|TimeoutError|UND_ERR_(?:CONNECT|HEADERS|BODY)_TIMEOUT)\b/.test(text)) return KIND.TIMEOUT
  if (/redirect count exceeded|too many redirects/i.test(text)) return KIND.REDIRECT_LOOP
  if (/\b(ENOTFOUND|EAI_AGAIN|EAI_NONAME)\b|getaddrinfo/i.test(text)) return KIND.DNS
  if (/certificate|\bSSL\b|\bTLS\b|CERT_|self[- ]signed/i.test(text)) return KIND.TLS
  if (/\b(ECONNRESET|ECONNREFUSED|EPIPE|EHOSTUNREACH|ENETUNREACH|ETIMEDOUT)\b|socket hang up|other side closed|UND_ERR_SOCKET/i.test(text)) return KIND.CONNECTION
  return KIND.NETWORK
}

/** An HTTP status that we could not read through, to a kind. */
export function kindOfStatus(status) {
  if (status === 429) return KIND.RATE_LIMITED
  if (status === 401 || status === 403) return KIND.ACCESS_DENIED
  if (status === 404 || status === 410) return KIND.NOT_FOUND
  if (status >= 500) return KIND.SERVER_ERROR
  return KIND.HTTP_ERROR
}

/** The words the venue list shows for a failure, beside the venue's own detail. */
export const KIND_LABEL = {
  [KIND.BOT_CHECK]: 'bot check',
  [KIND.WAITING_ROOM]: 'ticket queue',
  [KIND.RATE_LIMITED]: 'rate-limited',
  [KIND.ACCESS_DENIED]: 'access refused',
  [KIND.NOT_FOUND]: 'page not found',
  [KIND.SERVER_ERROR]: 'site error',
  [KIND.HTTP_ERROR]: 'unexpected answer',
  [KIND.TIMEOUT]: 'no answer',
  [KIND.DNS]: 'site not found',
  [KIND.CONNECTION]: 'connection refused',
  [KIND.TLS]: 'certificate problem',
  [KIND.REDIRECT_LOOP]: 'redirect loop',
  [KIND.NETWORK]: 'network error',
  [KIND.JS_RENDERED]: 'drawn in the browser',
  [KIND.MALFORMED_FEED]: 'feed unreadable',
  [KIND.EMPTY_BODY]: 'empty page',
  [KIND.PARSER]: 'nothing readable',
  [KIND.BELOW_FLOOR]: 'too few events',
  [KIND.PAGE_MISSED]: 'a later page did not load',
  [KIND.NO_DATES]: 'no dates',
  [KIND.EMPTY]: 'nothing upcoming',
  [KIND.UNSUPPORTED]: 'no reader',
  [KIND.SKIPPED]: 'not tried',
}

// ── JavaScript-only pages ────────────────────────────────────────────────────

const SCRIPT_OR_STYLE = /<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi
const TAGS = /<[^>]+>/g
/** Mount points of the client-side frameworks a shell page is made of. */
const MOUNT = /<div[^>]+id=["'](?:root|app|__next|__nuxt|svelte)["'][^>]*>\s*<\/div>|BAILOUT_TO_CLIENT_SIDE_RENDERING|<noscript>[^<]*(?:enable|activa)[^<]*javascript/i
/** A script that renders a programme into the page from somewhere else —
 *  Odeon's `projects.doimih.net/hub/api/embed/program.js` is the case that
 *  taught this (§9.95). Path words only: a vendor name would date in a month. */
const EMBED_SCRIPT = /<script[^>]+src=["']([^"']*\/(?:embed|widget|widgets)\/[^"']*(?:program|calendar|agenda|events?|schedule)[^"']*)["']/i

/** How much a person would actually read on this page, roughly. */
export function visibleTextLength(html) {
  return String(html ?? '').replace(SCRIPT_OR_STYLE, ' ').replace(TAGS, ' ').replace(/\s+/g, ' ').trim().length
}

/**
 * Does this page draw its programme in the browser, where we cannot see it?
 *
 * Only ever asked once a read has already come back with nothing — the same
 * guard `looksLikeBotCheck` keeps — so a real programme that happens to embed
 * a widget elsewhere on the page is never second-guessed. Two shapes count:
 * a framework shell with almost no text of its own, and a page that names a
 * script whose job is to render a programme or calendar into it. Returns
 * `{ host }` for the second (where the programme is actually coming from),
 * `{ host: null }` for the first, or null.
 */
export function jsRendered(pages) {
  for (const page of pages ?? []) {
    const body = typeof page?.body === 'string' ? page.body : ''
    if (!body) continue
    const embed = EMBED_SCRIPT.exec(body)
    if (embed) {
      let host = null
      try { host = new URL(embed[1].replace(/&amp;/g, '&'), page.url || 'https://example.invalid/').hostname } catch { host = null }
      return { host }
    }
    if (MOUNT.test(body) && visibleTextLength(body) < 1500) return { host: null }
  }
  return null
}

// ── The quality of a read that succeeded ─────────────────────────────────────

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function validDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false
  const d = new Date(`${value}T12:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

/** Share of events carrying each optional field, as whole percentages. */
function share(events, has) {
  if (!events.length) return null
  return Math.round((100 * events.filter(has).length) / events.length)
}

/**
 * What a read looks like, measured rather than judged. `raw` is the adapter's
 * own output (nulls included — `makeEvent` returns null for a row with no
 * title or no date, so those nulls are rows the parser saw and could not use);
 * `events` is the deduped list the gate assesses.
 *
 * Coverage is reported for the fields this app actually uses, so a later read
 * can be compared with earlier ones: a venue whose posters were 95% present
 * for a month and are 0% today has lost something, whatever the count says.
 */
export function inspectEvents(raw, events, { now = new Date() } = {}) {
  const list = Array.isArray(raw) ? raw : []
  const real = list.filter(Boolean)
  const todayKey = now.toISOString().slice(0, 10)
  const farKey = new Date(now.getTime() + 2 * 365 * 86400000).toISOString().slice(0, 10)
  const dated = events.filter((e) => validDate(e.date))
  return {
    rows: list.length,
    dropped: list.length - real.length,
    duplicates: real.length - events.length,
    invalidDates: events.length - dated.length,
    past: dated.filter((e) => e.date < todayKey).length,
    farFuture: dated.filter((e) => e.date > farKey).length,
    coverage: {
      time: share(events, (e) => Boolean(e.time)),
      image: share(events, (e) => Boolean(e.image)),
      price: share(events, (e) => typeof e.price === 'number'),
      link: share(events, (e) => Boolean(e.link || e.ticketsUrl)),
      tickets: share(events, (e) => e.ticketState === 'open' || e.ticketState === 'sold-out'),
    },
  }
}

// ── What history says about today ────────────────────────────────────────────

/** What a venue row should say about itself, one word. */
export const VERDICT = {
  HEALTHY: 'healthy',
  EMPTY: 'healthy-empty',
  PARTIAL: 'partial',             // read something, far less than usual
  FIELD_LOSS: 'field-loss',       // count fine, a field it always had is gone
  BLOCKED: 'blocked',             // bot check, queue, refusal
  RATE_LIMITED: 'rate-limited',
  JS_ONLY: 'js-only',
  NETWORK: 'network',
  PARSER: 'parser',
  UNSUPPORTED: 'unsupported',
  SKIPPED: 'skipped',
}

const MIN_BASELINE_SAMPLES = 3
/** Below this a venue's usual count is too small for a drop to mean anything:
 *  a cinema going from 6 films to 2 is a normal week. */
const MIN_BASELINE_COUNT = 8
/** "Far fewer than usual": under a third of the recent median. */
const DROP_RATIO = 0.35
/** A field the venue nearly always had, now nearly always missing. */
const FIELD_WAS = 80
const FIELD_NOW = 20

export function median(values) {
  const v = values.filter((n) => Number.isFinite(n)).sort((a, b) => a - b)
  if (!v.length) return null
  const mid = Math.floor(v.length / 2)
  return v.length % 2 ? v[mid] : Math.round((v[mid - 1] + v[mid]) / 2)
}

/** The recent successful reads a verdict is measured against. Only `ok`
 *  reads with events count; an `empty` night is not a baseline for "usual". */
function baselineOf(record) {
  return (record?.entries ?? []).filter((e) => e.status === 'ok' && e.events > 0).slice(0, 5)
}

/**
 * Judge one result against the venue's own recent history.
 *
 * Returns `{ verdict, note, partial }`. `partial: true` is the one output with
 * consequences: the caller then treats the venue as NOT having fully answered,
 * so its missing showings are carried forward rather than reported as
 * cancelled. The events that were read are still shown and still diffed as
 * new — a suspect read loses nothing, it only refuses to delete.
 *
 * Deliberately conservative. A theatre can have a quiet month and a cinema can
 * change how far ahead it publishes, so a drop is only called when the venue
 * has a real baseline (three or more reads, a usual count of eight or more)
 * and today is under a third of it. The note says "possibly" because it is a
 * measurement of a change, not a diagnosis of its cause.
 */
export function judge(result, record) {
  const status = result?.status
  const kind = result?.kind ?? null
  if (status === 'unsupported') return { verdict: VERDICT.UNSUPPORTED, note: null, partial: false }
  if (kind === KIND.SKIPPED) return { verdict: VERDICT.SKIPPED, note: null, partial: false }
  if (status === 'throttled' || status === 'unreachable' || status === 'parser-broken') {
    const verdict = kind === KIND.RATE_LIMITED ? VERDICT.RATE_LIMITED
      : ACCESS_KINDS.has(kind) ? VERDICT.BLOCKED
      : kind === KIND.JS_RENDERED ? VERDICT.JS_ONLY
      : [KIND.TIMEOUT, KIND.DNS, KIND.NETWORK, KIND.TLS, KIND.SERVER_ERROR, KIND.HTTP_ERROR, KIND.NOT_FOUND].includes(kind) ? VERDICT.NETWORK
      : VERDICT.PARSER
    return { verdict, note: null, partial: false }
  }

  // Fewer than the reader's own floor (scan.js keeps them rather than failing
  // the venue): a partial read by definition, whatever the history says.
  if (kind === KIND.BELOW_FLOOR) {
    return { verdict: VERDICT.PARTIAL, note: result?.detail ?? null, short: 'fewer events than usual — shown anyway', partial: true }
  }

  // The first pages read and a later one did not (§9.106): shown, and not an answer
  // about the shows on the page that is missing.
  if (kind === KIND.PAGE_MISSED) {
    return { verdict: VERDICT.PARTIAL, note: result?.detail ?? null, short: 'a later page did not load', partial: true }
  }

  // The venue's list is blank. Said plainly, and `partial` so that a list blanked for an
  // afternoon (Metropolis, 2026-12-10) doesn't report every known show as cancelled.
  if (kind === KIND.NOTHING_LISTED) return { verdict: VERDICT.EMPTY, note: result?.detail ?? null, short: null, partial: true }

  const base = baselineOf(record)
  const usual = base.length >= MIN_BASELINE_SAMPLES ? median(base.map((e) => e.events)) : null
  const n = result?.events?.length ?? 0

  if (status === 'empty') {
    // Never a failure on its own. Said with the venue's usual count when it
    // has one, because "nothing upcoming" from a venue that lists thirty
    // most nights is worth a look — and still not worth an alarm.
    const note = usual && usual >= MIN_BASELINE_COUNT
      ? `Usually lists about ${usual}; nothing upcoming is published right now — a gap between seasons, or a page that moved.`
      : null
    return { verdict: VERDICT.EMPTY, note, short: note ? `usually about ${usual}` : null, partial: false }
  }

  if (usual && usual >= MIN_BASELINE_COUNT && n < usual * DROP_RATIO) {
    return {
      verdict: VERDICT.PARTIAL,
      note: `Only ${n} event${n === 1 ? '' : 's'} read, against about ${usual} on recent checks — possibly a parser problem rather than a quieter programme. Showings missing today are kept, not reported as cancelled.`,
      short: `far fewer than the usual ~${usual} — possibly a reading problem`,
      partial: true,
    }
  }

  const now = result?.quality?.coverage ?? null
  if (now && base.length >= MIN_BASELINE_SAMPLES && n >= 5) {
    const lost = ['image', 'price', 'time', 'tickets'].filter((field) => {
      const was = median(base.map((e) => e.coverage?.[field]))
      return was != null && was >= FIELD_WAS && now[field] != null && now[field] <= FIELD_NOW
    })
    if (lost.length) {
      const names = { image: 'posters', price: 'prices', time: 'start times', tickets: 'ticket state' }
      return {
        verdict: VERDICT.FIELD_LOSS,
        note: `${lost.map((f) => names[f]).join(' and ')} missing on almost every event, where recent checks had them — the reader may need a look.`.replace(/^./, (c) => c.toUpperCase()),
        short: `${lost.map((f) => names[f]).join(' and ')} missing`,
        partial: false,
      }
    }
  }
  return { verdict: VERDICT.HEALTHY, note: null, partial: false }
}

// ── Backing off a venue that keeps refusing us ───────────────────────────────

/** How many access refusals in a row before the scheduled check stops asking
 *  every night, and how long it waits once it does. Three nights is long enough
 *  to rule out one bad evening; the wait doubles to a week and stays there, so a
 *  venue that lifts its block is found again within days, never forgotten. */
export const BACKOFF_AFTER = 3
const BACKOFF_DAYS = [2, 4, 7]

/** Consecutive refusals at the head of a venue's history. */
export function accessStreak(record) {
  let n = 0
  for (const e of record?.entries ?? []) {
    if (e.kind === KIND.SKIPPED) continue
    if (ACCESS_KINDS.has(e.kind)) n++
    else break
  }
  return n
}

/**
 * Should tonight's scheduled check leave this venue alone?
 *
 * Returns `{ skip, streak, until }`. Only for refusals — a bot check, a queue,
 * a 403, a socket shut in our face — which are the site saying no and do not
 * change because we asked again. A parser failure is never backed off (it is
 * ours to fix and the next scan is how we find out it is fixed), and nor is a
 * timeout. A manual check from the app is never subject to this at all.
 */
export function backoffFor(record, now = new Date()) {
  const streak = accessStreak(record)
  if (streak < BACKOFF_AFTER) return { skip: false, streak, until: null }
  const lastTried = (record?.entries ?? []).find((e) => e.kind !== KIND.SKIPPED)?.at
  if (!lastTried) return { skip: false, streak, until: null }
  const days = BACKOFF_DAYS[Math.min(streak - BACKOFF_AFTER, BACKOFF_DAYS.length - 1)]
  const until = new Date(new Date(lastTried).getTime() + days * 86400000)
  return { skip: now < until, streak, until: until.toISOString().slice(0, 10) }
}

// ── Can a tested source be trusted? ──────────────────────────────────────────

/**
 * The answer the Add/Edit form shows after "Test source": can monitoring this
 * page be trusted, and why or why not. Levels: `ready` (read, enough events,
 * dated), `uncertain` (read, but something a person should look at), `no`.
 *
 * A generic JSON-LD reader is never `ready` on the strength of having been
 * chosen — only on Events actually found — and an empty read is `uncertain`,
 * never `ready`: an empty page cannot prove the reader works.
 */
export function trustOf(result) {
  const reasons = []
  const n = result?.events?.length ?? 0
  const q = result?.quality
  if (result?.status !== 'ok') {
    if (result?.status === 'empty') {
      reasons.push(result?.parsed
        ? `The reader understood the page (${result.parsed} entries) but none are upcoming.`
        : 'The page was read but nothing upcoming was found.')
      return { level: 'uncertain', reasons }
    }
    reasons.push(result?.detail || 'The source could not be read.')
    return { level: 'no', reasons }
  }
  if (q?.invalidDates) reasons.push(`${q.invalidDates} event${q.invalidDates === 1 ? ' has' : 's have'} an unreadable date.`)
  if (q?.duplicates) reasons.push(`${q.duplicates} duplicate row${q.duplicates === 1 ? '' : 's'} folded together.`)
  if (q?.coverage?.time != null && q.coverage.time < 50) reasons.push('Most events have no start time.')
  if (q?.coverage?.link != null && q.coverage.link < 50) reasons.push('Most events have no link to their own page.')
  if (n < 3) reasons.push('Very few events — hard to tell a working reader from a lucky match.')
  return { level: reasons.length ? 'uncertain' : 'ready', reasons }
}
