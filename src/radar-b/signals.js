// Editorial signals and the light ranking thumb on top of chronological order.
//
// The brief's constraint is the important part: signals exist to help a decision,
// not to decorate. A card shows at most TWO badges — the rest are deferred to the
// detail view — and a card with no badge at all is the normal case, not a failure.

import { isLongRun, isRunningNow, stalenessDays, daysLeft, CLOSING_SOON_DAYS, bucharestParts } from './dates.js'
import { isFavourite } from './favourites.js'

/** Display order = priority order. The first two a card qualifies for are the two
 *  it shows, so this list is the entire "which badge matters more" policy. */
export const SIGNAL_ORDER = ['recommended', 'free', 'family', 'new-venue', 'outdoor', 'long-run', 'recurring', 'ticketed', 'sold-out', 'mainstream']

/** Signal labels are translated (`signal.<id>` in i18n.js). This helper keeps
 *  the id→label lookup in one place so callers don't build the key by hand. */
export function signalLabel(signal, t) {
  return t ? t(`signal.${signal}`) : signal
}

const CARD_BADGE_LIMIT = 2

/** Signals an event carries, including ones DERIVED rather than stored — a
 *  months-long exhibition is `long-run` whether or not anyone tagged it. Takes no
 *  clock: every signal here is a property of the event itself, not of when you
 *  happen to be looking at it (that's `freshness` and `rank` below). */
export function signalsFor(event) {
  const set = new Set(event.signals ?? [])
  if (isLongRun(event)) set.add('long-run')
  if (event.cost === 0) set.add('free')
  if (event.tickets) set.add('ticketed')
  if (event.saved) set.delete('recommended') // already yours; the Wanderlist chip says more
  return SIGNAL_ORDER.filter((s) => set.has(s))
}

export function cardBadges(event) {
  return signalsFor(event).slice(0, CARD_BADGE_LIMIT)
}

/** Sources whose recommendation is worth naming on the event itself. */
export function recommenders(event) {
  return (event.sources ?? []).filter((s) => s.kind === 'recommendation').map((s) => s.name)
}

/** Freshness verdict — three states, because "unknown" must not render as "fresh".
 *  `stale` is 14 days: long enough that a weekly refresh hasn't touched it twice. */
export function freshness(event, now = new Date()) {
  const days = stalenessDays(event, now)
  if (days === null) return { state: 'unknown', days: null }
  if (days >= 14) return { state: 'stale', days }
  return { state: 'fresh', days }
}

/**
 * The ranking thumb on top of chronology. RADAR_B.md §30 is the readable version of
 * this table; keep the two in step.
 *
 * Ranking only ever orders events WITHIN a group — a day, or the Anytime section.
 * Which day an event sits under is decided by search.js from its dates alone, so no
 * score here can move an event to another day. Lower sorts first. Every term is a
 * fact stated on the event (a signal, its confidence, its dates, its check date);
 * an absent fact adds nothing — no price, no ticket link, no check date and no time
 * are never penalties in themselves. A date-only event sorting after the timed ones
 * of its day is ordering, not a penalty: its hour is simply unknown.
 *
 *   term                     weight   why
 *   H’art, Galeria Posibilă   −300   his two galleries lead, whatever else is said (favourites.js)
 *   not recommended           +100   the editorial pick leads its day
 *   mainstream ("De știut")    +15   broad-appeal, easy to skip — sinks, stays
 *   confidence: uncertain      +40   a title and a date in an article
 *   sold out                   +30   stated, and it means you can't go
 *   stale (checked ≥14d ago)   +20   may have changed since
 *   running, months to go      +10   an always-on run yields to a one-night thing
 *   running, closing in <7d   −(7−n) a run in its last week rises, n = days left
 *   time of day                <0.15  evening after afternoon
 *   untimed                    +0.2   after the timed events of the same day
 *   ties                              name (Romanian collation), then id
 *
 * So a recommended exhibition closing on Sunday (−5) leads one with three months to
 * go (+10); a recommended run with months left (+10) still leads an unrecommended
 * one closing tomorrow (94): editorial judgement first, urgency second.
 */
export const RANK_WEIGHTS = {
  favourite: -300, // outweighs every penalty below together
  notRecommended: 100,
  mainstream: 15,
  uncertain: 40,
  soldOut: 30,
  stale: 20,
  runningNoHurry: 10,
  untimed: 0.2,
}

export function rank(event, now = new Date()) {
  const W = RANK_WEIGHTS
  const sigs = new Set(signalsFor(event))
  let score = isFavourite(event) ? W.favourite : 0
  if (!sigs.has('recommended')) score += W.notRecommended
  // The digest's own "De știut" grouping — safe, broad-appeal, easy to skip.
  // `recommended` floats an event to the top of its day; this is the mirror
  // of that, sinking it toward the bottom of the SAME day rather than out of
  // the stream — it's still a real event happening, just not an editorial
  // pick, and the two signals are mutually exclusive by construction (the
  // skill never marks a "De știut" item recommended).
  if (sigs.has('mainstream')) score += W.mainstream
  if (event.confidence === 'uncertain') score += W.uncertain
  if (sigs.has('sold-out')) score += W.soldOut
  if (freshness(event, now).state === 'stale') score += W.stale
  if (isRunningNow(event, now)) {
    const left = daysLeft(event, now)
    // In its last week the "no hurry" premise is false: lift it, more the closer
    // the end. Without a published closing date there is no urgency to claim.
    if (left !== null && left < CLOSING_SOON_DAYS) score -= CLOSING_SOON_DAYS - left
    else score += W.runningNoHurry
  }
  // Time of day, so an evening concert reads after an afternoon talk — on
  // Bucharest's clock, not the device's.
  if (event.hasTime && event.start && String(event.start).length > 10) {
    const p = bucharestParts(event.start)
    if (p) score += (p.hh * 60 + p.mm) / 10000
  } else {
    score += W.untimed // untimed events sit after timed ones within the same day
  }
  return score
}

export function sortForStream(events, now = new Date()) {
  return [...events].sort((a, b) => rank(a, now) - rank(b, now)
    || a.name.localeCompare(b.name, 'ro')
    || String(a.id ?? '').localeCompare(String(b.id ?? '')))
}
