import { describe, it, expect } from 'vitest'
import { diff, toSnapshot, sortChanges, summarize, CHANGE, CHANGE_LABEL, CHANGE_CHIP_LABEL, changeSignature, undismissedChanges } from './changes.js'
import {
  toProductions, byDate, visibleProductions, searchProductions, productionId, domIdFor, scanPayload,
  changedKeyMap, primaryChangeKind, TRIAGE, venueCategoryMap, categoriesInUse, hallsInUse, CATEGORY_LABEL,
} from './programme.js'
import { normalizeVenue } from './venues.js'
import { formatDay, formatRun, formatPrice, formatSeatsLeft, formatSeatsOf, seatsAreScarce, SEATS_SCARCE } from './format.js'

const NOW = new Date('2026-08-26T09:00:00')

const event = (over = {}) => ({
  key: 'excelsior:2026-09-23T20:00:tomcat',
  venue: 'Teatrul Excelsior',
  title: 'Tomcat',
  date: '2026-09-23',
  time: '20:00',
  ticketState: 'none',
  hall: null,
  link: null,
  image: null,
  price: null,
  ...over,
})

/** A scan snapshot, plus the venues that actually answered. */
const snap = (events, answered = ['Teatrul Excelsior']) => ({
  ...toSnapshot(events, '2026-08-26T09:00:00.000Z'),
  answeredVenues: answered,
})

describe('diff', () => {
  it('says nothing on a first scan — a baseline is not news', () => {
    // Every event is technically "new" here; reporting 200 of them tells you
    // nothing, so the first scan establishes the baseline silently.
    const result = diff(null, snap([event()]), { now: NOW })
    expect(result).toEqual({ hadSnapshot: false, changes: [] })
  })

  it('reports an event that was not there before', () => {
    const before = snap([event()])
    const after = snap([event(), event({ key: 'k2', title: 'Metamorfoza', date: '2026-09-24' })])
    const { changes } = diff(before, after, { now: NOW })
    expect(changes).toHaveLength(1)
    expect(changes[0]).toMatchObject({ kind: CHANGE.NEW, title: 'Metamorfoza' })
  })

  it('reports tickets going on sale — the change worth acting on', () => {
    const before = snap([event({ ticketState: 'none' })])
    const after = snap([event({ ticketState: 'open' })])
    const { changes } = diff(before, after, { now: NOW })
    expect(changes).toHaveLength(1)
    expect(changes[0].kind).toBe(CHANGE.TICKETS_OPENED)
  })

  it('reports a night selling out', () => {
    const { changes } = diff(snap([event({ ticketState: 'open' })]), snap([event({ ticketState: 'sold-out' })]), { now: NOW })
    expect(changes[0].kind).toBe(CHANGE.SOLD_OUT)
  })

  it('says nothing when nothing moved', () => {
    const before = snap([event({ ticketState: 'open' })])
    expect(diff(before, before, { now: NOW }).changes).toEqual([])
  })

  it('reports a future event that vanished from a venue that answered', () => {
    const { changes } = diff(snap([event()]), snap([]), { now: NOW })
    expect(changes).toHaveLength(1)
    expect(changes[0].kind).toBe(CHANGE.CANCELLED)
  })

  it('never calls an event cancelled when its venue did not answer', () => {
    // The failure this prevents: one throttled venue empties the app, every event
    // is reported cancelled, and the next scan reports them all as brand new.
    const { changes } = diff(snap([event()]), snap([], []), { now: NOW })
    expect(changes).toEqual([])
  })

  it('does not call a past event cancelled — it simply happened', () => {
    const past = event({ key: 'past', date: '2026-08-01' })
    const { changes } = diff(snap([past]), snap([]), { now: NOW })
    expect(changes).toEqual([])
  })

  it('reports a re-listed event as new again rather than staying silent', () => {
    const before = snap([])
    const after = snap([event()])
    expect(diff(before, after, { now: NOW }).changes[0].kind).toBe(CHANGE.NEW)
  })

  it('orders what you can act on above what you can only know', () => {
    const changes = sortChanges([
      { kind: CHANGE.NEW, date: '2026-09-01' },
      { kind: CHANGE.SOLD_OUT, date: '2026-09-01' },
      { kind: CHANGE.TICKETS_OPENED, date: '2026-09-05' },
      { kind: CHANGE.CANCELLED, date: '2026-09-02' },
    ])
    expect(changes.map((c) => c.kind)).toEqual([
      CHANGE.TICKETS_OPENED, CHANGE.CANCELLED, CHANGE.SOLD_OUT, CHANGE.NEW,
    ])
  })
})

