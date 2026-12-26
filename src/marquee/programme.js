// Turning a flat list of showings into something worth reading.
//
// A cinema lists the same film six times and a theatre runs one production across
// a fortnight; rendering that as thirty rows is a worse version of the venue's own
// page. Marquee groups by PRODUCTION — venue + title — and nests the dates under
// it, which is also the unit you actually decide about ("do I want to see this?"
// long before "which night?").
//
// Pure — no React, no storage.

import { isActive } from './venues.js'
import { fold } from './findings.js'

/** Human labels for `venues.js`'s CATEGORIES vocabulary, in the fixed order the
 *  category filter row renders them — same order every time regardless of how
 *  many venues happen to be in each, so the row doesn't reshuffle as venues are
 *  added or paused. */
export const CATEGORY_LABEL = {
  play: 'Theatre',
  movie: 'Cinema',
  concert: 'Concert',
  art: 'Art',
  culture: 'Culture',
  event: 'Event',
}
export const CATEGORY_ORDER = Object.keys(CATEGORY_LABEL)

/** Free-text search across title and venue, diacritics and case folded through
 *  the same `fold` the dedupe matcher uses — "sperante" finds "speranțe". A
 *  blank query returns everything unfiltered rather than nothing, so an empty
 *  search box behaves like no search box at all. */
export function searchProductions(productions, query) {
  const q = fold(query)
  if (!q) return productions
  return productions.filter((p) => fold(p.title).includes(q) || fold(p.venue).includes(q))
}

// Saved is deliberately absent: it is not the app's to remember (see findings.js).
export const TRIAGE = { IGNORED: 'ignored' }

/** venue + title, folded — the identity of a production across its dates.
 *
 *  Unless the adapter says otherwise. A title identifies a show at almost every
 *  venue, but Filarmonica heads every chamber recital of the season "Recital
 *  cameral" and every choral night "Concert vocal-simfonic" — programme
 *  categories, not names — so four unrelated concerts arrived as one card
 *  wearing the first one's poster, price and link (§9.70). An adapter that
 *  knows its own titles aren't identities sets `productionKey` on the showing
 *  (shared.js's `digest`), and it takes the title's place here. The venue stays
 *  part of the id either way: keys are only ever unique within the reader that
 *  minted them. */
export function productionId(event) {
  return `${event.venue}::${event.productionKey || event.title}`.toLowerCase()
}

/** A production id, as a DOM id a "What changed" row can scroll to. Reuses
 *  findings.js's diacritic fold — `productionId` itself only lowercases, so
 *  "speranțe" would otherwise collapse to a run of hyphens instead of folding
 *  to "sperante" — and a clean id is also a valid CSS selector, which the
 *  flash-highlight styling wants to be able to target directly. */
export function domIdFor(id) {
  return `prod-${fold(id).replace(/\s+/g, '-')}`
}

/** Drop showings that are over: any from an earlier day, always, and today's
 *  whose start time has already passed, unless `keep` is set.
 *
 *  Earlier days matter because a check only runs when asked for: the programme
 *  on screen is the last check's, and a check from yesterday still holds
 *  yesterday's nights. Those are gone whatever the preference says — `keep` is
 *  about today's evening only.
 *
 *  A scan keeps the whole of today (dropping it server-side would make "nothing on"
 *  depend on the hour a check happened to run), so the decision of whether a 19:00
 *  concert is still worth showing at 19:30 belongs here, to a preference.
 *  Undated-time showings always survive — a cinema that prints no time might mean
 *  anything, and guessing would hide a real option. */
export function dropStarted(events, { now = new Date(), keep = false } = {}) {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  return (events ?? []).filter((e) => {
    if (e.date && e.date < today) return false
    return keep || !(e.date === today && e.time && e.time < clock)
  })
}

/** Group showings into productions, preserving date order within each and
 *  ordering productions by their soonest showing. */
