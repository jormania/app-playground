// Filtering, searching and grouping the event pool into the stream the home
// screen renders. Pure — App.jsx passes state in and renders what comes back.

import { isClosed } from '../shared/findings.js'
import { fold } from './dedupe.js'
import { addDays, formatTime, lensesFor, isRunningNow, isPast, hasStarted, closesIn, dayKey, spanOf, startOfDay } from './dates.js'
import { signalsFor, sortForStream } from './signals.js'
import { isFavourite } from './favourites.js'
import { isIdea, isNonEvent } from './model.js'

export const VIEWS = ['ahead', 'running', 'new']
/** The lenses by day that `ahead` took the place of (2026-12-22): one list of days with the week over
 *  it says all five. An app that still remembers one opens on `ahead`. */
export const readView = (view) => (VIEWS.includes(view) ? view : 'ahead')

/** Lens labels are translated (`view.<id>` in i18n.js). Kept short in both
 *  languages: seven of them share one horizontally-scrolling bar, and a long
 *  label is what made the last one read as clipped rather than scrollable. */
export function viewLabel(view, t) {
  return t ? t(`view.${view}`) : view
}

export function emptyFilters() {
  return { query: '', categories: [], when: [], areas: [], signals: [], maxCost: null }
}

/**
 * Intake rules — what is allowed into the pool at all, as opposed to `filters`,
 * which narrow what's already in it. Every one defaults ON, and each is a
 * Settings toggle rather than a hard exclusion, so nothing is silently
 * unreachable: turn one off and the events come back.
 *
 * These exist because Radar-B reads Wanderlist's Findings wholesale, and
 * Findings is a broader thing than "what's on in Bucharest this week" — it also
 * holds places, loose tips, and everything already done.
 */
export const DEFAULT_INTAKE = {
  hideAttended: true,   // already been, or decided against — never a thing to go to
  hideIdeas: true,      // someday/maybe with no date at either end
  hideNonEvents: true,  // venue / idea / discovery: places and notions, not events
  hideDismissed: true,  // your own "not this one", synced via the Radar row
}

/** Does this event survive the intake rules? Returns the FIRST reason it didn't,
 *  so Settings can honestly report what a toggle is currently hiding. */
export function intakeRejection(event, intake = DEFAULT_INTAKE) {
  if (intake.hideAttended && isClosed(event)) return 'attended'
  if (intake.hideDismissed && event.dismissed) return 'dismissed'
  if (intake.hideIdeas && isIdea(event)) return 'idea'
  if (intake.hideNonEvents && isNonEvent(event)) return 'nonEvent'
  return null
}

export function passesIntake(event, intake = DEFAULT_INTAKE) {
  return intakeRejection(event, intake) === null
}

export function hasActiveFilters(filters) {
  return Boolean(filters.categories.length || filters.areas.length || filters.when?.length || filters.signals.length || filters.maxCost !== null)
}

/** Everything a query can match. Source names are in here deliberately — "what did
 *  Curatorial say" is a real question, and it's the kind of thing only this app
 *  can answer, since the provenance never leaves it. */
export function haystack(event) {
  return fold([
    event.name,
    event.venue,
    event.area,
    event.address,
    event.organizer,
    event.summary,
    event.category,
    ...(event.signals ?? []),
    ...(event.sources ?? []).map((s) => s.name),
  ].filter(Boolean).join(' '))
}

export function matchesQuery(event, query) {
  const q = fold(query)
  if (!q) return true
  const hay = haystack(event)
  // Every term must appear — "jazz control" should mean both, not either.
  return q.split(' ').filter(Boolean).every((term) => hay.includes(term))
}

export function matchesFilters(event, filters) {
  if (!matchesQuery(event, filters.query)) return false
  if (filters.categories.length && !filters.categories.includes(event.category)) return false
  if (filters.areas.length && !filters.areas.includes(event.area)) return false
  if (filters.when?.length && !filters.when.every((w) => fitsWhen(event, w))) return false
  if (filters.signals.length) {
    const sigs = new Set(signalsFor(event))
    if (!filters.signals.every((s) => sigs.has(s))) return false
  }
  if (filters.maxCost !== null) {
    const free = signalsFor(event).includes('free')
    if (!free && (event.cost === null || event.cost > filters.maxCost)) return false
  }
  return true
}

