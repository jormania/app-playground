import { test, expect, describe } from 'vitest'
import { computeAhead, computeBeen, computeOverview, computeStats, moneyForMonth, perOuting, toReview } from './stats.js'

const today = '2026-07-08'

const entries = [
  { id: 'a', name: 'Anim’est', attended: false, category: 'Event', place: 'Cinema Pro', tags: ['ticketed', 'film'], dateExpiring: '2026-07-10', plannedDate: '2026-07-11', tickets: [{ url: 'x' }] },
  { id: 'b', name: 'Brâncuși', attended: false, category: 'Art', place: 'MNAR', tags: ['ticketed', 'culture'], dateExpiring: '2026-07-14', plannedDate: null },
  { id: 'c', name: 'Art Deco walk', attended: false, category: 'Culture', place: 'Magheru', tags: ['outdoor'], dateExpiring: '2026-07-01', plannedDate: null }, // past due, still open
  { id: 'd', name: 'Ramen place', attended: false, category: 'Idea', place: 'Dorobanți', tags: [], dateExpiring: null, plannedDate: null }, // no deadline
  { id: 'e', name: 'Jazz garden', attended: false, category: 'Event', place: 'Uranus', tags: ['free'], dateExpiring: null, plannedDate: '2026-07-09' }, // planned soon
  { id: 'f', name: 'Enescu (gone)', attended: true, category: 'Culture', place: 'Ateneu', tags: ['music'], dateExpiring: '2026-05-28', plannedDate: null }, // attended — ignored everywhere
]

describe('computeStats', () => {
  const s = computeStats(entries, today)

  test('total counts only unattended items', () => expect(s.total).toBe(5))
  test('expiring within 7 days', () => expect(s.expiringSoon).toBe(2)) // a: 07-10 (2 days out), b: 07-14 (6 days out)
  test('past due, still unattended, sinks into needsAttention not expiringSoon', () => expect(s.needsAttention).toBe(1)) // c
  test('planned within 7 days', () => expect(s.plannedSoon).toBe(2)) // a: 07-11, e: 07-09
  test('no deadline at all', () => expect(s.noDeadline).toBe(2)) // d, e
  test('with tickets on file', () => expect(s.withTickets).toBe(1)) // a
  test('next up: soonest future deadline, attended items excluded', () => {
    expect(s.nextUp).toEqual({ name: 'Anim’est', days: 2 })
  })
  test('top categories, most frequent first, attended excluded', () => {
    expect(s.topCategories).toEqual([
      { name: 'Event', count: 2 },
      { name: 'Art', count: 1 },
      { name: 'Culture', count: 1 },
      { name: 'Idea', count: 1 },
    ])
  })
  test('top tags, ranks ALL, never capped', () => {
    expect(s.topTags).toEqual([
      { name: 'ticketed', count: 2 },
      { name: 'culture', count: 1 },
      { name: 'film', count: 1 },
      { name: 'free', count: 1 },
      { name: 'outdoor', count: 1 },
    ])
  })
  test('top places — all five, one each (tie order not asserted)', () => {
    expect(s.topPlaces).toHaveLength(5)
    expect(s.topPlaces.every(p => p.count === 1)).toBe(true)
    expect(s.topPlaces.map(p => p.name).sort()).toEqual(['Cinema Pro', 'Dorobanți', 'MNAR', 'Magheru', 'Uranus'].sort())
  })
  test('empty backlog is all zeroes, no crash', () => {
    const z = computeStats([], today)
    expect(z).toMatchObject({ total: 0, expiringSoon: 0, needsAttention: 0, plannedSoon: 0, noDeadline: 0, withTickets: 0, nextUp: null })
  })
  test('all-attended backlog counts as empty', () => {
    const z = computeStats([entries[5]], today)
    expect(z.total).toBe(0)
  })
})

describe('computeBeen', () => {
  const been = (o) => ({ attended: true, ...o })
  const list = [
    been({ category: 'concert', place: 'Expirat, Str. Istrati 1', plannedDate: '2026-10-03', cost: 80, paid: 160 }),
    been({ category: 'concert', place: 'EXPIRAT, București', plannedDate: '2026-12-05', cost: 50 }),
    been({ category: 'art', place: 'MNAC', plannedDate: '2026-12-06', tags: ['free'], cost: 20 }),
    been({ category: 'event', paid: 0 }),
    been({ category: 'movie', plannedDate: '2026-12-30', paid: 25 }),
    { category: 'play', skipped: true, plannedDate: '2026-12-10', cost: 60, paid: 60 },
    { category: 'play', skipped: true, plannedDate: '2026-12-11', cost: 70 },
    { category: 'concert', plannedDate: '2026-12-31', cost: 999, paid: 100 },
  ]
  const b = computeBeen(list, '2026-12-23')

  test('counts what you paid, never the listed price: went, skipped, and still ahead are told apart', () => {
    expect(b).toMatchObject({ count: 5, spent: 245, missed: { count: 1, lei: 60 }, ahead: { count: 1, lei: 100 }, unnoted: 1, undated: 1 })
  })
  test('every month from the first, the empty ones too; one you skipped adds its money and no visit', () => {
    expect(b.months.map(({ key, count, spent }) => [key, count, spent])).toEqual([['2026-12', 3, 85], ['2026-11', 0, 0], ['2026-10', 1, 160]])
  })
  test('one place written two ways is one place, and only repeats are listed', () => {
    expect(b.places).toMatchObject([{ name: 'Expirat', count: 2, spent: 160 }])
    expect(b.kinds.find((k) => k.name === 'play')).toMatchObject({ count: 0, spent: 60 })
  })
  test('nothing attended is nothing', () => {
    expect(computeBeen([{ name: 'x' }], '2026-12-23')).toMatchObject({ count: 0, spent: 0, months: [], places: [] })
  })
  test('to go through: attended, nothing noted; the ones with a price first; free ones only from before Skipped existed', () => {
    const more = [been({ name: 'no price', plannedDate: '2026-12-20' }), been({ name: 'old', cost: 10, plannedDate: '2026-01-01' }), been({ name: 'new', cost: 10, plannedDate: '2026-11-01' }), been({ name: 'free then', tags: ['free'], plannedDate: '2026-12-23' }), been({ name: 'free now', tags: ['free'], plannedDate: '2026-12-24' }), { name: 'open', cost: 10 }]
    expect(toReview(more).map((e) => e.name)).toEqual(['new', 'old', 'free then', 'no price'])
  })
})