describe('summarize', () => {
  it('counts events and sold-out nights', () => {
    expect(summarize({ status: 'ok', events: [event({ ticketState: 'sold-out' }), event({ key: 'b' })] }))
      .toBe('2 events · 1 sold out')
    expect(summarize({ status: 'empty', events: [] })).toBe('nothing upcoming')
  })

  it('passes a failure’s own words through rather than a count', () => {
    expect(summarize({ status: 'parser-broken', detail: 'Markup changed.', events: [] })).toBe('Markup changed.')
  })
})

describe('changeSignature / undismissedChanges', () => {
  const opened = { kind: CHANGE.TICKETS_OPENED, key: 'excelsior:2026-09-23T20:00:tomcat', venue: 'Teatrul Excelsior', title: 'Tomcat' }
  const soldOut = { kind: CHANGE.SOLD_OUT, key: 'excelsior:2026-09-23T20:00:tomcat', venue: 'Teatrul Excelsior', title: 'Tomcat' }

  it('signs a change by kind and key, not just key — the same event can carry two different changes', () => {
    expect(changeSignature(opened)).not.toBe(changeSignature(soldOut))
    expect(changeSignature(opened)).toBe('tickets-opened:excelsior:2026-09-23T20:00:tomcat')
  })

  it('filters out anything already dismissed, leaving genuinely new entries', () => {
    const dismissed = [changeSignature(opened)]
    expect(undismissedChanges([opened, soldOut], dismissed)).toEqual([soldOut])
  })

  it('is a no-op with nothing dismissed yet, and never throws on a missing scan', () => {
    expect(undismissedChanges([opened], [])).toEqual([opened])
    expect(undismissedChanges(undefined, ['x'])).toEqual([])
  })
})