export function toProductions(events) {
  const byId = new Map()
  for (const event of events ?? []) {
    const id = productionId(event)
    if (!byId.has(id)) {
      byId.set(id, {
        id,
        title: event.title,
        venue: event.venue,
        hall: event.hall ?? null,
        place: event.place ?? null,
        image: event.image ?? null,
        link: event.link ?? null,
        description: event.description ?? null,
        // Almost every venue is single-discipline, so this stays null and
        // `categoryFor` below falls back to the venue's own Category
        // Default — the one path every existing venue already uses. Only a
        // venue whose OWN page states a per-event kind (ARCUB's `.tags`)
        // ever sets this.
        category: event.category ?? null,
        productionKey: event.productionKey ?? null,
        showings: [],
      })
    }
    const production = byId.get(id)
    production.showings.push(event)
    // Fill in details from whichever showing happens to carry them.
    production.image ??= event.image ?? null
    production.link ??= event.link ?? null
    production.hall ??= event.hall ?? null
    production.description ??= event.description ?? null
    production.category ??= event.category ?? null
  }

  const out = [...byId.values()]
  for (const p of out) {
    p.showings.sort((a, b) => (a.date === b.date
      ? String(a.time ?? '').localeCompare(String(b.time ?? ''))
      : a.date.localeCompare(b.date)))
    p.firstDate = p.showings[0]?.date ?? null
    p.lastDate = p.showings[p.showings.length - 1]?.date ?? null
    // A production counts as buyable if ANY of its showings is: "sold out" should
    // mean the whole run is gone, not that one night is.
    p.anyOpen = p.showings.some((s) => s.ticketState === 'open')
    p.allSoldOut = p.showings.length > 0 && p.showings.every((s) => s.ticketState === 'sold-out')
    p.price = p.showings.find((s) => s.price != null)?.price ?? null
    // Free means the venue actually said so — every price it published for this
    // run is zero, and it published at least one. A run with no price at all is
    // NOT free, it is unpriced, and the two must not collapse: an unpriced
    // listing is the commonest state on some sources, and sweeping it in here
    // would make the facet useless. Deliberately stricter than `p.price === 0`,
    // which takes the first priced showing and would call a run free on the
    // strength of one gratis night among paid ones.
    const priced = p.showings.map((s) => s.price).filter((v) => v != null)
    p.free = priced.length > 0 && priced.every((v) => v === 0)
    // The TIGHTEST night still on sale — not a total across the run (§9.74).
    //
    // This was a sum, and a sum is the one arithmetic nobody can use: 119 seats
    // across two nights of "Două ore cu pauză" was 9 on the Sunday and 110 in
    // October, and you cannot buy a seat spread over both. Worse, it buried the
    // only urgent thing on the card — 119 reads roomy, and one of those nights
    // was nearly gone. The minimum says something you can act on, about a night
    // you can name.
    //
    // No all-or-nothing rule either, and that is the other thing the sum forced:
    // a total needs every night counted or it under-reports, while "9 left on
    // Sunday" is true whatever the reader knows about the other nights. Nights
    // without a count simply don't compete for tightest.
    const open = p.showings.filter((s) => s.ticketState === 'open')
    p.openCount = open.length
    const counted = open.filter((s) => typeof s.seatsLeft === 'number')
    const tightest = counted.length
      ? counted.reduce((worst, s) => (s.seatsLeft < worst.seatsLeft ? s : worst))
      : null
    p.seatsLeft = tightest ? tightest.seatsLeft : null
    // That night's own hall, so the share is measured against the room the
    // number came out of rather than against a fleet of rooms added together.
    p.seatsTotal = typeof tightest?.seatsTotal === 'number' ? tightest.seatsTotal : null
    // Which night it is, so a card with several can say so instead of implying
    // the whole run is nearly gone.
    p.seatsDate = tightest ? tightest.date : null
    p.seatsCounted = counted.length
  }
  return out.sort((a, b) => String(a.firstDate).localeCompare(String(b.firstDate)) || a.title.localeCompare(b.title, 'ro'))
}

/** A lookup from event key → what changed about it this scan, so a card can
 *  mark the specific showing (and itself) without every consumer re-walking
 *  `scan.changes`. Only `changes`, not the whole scan object, so a caller with
 *  no scan yet can pass `[]` rather than something conditional. */
