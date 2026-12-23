import { describe, test, expect } from 'vitest'
import { fold, tokens, titleSimilarity, venueSimilarity, dateOverlap, similarity, isSameEvent, dedupe, mergeCluster, dedupeSources, markSeen } from './dedupe.js'
import { normalizeEvent } from './model.js'

const ev = (over) => normalizeEvent({ name: 'x', ...over })

describe('fold', () => {
  test('strips Romanian diacritics in both encodings', () => {
    // `ș` U+0219 (comma below) and `ş` U+015F (cedilla) both occur in the wild.
    expect(fold('Șoseaua')).toBe('soseaua')
    expect(fold('Şoseaua')).toBe('soseaua')
    expect(fold('Târgul de Crăciun')).toBe('targul de craciun')
    expect(fold('Piața Unirii')).toBe('piata unirii')
  })

  test('normalises quotes, punctuation and case', () => {
    expect(fold('Expoziția „Lumină difuză"')).toBe('expozitia lumina difuza')
    expect(fold('  A  --  B  ')).toBe('a b')
  })

  test('never throws on empty input', () => {
    expect(fold(null)).toBe('')
    expect(fold(undefined)).toBe('')
  })
})

describe('tokens', () => {
  test('drops Romanian filler that carries no identity', () => {
    expect(tokens('Expoziția de grup la Combinat')).toEqual(['grup', 'combinat'])
  })
})

describe('titleSimilarity', () => {
  test('matches a bare event name inside a longer editorial headline', () => {
    const a = 'Lumină difuză'
    const b = 'Expoziția „Lumină difuză" la Combinatul Fondului Plastic'
    expect(titleSimilarity(a, b)).toBe(1)
  })

  test('scores unrelated titles at zero', () => {
    expect(titleSimilarity('Jazz in the Park', 'Street Delivery')).toBe(0)
  })

  test('is symmetric', () => {
    expect(titleSimilarity('a b c', 'b c d')).toBe(titleSimilarity('b c d', 'a b c'))
  })
})

describe('venueSimilarity', () => {
  test('containment counts — venue names vary in length', () => {
    expect(venueSimilarity('ARCUB', 'ARCUB — Hanul Gabroveni')).toBe(1)
  })

  test('an unknown venue is no evidence, not a disagreement', () => {
    expect(venueSimilarity(null, 'Control')).toBeNull()
    expect(venueSimilarity('Control', '')).toBeNull()
  })
})

describe('dateOverlap', () => {
  test('a start stored in UTC is compared on its Bucharest day, not its string prefix', () => {
    // 21:30Z on the 21st is 00:30 on the 22nd in Bucharest (summer).
    expect(dateOverlap(ev({ start: '2026-08-21T21:30:00.000Z', hasTime: true }), ev({ start: '2026-08-22' }))).toBe(true)
    expect(dateOverlap(ev({ start: '2026-08-21T21:30:00.000Z', hasTime: true }), ev({ start: '2026-08-21' }))).toBe(false)
  })

  test('single-day events overlap only on the same day', () => {
    expect(dateOverlap(ev({ start: '2026-08-21' }), ev({ start: '2026-08-21' }))).toBe(true)
    expect(dateOverlap(ev({ start: '2026-08-21' }), ev({ start: '2026-08-22' }))).toBe(false)
  })

  test('a day inside a long run overlaps it', () => {
    const run = ev({ start: '2026-08-01', end: '2026-11-01' })
    expect(dateOverlap(run, ev({ start: '2026-09-15' }))).toBe(true)
  })

  test('undated is null, not false', () => {
    expect(dateOverlap(ev({ start: null }), ev({ start: '2026-08-21' }))).toBeNull()
  })
})

describe('similarity', () => {
  test('a shared dedupe key short-circuits to a certain match', () => {
    const a = ev({ key: 'cfp:lumina', name: 'Totally different name' })
    const b = ev({ key: 'cfp:lumina', name: 'Something else again' })
    expect(similarity(a, b)).toBe(1)
  })

  test('a different title can never be rescued by venue and date', () => {
    // The critical guard: two genuinely different events at one venue on one night.
    const a = ev({ name: 'Jazz in the Park', venue: 'Control', start: '2026-08-21' })
    const b = ev({ name: 'Street Delivery', venue: 'Control', start: '2026-08-21' })
    expect(similarity(a, b)).toBe(0)
    expect(isSameEvent(a, b)).toBe(false)
  })

  test('same title at different venues is a touring show, not one event', () => {
    const a = ev({ name: 'Lumină difuză', venue: 'Combinatul Fondului Plastic', start: '2026-08-21' })
    const b = ev({ name: 'Lumină difuză', venue: 'Muzeul Național de Artă', start: '2026-08-21' })
    expect(isSameEvent(a, b)).toBe(false)
  })

  test('same title on non-overlapping dates is a repeat run', () => {
    const a = ev({ name: 'Retrospectivă Varda', venue: 'Elvire Popesco', start: '2026-08-21' })
    const b = ev({ name: 'Retrospectivă Varda', venue: 'Elvire Popesco', start: '2026-09-30' })
    expect(isSameEvent(a, b)).toBe(false)
  })

  test('the same event written up two different ways matches', () => {
    const a = ev({ name: 'Lumină difuză', venue: 'Combinatul Fondului Plastic', start: '2026-08-21', end: '2026-11-01' })
    const b = ev({ name: 'Expoziția „Lumina difuza" la Combinatul Fondului Plastic', venue: 'Combinatul Fondului Plastic', start: '2026-09-01' })
    expect(isSameEvent(a, b)).toBe(true)
  })
})

