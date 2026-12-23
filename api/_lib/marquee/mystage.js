// mystage.ro venue pages — Teatrul Unteatru today, any future mystage.ro venue
// the same way (one adapter per SITE, same rule as eventbook/iabilet).
//
// A new rung, not in MARQUEE.md's original three: every mystage venue page is
// server-rendered Next.js (`getServerSideProps`, not the client-only bailout
// Filarmonica's Next app hits — see MARQUEE.md §3) that embeds the FULL event
// model as JSON inside `<script id="__NEXT_DATA__">`. Not schema.org, but the
// same idea and, here, richer: title, date, time, hall, ticket availability
// AND a poster all arrive in that one blob — no HTML table-walking, no
// follow() hop for a poster the way Excelsior and TNB need.
//
// **A page lists every show's id and describes only the first ten** (§9.107).
// The rest are described on mystage's public catalogue, `/locatii`, which names
// every upcoming show on the platform without its seats; `nextPage` reads it when
// ids are left over, and `enrich` reads those shows' own pages for the seats.
// mystage's private API could answer both and is not used: robots.txt refuses it.
//
// **An organiser's page reads the same way** (`/organizatori/<slug>-<id>`): a
// company with no hall of its own, so each show also carries `place`, the theatre
// it is really in.
//
// mystage's real page slugs aren't in this JSON (only the numeric event id
// is) — but the site's own routing only keys on the trailing id, any slug
// text before it is decorative (`/spectacole/x-3385` resolves exactly like
// `/spectacole/masacrul-3385`), so a slug built from the title here is a real,
// working link even though it may not byte-match mystage's own generator.

import { TICKET, makeEvent, parseTime, slug } from './shared.js'

const NEXT_DATA = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/

const CATALOGUE_URL = 'https://www.mystage.ro/locatii'
const CATALOGUE = 'catalogue'
const PRODUCTION = 'production'

/** How many shows' own pages one round of `enrich` may ask for, soonest first. */
const MAX_PRODUCTIONS = 8

/** The page's own data model, or null for anything that isn't a mystage page. */
function pageProps(html) {
  const match = NEXT_DATA.exec(html ?? '')
  if (!match) return null
  try {
    return JSON.parse(match[1])?.props?.pageProps ?? null
  } catch {
    return null
  }
}

const list = (value) => (Array.isArray(value) ? value : [])

/** The raw event list embedded in a mystage venue page, or `[]` for anything
 *  that isn't one. Exported because mystage is now read in two different
 *  roles: as a venue's own programme (this adapter), and as a SECONDARY
 *  ticketing source joined onto a venue read elsewhere (metropolis.js, §9.62).
 *  One reader, so the two can never drift apart on what a mystage page says. */
export function mystageEvents(html) {
  return list(pageProps(html)?.initialEvents)
}

/** The ids a page lists and does not describe. */
function leftOver(page) {
  const props = pageProps(page?.body)
  const described = new Set(list(props?.initialEvents).map((e) => String(e.id)))
  return list(props?.eventIds).map(String).filter((id) => !described.has(id))
}

/** The left-over shows, soonest first, as far as the pages read so far describe
 *  them: the catalogue for what and when, any page naming the same night for its
 *  seats. `seating` stays undefined where nothing has said. */
function furtherEvents(pages) {
  const wanted = new Set(leftOver(pages[0]))
  if (!wanted.size) return []
  const seats = new Map()
  const about = new Map()
  const described = [
    ...mystageEvents(pages[0]?.body),
    ...pages.filter((p) => p.tag === PRODUCTION).map((p) => pageProps(p.body)?.fetchedEvent).filter(Boolean),
  ]
  for (const event of described) {
    about.set(String(event.eventId), event.description ?? null)
    for (const night of [event, ...list(event.otherDates)]) {
      seats.set(String(night.id), { seating: night.seating, price: night.price })
    }
  }
  return pages.filter((p) => p.tag === CATALOGUE)
    .flatMap((p) => list(pageProps(p.body)?.events))
    .filter((e) => wanted.has(String(e.id)))
    .map((e) => ({ ...e, description: about.get(String(e.eventId)) ?? null, ...seats.get(String(e.id)) }))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
}

/** The hall, or null where mystage only repeats the venue or prints "-". The
 *  venue page calls it `hall` and the catalogue `hallName`. */
function hallOf(venue) {
  const hall = String(venue?.hall ?? venue?.hallName ?? '').trim()
  if (!hall || hall === '-' || /^acces general$/i.test(hall)) return null
  if (slug(venue?.name).includes(slug(hall))) return null
  return /^sala\b/i.test(hall) ? hall : `Sala ${hall}`
}

/**
 * Tickets and price for one mystage event — the §9.47 rule, in one place.
 *
 * `isAvailable` looked like the obvious signal, but it reads `true` on every
 * event on a venue page checked live (2026-08-27) — including three with zero
 * seats in every category and a placeholder `price.min.value: 0`, one of them
 * "MASS" showing a TICKETS chip in the app with none actually on sale. It is
 * not a per-event flag worth trusting; the seating map is. Summed availability
 * across every category tells the truth mystage's own page acts on (it is what
 * renders "Momentan nu sunt bilete disponibile" there), and a real price
 * alongside zero seats is what actually being sold out looks like.
 *
 * **So is a hall with seats and none left, price or no price** (§9.107). mystage
 * takes the price off a category once it is gone, so De Profundis, four nights
 * its own page labels "Sold Out", read as "no tickets listed" and could not be
 * watched. A night not on sale yet can look the same, and mystage labels that
 * "Sold Out" too; when it opens, the change is reported either way.
 */