/** `new` = arrived in the most recent refresh and never opened. This is the only
 *  personalization in v1, and it is deliberately non-inferential: it reports a
 *  fact about what you have and haven't looked at, it does not model your taste. */
export function isNewToYou(event, seenIds, firstSeen, now = new Date()) {
  if (isPast(event, now) || hasStarted(event, now)) return false
  if (seenIds.has(event.id)) return false
  const added = firstSeen?.[event.id]
  if (!added) return true
  // The injected clock, not Date.now(): every other lens is judged against `now`,
  // and a test (or a stale `now` between refreshes) must not see two different times.
  return (now.getTime() - added) / 86400000 <= 10
}

export function inView(event, view, now, ctx = {}) {
  if (view === 'ahead') return !isPast(event, now)
  if (view === 'running') return isRunningNow(event, now)
  if (view === 'new') return isNewToYou(event, ctx.seenIds ?? new Set(), ctx.firstSeen, now)
  return lensesFor(event, now).has(view)
}

/** Is this event something still to come in this lens — what a lens count
 *  should count? Everything in a lens is, except a timed event that started
 *  earlier today: Today keeps it reachable, but it is not upcoming. */
export function countsInView(event, view, now, ctx = {}) {
  return inView(event, view, now, ctx) && !hasStarted(event, now)
}

/** What is on for a while: the galleries that always lead, then the one that closes first. No known end
 *  goes last. */
const byClosing = (list, now) => {
  const soonest = sortForStream(list, now)
    .map((e) => [e, closesIn(e, now) ?? Infinity]).sort((a, b) => (a[1] === b[1] ? 0 : a[1] - b[1])).map(([e]) => e)
  return [...soonest.filter(isFavourite), ...soonest.filter((e) => !isFavourite(e))]
}

/** The full home pipeline: dismissed out, view + filters applied, ranked, grouped
 *  by day. Long runs are pulled out of the day groups into their own section —
 *  an exhibition open for four months does not belong under "Saturday".
 *
 *  `started` holds today's timed events whose start time has passed. They are
 *  not upcoming, and are not in `days`; nor are they declared over, since no
 *  source gave an end time. App renders them last, under their own heading.
 *  `total` counts only what is still to come.
 *
 *  With `foldKept`, what is already in Wanderlist is set apart: a day's in its `kept`, the long runs'
 *  in `standingKept`, all of it counted in `kept` and none of it in `total`. */
export function buildStream(events, { view, filters, now = new Date(), intake = DEFAULT_INTAKE, dismissed = new Set(), seenIds = new Set(), firstSeen = {}, foldKept = false } = {}) {
  const pool = events.filter((e) => passesIntake(e, intake) && !dismissed.has(e.id) && !isPast(e, now))
  const visible = pool.filter((e) => inView(e, view, now, { seenIds, firstSeen }) && matchesFilters(e, filters))

  const dated = []
  const standing = [] // running long-runs and undated things
  const started = []
  for (const event of visible) {
    if (hasStarted(event, now)) started.push(event)
    else if (view !== 'running' && (isRunningNow(event, now) || !spanOf(event))) standing.push(event)
    else dated.push(event)
  }

  const folded = (e) => foldKept && Boolean(e.saved)
  const byDay = new Map()
  for (const event of dated) {
    const span = spanOf(event)
    // Group a multi-day event on the first of its days that is still ahead —
    // a festival that started yesterday belongs under today, not under its
    // opening night in the past.
    const today = startOfDay(now)
    const key = dayKey(span && span.from > today ? span.from : today)
    if (!byDay.has(key)) byDay.set(key, [])
    byDay.get(key).push(event)
  }

  const days = [...byDay.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, list]) => {
      const sorted = view === 'running' ? byClosing(list, now) : sortForStream(list, now)
      return { key, events: sorted.filter((e) => !folded(e)), kept: sorted.filter(folded) }
    })

  const kept = [...dated, ...standing].filter(folded).length
  return {
    days,
    standing: byClosing(standing.filter((e) => !folded(e)), now),
    standingKept: byClosing(standing.filter(folded), now),
    started: sortForStream(started, now),
    total: dated.length + standing.length - kept,
    kept,
  }
}