describe('productions', () => {
  const events = [
    event({ key: 'a', title: 'Metamorfoza', date: '2026-09-24', time: '19:00', ticketState: 'open' }),
    event({ key: 'b', title: 'Metamorfoza', date: '2026-09-26', time: '15:00', ticketState: 'sold-out' }),
    event({ key: 'c', title: 'Tomcat', date: '2026-09-23', time: '17:00', ticketState: 'sold-out' }),
    event({ key: 'd', title: 'Tomcat', date: '2026-09-23', time: '20:00', ticketState: 'open' }),
  ]
  const productions = toProductions(events)

  it('collapses a run into one card with its dates nested', () => {
    expect(productions).toHaveLength(2)
    expect(productions.map((p) => p.title)).toEqual(['Tomcat', 'Metamorfoza'])
    expect(productions[0].showings).toHaveLength(2)
  })

  it('orders productions by their soonest showing, and showings within by time', () => {
    expect(productions[0].firstDate).toBe('2026-09-23')
    expect(productions[0].showings.map((s) => s.time)).toEqual(['17:00', '20:00'])
  })

  it('treats a run as buyable when any night is, and sold out only when all are', () => {
    // "Sold out" on a card must mean the run is gone, not that one night is —
    // otherwise a production with tickets left looks unavailable.
    expect(productions[0].anyOpen).toBe(true)
    expect(productions[0].allSoldOut).toBe(false)
    const allGone = toProductions([events[2], { ...events[3], ticketState: 'sold-out' }])
    expect(allGone[0].allSoldOut).toBe(true)
  })

  it('reports the TIGHTEST night still on sale, never a total (§9.74)', () => {
    // A sum is the one arithmetic nobody can use — you cannot buy a seat spread
    // across two nights — and it hid the urgent night behind a roomy-looking
    // number. The minimum is a statement about one night, and `seatsDate` says
    // which. A sold-out night is not on sale and does not compete.
    const run = toProductions([
      event({ key: 'a', title: 'Mickey Mouse', date: '2026-09-10', time: '17:00', ticketState: 'open', seatsLeft: 2, seatsTotal: 100 }),
      event({ key: 'b', title: 'Mickey Mouse', date: '2026-09-10', time: '20:00', ticketState: 'sold-out', seatsLeft: null }),
      event({ key: 'c', title: 'Mickey Mouse', date: '2026-09-11', time: '17:00', ticketState: 'open', seatsLeft: 3, seatsTotal: 40 }),
    ])
    expect(run[0].seatsLeft).toBe(2)
    expect(run[0].seatsDate).toBe('2026-09-10')
    // That night's own hall, not every hall added together.
    expect(run[0].seatsTotal).toBe(100)
    expect(run[0].openCount).toBe(2)
  })

  it('still answers when one buyable night was never counted', () => {
    // The old all-or-nothing rule existed because a partial TOTAL under-reports.
    // "2 left on the 10th" is true whatever the 11th turns out to hold, so an
    // uncounted night simply doesn't compete for tightest.
    const run = toProductions([
      event({ key: 'a', title: 'Mickey Mouse', date: '2026-09-10', time: '17:00', ticketState: 'open', seatsLeft: 2 }),
      event({ key: 'c', title: 'Mickey Mouse', date: '2026-09-11', time: '17:00', ticketState: 'open', seatsLeft: null }),
    ])
    expect(run[0].seatsLeft).toBe(2)
    expect(run[0].seatsDate).toBe('2026-09-10')
    expect(run[0].seatsCounted).toBe(1)
  })

  it('gives a run with nothing on sale no count at all, rather than zero', () => {
    // Zero would claim a sold-out house we never measured.
    expect(productions.find((p) => p.title === 'Metamorfoza')).toBeDefined()
    const gone = toProductions([event({ key: 'a', ticketState: 'sold-out', seatsLeft: null })])
    expect(gone[0].seatsLeft).toBeNull()
    expect(gone[0].openCount).toBe(0)
  })

  it('calls a run free only when the venue priced every one of its dates at zero', () => {
    // "0 lei (Acces pe bază de bilet cu valoare 0)" is what eventbook prints
    // for a genuinely free showing — free entry, ticket still required.
    const free = toProductions([
      event({ key: 'a', title: 'Film românesc', date: '2026-09-09', price: 0 }),
      event({ key: 'b', title: 'Film românesc', date: '2026-09-10', price: 0 }),
    ])
    expect(free[0].free).toBe(true)
  })

  it('does not call an UNPRICED run free — that is unknown, not zero', () => {
    // The distinction the facet lives or dies on: several sources publish no
    // price at all, and sweeping those in would make "Free" mean nothing.
    const unpriced = toProductions([event({ key: 'a', price: null })])
    expect(unpriced[0].free).toBe(false)
  })

  it('does not call a run free on the strength of one gratis night among paid ones', () => {
    // `p.price` takes the first priced showing and would say 0 here.
    const mixed = toProductions([
      event({ key: 'a', title: 'Mixed', date: '2026-09-09', price: 0 }),
      event({ key: 'b', title: 'Mixed', date: '2026-09-10', price: 40 }),
    ])
    expect(mixed[0].price).toBe(0)
    expect(mixed[0].free).toBe(false)
  })

  it('keeps the same title at different venues apart', () => {
    const two = toProductions([event({ key: 'x' }), event({ key: 'y', venue: 'Club Control' })])
    expect(two).toHaveLength(2)
    expect(productionId(event())).not.toBe(productionId(event({ venue: 'Club Control' })))
  })

  it('groups into days for the feed', () => {
    const days = byDate(productions)
    expect(days.map((d) => d.date)).toEqual(['2026-09-23', '2026-09-24'])
  })

  it('hides an ignored production, including its future dates', () => {
    const triage = { [productions[0].id]: TRIAGE.IGNORED }
    expect(visibleProductions(productions, { triage }).map((p) => p.title)).toEqual(['Metamorfoza'])
  })

  it('filters to one venue', () => {
    const mixed = toProductions([event({ key: 'x' }), event({ key: 'y', venue: 'Club Control', title: 'Gig' })])
    expect(visibleProductions(mixed, { venue: 'Club Control' }).map((p) => p.title)).toEqual(['Gig'])
  })

  it('filters to one category, resolved through venueCategory since a production only knows its venue by name', () => {
    const mixed = toProductions([
      event({ key: 'x', venue: 'Teatrul Excelsior', title: 'Play' }),
      event({ key: 'y', venue: 'Cinema Union', title: 'Film' }),
    ])
    const venueCategory = new Map([['Teatrul Excelsior', 'play'], ['Cinema Union', 'movie']])
    expect(visibleProductions(mixed, { category: 'movie', venueCategory }).map((p) => p.title)).toEqual(['Film'])
  })

  it('filters to one hall', () => {
    const mixed = toProductions([
      event({ key: 'x', hall: 'Sala Atelier', title: 'A' }),
      event({ key: 'y', hall: 'Sala Studio', title: 'B' }),
    ])
    expect(visibleProductions(mixed, { hall: 'Sala Studio' }).map((p) => p.title)).toEqual(['B'])
  })

  it('hides a kept production only once EVERY date of its run is already saved', () => {
    const partiallyKept = { id: 'p1', title: 'Partially kept', venue: 'X', savedAll: false }
    const fullyKept = { id: 'p2', title: 'Fully kept', venue: 'X', savedAll: true }
    const untouched = { id: 'p3', title: 'Untouched', venue: 'X', savedAll: false }
    const visible = visibleProductions([partiallyKept, fullyKept, untouched], { hideKept: true })
    expect(visible.map((p) => p.title)).toEqual(['Partially kept', 'Untouched'])
  })
})