describe('mergeCluster', () => {
  const confirmed = ev({
    id: 'a', name: 'Lumină difuză', venue: 'Combinat', address: 'Str. Băiculești 29',
    start: '2026-08-21T19:00:00+03:00', hasTime: true, summary: 'The good summary.',
    link: 'https://venue.example/event', signals: ['recommended'], confidence: 'confirmed', checked: '2026-08-20',
    sources: [{ name: 'Combinat', url: 'https://venue.example/event', date: '2026-08-20' }],
  })
  const reported = ev({
    id: 'b', name: 'Expoziția Lumină difuză', venue: 'Combinatul Fondului Plastic',
    start: '2026-08-21', hasTime: false, summary: 'A thinner summary.', cost: 0,
    signals: ['free'], confidence: 'reported', checked: '2026-08-18',
    sources: [{ name: 'Curatorial', url: 'https://curatorial.example/x', date: '2026-08-18', kind: 'recommendation' }],
  })

  test('takes each field from the highest-confidence source that has it', () => {
    const merged = mergeCluster([reported, confirmed])
    expect(merged.summary).toBe('The good summary.')
    expect(merged.address).toBe('Str. Băiculești 29')
    expect(merged.link).toBe('https://venue.example/event')
  })

  test('records which source won each field, so a merge stays inspectable', () => {
    const merged = mergeCluster([reported, confirmed])
    expect(merged.fieldOrigins.summary).toMatchObject({ id: 'a', store: 'radar', confidence: 'confirmed', sources: ['Combinat'] })
    expect(merged.fieldOrigins.address.id).toBe('a')
    expect(merged.fieldOrigins.cost).toBeUndefined() // free wins: no price field is set
  })

  test('keeps the union of sources, never the intersection', () => {
    const merged = mergeCluster([reported, confirmed])
    expect(merged.sources.map((s) => s.name).sort()).toEqual(['Combinat', 'Curatorial'])
  })

  test('keeps the union of signals — a merge must not lose "recommended"', () => {
    const merged = mergeCluster([reported, confirmed])
    expect(merged.signals).toContain('recommended')
    expect(merged.signals).toContain('free')
  })

  test('start and hasTime move together, so no time is invented on a bare date', () => {
    const merged = mergeCluster([reported, confirmed])
    expect(merged.hasTime).toBe(true)
    expect(merged.start).toBe('2026-08-21T19:00:00+03:00')

    const noTime = mergeCluster([reported, ev({ ...confirmed, start: '2026-08-21', hasTime: false })])
    expect(noTime.hasTime).toBe(false)
  })

  test('the merged confidence is the best of the cluster, freshness the newest', () => {
    const merged = mergeCluster([reported, confirmed])
    expect(merged.confidence).toBe('confirmed')
    expect(merged.checked).toBe('2026-08-20')
  })

  test('a free event never keeps a price', () => {
    expect(mergeCluster([reported, confirmed]).cost).toBeNull()
  })

  test('saved-ness survives a merge', () => {
    const merged = mergeCluster([confirmed, ev({ ...reported, saved: true })])
    expect(merged.saved).toBe(true)
  })
})

describe('dedupeSources', () => {
  test('one article linked from two rows is one mention', () => {
    const out = dedupeSources([
      { name: 'B365', url: 'https://b365.ro/x?utm=1', date: '2026-08-01' },
      { name: 'B365', url: 'https://b365.ro/x', date: '2026-08-02' },
    ])
    expect(out).toHaveLength(1)
    expect(out[0].date).toBe('2026-08-02') // the newer mention wins
  })

  test('sources without urls are distinguished by name', () => {
    expect(dedupeSources([{ name: 'Buletin' }, { name: 'Curatorial' }])).toHaveLength(2)
  })
})

