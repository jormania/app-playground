// The scheduled check — MARQUEE.md §7's deferred half, built.
//
// No new cron entry and no new serverless function: this piggybacks on
// Wanderlist's existing reminder cron (api/wanderlist-remind.js already fires
// once an evening, DST-adjusted) and appends whatever changed to that same
// email. Marquee gets a server-side snapshot of its own in KV — separate from
// the client's localStorage one, because they answer different questions: the
// client's snapshot is "what changed since I last opened the app", the
// server's is "what changed since the last scheduled check". Two independent,
// equally honest histories, not one shared state two writers could race on.
//
// Requires MARQUEE_NOTION_TOKEN (a fresh, small env var — the browser's BYO
// token never reaches this function, by design, so scheduled checking needs
// its own copy of a token that can read the Watched Venues database).
// MARQUEE_VENUES_DB_ID defaults to the one real database if unset. Missing the
// token is read as "not configured yet", not an error — the reminder email
// keeps working exactly as it did before this existed.
//
// ── The run has a budget, and says when it spends it (§9.89) ─────────────────
// The loop below is sequential and every venue in it costs more than it used
// to (a seat lookup per open showing, a detail hop per production), so "scan
// them all" stopped being a thing a single invocation could promise. It used to
// promise it anyway, and the platform kept it honest by killing the function
// mid-list — leaving the last venue's row wearing an older date and no way for
// anyone, human or agent, to tell "checked a while ago" from "never checked".
// So the run now owns the limit instead of discovering it: it stops on a clock
// it can see, records the skip on the skipped venues' own rows, reports it to
// the caller, and starts the next run with whatever it dropped.

import { DEFAULT_VENUES_DB_ID } from './venuesDb.js'
import { scanVenue, horizonFor, REQUEST_TIMEOUT_MS } from './scan.js'
import { CHANGE, diff, toSnapshot, summarize, carryUnanswered, wasRead } from './diff.js'
import { queryActiveVenues, writeScanResult, writeNotChecked } from './serverVenues.js'
import { kvGet, kvSet } from '../kv.js'
import { dropCovered } from './touring.js'
import { judge, backoffFor, KIND, KIND_LABEL, TRANSIENT_KINDS } from './health.js'
import { loadHealth, saveHealth, addEntry, entryOf, venueKey } from './history.js'

const SNAPSHOT_KEY = 'marquee:server-snapshot'
/** Which venue the next run should begin with — see `rotate` below. */
const CURSOR_KEY = 'marquee:server-scan-cursor'

/**
 * The clock the loop runs against, in milliseconds from the START OF THE
 * INVOCATION — not from the start of this function, because the Wanderlist
 * queries this rides behind spend some of the same ceiling.
 *
 * `api/wanderlist-remind.js` declares `maxDuration = 300`, so 300s is the whole
 * budget the platform will allow, and these two numbers carve it up:
 *
 *   0 ──────────────── 210s ──────── 270s ─────── 300s
 *     start new venues │ finish this │ send the   │ platform
 *                      │ one         │ email      │ kills it
 *
 * `START_BUDGET_MS` is the last moment a NEW venue may be begun. A venue
 * already underway then has until `HARD_BUDGET_MS`, which is also what clamps
 * its remaining per-request timeouts — a site that accepts a connection and
 * never answers can cost a venue, never the email. The 30s tail is for the
 * truncation writes, the snapshot, and Resend.
 *
 * Both are deliberately generous rather than tight: a run that finishes has no
 * use for them at all, and the whole point of §9.89 is that a run that doesn't
 * finish is now reported rather than hidden, so the budget being conservative
 * costs a legible line in an email, not a silent hole.
 */
export const START_BUDGET_MS = 210_000
export const HARD_BUDGET_MS = 270_000

/**
 * Begin with the venue the last run gave up on.
 *
 * `queryActiveVenues` returns Notion's default order, which is stable, so a
 * fixed starting point means the same tail of the list is dropped every single
 * night — and the newest venue, being last, is the one that never gets checked
 * at all. Rotating blindly would spread the loss around; resuming from the
 * recorded skip does better than that, because the venue that went unread is
 * the one with the most to catch up on.
 *
 * A cursor naming a venue that has since been paused or deleted simply doesn't
 * match, and the run starts at the top — the degradation a missing cursor
 * should have.
 */
export function rotate(venues, cursorId) {
  const at = cursorId ? venues.findIndex((v) => v.id === cursorId) : -1
  return at > 0 ? [...venues.slice(at), ...venues.slice(0, at)] : venues
}

/** What a skipped venue's own row is made to say. Carries the date of the run
 *  that skipped it, because Last Checked deliberately still shows the older,
 *  true one (see `writeNotChecked`) and a reader needs both halves in one place
 *  to draw the right conclusion. */
