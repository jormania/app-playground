import { describe, it, expect } from 'vitest'
import {
  toProductions, byDate, dropStarted, domIdForDay, nextDayKeys, densityForDays,
  categoryFor, categoriesInUse, venuesForCategory, visibleProductions, venueCategoryMap,
  cacheByVenue,
} from './programme.js'

// programme.js's other functions (byDate, visibleProductions, the filter
// helpers) are exercised through Programme.jsx/App.jsx's own tests. These
// three are new (the week strip) and pure enough to test directly.

const event = (over = {}) => ({
  key: over.key ?? 'k', venue: 'Excelsior', title: 'Tomcat', date: '2026-09-05',
  time: null, ticketState: 'none', hall: null, link: null, image: null, price: null, ...over,
})

describe('toProductions — what counts as one production', () => {
  it('groups by title, as it always has', () => {
    const productions = toProductions([
      event({ key: 'a', date: '2026-09-05' }),
      event({ key: 'b', date: '2026-09-06' }),
    ])
    expect(productions).toHaveLength(1)
    expect(productions[0].showings).toHaveLength(2)
  })

  it('splits same-titled showings an adapter marked as different productions', () => {
    // Filarmonica heads every chamber recital of the season "Recital cameral"
    // (§9.70), so the title cannot be the identity there; the adapter says what
    // is. Four concerts, four cards — each keeping its own poster and price.
    const productions = toProductions([
      event({ key: 'a', title: 'Recital cameral', date: '2026-09-29', productionKey: 'aaaa1111', image: 'argerich.jpg', price: 150 }),
      event({ key: 'b', title: 'Recital cameral', date: '2026-10-03', productionKey: 'bbbb2222', image: 'coloris.jpg', price: 70 }),
    ])
    expect(productions).toHaveLength(2)
    expect(productions.map((p) => p.image)).toEqual(['argerich.jpg', 'coloris.jpg'])
    expect(productions.map((p) => p.price)).toEqual([150, 70])
  })

  it('still groups the two nights of one run that share a key', () => {
    const productions = toProductions([
      event({ key: 'a', title: 'Concert vocal-simfonic', date: '2026-10-01', productionKey: 'cccc3333' }),
      event({ key: 'b', title: 'Concert vocal-simfonic', date: '2026-10-02', productionKey: 'cccc3333' }),
    ])
    expect(productions).toHaveLength(1)
    expect(productions[0].showings.map((s) => s.date)).toEqual(['2026-10-01', '2026-10-02'])
  })

  it('keeps the key on the production, so a change row can find the card again', () => {
    const [p] = toProductions([event({ productionKey: 'dddd4444' })])
    expect(p.productionKey).toBe('dddd4444')
    expect(p.id).toContain('dddd4444')
  })
})

describe('byDate', () => {
  it('orders a busy day by showtime, not by title', () => {
    const productions = toProductions([
      event({ key: 'a', title: 'Zebra', date: '2026-09-05', time: '20:00' }),
      event({ key: 'b', title: 'Apple', date: '2026-09-05', time: '11:00' }),
      event({ key: 'c', title: 'Mango', date: '2026-09-05', time: '15:00' }),
    ])
    const [day] = byDate(productions)
    expect(day.productions.map((p) => p.title)).toEqual(['Apple', 'Mango', 'Zebra'])
  })

  it('sorts a production by the showing that falls on THIS day, not a later one', () => {
    // "Zebra" opens today at 09:00 and returns tomorrow at 08:00 — the 08:00
    // must never leak into today's ordering (it's bucketed under today only
    // because that is its firstDate).
    const productions = toProductions([
      event({ key: 'a', title: 'Zebra', date: '2026-09-05', time: '09:00' }),
      event({ key: 'a2', title: 'Zebra', date: '2026-09-06', time: '08:00' }),
      event({ key: 'b', title: 'Mango', date: '2026-09-05', time: '10:00' }),
    ])
    const [day] = byDate(productions)
    expect(day.productions.map((p) => p.title)).toEqual(['Zebra', 'Mango'])
  })

  it('a time-less production sorts after every timed one, not alphabetically among them', () => {
    const productions = toProductions([
      event({ key: 'a', title: 'Apple', date: '2026-09-05', time: null }),
      event({ key: 'b', title: 'Zebra', date: '2026-09-05', time: '20:00' }),
    ])
    const [day] = byDate(productions)
    expect(day.productions.map((p) => p.title)).toEqual(['Zebra', 'Apple'])
  })

  it('ties — same showtime, or several time-less productions — fall back to title', () => {
    const productions = toProductions([
      event({ key: 'a', title: 'Zebra', date: '2026-09-05', time: '20:00' }),
      event({ key: 'b', title: 'Apple', date: '2026-09-05', time: '20:00' }),
      event({ key: 'c', title: 'Mango', date: '2026-09-05', time: null }),
      event({ key: 'd', title: 'Fig', date: '2026-09-05', time: null }),
    ])
    const [day] = byDate(productions)
    expect(day.productions.map((p) => p.title)).toEqual(['Apple', 'Zebra', 'Fig', 'Mango'])
  })
})