describe('dedupe (whole pool)', () => {
  test('four mentions of one exhibition collapse to one event with four sources', () => {
    const pool = [
      ev({ id: '1', name: 'Lumină difuză', venue: 'Combinat', start: '2026-08-21', end: '2026-11-01', sources: [{ name: 'B365' }] }),
      ev({ id: '2', name: 'Expoziția Lumina difuza', venue: 'Combinatul Fondului Plastic', start: '2026-09-01', sources: [{ name: 'Curatorial' }] }),
      ev({ id: '3', name: 'Lumina difuza', venue: 'Combinat', start: '2026-08-25', sources: [{ name: 'Facebook' }] }),
      ev({ id: '4', name: 'Lumină difuză — expoziție de grup', venue: 'Combinat', start: '2026-08-21', end: '2026-11-01', sources: [{ name: 'Buletin' }] }),
    ]
    const out = dedupe(pool)
    expect(out).toHaveLength(1)
    expect(out[0].sources.map((s) => s.name).sort()).toEqual(['B365', 'Buletin', 'Curatorial', 'Facebook'])
  })

  test('distinct events are left alone', () => {
    const pool = [
      ev({ id: '1', name: 'Jazz in the Park', venue: 'Control', start: '2026-08-21' }),
      ev({ id: '2', name: 'Street Delivery', venue: 'Control', start: '2026-08-21' }),
      ev({ id: '3', name: 'Retrospectivă Varda', venue: 'Elvire Popesco', start: '2026-08-22' }),
    ]
    expect(dedupe(pool)).toHaveLength(3)
  })

  test('is order-independent — the same pool shuffled yields the same count', () => {
    const pool = [
      ev({ id: '1', name: 'Lumină difuză', venue: 'Combinat', start: '2026-08-21', end: '2026-11-01' }),
      ev({ id: '2', name: 'Lumina difuza', venue: 'Combinat', start: '2026-09-01' }),
      ev({ id: '3', name: 'Trio Nocturn', venue: 'Control', start: '2026-08-21' }),
    ]
    expect(dedupe(pool)).toHaveLength(2)
    expect(dedupe([...pool].reverse())).toHaveLength(2)
  })

  test('an empty pool is fine', () => {
    expect(dedupe([])).toEqual([])
  })
})

describe('field provenance through a merge', () => {
  const row = (over) => ev({ origin: 'radar', confidence: 'reported', ...over })

  test('a field from a multi-source Radar row is credited to the row and ALL its sources, not the first one', () => {
    const multi = row({
      id: 'r1', name: 'Lumină difuză', venue: 'Combinat', start: '2026-08-21',
      sources: [{ name: 'Curatorial', kind: 'recommendation' }, { name: 'B365' }],
    })
    const merged = mergeCluster([multi])
    expect(merged.fieldOrigins.venue).toEqual({
      id: 'r1', store: 'radar', confidence: 'reported', checked: null, sources: ['Curatorial', 'B365'],
    })
  })

  test('your Wanderlist entry is a store, never an editorial source', () => {
    const saved = ev({ id: 'w1', name: 'Lumină difuză', venue: 'Combinat', origin: 'wanderlist', saved: true, sources: [{ name: 'Wanderlist', kind: 'saved' }] })
    const merged = mergeCluster([saved])
    expect(merged.fieldOrigins.venue).toMatchObject({ store: 'wanderlist', sources: [] })
  })

  test('the complete source list survives, whichever record won each field', () => {
    const a = row({ id: 'a', name: 'X', confidence: 'confirmed', sources: [{ name: 'Venue site' }] })
    const b = row({ id: 'b', name: 'X', sources: [{ name: 'B365' }, { name: 'Zile și Nopți' }] })
    expect(mergeCluster([a, b]).sources.map((s) => s.name)).toEqual(['Venue site', 'B365', 'Zile și Nopți'])
  })

  test('disagreeing days, times, venues, prices and pages are kept, with where each came from', () => {
    const a = row({
      id: 'a', name: 'Concert', confidence: 'confirmed', start: '2026-08-21T19:00:00+03:00', hasTime: true,
      venue: 'Sala Radio', cost: 60, link: 'https://sala.example/concert', sources: [{ name: 'Sala Radio' }],
    })
    const b = row({
      id: 'b', name: 'Concert', start: '2026-08-21T20:00:00+03:00', hasTime: true,
      venue: 'Ateneul Român', cost: 80, link: 'https://bilete.example/concert', sources: [{ name: 'B365' }],
    })
    const c = mergeCluster([b, a]).fieldConflicts
    expect(c.when.chosen).toEqual({ day: '2026-08-21', time: '19:00', end: null })
    expect(c.when.others).toEqual([{ value: { day: '2026-08-21', time: '20:00', end: null }, origin: expect.objectContaining({ id: 'b', sources: ['B365'] }) }])
    expect(c.venue.others[0].value).toBe('Ateneul Român')
    expect(c.cost.others[0].value).toBe(80)
    expect(c.link.others[0].value).toBe('https://bilete.example/concert')
  })

  test('more precision, silence and spelling variants are not disagreements', () => {
    const a = row({ id: 'a', name: 'X', confidence: 'confirmed', start: '2026-08-21T19:00:00+03:00', hasTime: true, venue: 'ARCUB', link: 'https://www.arcub.ro/x/' })
    const b = row({ id: 'b', name: 'X', start: '2026-08-21', venue: 'ARCUB — Hanul Gabroveni', link: 'http://arcub.ro/x?utm=1' })
    const c = row({ id: 'c', name: 'X' })
    expect(mergeCluster([a, b, c]).fieldConflicts).toEqual({})
  })

  test('"free" against a stated price is a disagreement', () => {
    const a = row({ id: 'a', name: 'X', confidence: 'confirmed', signals: ['free'] })
    const b = row({ id: 'b', name: 'X', cost: 40 })
    expect(mergeCluster([a, b]).fieldConflicts.cost).toMatchObject({ chosen: 0, others: [{ value: 40 }] })
  })

  test('a time is never borrowed from a different day: the opening night does not become the exhibition’s start', () => {
    const expo = row({ id: 'expo', name: 'Lumină', confidence: 'confirmed', start: '2026-08-01', end: '2026-10-30' })
    const vernissage = row({ id: 'vern', name: 'Lumină', start: '2026-08-14T19:00:00+03:00', hasTime: true })
    const merged = mergeCluster([expo, vernissage])
    expect(merged.start).toBe('2026-08-01')
    expect(merged.hasTime).toBe(false)
    expect(merged.fieldConflicts.when.others[0].value.day).toBe('2026-08-14')
  })

  test('a time from a lower-confidence record on the SAME day is still taken — and credited to that record', () => {
    const confirmed = row({ id: 'c', name: 'X', confidence: 'confirmed', start: '2026-08-21', sources: [{ name: 'Venue' }] })
    const reported = row({ id: 'r', name: 'X', start: '2026-08-21T19:00:00+03:00', hasTime: true, sources: [{ name: 'B365' }] })
    const merged = mergeCluster([confirmed, reported])
    expect(merged.hasTime).toBe(true)
    expect(merged.fieldOrigins.start).toMatchObject({ id: 'r', confidence: 'reported', sources: ['B365'] })
  })
})