export function changedKeyMap(changes) {
  const map = new Map()
  for (const c of changes ?? []) map.set(c.key, c.kind)
  return map
}

/** Most useful first — same priority `changes.js`'s own CHANGE ORDER uses for
 *  the "what changed" strip, so a card showing more than one kind of change
 *  (a run where one date opened and another sold out) leads with the one
 *  worth acting on. `cancelled` never appears here: by the time a card is
 *  rendered its showing still exists in THIS scan, so nothing on it can be the
 *  one that vanished. */
const CARD_CHANGE_ORDER = ['returned', 'tickets-opened', 'sold-out', 'new-event']

export function primaryChangeKind(production, changedKeys) {
  let best = null
  for (const showing of production.showings) {
    const kind = changedKeys.get(showing.key)
    if (!kind) continue
    if (!best || CARD_CHANGE_ORDER.indexOf(kind) < CARD_CHANGE_ORDER.indexOf(best)) best = kind
  }
  return best
}

/** The time a production's card is chronologically "about" on the day it's
 *  grouped under — the first showing that actually falls on `firstDate`.
 *  `showings` is sorted date-then-time (`toProductions`), and a production is
 *  only ever bucketed under its OWN first date, so that's always `showings[0]`
 *  — never a later date's time leaking in as this day's sort key. */
function leadTime(p) {
  return p.showings[0]?.time || null
}

/** Group productions by their first date, for a date-led feed. Within a day,
 *  ordered by showtime — the whole point on a busy day (a Sunday with three
 *  dozen productions reads as noise sorted by title, not as a schedule). A
 *  time-less showing (many cinemas print no time until closer to the date,
 *  and an exhibition or standing installation may never have one) sorts
 *  after every timed one rather than at an arbitrary alphabetical spot: an
 *  unknown time is not evidence of an early one. Ties — same showtime, or
 *  several time-less productions — fall back to title, so the order is
 *  stable across re-scans instead of reshuffling on every render. */
export function byDate(productions) {
  const days = new Map()
  for (const p of productions) {
    if (!days.has(p.firstDate)) days.set(p.firstDate, [])
    days.get(p.firstDate).push(p)
  }
  return [...days.entries()]
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
    .map(([date, items]) => ({
      date,
      productions: [...items].sort((a, b) => {
        const ta = leadTime(a)
        const tb = leadTime(b)
        if (ta && tb && ta !== tb) return ta.localeCompare(tb)
        if (ta && !tb) return -1
        if (!ta && tb) return 1
        return a.title.localeCompare(b.title, 'ro')
      }),
    }))
}

/** Every day in `dates` something is on, not only the days something begins: `also` holds the runs that
 *  began earlier and play that day too. So each day the week strip counts has a place to go to. */
export function withContinuing(days, productions, dates) {
  const byDay = new Map(days.map((d) => [d.date, d]))
  for (const date of dates) {
    const also = productions.filter((p) => p.firstDate < date && p.showings.some((s) => s.date === date))
    if (also.length) byDay.set(date, { date, productions: byDay.get(date)?.productions ?? [], also })
  }
  return [...byDay.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)))
}

/** Evening: any night with a start from 17:00. Weekend: any on a Saturday or a Sunday. */
export const WHEN = { evening: 'Evenings, from 17:00', weekend: 'At the weekend' }
export function fitsWhen(production, when) {
  return production.showings.some((s) => {
    if (when === 'evening') return Boolean(s.time) && s.time >= '17:00'
    const [y, m, d] = String(s.date).split('-').map(Number)
    return [0, 6].includes(new Date(y, m - 1, d).getDay())
  })
}

/** The day-section id a week-strip cell scrolls to — one id per calendar day,
 *  distinct from `domIdFor`'s per-PRODUCTION id (a "what changed" row jumps to
 *  one card; a week-strip cell jumps to a whole day's worth). */
export function domIdForDay(date) {
  return `day-${date}`
}