describe('venueCategoryMap / categoriesInUse / hallsInUse', () => {
  const venues = [
    { name: 'Teatrul Excelsior', category: 'play' },
    { name: 'Teatrul Național București', category: 'play' },
    { name: 'Cinema Union', category: 'movie' },
  ]

  it('maps each venue name to its own category', () => {
    const map = venueCategoryMap(venues)
    expect(map.get('Cinema Union')).toBe('movie')
    expect(map.get('Teatrul Excelsior')).toBe('play')
  })

  it('lists only categories actually present, in a fixed order', () => {
    // The venues here list 'movie' last, but CATEGORY_ORDER (via CATEGORY_LABEL)
    // is what decides the order, not array position — 'play' sorts first there
    // regardless of how the venues happen to be listed.
    expect(categoriesInUse(venues)).toEqual(['play', 'movie'])
    expect(categoriesInUse([{ category: 'play' }])).toEqual(['play'])
    expect(CATEGORY_LABEL.movie).toBe('Cinema')
  })

  it('finds halls only for the one venue asked about, and only when it has more than one', () => {
    const productions = toProductions([
      event({ key: 'a', venue: 'Teatrul Național București', hall: 'Sala Atelier', title: 'A' }),
      event({ key: 'b', venue: 'Teatrul Național București', hall: 'Sala Studio', title: 'B' }),
      event({ key: 'c', venue: 'Teatrul Excelsior', hall: null, title: 'C' }),
    ])
    expect(hallsInUse(productions, 'Teatrul Național București')).toEqual(['Sala Atelier', 'Sala Studio'])
    // Excelsior has only one production and no named hall at all — nothing to
    // filter by, so the row must not render a single pointless chip.
    expect(hallsInUse(productions, 'Teatrul Excelsior')).toEqual([])
    expect(hallsInUse(productions, 'Nonexistent Venue')).toEqual([])
  })
})

