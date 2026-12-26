// The diff — the part of Marquee that is actually the product.
//
// A programme page is a fact anyone can read. What Marquee adds is *what changed
// since you last looked*: a show that wasn't there, tickets that just went on
// sale, a night that just sold out. Everything else in the app is furniture around
// this function.
//
// v1 keeps no server state (MARQUEE.md §7): the client holds a snapshot of the
// last scan in localStorage and diffs the new one against it. `diff` is written to
// be callable from either side, so moving it into a cron later is a small change.
//
// Pure — no fetch, no storage, no React.

import { productionId } from './programme.js'

export const CHANGE = {
  NEW: 'new-event',
  RETURNED: 'returned',
  TICKETS_OPENED: 'tickets-opened',
  SOLD_OUT: 'sold-out',
  CANCELLED: 'cancelled',
}

/** A snapshot is `{ scannedAt, events: { [key]: {ticketState, date, title, venue} } }`
 *  — small enough for localStorage on purpose. Only what the diff needs is kept;
 *  the full events come back with each scan anyway. */
export function toSnapshot(events, scannedAt) {
  const map = {}
  for (const e of events ?? []) {
    map[e.key] = {
      ticketState: e.ticketState,
      date: e.date,
      title: e.title,
      venue: e.venue,
      time: e.time ?? null,
      // Carried so the "what changed" strip can say how much of a return is
      // actually left (§9.68) — the strip renders from the snapshot, not from
      // the live production, and "tickets on sale" over one returned seat is
      // the exact overstatement the count exists to correct.
      seatsLeft: e.seatsLeft ?? null,
      seatsTotal: e.seatsTotal ?? null,
      // What a watch is held against (§9.63). Derived here rather than
      // rebuilt in the diff so the snapshot and the watchlist can never
      // disagree about what counts as the same production.
      production: productionId(e),
      // A company's night, which a theatre watched in its own right may take over (§9.107).
      ...(e.place ? { touring: true } : {}),
    }
  }
  return { scannedAt: scannedAt ?? new Date().toISOString(), events: map }
}

/**
 * What changed between two scans.
 *
 * Two rules keep this honest:
 *
 * 1. **A first-ever scan produces no changes.** With no snapshot, every event on
 *    every page is technically "new", and reporting 200 new events tells you
 *    nothing. The first scan establishes the baseline silently; the second one
 *    starts being useful. `hadSnapshot: false` says so out loud.
 *
 * 2. **`cancelled` is only claimed for a venue that actually answered.** A venue
 *    that was throttled, unreachable or parser-broken contributes NO events, and
 *    treating its absent events as cancellations would empty the app every time a
 *    site hiccuped. Absence is only meaningful from a venue we truly read.
 */
export function diff(previous, current, { now = new Date(), watching = null } = {}) {
  const before = previous?.events ?? null
  const after = current?.events ?? {}
  if (!before) return { hadSnapshot: false, changes: [] }

  const changes = []
  // On Bucharest's clock, to the minute: a matinee that has left the page by the evening simply happened.
  const clock = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest', dateStyle: 'short', timeStyle: 'short' }).format(now)
  // A watch is held on the PRODUCTION, so a return is recognised however it
  // comes back: the same night going on sale again, or — the case a
  // showing-keyed watch could never catch — a brand new date months later,
  // which carries a key nothing has ever seen before.
  const watched = watching instanceof Set ? watching : new Set(watching ?? [])
  const isWatched = (event) => watched.size > 0 && event.production && watched.has(event.production)

  for (const [key, event] of Object.entries(after)) {
    const was = before[key]
    if (!was) {
      // `returned` REPLACES the kind this would otherwise have had rather than
      // adding a second row: one thing happened, and "the show you wanted is
      // back" is the more useful way to say it than "a new listing appeared".
      changes.push({ kind: isWatched(event) && event.ticketState !== 'sold-out' ? CHANGE.RETURNED : CHANGE.NEW, key, ...event })
      continue
    }
    if (was.ticketState !== 'open' && event.ticketState === 'open') {
      changes.push({ kind: isWatched(event) ? CHANGE.RETURNED : CHANGE.TICKETS_OPENED, key, ...event })
    } else if (was.ticketState !== 'sold-out' && event.ticketState === 'sold-out') {
      changes.push({ kind: CHANGE.SOLD_OUT, key, ...event })
    }
  }

  const answered = new Set(current?.answeredVenues ?? [])
  const night = (e) => `${e.date}T${e.time ?? ''}:${String(e.title).toLowerCase()}`
  const nights = new Set(Object.values(after).map(night))
  for (const [key, event] of Object.entries(before)) {
    if (after[key]) continue
    if (event.date && `${event.date} ${event.time ?? '24:00'}` <= clock) continue // it simply happened
    if (!answered.has(event.venue)) continue          // see rule 2
    if (event.touring && nights.has(night(event))) continue // now under the theatre's own row
    changes.push({ kind: CHANGE.CANCELLED, key, ...event })
  }

  return { hadSnapshot: true, changes: sortChanges(changes) }
}