/** Evening: a published start from 17:00. Weekend: open on a Saturday or a Sunday, a run included. */
export const WHEN = ['evening', 'weekend']
export function fitsWhen(event, when) {
  if (when === 'evening') return Boolean(event.hasTime && event.start) && formatTime(event.start) >= '17:00'
  const span = spanOf(event)
  if (!span) return false
  if (span.openEnded) return true
  for (let i = 0; i < 7; i++) {
    const d = addDays(span.from, i)
    if (d > span.to) return false
    if (d.getDay() === 0 || d.getDay() === 6) return true
  }
  return true
}

/** The price answers worth offering: free, and each ceiling. */
export const PRICES = [0, 50, 100]

/**
 * What the filter sheet offers. Each number is what choosing it would leave with everything else as
 * it is now, in the part of the list you are in, so it never promises something that turns out empty.
 *
 * An answer that would change nothing is not a question: a group where every answer holds the whole
 * list ("art 5" of five exhibitions) is left out, and so is one with a single answer that does. What
 * is already chosen always stays, or there would be no way to take it off.
 */
export function facets(events, now = new Date(), intake = DEFAULT_INTAKE, filters = emptyFilters(), inScope = () => true) {
  const live = events.filter((e) => passesIntake(e, intake) && !isPast(e, now) && inScope(e))
  const group = (key, valuesOf, { none = [], order } = {}) => {
    const scope = live.filter((e) => matchesFilters(e, { ...filters, [key]: none }))
    const chosen = key === 'maxCost' ? (filters.maxCost === null ? [] : [filters.maxCost]) : filters[key] ?? []
    const map = new Map(chosen.map((v) => [v, 0]))
    for (const e of scope) for (const v of valuesOf(e)) if (v !== null && v !== undefined) map.set(v, (map.get(v) ?? 0) + 1)
    const list = [...map.entries()].sort(order ?? ((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'ro')))
    return chosen.length || list.some(([, n]) => n < scope.length) ? list : []
  }
  const priced = (e) => PRICES.filter((max) => matchesFilters(e, { ...emptyFilters(), maxCost: max }))
  const byOrder = (all) => (a, b) => all.indexOf(a[0]) - all.indexOf(b[0])
  return {
    categories: group('categories', (e) => [e.category]),
    when: group('when', (e) => WHEN.filter((w) => fitsWhen(e, w)), { order: byOrder(WHEN) }),
    areas: group('areas', (e) => [e.area]),
    // Free is a price, and is asked there.
    signals: group('signals', (e) => signalsFor(e).filter((s) => s !== 'free')),
    // A higher ceiling that lets nothing more in is the same answer twice.
    prices: group('maxCost', priced, { none: null, order: byOrder(PRICES) }).filter(([v, n], i, all) => v === filters.maxCost || i === 0 || n > all[i - 1][1]),
  }
}

/** A compact, paste-ready brief of what's on screen, for handing to
 *  /recommend in Bucharest. This is the app→skill direction of the loop: the
 *  question starts from the real current pool instead of a fresh round of search. */
export function toBrief(stream, view, t = null) {
  const tr = t ?? ((k, v) => (k === 'brief.heading' ? `Evenimente în Radar-B — ${v.view}:` : 'Care dintre ele mi s-ar potrivi?'))
  const lines = [tr('brief.heading', { view: viewLabel(view, t) }), '']
  const all = [...stream.days.flatMap((d) => d.events), ...stream.standing]
  all.forEach((e, i) => {
    const bits = [e.venue, e.area].filter(Boolean).join(', ')
    lines.push(`${i + 1}. ${e.name}${bits ? ` — ${bits}` : ''}${e.link ? ` (${e.link})` : ''}`)
  })
  lines.push('', tr('brief.question'))
  return lines.join('\n')
}