describe('formatting', () => {
  it('names the near days rather than dating them', () => {
    expect(formatDay('2026-08-26', { now: NOW })).toBe('Tonight')
    // A whole-day label with no one showing behind it keeps "Tonight"; a
    // specific matinee does not. "Tonight 11:00" on a date button is the kind
    // of small, confident inaccuracy that erodes trust in everything else.
    expect(formatDay('2026-08-26', { now: NOW, time: '11:00' })).toBe('Today')
    expect(formatDay('2026-08-26', { now: NOW, time: '20:00' })).toBe('Tonight')
    expect(formatDay('2026-08-27', { now: NOW, time: '11:00' })).toBe('Tomorrow')
    expect(formatDay('2026-08-27', { now: NOW })).toBe('Tomorrow')
    expect(formatDay('2026-08-29', { now: NOW })).toBe('Saturday')
    expect(formatDay('2026-09-23', { now: NOW })).toMatch(/23 Sep/)
  })

  it('speaks backwards about the last scan', () => {
    expect(formatDay('2026-08-25', { now: NOW, relative: true })).toBe('yesterday')
    expect(formatDay('2026-08-26', { now: NOW, relative: true })).toBe('earlier today')
    expect(formatDay('2026-08-01', { now: NOW, relative: true })).toBe('on 1 Aug')
  })

  it('describes a run by its shape', () => {
    const [tomcat, meta] = toProductions([
      event({ key: 'c', title: 'Tomcat', date: '2026-09-23', time: '17:00' }),
      event({ key: 'a', title: 'Metamorfoza', date: '2026-09-24' }),
      event({ key: 'b', title: 'Metamorfoza', date: '2026-09-26' }),
    ])
    expect(formatRun(tomcat)).toMatch(/17:00/)
    expect(formatRun(meta)).toMatch(/^2 dates ·/)
  })

  it('never claims a range for two showings on the same calendar date', () => {
    // A real bug: two Club Control showings both on 2026-09-03 (different
    // times) rendered as "2 dates · Thu 3 Sept – 3 Sept" — a range with
    // nothing to span, and not really two dates either.
    const [sameDay] = toProductions([
      event({ key: 'x', title: 'Two Wrongs', date: '2026-09-03', time: '20:00' }),
      event({ key: 'y', title: 'Two Wrongs', date: '2026-09-03', time: '22:00' }),
    ])
    const label = formatRun(sameDay)
    expect(label).toMatch(/^2 showings ·/)
    expect(label).not.toContain('–')
    expect(label).not.toMatch(/dates/)
  })

  it('says Free rather than 0 lei, and nothing at all for an unknown price', () => {
    expect(formatPrice(0)).toBe('Free')
    expect(formatPrice(50)).toBe('50 lei')
    expect(formatPrice(null)).toBeNull()
  })
})