/**
 * Another evening of a film the cinema was already showing is not news: a cinema is read ten days ahead,
 * so every day one more day comes into view with nothing on it seen before. A theatre's new night is kept,
 * since there it was really announced. The evening email has the same rule (`withoutRepeats` in
 * api/_lib/marquee/serverScan.js): change both.
 */
export function withoutRepeats(changes, previous, venues) {
  const cinemas = new Set((venues ?? []).filter((v) => v.category === 'movie').map((v) => v.name))
  const showing = new Set(Object.values(previous?.events ?? {}).map((e) => e.production).filter(Boolean))
  return changes.filter((c) => !(c.kind === CHANGE.NEW && cinemas.has(c.venue) && showing.has(c.production)))
}

/** Most useful first: tickets opening is the thing worth acting on today; a
 *  cancellation is worth knowing; a new listing is the background hum. Within a
 *  kind, soonest event first. */
// A return leads: it is the only kind you asked to be told about, and returns
// are the one thing here that gets taken again while you deliberate.
const ORDER = [CHANGE.RETURNED, CHANGE.TICKETS_OPENED, CHANGE.CANCELLED, CHANGE.SOLD_OUT, CHANGE.NEW]

export function sortChanges(changes) {
  return [...changes].sort((a, b) => {
    const byKind = ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)
    if (byKind) return byKind
    return String(a.date).localeCompare(String(b.date))
  })
}

export const CHANGE_LABEL = {
  [CHANGE.NEW]: 'new',
  [CHANGE.RETURNED]: 'back — you were watching this',
  [CHANGE.TICKETS_OPENED]: 'tickets on sale',
  [CHANGE.SOLD_OUT]: 'sold out',
  [CHANGE.CANCELLED]: 'gone from the programme',
}

/** The same labels, cut to what a chip on a card can hold. Only `returned`
 *  differs: "What changed" is a list of sentences and can afford one, while a
 *  chip sits beside "sold out" and "tickets" and has to keep their shape. */
export const CHANGE_CHIP_LABEL = {
  ...CHANGE_LABEL,
  [CHANGE.RETURNED]: 'back',
}

/** The identity a dismissal is recorded and matched against — the same pair
 *  `Changes.jsx` already uses as its own list key. */
export function changeSignature(change) {
  return `${change.kind}:${change.key}`
}

/** `changes` with anything already dismissed filtered back out — persisted
 *  dismissal means a re-check that finds the exact same nothing new (or only
 *  things already dismissed) doesn't resurface them, while a genuinely new
 *  entry still gets through. */
export function undismissedChanges(changes, dismissedKeys = []) {
  const dismissed = new Set(dismissedKeys)
  return (changes ?? []).filter((c) => !dismissed.has(changeSignature(c)))
}

/** Did this check actually read the venue? `ok` and `empty` only — the same
 *  rule `answeredVenues` uses. A suspect partial read (`health.partial`, §9.98)
 *  still counts as READ for Last Checked: something real came back from the
 *  venue, and the row should say when. It does not count as a full answer for
 *  the diff, which is a different question and lives with the diff. */
export function wasRead(result) {
  return result?.status === 'ok' || result?.status === 'empty'
}

/** One line summarising a scan, for the venue row and for Notion's Last Result.
 *
 *  **A failure carries its own date** (§9.98). `Last Checked` means "when this
 *  venue was last actually read" — its own Notion description says so — and is
 *  now only written for a read. A failure leaves it alone and says here when
 *  it was tried, so a row reads "Last checked 2 Dec · not read on 4 Dec — bot
 *  check" instead of wearing today's date over a programme from two days ago.
 *  Same shape as `notCheckedNote`, which has done this for skipped venues
 *  since §9.89. */
export function summarize(result) {
  if (!result) return ''
  if (!wasRead(result)) {
    const what = result.detail || result.status
    return result.checkedAt ? `not read on ${result.checkedAt} — ${what}` : what
  }
  // Read fine despite the site's own status line saying otherwise (§9.61) —
  // recorded here so a venue serving its programme under an HTTP 500 shows up
  // in its own Last Result instead of looking perfectly healthy.
  const served = result.servedStatus ? ` · served under HTTP ${result.servedStatus}` : ''
  // What the venue's own history made of this read (health.js `judge`), when
  // the scan was judged: "far fewer than the usual ~30", "posters missing".
  const health = result.health?.short ? ` · ${result.health.short}` : ''
  const n = result.events.length
  if (n === 0) return `nothing upcoming${health}${served}`
  const soldOut = result.events.filter((e) => e.ticketState === 'sold-out').length
  return `${n} event${n === 1 ? '' : 's'}${soldOut ? ` · ${soldOut} sold out` : ''}${health}${served}`
}