describe('domIdForDay', () => {
  it('is a stable, distinct id per calendar day', () => {
    expect(domIdForDay('2026-09-05')).toBe('day-2026-09-05')
    expect(domIdForDay('2026-09-06')).not.toBe(domIdForDay('2026-09-05'))
  })
})

describe('nextDayKeys', () => {
  it('starts today and runs `count` calendar days, local not UTC', () => {
    const now = new Date(2026, 8, 5, 23, 30) // 5 Sep 2026, 23:30 local
    expect(nextDayKeys(now, 3)).toEqual(['2026-09-05', '2026-09-06', '2026-09-07'])
  })

  it('rolls across a month boundary correctly', () => {
    const now = new Date(2026, 8, 29) // 29 Sep 2026
    expect(nextDayKeys(now, 3)).toEqual(['2026-09-29', '2026-09-30', '2026-10-01'])
  })
})

describe('densityForDays', () => {
  it('counts a production on EVERY date it shows, not only its first', () => {
    // A three-night run should light up all three days in the strip — the
    // whole point of not reusing byDate's first-date-only grouping.
    const run = toProductions([
      event({ key: 'a', date: '2026-09-05' }),
      event({ key: 'b', date: '2026-09-06' }),
      event({ key: 'c', date: '2026-09-07' }),
    ])
    const density = densityForDays(run, ['2026-09-05', '2026-09-06', '2026-09-07', '2026-09-08'])
    expect(density).toEqual([
      { date: '2026-09-05', count: 1 },
      { date: '2026-09-06', count: 1 },
      { date: '2026-09-07', count: 1 },
      { date: '2026-09-08', count: 0 },
    ])
  })

  it('counts distinct productions, not distinct showings, on a busy day', () => {
    const two = toProductions([
      event({ key: 'a', title: 'Tomcat', date: '2026-09-05', time: '17:00' }),
      event({ key: 'b', title: 'Tomcat', date: '2026-09-05', time: '20:00' }), // same production, two showings
      event({ key: 'c', title: 'Solaris', date: '2026-09-05' }),
    ])
    expect(densityForDays(two, ['2026-09-05'])).toEqual([{ date: '2026-09-05', count: 2 }])
  })

  it('is all zeros against an empty production list', () => {
    expect(densityForDays([], ['2026-09-05', '2026-09-06'])).toEqual([
      { date: '2026-09-05', count: 0 },
      { date: '2026-09-06', count: 0 },
    ])
  })
})

describe('categoryFor', () => {
  const vcMap = venueCategoryMap([{ name: 'Teatrul Excelsior', category: 'play' }, { name: 'ARCUB', category: 'event' }])

  it('falls back to the venue Category Default for a single-discipline venue', () => {
    const p = toProductions([event({ venue: 'Teatrul Excelsior', date: '2026-09-05' })])[0]
    expect(categoryFor(p, vcMap)).toBe('play')
  })

  it('prefers the production’s own category when its adapter could read one', () => {
    const p = toProductions([event({ venue: 'ARCUB', title: 'Cineva are să vină', date: '2026-09-05', category: 'play' })])[0]
    expect(categoryFor(p, vcMap)).toBe('play')
  })

  it('is null for a venue with no entry in the map at all', () => {
    const p = toProductions([event({ venue: 'Nobody Watches This', date: '2026-09-05' })])[0]
    expect(categoryFor(p, vcMap)).toBeNull()
  })
})

describe('visibleProductions — category filter honours a production’s own category', () => {
  const venues = [{ name: 'ARCUB', category: 'event' }]
  const venueCategory = venueCategoryMap(venues)
  const productions = toProductions([
    event({ key: 'a', venue: 'ARCUB', title: 'Cineva are să vină', date: '2026-09-05', category: 'play' }),
    event({ key: 'b', venue: 'ARCUB', title: 'Program artistic', date: '2026-09-06', category: null }),
  ])

  it('a production tagged by its own adapter matches that category, not the venue default', () => {
    const theatre = visibleProductions(productions, { category: 'play', venueCategory })
    expect(theatre.map((p) => p.title)).toEqual(['Cineva are să vină'])
  })

  it('a production with no category of its own still matches the venue default', () => {
    const events = visibleProductions(productions, { category: 'event', venueCategory })
    expect(events.map((p) => p.title)).toEqual(['Program artistic'])
  })

  it('the venue default alone would have hidden the theatre production from "Theatre" — the bug this fixes', () => {
    // Filtering by the venue's OWN category (the old behaviour) instead of
    // categoryFor would find nothing under "play", even though ARCUB is
    // running a play — exactly the gap an interdisciplinary venue exposed.
    const wrongWay = productions.filter((p) => venueCategory.get(p.venue) === 'play')
    expect(wrongWay).toHaveLength(0)
  })
})

