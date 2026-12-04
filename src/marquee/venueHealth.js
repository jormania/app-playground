// What a venue row says about the venue's health (MARQUEE.md §9.98).
//
// Five questions, answered from three sources that each know a different part:
//
//   1. Is it being monitored?          — the row's Status, and a hand-check note
//   2. When did it last work?          — Notion's Last Checked (a read, since
//                                        §9.98) and the history's lastOkAt
//   3. What happened last time?        — this session's scan, else Last Result
//   4. Is there anything to do?        — derived from 1–3
//   5. Where is the official page?     — the row's URL, always
//
// Pure: no React, no fetch. VenueList renders what `venueHealth` returns.

import { isActive } from './venues.js'

/** Last Result texts that describe a READ. Everything else written by the
 *  app — "not read on …", "not checked on …", "not tried on …", and the bare
 *  failure sentences rows carried before §9.98 — describes a check that did
 *  not read the venue. */
const READ_TEXT = /^(\d+ events?\b|nothing upcoming\b)/i
/** A paused venue someone looks at by hand, recorded in its Last Result as
 *  "checked by hand on 2026-12-04". No schema change: paused venues are never
 *  scanned, so nothing else writes that field while the venue is paused. */
const HAND_CHECK = /^checked by hand on (\d{4}-\d{2}-\d{2})/i

/** Today on the device's own calendar, YYYY-MM-DD. A hand check is dated the
 *  day the person looked, which is their day, not UTC's. */
export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function handCheckNote(date) {
  return `checked by hand on ${date}`
}

export function handCheckedOn(lastResult) {
  return HAND_CHECK.exec(String(lastResult ?? ''))?.[1] ?? null
}

export function isReadText(text) {
  return READ_TEXT.test(String(text ?? '').trim())
}

/** Failures in a row at the head of a history record (history.js shape). */
function failureStreak(record) {
  let n = 0
  for (const e of record?.entries ?? []) {
    if (e.kind === 'skipped') continue
    if (e.status === 'ok' || e.status === 'empty') break
    n++
  }
  return n
}

const day = (iso) => (iso ? String(iso).slice(0, 10) : null)
const later = (a, b) => (!a ? b : !b ? a : (a > b ? a : b))

/** Words for a health verdict (api/_lib/marquee/health.js VERDICT). */
const VERDICT_LABEL = {
  healthy: 'working',
  'healthy-empty': 'nothing upcoming',
  partial: 'partial read',
  'field-loss': 'fields missing',
  blocked: 'blocked by the site',
  'rate-limited': 'rate-limited',
  'js-only': 'drawn in the browser',
  network: 'unreachable',
  parser: 'not readable',
  unsupported: 'no reader',
  skipped: 'not tried',
}

/** Before a scan carried a verdict, its status alone said this much. Kept
 *  for results that have no `health` (a scan from an older deploy, or the
 *  trouble map alone): a throttle is never called a breakage. */
const STATUS_LABEL = {
  throttled: 'rate-limited',
  'parser-broken': 'not readable',
  unreachable: 'unreachable',
  unsupported: 'no reader',
}

/**
 * The row model for one venue.
 *
 * `scanned` is this session's result for the venue (the endpoint's per-venue
 * object), when the last check covered it; `record` is its history (history.js
 * shape), when there is one. Either may be missing, and the answer degrades to
 * what Notion alone can say rather than guessing.
 *
 * Returns:
 *   monitoring  'automated' | 'paused' | 'by-hand'
 *   tone        'ok' | 'attention' | 'quiet' — drives the chip colour
 *   label       the chip's words
 *   lastWorked  YYYY-MM-DD of the last successful read, or null
 *   lastTried   YYYY-MM-DD of the last attempt, or null
 *   outcome     the last attempt in one line
 *   note        a sentence that needs saying (partial read, field loss), or null
 *   stale       true when the programme on screen is from an earlier read
 *   streak      failures in a row (from history), 0 when unknown
 *   attention   true when there is something for a person to do
 *   generic     true when read by the generic schema.org reader
 *   handChecked YYYY-MM-DD, for a venue looked at by hand
 */
export function venueHealth(venue, { scanned = null, record = null } = {}) {
  const active = isActive(venue)
  const handChecked = handCheckedOn(venue.lastResult)
  const monitoring = active ? 'automated' : handChecked ? 'by-hand' : 'paused'
  const generic = venue.adapter === 'jsonld'
  const streak = failureStreak(record)

  // When did it last WORK. Notion's Last Checked has meant "last read" since
  // §9.98; rows written before that may carry a failure's date, which is why
  // the history's own lastOkAt is preferred when it exists.
  const lastWorked = record?.lastOkAt ? day(record.lastOkAt) : (isReadText(venue.lastResult) ? venue.lastChecked : null)

  let outcome = null
  let read = null
  let verdict = null
  let note = null
  let lastTried = null
  if (scanned) {
    read = scanned.status === 'ok' || scanned.status === 'empty'
    verdict = scanned.health?.verdict ?? null
    note = scanned.health?.note ?? null
    outcome = read
      ? (scanned.events?.length ? `${scanned.events.length} event${scanned.events.length === 1 ? '' : 's'}` : 'nothing upcoming')
      : (scanned.detail || scanned.status)
    lastTried = scanned.checkedAt ?? null
  } else if (venue.lastResult && !handChecked) {
    read = isReadText(venue.lastResult)
    const entry = record?.entries?.[0]
    verdict = entry?.verdict ?? null
    outcome = venue.lastResult
    lastTried = day(record?.lastAttemptAt) ?? (read ? venue.lastChecked : (/on (\d{4}-\d{2}-\d{2})/.exec(venue.lastResult)?.[1] ?? null))
    if (verdict === 'partial' || verdict === 'field-loss') note = entry?.detail ?? null
  }
  lastTried = later(lastTried, read ? lastWorked : null)

  // What the programme tab is showing for this venue. A failed read shows
  // nothing new from it, and the snapshot carries its last known showings for
  // the diff only — so "stale" means the last real look at this programme is
  // older than the last attempt, and the row should say from when.
  const stale = read === false && Boolean(lastWorked)

  let tone = 'ok'
  const statusLabel = STATUS_LABEL[scanned?.status] ?? 'not read'
  let label = verdict ? (VERDICT_LABEL[verdict] ?? verdict) : (read === false ? statusLabel : read ? 'working' : 'never checked')
  let attention = false
  if (!active) {
    tone = 'quiet'
    label = monitoring === 'by-hand' ? 'checked by hand' : 'paused'
  } else if (read === null) {
    // Not checked yet — a newly added venue, or one no check has reached.
    // Unknown is not trouble: nothing for a person to do until a check runs.
    tone = 'quiet'
  } else if (read === false || verdict === 'partial' || verdict === 'field-loss') {
    tone = 'attention'
    attention = true
  } else if (verdict === 'healthy-empty' || (read && /^nothing upcoming/i.test(outcome ?? ''))) {
    tone = 'quiet'
    label = 'nothing upcoming'
  }

  return {
    monitoring, tone, label, lastWorked, lastTried, outcome, note, stale,
    streak, attention, generic, handChecked, verdict,
  }
}

/** The line above the list: how the collection is doing, in one breath. */
export function healthSummary(rows) {
  const active = rows.filter((r) => r.monitoring === 'automated').length
  const byHand = rows.filter((r) => r.monitoring === 'by-hand').length
  const paused = rows.filter((r) => r.monitoring === 'paused').length
  const attention = rows.filter((r) => r.attention).length
  return { total: rows.length, active, byHand, paused, attention }
}