/**
 * How many distinct PRODUCTIONS have at least one showing on each of `days`.
 *
 * Deliberately not `byDate`'s grouping (which only ever counts a production
 * on its FIRST date): a run spanning several nights should light up every one
 * of them in the strip, not only the night it opens — "am I free Thursday,
 * and is anything on?" is a question about that specific night, not about
 * which productions happen to start there.
 */
export function densityForDays(productions, days, folded = () => false) {
  return days.map((date) => {
    const on = (productions ?? []).filter((p) => p.showings.some((s) => s.date === date))
    const kept = on.filter(folded).length
    return { date, count: on.length - kept, kept }
  })
}

/** A production's own category if its adapter could read one (ARCUB's own
 *  `.tags`), otherwise its venue's single `Category Default` — the fallback
 *  every other, single-discipline venue already relies on entirely. One
 *  function, so every caller that needs "what category IS this" (the filter
 *  below, `categoriesInUse`, the save draft in wanderlist.js) answers it the
 *  same way rather than three places quietly disagreeing. */
export function categoryFor(production, venueCategoryMap) {
  return production?.category ?? venueCategoryMap?.get(production?.venue) ?? null
}

/** Apply the user's triage, category, venue and hall filters.
 *
 *  Ignoring is per PRODUCTION and permanent, including future dates — the point of
 *  ignoring a film is never hearing about it again, not hearing about it again on
 *  Thursday.
 *
 *  `category` and `hall` are resolved through `categoryFor`/`venueCategory` — a
 *  Map from venue name to its `Category Default` — because most productions
 *  carry only their venue's NAME, not a category of their own; the category
 *  lives on the venue row instead, UNLESS the production's own adapter could
 *  read one directly (ARCUB). A `hall` filter without a `venue` filter would
 *  mix halls across unrelated venues (Sala Mare at Ateneul next to Sala Mare
 *  at Unteatru), so it is only meaningful, and only ever applied by the UI,
 *  once a single venue is already chosen. */
export function visibleProductions(productions, { triage = {}, venue = null, category = null, hall = null, venueCategory = new Map(), hideIgnored = true, hideSoldOut = false, hideKept = false } = {}) {
  return productions.filter((p) => {
    if (venue && p.venue !== venue) return false
    if (category && categoryFor(p, venueCategory) !== category) return false
    if (hall && p.hall !== hall) return false
    if (hideIgnored && triage[p.id] === TRIAGE.IGNORED) return false
    // A run counts as sold out only when EVERY date is — hiding a production with
    // one night still on sale would hide the thing you wanted.
    if (hideSoldOut && p.allSoldOut) return false
    // Same logic as sold-out: only once EVERY date of the run is already in
    // Wanderlist. A production with one night kept and others still undecided
    // is still something to see here, not clutter to hide.
    if (hideKept && p.savedAll) return false
    return true
  })
}

/** name → category, for the lookup `visibleProductions` needs — built once from
 *  the venue list rather than every production carrying its own copy. */
export function venueCategoryMap(venues) {
  return new Map((venues ?? []).map((v) => [v.name, v.category]))
}

/** Which categories are actually in play, in `CATEGORY_ORDER` — so the category
 *  filter row only ever shows options with something behind them, and never
 *  reshuffles as venues are added, paused or removed.
 *
 *  Every active venue's own default always counts, `productions` or not — a
 *  single-discipline venue between seasons (nothing currently on) must not
 *  make its category chip disappear, which is why this isn't driven by
 *  current productions alone. `productions` (optional; every EXISTING call
 *  site still works without it) is unioned in on top, so an interdisciplinary
 *  venue like ARCUB additionally surfaces every category its CURRENT
 *  programme actually spans, not only the one category its venue row
 *  defaults to. */
export function categoriesInUse(venues, productions = []) {
  const vcMap = venueCategoryMap(venues)
  const present = new Set((venues ?? []).map((v) => v.category))
  for (const p of productions) present.add(categoryFor(p, vcMap))
  return CATEGORY_ORDER.filter((c) => present.has(c))
}