describe('categoriesInUse', () => {
  it('always includes every active venue’s own default, productions or not', () => {
    const venues = [{ name: 'Teatrul Excelsior', category: 'play' }]
    expect(categoriesInUse(venues, [])).toEqual(['play'])
  })

  it('unions in a category only a production carries, beyond its venue’s default', () => {
    const venues = [{ name: 'ARCUB', category: 'event' }]
    const productions = toProductions([
      event({ venue: 'ARCUB', title: 'Cineva are să vină', date: '2026-09-05', category: 'play' }),
      event({ venue: 'ARCUB', title: 'Expoziție', date: '2026-09-06', category: 'art' }),
    ])
    // Order follows CATEGORY_ORDER, not discovery order.
    expect(categoriesInUse(venues, productions)).toEqual(['play', 'event', 'art'])
  })

  it('still works with no productions argument at all — every existing call site', () => {
    const venues = [{ name: 'Teatrul Excelsior', category: 'play' }, { name: 'Cinema Union', category: 'movie' }]
    expect(categoriesInUse(venues)).toEqual(['play', 'movie'])
  })
})

describe('venuesForCategory', () => {
  const venues = [
    { name: 'Teatrul Excelsior', category: 'play' },
    { name: 'Cinema Union', category: 'movie' },
    { name: 'ARCUB', category: 'event' },
  ]
  const productions = toProductions([
    event({ venue: 'ARCUB', title: 'Cineva are să vină', date: '2026-09-05', category: 'play' }),
    event({ venue: 'Cinema Union', title: 'Some Film', date: '2026-09-06', category: null }),
  ])

  it('narrows nothing when no category is picked', () => {
    expect(venuesForCategory(venues, productions, null)).toEqual(venues)
  })

  it('keeps a venue whose own default matches, even with nothing on', () => {
    // Excelsior has no productions in this fixture at all — a theatre
    // between seasons must still be listed under Theatre rather than
    // vanishing until its next programme goes up.
    expect(venuesForCategory(venues, productions, 'play').map((v) => v.name))
      .toEqual(['Teatrul Excelsior', 'ARCUB'])
  })

  it('keeps a venue whose CURRENT production carries the category, whatever its default says', () => {
    // ARCUB defaults to `event`, and is in the Theatre list above purely
    // because it is running a play this week.
    expect(venuesForCategory(venues, productions, 'event').map((v) => v.name)).toEqual(['ARCUB'])
  })

  it('drops a venue that is neither — the cinemas-under-Theatre bug', () => {
    expect(venuesForCategory(venues, productions, 'play').map((v) => v.name))
      .not.toContain('Cinema Union')
  })

  it('is empty when nothing at all belongs to the category', () => {
    expect(venuesForCategory(venues, productions, 'art')).toEqual([])
  })
})

describe('cacheByVenue — what the last check did with each venue’s detail cache', () => {
  it('keys the counts by venue name, and skips venues that report none', () => {
    const map = cacheByVenue([
      { venue: 'TNB', status: 'ok', cache: { fromCache: 61, fetched: 0, queued: 0 } },
      { venue: 'ARCUB', status: 'ok', cache: { fromCache: 0, fetched: 12, queued: 3 } },
      // eventbook and friends cache nothing, so they carry no `cache` at all.
      { venue: 'Cinema Union', status: 'ok' },
      { venue: 'Excelsior', status: 'ok', cache: null },
    ]);
    expect(map.get('TNB')).toEqual({ fromCache: 61, fetched: 0, queued: 0 });
    expect(map.get('ARCUB')).toEqual({ fromCache: 0, fetched: 12, queued: 3 });
    expect(map.has('Cinema Union')).toBe(false);
    expect(map.has('Excelsior')).toBe(false);
  });

  it('a venue the check did not cover is absent, not zeroed', () => {
    // Same rule as troubleByVenue: unknown is not the same as "read nothing".
    const map = cacheByVenue([{ venue: 'TNB', status: 'throttled', detail: 'bot check' }]);
    expect(map.has('TNB')).toBe(false);
  });

  it('survives an absent scan', () => {
    expect(cacheByVenue(undefined).size).toBe(0);
    expect(cacheByVenue(null).size).toBe(0);
    expect(cacheByVenue([]).size).toBe(0);
  });
});

describe('dropStarted', () => {
  const now = new Date(2026, 11, 17, 11, 46) // Thu 17 Dec, local
  const events = [
    { id: 'wed', date: '2026-12-16', time: '17:30' },
    { id: 'wed-untimed', date: '2026-12-16' },
    { id: 'thu-morning', date: '2026-12-17', time: '10:00' },
    { id: 'thu-evening', date: '2026-12-17', time: '19:00' },
    { id: 'thu-untimed', date: '2026-12-17' },
    { id: 'undated' },
  ]
  const ids = (list) => list.map((e) => e.id)

  it("drops yesterday's showings left in a check from yesterday", () => {
    expect(ids(dropStarted(events, { now }))).toEqual(['thu-evening', 'thu-untimed', 'undated'])
  })

  it('keeps today whole when asked to, but never an earlier day', () => {
    expect(ids(dropStarted(events, { now, keep: true })))
      .toEqual(['thu-morning', 'thu-evening', 'thu-untimed', 'undated'])
  })
})