export function notCheckedNote({ on, checked, total }) {
  return `not checked on ${on} — the scheduled run ran out of time after ${checked} of ${total} venues; this one is first in line next run`
}

/** What a backed-off venue's row says (§9.98). Dated, like the note above,
 *  and naming the day it will be asked again so the row is never a mystery. */
export function backoffNote({ on, streak, kind, until }) {
  const what = KIND_LABEL[kind] ?? 'refused'
  return `not tried on ${on} — refused on the last ${streak} checks (${what}); the scheduled check will ask again on ${until}. A manual check from the app always tries.`
}

/**
 * Another evening of a film the cinema was already showing is not news.
 *
 * A cinema is read ten days ahead (`horizonFor`), so each evening one more day comes into view and every
 * screening on it has a key nothing has seen: 8 of the 10 "changes" emailed on 24 December 2026 were
 * just that. Only a film that wasn't on that cinema's list at all is kept. A theatre's new night still is,
 * since there it was really announced. The app has the same rule (src/marquee/changes.js): change both.
 */
export function withoutRepeats(changes, previous, venues) {
  const cinemas = new Set((venues ?? []).filter((v) => v.category === 'movie').map((v) => v.name))
  const showing = new Set(Object.values(previous?.events ?? {}).map((e) => e.production).filter(Boolean))
  return changes.filter((c) => !(c.kind === CHANGE.NEW && cinemas.has(c.venue) && showing.has(c.production)))
}

/**
 * Scan every active venue, diff against the last SCHEDULED check, and record
 * this one. Returns `{ configured, changes, venues, truncated, writeFailures }`
 * — `configured: false` when MARQUEE_NOTION_TOKEN isn't set, which the caller
 * treats as "there is nothing to add", not a failure.
 *
 * `truncated` is `null` on a run that got through the whole list and
 * `{ checked, total, skipped: [names] }` on one that didn't. `writeFailures` is
 * the venues whose Notion bookkeeping was refused. Both are non-empty only when
 * something went wrong, and BOTH must reach the reader — a scheduled check that
 * quietly did less than it claims is the failure mode this app is built against.
 */