describe('formatSeatsLeft — the correction to a binary buy button (§9.68)', () => {
  it('names a single ticket explicitly', () => {
    expect(formatSeatsLeft(1)).toBe('1 seat left')
    expect(formatSeatsLeft(2)).toBe('2 seats left')
    expect(formatSeatsLeft(1, { short: true })).toBe('1 left')
  })

  it('says "none left" rather than "0 seats left" for a button over an empty house', () => {
    // The state worth naming, and the one place a bare 0 would read as a bug
    // rather than a fact.
    expect(formatSeatsLeft(0)).toBe('none left')
  })

  it('prints a big number too — the threshold now decides the colour (§9.72)', () => {
    expect(formatSeatsLeft(SEATS_SCARCE + 1)).toBe(`${SEATS_SCARCE + 1} seats left`)
    expect(formatSeatsLeft(175)).toBe('175 seats left')
  })

  it('says nothing only when nobody counted', () => {
    // The card falls back to the plain "tickets" chip, which claims only that
    // something is on sale. Never a reassurance we haven't measured.
    expect(formatSeatsLeft(null)).toBeNull()
    expect(formatSeatsLeft(undefined)).toBeNull()
    expect(formatSeatsLeft(-1)).toBeNull()
  })

  it('calls a count scarce by the absolute ten OR by its share of the hall', () => {
    // Ten is generous for a studio and stingy for the Ateneu, so a share sits
    // beside it: 40 of 736 is not ten and is plainly nearly gone; 140 of 736 is
    // an ordinary Tuesday.
    expect(seatsAreScarce(SEATS_SCARCE)).toBe(true)
    expect(seatsAreScarce(SEATS_SCARCE + 1)).toBe(false)
    expect(seatsAreScarce(40, 736)).toBe(true)
    expect(seatsAreScarce(140, 736)).toBe(false)
    // Without a hall size — every Excelsior showing — the absolute test alone.
    expect(seatsAreScarce(40)).toBe(false)
    expect(seatsAreScarce(null, 736)).toBe(false)
  })

  it('spells the count against its hall for a tooltip, when it knows one', () => {
    expect(formatSeatsOf(140, 736)).toBe('140 of 736 seats left, at the last check')
    expect(formatSeatsOf(6)).toBe('6 seats left, at the last check')
    expect(formatSeatsOf(null)).toBeNull()
  })
})

describe('domIdFor', () => {
  it('turns a production id into a valid, stable DOM id', () => {
    const id = domIdFor(productionId({ venue: 'Teatrul Excelsior', title: 'Marile speranțe' }))
    expect(id).toBe('prod-teatrul-excelsior-marile-sperante')
    expect(id).toMatch(/^[a-z0-9-]+$/)
  })

  it('gives the same id from a "What changed" row as from the card it points at', () => {
    // This is the whole contract: a change carries only venue+title, and that has
    // to fold to exactly the id toProductions() put on the real card.
    const [production] = toProductions([event({ venue: 'Teatrul Excelsior', title: 'Tomcat' })])
    const fromChange = domIdFor(productionId({ venue: 'Teatrul Excelsior', title: 'Tomcat' }))
    expect(domIdFor(production.id)).toBe(fromChange)
  })

  it('never collapses to an id two different productions could share', () => {
    expect(domIdFor(productionId({ venue: 'Club Control', title: 'Gig' })))
      .not.toBe(domIdFor(productionId({ venue: 'Club Control', title: 'Gig 2' })))
  })
})

describe('scanPayload', () => {
  it('carries category, so the endpoint can pick a per-category horizon', () => {
    const venues = [normalizeVenue({ id: '1', name: 'Cinema Union', url: 'https://eventbook.ro/hall/cinema-union', adapter: 'eventbook', category: 'movie' })]
    expect(scanPayload(venues)[0]).toMatchObject({ category: 'movie' })
  })

  it('drops a paused or unsupported venue, same as before', () => {
    const venues = [
      normalizeVenue({ id: '1', name: 'Paused', url: 'https://x.ro', adapter: 'jsonld', status: 'paused' }),
      normalizeVenue({ id: '2', name: 'No reader', url: 'https://x.ro', adapter: 'unsupported' }),
    ]
    expect(scanPayload(venues)).toEqual([])
  })
})