export function mystageTicketing(event) {
  const price = Number(event?.price?.min?.value)
  const hasPrice = Number.isFinite(price) && price > 0
  const categories = Object.values(event?.seating ?? {})
  const house = categories.reduce((sum, cat) => sum + (Number(cat?.total) || 0), 0)
  const seatsAvailable = categories.reduce((sum, cat) => sum + (Number(cat?.available) || 0), 0)

  // The same map, read for the OTHER number it has been carrying all along
  // (§9.73): `total` beside `available`, per category. Only the categories a
  // buyer can actually choose — one with no price of its own is the same
  // not-on-sale allocation §9.47 found reading `true` on `isAvailable` with
  // nothing behind it, and counting its seats would report a house as fuller
  // or emptier than the one being sold.
  const sellable = categories.filter((cat) => Number(cat?.price) > 0)
  const seatsLeft = sellable.reduce((sum, cat) => sum + (Number(cat?.available) || 0), 0)
  const seatsTotal = sellable.reduce((sum, cat) => sum + (Number(cat?.total) || 0), 0)

  return {
    price: hasPrice ? price : null,
    seatsAvailable,
    // Null rather than zero where there is nothing sellable to count: a
    // showing with no priced category is not an empty house, it is a house
    // that is not being sold yet.
    seatsLeft: seatsTotal > 0 ? seatsLeft : null,
    seatsTotal: seatsTotal > 0 ? seatsTotal : null,
    ticketState: seatsAvailable > 0 ? TICKET.OPEN : hasPrice || house > 0 ? TICKET.SOLD_OUT : TICKET.NONE,
  }
}

/** mystage's real page slugs aren't in this JSON (only the numeric event id
 *  is) — but the site's own routing keys on the trailing id alone, any slug
 *  text before it being decorative (`/spectacole/x-3385` resolves exactly like
 *  `/spectacole/masacrul-3385`), so a slug built from the title here is a
 *  real, working link even though it may not byte-match mystage's own. */
export function mystageLink(event) {
  return event?.eventId ? `https://www.mystage.ro/spectacole/${slug(event.title)}-${event.eventId}` : null
}

export default {
  id: 'mystage',
  label: 'mystage.ro venue page',
  rung: 'embedded-json',
  // Unteatru itself runs only a handful of productions at once — a quiet
  // stretch is a real answer at a venue this size, not a broken reader.
  minItems: 1,

  requests: (venue) => [{ url: venue.url }],

  nextPage: (page) => (page?.tag !== CATALOGUE && leftOver(page).length
    ? { url: CATALOGUE_URL, tag: CATALOGUE }
    : null),

  isListingPage: (page) => list(pageProps(page?.body)?.events).length > 0,

  /** The seats of the shows the page did not describe, off their own pages. */
  enrich(pages) {
    const urls = furtherEvents(pages).filter((e) => !e.seating).map(mystageLink).filter(Boolean)
    const asked = new Set(pages.map((p) => p.url))
    return [...new Set(urls)].filter((url) => !asked.has(url)).slice(0, MAX_PRODUCTIONS)
      .map((url) => ({ url, tag: PRODUCTION }))
  },

  parse(pages, { venue } = {}) {
    const events = [...mystageEvents(pages[0]?.body), ...furtherEvents(pages)]
    const touring = /\/organizatori\//.test(venue?.url ?? '')

    return events.map((e) => {
      const date = typeof e.date === 'string' ? e.date.slice(0, 10) : null
      const hall = hallOf(e.venue)
      const link = mystageLink(e)
      const place = touring && e.venue?.name
        ? { id: String(e.venue.id ?? ''), name: e.venue.name, address: [e.venue.address, e.venue.city].filter(Boolean).join(', ') || null }
        : null

      // The §9.47 rule and the §9.73 counts, both out of `mystageTicketing`
      // above rather than copied here — this parse and metropolis.js's
      // secondary read the same seating map and must not drift on what it
      // means.
      const ticketing = mystageTicketing(e)

      return makeEvent({
        venue: venue.name,
        title: e.title,
        date,
        time: parseTime(e.time),
        hall: place ? [place.name, hall].filter(Boolean).join(', ') : hall,
        place,
        link,
        image: e.images?.[0] ?? null,
        ticketState: ticketing.ticketState,
        price: ticketing.price,
        // mystage IS Unteatru's own box office, so its seating map is the
        // house — which is what makes a count reportable here and NOT for
        // Metropolis, where the same feed sells one allocation of a room it
        // does not own (metropolis.js says why at more length).
        seatsLeft: ticketing.ticketState === TICKET.OPEN ? ticketing.seatsLeft : null,
        seatsTotal: ticketing.ticketState === TICKET.OPEN ? ticketing.seatsTotal : null,
        // Already plain prose in the JSON — no extraction needed, unlike
        // every HTML-based reader here.
        description: e.description ?? null,
      })
    }).filter(Boolean)
  },
}