export async function runScheduledCheck(now = new Date(), {
  startedAt = Date.now(),
  startBudgetMs = START_BUDGET_MS,
  hardBudgetMs = HARD_BUDGET_MS,
} = {}) {
  const token = process.env.MARQUEE_NOTION_TOKEN
  if (!token) return { configured: false, changes: [], venues: [], truncated: null, writeFailures: [], backedOff: [] }
  const dbId = process.env.MARQUEE_VENUES_DB_ID || DEFAULT_VENUES_DB_ID

  const active = (await queryActiveVenues(token, dbId))
    .filter((v) => v.url && v.adapter && v.adapter !== 'unsupported')
  const ordered = rotate(active, await kvGet(CURSOR_KEY))

  // Each venue's recent outcomes (history.js). Read once, written once at the
  // end; the scan never waits on it and a store that is down costs only
  // tomorrow's comparison.
  const health = await loadHealth()
  const results = []
  const skipped = []
  const backedOff = []
  const writeFailures = []
  const record = async (venue, write) => {
    // Best-effort: keeps the venue rows' Last Checked/Last Result current even
    // on nights nobody opens the app, which is the whole point of a scheduled
    // check — but a write failing here must not cancel the check itself. It
    // must, however, be COUNTED: a row that silently stopped accepting writes
    // looks exactly like a venue that was never scanned, which is the same
    // ambiguity §9.89 is about.
    if (!venue.id) return
    try { await write() } catch { writeFailures.push(venue.name) }
  }

  const today = now.toISOString().slice(0, 10)
  const remember = (venue, result) => {
    const key = venueKey(venue.url)
    const judged = judge(result, health[key])
    result.health = judged
    health[key] = addEntry(health[key], entryOf(result, { at: now.toISOString(), judged }), { name: venue.name })
  }
  const writeResult = (venue, result) => record(venue, () => writeScanResult(token, venue.id, {
    // Only a read moves Last Checked; a failure is dated inside Last Result.
    checkedAt: wasRead(result) ? result.checkedAt : null,
    result: summarize(result),
  }))
  const scanOne = async (venue) => {
    // A venue begun near the line gets whatever is left of the hard budget, so
    // one unanswering socket can't run past the ceiling and take the email with
    // it. Never below a second: a doomed request is still better than a request
    // aborted before it was made, which would report a working venue as dead.
    const remaining = Math.max(1000, hardBudgetMs - (Date.now() - startedAt))
    return scanVenue(venue, {
      now,
      horizonDays: horizonFor(venue),
      timeoutMs: Math.min(REQUEST_TIMEOUT_MS, remaining),
    })
  }

  const retryable = []
  for (let i = 0; i < ordered.length; i++) {
    const venue = ordered[i]
    if (Date.now() - startedAt >= startBudgetMs) {
      skipped.push(...ordered.slice(i))
      break
    }
    // **A venue that keeps refusing us is not asked every night** (§9.98).
    // Three refusals in a row — a bot check, a queue, a 403, a socket shut —
    // and the next ask waits two days, then four, then a week, never longer.
    // Those answers do not change because we asked again, and asking anyway
    // is the opposite of what the site is telling us. A parser failure or a
    // timeout is never backed off. The row says when it will be asked next.
    const wait = backoffFor(health[venueKey(venue.url)], now)
    if (wait.skip) {
      const last = health[venueKey(venue.url)]?.entries?.find((e) => e.kind !== KIND.SKIPPED)
      const note = backoffNote({ on: today, streak: wait.streak, kind: last?.kind, until: wait.until })
      backedOff.push(venue.name)
      results.push({ venueId: venue.id ?? null, venue: venue.name, adapter: venue.adapter, checkedAt: today, status: 'skipped', kind: KIND.SKIPPED, detail: note, events: [] })
      health[venueKey(venue.url)] = addEntry(health[venueKey(venue.url)], entryOf({ status: 'skipped', kind: KIND.SKIPPED, detail: note, events: [] }, { at: now.toISOString() }), { name: venue.name })
      await record(venue, () => writeNotChecked(token, venue.id, note))
      continue
    }
    const result = await scanOne(venue)
    results.push(result)
    // Worth one more try, later: a timeout or a 5xx may be a bad minute. Its
    // row is written after the retry decides, never twice.
    if (TRANSIENT_KINDS.has(result.kind)) {
      retryable.push({ venue, index: results.length - 1 })
      continue
    }
    remember(venue, result)
    await writeResult(venue, result)
  }

  // **One retry, at the end, and only on time that is genuinely spare.** By
  // now every other venue has had its turn, so a slow site gets a second
  // chance without costing anyone theirs; a venue the run never reached is
  // not overtaken by one it already tried. Never for a refusal or a rate
  // limit — a limiter asked again in the same minute is a limiter provoked.
  for (const { venue, index } of retryable) {
    if (skipped.length === 0 && Date.now() - startedAt < startBudgetMs) {
      const again = await scanOne(venue)
      again.retried = true
      results[index] = again
    }
    remember(venue, results[index])
    await writeResult(venue, results[index])
  }

  const truncated = skipped.length > 0
    ? { checked: results.length, total: ordered.length, skipped: skipped.map((v) => v.name) }
    : null

  if (truncated) {
    // Say it on the rows themselves, not only in the email. The row is where
    // the question actually gets asked — "when was this venue last checked, and
    // what did it find" — and an email is read once.
    const note = notCheckedNote({ on: now.toISOString().slice(0, 10), checked: truncated.checked, total: truncated.total })
    for (const venue of skipped) await record(venue, () => writeNotChecked(token, venue.id, note))
  }
  // Resume where this run gave up; clear the cursor when it got all the way
  // round, so a list that fits again goes back to its natural order.
  await kvSet(CURSOR_KEY, skipped[0]?.id ?? null)

  await saveHealth(health, { now })

  // A suspect partial read (health.js `judge`) is kept and diffed for what it
  // found, but its venue does not count as having answered in full — so the
  // showings it missed are carried, never reported as cancelled.
  const answeredVenues = results.filter((r) => wasRead(r) && !r.health?.partial).map((r) => r.venue)
  dropCovered(results, active)
  const events = results.flatMap((r) => r.events)
  const previous = await kvGet(SNAPSHOT_KEY)
  // Carried BEFORE the diff, not after: a venue this run never reached keeps
  // exactly the entries it had, so those entries match `previous` and produce no
  // changes, and the stored snapshot has no hole for the next run to misread as
  // twenty brand-new showings. See carryUnanswered.
  const current = carryUnanswered(previous, { ...toSnapshot(events, now.toISOString()), answeredVenues })

  const { changes: found } = diff(previous, current, { now, watching: active.flatMap((v) => v.watching ?? []) })
  // Each line of the email leads to where that night is sold, or to its page.
  const byKey = new Map(events.map((e) => [e.key, e]))
  // A show hidden in the app is not news here either.
  const hidden = new Set(active.flatMap((v) => v.hidden ?? []))
  const changes = withoutRepeats(found, previous, active)
    .filter((c) => !hidden.has(c.production))
    .map((c) => ({ ...c, link: byKey.get(c.key)?.ticketsUrl || byKey.get(c.key)?.link || null }))
  await kvSet(SNAPSHOT_KEY, current)

  return { configured: true, changes, since: previous?.scannedAt ?? null, venues: results, truncated, writeFailures, backedOff }
}