describe('searchProductions', () => {
  const productions = toProductions([
    event({ key: 'a', title: 'Marile speranțe', venue: 'Teatrul Excelsior' }),
    event({ key: 'b', title: 'Solaris', venue: 'Cinema Union' }),
  ])

  it('returns everything for a blank query — no search box behaves like none', () => {
    expect(searchProductions(productions, '')).toBe(productions)
    expect(searchProductions(productions, '   ')).toBe(productions)
  })

  it('matches a title through diacritics and case, same fold as dedupe uses', () => {
    expect(searchProductions(productions, 'sperante').map((p) => p.title)).toEqual(['Marile speranțe'])
    expect(searchProductions(productions, 'SPERANTE').map((p) => p.title)).toEqual(['Marile speranțe'])
  })

  it('matches a venue name, not only a title', () => {
    expect(searchProductions(productions, 'cinema union').map((p) => p.title)).toEqual(['Solaris'])
  })

  it('matches a partial word', () => {
    expect(searchProductions(productions, 'sola')).toHaveLength(1)
  })

  it('returns nothing for a query that matches neither field', () => {
    expect(searchProductions(productions, 'nonexistent')).toEqual([])
  })
})

describe('changedKeyMap / primaryChangeKind', () => {
  it('looks a showing up by its own key', () => {
    const map = changedKeyMap([{ kind: CHANGE.TICKETS_OPENED, key: 'k1' }, { kind: CHANGE.SOLD_OUT, key: 'k2' }])
    expect(map.get('k1')).toBe(CHANGE.TICKETS_OPENED)
    expect(map.get('k2')).toBe(CHANGE.SOLD_OUT)
    expect(map.get('unknown')).toBeUndefined()
  })

  it('is empty, not throwing, for no changes at all', () => {
    expect(changedKeyMap(undefined).size).toBe(0)
    expect(changedKeyMap([]).size).toBe(0)
  })

  it('finds nothing for a production none of whose showings changed', () => {
    const [production] = toProductions([event({ key: 'a' })])
    expect(primaryChangeKind(production, changedKeyMap([]))).toBeNull()
  })

  it('leads with the change worth acting on when a run has more than one', () => {
    // Same priority as the "what changed" strip: tickets-opened beats sold-out
    // beats new, so a run where one date opened and another sold out leads
    // with the one you can still do something about.
    const production = toProductions([
      event({ key: 'a', date: '2026-09-01' }),
      event({ key: 'b', date: '2026-09-02' }),
    ])[0]
    const changed = changedKeyMap([
      { kind: CHANGE.SOLD_OUT, key: 'a' },
      { kind: CHANGE.TICKETS_OPENED, key: 'b' },
    ])
    expect(primaryChangeKind(production, changed)).toBe(CHANGE.TICKETS_OPENED)
  })
})

// §9.63 — a watch is held on the production, not the showing, which is the only
// reason a return can be recognised when it comes back on a date nothing has
// ever seen.
describe('diff, with a watchlist', () => {
  const soldOut = event({ ticketState: 'sold-out' })
  const watched = [productionId(soldOut)]

  it('a new night already sold out is no return', () => {
    const { changes } = diff(snap([soldOut]), snap([soldOut, { ...soldOut, key: 'k-later', date: '2099-01-02' }]), { now: NOW, watching: watched })
    expect(changes.map((c) => c.kind)).toEqual([CHANGE.NEW])
  })

  it('calls a brand new date for a watched production a return, not a new listing', () => {
    const later = event({ key: 'excelsior:2026-11-04T20:00:tomcat', date: '2026-11-04', ticketState: 'open' })
    const { changes } = diff(snap([soldOut]), snap([soldOut, later]), { now: NOW, watching: watched })
    expect(changes.map((c) => c.kind)).toEqual([CHANGE.RETURNED])
    expect(changes[0].date).toBe('2026-11-04')
  })

  it('calls the same night going back on sale a return', () => {
    const back = event({ ticketState: 'open' })
    const { changes } = diff(snap([soldOut]), snap([back]), { now: NOW, watching: watched })
    expect(changes.map((c) => c.kind)).toEqual([CHANGE.RETURNED])
  })

  it('leaves everything else alone — an unwatched production is still just new', () => {
    const other = event({ key: 'excelsior:2026-11-04T20:00:other', title: 'Other', date: '2026-11-04' })
    const { changes } = diff(snap([soldOut]), snap([soldOut, other]), { now: NOW, watching: watched })
    expect(changes.map((c) => c.kind)).toEqual([CHANGE.NEW])
  })

  it('is inert with no watchlist, which is every user who never pressed Watch', () => {
    const back = event({ ticketState: 'open' })
    expect(diff(snap([soldOut]), snap([back]), { now: NOW }).changes.map((c) => c.kind))
      .toEqual([CHANGE.TICKETS_OPENED])
    expect(diff(snap([soldOut]), snap([back]), { now: NOW, watching: [] }).changes.map((c) => c.kind))
      .toEqual([CHANGE.TICKETS_OPENED])
  })

  it('sorts a return above everything else — it is the one thing you asked about', () => {
    const later = event({ key: 'excelsior:2026-11-04T20:00:tomcat', date: '2026-11-04', ticketState: 'open' })
    const other = event({ key: 'excelsior:2026-09-01T20:00:other', title: 'Other', date: '2026-09-01' })
    const { changes } = diff(snap([soldOut]), snap([soldOut, later, other]), { now: NOW, watching: watched })
    expect(changes[0].kind).toBe(CHANGE.RETURNED)
  })

  it('carries the production id in a snapshot, so a watch survives a reload', () => {
    const stored = toSnapshot([soldOut], '2026-08-26T09:00:00.000Z')
    expect(Object.values(stored.events)[0].production).toBe('teatrul excelsior::tomcat')
  })
})