describe('markSeen', () => {
  const radar = (over = {}) => normalizeEvent({ id: 'r1', origin: 'radar', name: 'Cineva are să vină', venue: 'ARCUB', start: '2026-12-07', ...over })
  const findings = (over = {}) => normalizeEvent({ id: 'f1', origin: 'wanderlist', saved: true, name: 'Cineva are să vină', venue: 'ARCUB, Strada Gabroveni 50-53, București', start: '2026-09-09', attended: true, ...over })

  test('another night of it you went to marks the new one seen, without merging the two', () => {
    const pool = markSeen(dedupe([radar(), findings()]))
    const event = pool.find((e) => e.radarId === 'r1')
    expect(event.saved).toBe(false)
    expect(event.seenOn).toBe('2026-09-09')
  })

  test('a row for another night you did not go to says nothing', () => {
    const event = markSeen(dedupe([radar(), findings({ attended: false })])).find((e) => e.radarId === 'r1')
    expect(event.seenOn).toBeUndefined()
  })

  test('a different show at the same venue is not seen', () => {
    const event = markSeen(dedupe([radar(), findings({ name: 'Unchiul Vanea' })])).find((e) => e.radarId === 'r1')
    expect(event.seenOn).toBeUndefined()
  })

  test('the same title at another venue is a touring show, not seen', () => {
    const event = markSeen(dedupe([radar(), findings({ venue: 'Teatrul Odeon, Calea Victoriei 40, București' })])).find((e) => e.radarId === 'r1')
    expect(event.seenOn).toBeUndefined()
  })

  test('takes the latest night when you went more than once', () => {
    const pool = markSeen(dedupe([radar(), findings({ id: 'a', start: '2026-03-01' }), findings({ id: 'b', start: '2026-09-09' })]))
    expect(pool.find((e) => e.radarId === 'r1').seenOn).toBe('2026-09-09')
  })
})

test('an event keeps its Radar id once it is in Wanderlist', () => {
  const radar = { id: 'r', origin: 'radar', name: 'Trio Nocturn', venue: 'Control', start: '2026-12-29', confidence: 'reported', checked: '2026-12-20' }
  const kept = { id: 'w', origin: 'wanderlist', name: 'Trio Nocturn', venue: 'Control', start: '2026-12-29', confidence: 'reported', checked: '2026-12-23', saved: true }
  expect(mergeCluster([radar, kept])).toMatchObject({ id: 'r', radarId: 'r', findingsId: 'w', saved: true })
})
