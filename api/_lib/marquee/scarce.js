// "You planned this, and only 6 seats are left": the one thing the evening email
// says because of YOUR plans rather than because a venue changed (§9.114).
//
// Matching is src/marquee/findings.js's `savedShowing`, copied across the api/src
// boundary for the reason diff.js gives: same title, same date, and a Place that
// contains the venue. Change one, change the other, or the email and the app
// disagree about what is in Wanderlist.

import { seatsNote } from './shared.js'

/** `{ "<row id>::<date>": date }`: the plans already warned about. */
export const WARNED_KEY = 'marquee:scarce-warned'

function fold(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const keyOf = (plan) => `${plan.id}::${plan.plannedDate}`

const hasTicket = (plan) => plan.paid != null || Boolean(plan.ticketFiles?.length || plan.ticketLinks?.length)

/** The nights on sale with few enough seats to be worth saying (`SEATS_SCARCE`). */
export function scarceNights(results) {
  return (results ?? [])
    .flatMap((r) => r?.events ?? [])
    .filter((e) => e.ticketState === 'open' && e.date && seatsNote(e.seatsLeft))
}

/**
 * The plans to warn about: dated after today, not marked Going, nothing noted as
 * paid and no ticket on file (any of them says you are sorted, and 0 is a ticket someone gave you) and not warned about for that date before.
 *
 * Two sittings on one evening are told apart by the plan's time. A plan with no
 * time, or a time the venue doesn't list, gets the sitting with fewest seats.
 */
export function selectScarce(plans, results, { today, warned } = {}) {
  const nights = (results ?? []).flatMap((r) => r?.events ?? [])
  const scarce = new Set(scarceNights(results))
  const out = []
  for (const plan of plans ?? []) {
    if (!plan.plannedDate || plan.plannedDate <= today || plan.going || plan.attended || plan.skipped || hasTicket(plan)) continue
    if (warned?.[keyOf(plan)]) continue
    const title = fold(plan.name)
    const place = fold(plan.place)
    const same = nights.filter((e) => {
      const venue = fold(e.place?.name ?? e.venue)
      return title && venue && e.date === plan.plannedDate && fold(e.title) === title && place.includes(venue)
    })
    const atTime = same.filter((e) => plan.plannedTime && e.time === plan.plannedTime)
    const night = (atTime.length ? atTime : same)
      .filter((e) => scarce.has(e))
      .sort((a, b) => a.seatsLeft - b.seatsLeft)[0]
    if (!night) continue
    out.push({
      key: keyOf(plan),
      name: plan.name,
      venue: night.place?.name ?? night.venue,
      date: night.date,
      time: night.time ?? null,
      seatsLeft: night.seatsLeft,
      link: night.ticketsUrl || night.link || plan.link || '',
    })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** What to remember once the email has gone, less the dates that have passed. */
export function rememberWarned(warned, scarce, today) {
  const kept = Object.entries(warned ?? {}).filter(([, date]) => date >= today)
  return Object.fromEntries([...kept, ...scarce.map((s) => [s.key, s.date])])
}