// §9.64 — a card leads with the change worth acting on, and `returned` is the
// only one you personally asked about.
describe('primaryChangeKind, with a return in the mix', () => {
  it('leads with the return over anything else on the same card', () => {
    const production = { showings: [{ key: 'a' }, { key: 'b' }, { key: 'c' }] }
    const kinds = new Map([['a', CHANGE.NEW], ['b', CHANGE.RETURNED], ['c', CHANGE.TICKETS_OPENED]])
    expect(primaryChangeKind(production, kinds)).toBe(CHANGE.RETURNED)
    // …in either encounter order: `returned` used to be absent from the order
    // list, where indexOf's -1 happened to sort it first by accident.
    const reversed = new Map([['a', CHANGE.RETURNED], ['b', CHANGE.TICKETS_OPENED], ['c', CHANGE.NEW]])
    expect(primaryChangeKind({ showings: [{ key: 'a' }, { key: 'b' }, { key: 'c' }] }, reversed))
      .toBe(CHANGE.RETURNED)
  })

  it('keeps a chip label a chip can hold, and the sentence for the strip', () => {
    expect(CHANGE_LABEL[CHANGE.RETURNED]).toBe('back — you were watching this')
    expect(CHANGE_CHIP_LABEL[CHANGE.RETURNED]).toBe('back')
    // Every other kind says the same thing in both places.
    for (const kind of Object.values(CHANGE)) {
      if (kind !== CHANGE.RETURNED) expect(CHANGE_CHIP_LABEL[kind]).toBe(CHANGE_LABEL[kind])
    }
  })
})

describe('what left the page today', () => {
  const left = (time, now) => diff(snap([event({ key: 'x', date: '2026-09-05', time })]), snap([]), { now: new Date(now) }).changes.map((c) => c.kind)
  it('simply happened once its hour has passed, and is gone before it', () => {
    expect(left('11:00', '2026-09-05T16:00:00Z')).toEqual([])
    expect(left('21:00', '2026-09-05T16:00:00Z')).toEqual([CHANGE.CANCELLED])
    expect(left(null, '2026-09-05T16:00:00Z')).toEqual([CHANGE.CANCELLED])
  })
  it('and yesterday is yesterday after midnight in Bucharest', () => {
    expect(left('21:00', '2026-09-05T21:30:00Z')).toEqual([])
  })
})
it('a check made just after midnight was today', () => {
  expect(formatDay('2026-12-22T22:30:00.000Z', { now: new Date('2026-12-23T08:00:00+02:00'), relative: true })).toBe('earlier today')
})