describe('the money beside the month, ahead, and per outing (2026-12-30)', () => {
  const list = [
    { category: 'play', attended: true, plannedDate: '2026-12-05', paid: 120 },
    { category: 'play', attended: true, plannedDate: '2026-12-12', paid: 80 },
    { category: 'play', attended: true, plannedDate: '2026-11-20' },
    { category: 'movie', attended: true, plannedDate: '2026-12-14', paid: 30 },
    { category: 'movie', attended: true, plannedDate: '2026-12-15', tags: ['free'] },
    { category: 'concert', skipped: true, plannedDate: '2026-12-20', paid: 60 },
    { category: 'concert', going: true, plannedDate: '2026-12-31', paid: 150 },
    { category: 'play', going: true, plannedDate: '2027-01-09', paid: 90 },
    { category: 'play', going: true, plannedDate: '2027-01-17', paid: 70 },
    { category: 'art', going: true, plannedDate: '2026-12-02', paid: 40 },
    { category: 'art', paid: 25 },
  ]
  const today = '2026-12-30'

  test('a month: spent on what was closed in it, booked for what is still open in it', () => {
    expect(moneyForMonth(list, '2026-12', today)).toEqual({ spent: 290, booked: 190 })
    expect(moneyForMonth(list, '2027-01', today)).toEqual({ spent: 0, booked: 160 })
    expect(moneyForMonth(list, '2026-10', today)).toEqual({ spent: 0, booked: 0 })
  })
  test('ahead: open and paid for, by month from this one; a day already past counts in this month', () => {
    expect(computeAhead(list, today)).toEqual({
      months: [{ key: '2026-12', count: 2, spent: 190 }, { key: '2027-01', count: 2, spent: 160 }],
      undated: 1,
    })
  })
  test('per outing: free counts at 0, unnoted is left out, one-offs say nothing', () => {
    expect(perOuting(list)).toEqual([
      { key: 'play', name: 'play', count: 2, spent: 200, average: 100 },
      { key: 'movie', name: 'movie', count: 2, spent: 30, average: 15 },
    ])
  })
})

describe('where, by the venue alone (2026-12-30)', () => {
  test('one venue written with and without its address is one place, named without it', () => {
    const s = computeStats([
      { place: 'Club Control, Strada Constantin Mille 4, sector 1, București' },
      { place: 'Club Control' },
      { place: 'MNAC — Muzeul Național de Artă Contemporană, Palatul Parlamentului' },
    ], '2026-12-30')
    expect(s.topPlaces[0]).toEqual({ name: 'Club Control', count: 2 })
    expect(s.topPlaces).toHaveLength(2)
  })
})

describe('computeOverview: the week, then the list (2026-12-30)', () => {
  const today = '2026-12-30'
  const list = [
    { id: 'p2', name: 'Late film', plannedDate: '2026-12-31', plannedTime: '21:00', category: 'movie' },
    { id: 'g1', name: 'Concert', plannedDate: '2026-12-31', plannedTime: '19:00', going: true, category: 'concert', place: 'Ateneu, Str. Franklin 1' },
    { id: 'p1', name: 'Expo', plannedDate: '2027-01-05', category: 'art', dateExpiring: '2027-01-06' },
    { id: 'far', name: 'Far', plannedDate: '2027-01-06', category: 'art' },
    { id: 'c1', name: 'Closing show', dateExpiring: '2027-01-02', category: 'art', place: 'Ateneu', tickets: [{ url: 'x' }] },
    { id: 'late', name: 'Missed it', plannedDate: '2026-12-20' },
    { id: 'idea', name: 'Someday', category: 'event' },
    { id: 'done', name: 'Been', plannedDate: '2026-12-31', attended: true },
  ]
  const radar = [
    { id: 'r1', dates: ['2026-12-31'], good: true },
    { id: 'r2', dates: ['2027-01-02'], kept: true },
    { id: 'r3', dates: ['2027-02-01'] },
  ]
  const marquee = [{ id: 'm1', dates: ['2027-01-01', '2027-01-03'] }, { id: 'm2', dates: ['2026-12-29'] }]
  const o = computeOverview(list, today, { radar, marquee })

  test('the week: planned in the next seven days, by day, going first, then by hour; nothing closed', () => {
    expect(o.week.map(e => e.id)).toEqual(['g1', 'p2', 'p1'])
  })
  test('closing: ends this week and not already planned for it; late: behind its day', () => {
    expect(o.closing.map(e => e.id)).toEqual(['c1'])
    expect(o.late).toBe(1)
  })
  test('elsewhere: the other two, this week, what you have not kept', () => {
    expect(o.elsewhere).toEqual({ radar: { count: 1, good: 1 }, marquee: { count: 1 } })
  })
  test('the list: its shape, and places by venue', () => {
    expect(o.list).toEqual({ open: 7, going: 1, ideas: 1, tickets: 1 })
    expect(o.places[0]).toEqual({ name: 'Ateneu', count: 2 })
  })
})