/** The venues that belong under one category — the second level of the
 *  Programme's filter cascade, and the whole reason it can be trusted: a
 *  venue list shown under "Theatre" must contain theatres and nothing else.
 *  It used to expand to EVERY active venue the moment one was selected, so
 *  the app cheerfully listed three cinemas under a "Theatre ›" breadcrumb
 *  (MARQUEE.md §9.60).
 *
 *  A venue qualifies two ways, and it needs both halves. Its own
 *  `Category Default` counts, so a single-discipline venue with nothing on
 *  this week still appears under its own category rather than vanishing
 *  between seasons — the same reasoning `categoriesInUse` applies one level
 *  up. And a venue with a CURRENT production tagged with this category
 *  counts too, whatever its default says: without that half, picking
 *  "Theatre" would never show ARCUB, whose venue row defaults to `event`,
 *  even on a week it is running a play.
 *
 *  No category (the "All" chip) means no narrowing — every venue passed in. */
export function venuesForCategory(venues, productions, category, venueCategory = venueCategoryMap(venues)) {
  if (!category) return venues ?? []
  return (venues ?? []).filter((v) => v.category === category
    || (productions ?? []).some((p) => p.venue === v.name && categoryFor(p, venueCategory) === category))
}

/** The distinct halls among a venue's own visible productions — the second-tier
 *  filter only makes sense, and is only ever shown, once a single venue is
 *  selected. A venue with one hall (or none named at all) yields an empty list,
 *  so the row simply doesn't render rather than showing a single, pointless chip. */
export function hallsInUse(productions, venueName) {
  const halls = new Set(
    productions.filter((p) => p.venue === venueName && p.hall).map((p) => p.hall),
  )
  return halls.size > 1 ? [...halls].sort((a, b) => a.localeCompare(b, 'ro')) : []
}

/** The venues a scan should ask about: active, with a reader, and (when the user
 *  has narrowed the view) not filtered out. Wraps `scannable` so the endpoint
 *  payload is built in exactly one place.
 *
 *  `category` rides along even though nothing in the UI needs it: the endpoint
 *  uses it to pick each venue's horizon (see api/_lib/marquee/scan.js's
 *  `horizonFor` — cinemas get 10 days, everything else the full 120). */
export function scanPayload(venues) {
  return (venues ?? [])
    .filter((v) => isActive(v) && v.url && v.adapter && v.adapter !== 'unsupported')
    .map((v) => ({ id: v.id, name: v.name, url: v.url, adapter: v.adapter, config: v.config ?? null, category: v.category ?? null }))
}

/** Venues the LAST check could not read, by venue name — the same
 *  `status !== 'ok' && status !== 'empty'` rule `Programme.jsx`'s Trouble
 *  strip already applies, shared so the Venues tab marks exactly the rows
 *  that strip is complaining about rather than re-deriving it from the
 *  `Last result` text. A venue the check didn't cover (paused, or added
 *  since) is simply absent: unknown is not the same as fine. */
/** What the last check did with each venue's detail cache, by venue name.
 *
 *  Same shape and same rule as `troubleByVenue` below: a venue the check didn't
 *  cover is absent rather than zeroed, because unknown is not the same as "read
 *  nothing". Venues whose reader caches nothing at all (eventbook, oveit,
 *  iabilet, excelsior — see detailCache.js's rule) report no `cache` at all and
 *  are absent too, so the Venues tab stays quiet about them instead of printing
 *  a meaningless "0 from cache, 0 fetched fresh".
 *
 *  This exists because the question "did the cache actually do anything?" was,
 *  for two days, answerable only by tracing code and querying Vercel — while
 *  the scan itself knew the answer and discarded it (§9.79). */
export function cacheByVenue(scanned) {
  const map = new Map()
  for (const v of scanned ?? []) {
    if (v?.cache) map.set(v.venue, v.cache)
  }
  return map
}

export function troubleByVenue(scanned) {
  const map = new Map()
  for (const v of scanned ?? []) {
    if (v && v.status !== 'ok' && v.status !== 'empty') {
      map.set(v.venue, { status: v.status, detail: v.detail ?? null })
    }
  }
  return map
}
