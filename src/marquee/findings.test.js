import { describe, it, expect } from 'vitest'
import {
  fold,
  placeMatches,
  buildFindingsIndex,
  savedShowing,
  savedForProduction,
  annotateSaved,
  wanderlistLabel,
  EMPTY_INDEX,
} from './findings.js'
import { toProductions } from './programme.js'

const finding = (over = {}) => ({
  id: 'f1',
  name: 'Marile speranțe',
  place: 'Teatrul Excelsior, Str. Academiei 28, București',
  plannedDate: '2026-09-05',
  dateExpiring: '2026-09-05',
  attended: false,
  going: false,
  ...over,
})

const showing = (over = {}) => ({
  key: 'k',
  venue: 'Teatrul Excelsior',
  title: 'Marile speranțe',
  date: '2026-09-05',
  time: '19:00',
  ticketState: 'open',
  hall: null,
  link: null,
  image: null,
  price: null,
  ...over,
})

describe('fold', () => {
  it('makes diacritics, case and punctuation irrelevant', () => {
    expect(fold('Marile speranțe')).toBe(fold('MARILE SPERANTE'))
    expect(fold('Ana Coman • Hidden Gems')).toBe('ana coman hidden gems')
    expect(fold('Cinema Muzeul Țăranului')).toBe('cinema muzeul taranului')
  })
})

describe('placeMatches', () => {
  it('finds the venue inside a Findings Place, which also carries street and city', () => {
    expect(placeMatches('Expirat Halele Carol, Strada Istrati 1, București', 'Expirat Halele Carol')).toBe(true)
  })

  it('is one-directional — a Place of just the city matches nothing', () => {
    // The failure this prevents: every venue in Bucharest matching a row whose
    // Place is "București", and the whole programme showing as already saved.
    expect(placeMatches('București', 'Teatrul Excelsior')).toBe(false)
  })

  it('keeps different venues apart', () => {
    expect(placeMatches('Teatrul Excelsior, București', 'Club Control')).toBe(false)
  })

  it('does not match on empty values', () => {
    expect(placeMatches('', 'Teatrul Excelsior')).toBe(false)
    expect(placeMatches('Teatrul Excelsior', '')).toBe(false)
  })
})

describe('savedShowing', () => {
  const index = buildFindingsIndex([finding()])

  it('matches the same night, however the title is accented', () => {
    expect(savedShowing(index, showing())?.id).toBe('f1')
    expect(savedShowing(index, showing({ title: 'MARILE SPERANTE' }))?.id).toBe('f1')
  })

  it('does not match another date of the same production', () => {
    expect(savedShowing(index, showing({ date: '2026-09-06' }))).toBeNull()
  })

  it('does not match the same title at a different venue', () => {
    expect(savedShowing(index, showing({ venue: 'Club Control' }))).toBeNull()
  })

  it('falls back to Date Expiring for a row with no Planned Date', () => {
    const noPlan = buildFindingsIndex([finding({ plannedDate: null })])
    expect(savedShowing(noPlan, showing())?.id).toBe('f1')
  })

  it('answers safely for an empty index or a dateless showing', () => {
    expect(savedShowing(EMPTY_INDEX, showing())).toBeNull()
    expect(savedShowing(index, showing({ date: null }))).toBeNull()
  })
})

describe('savedForProduction', () => {
  it('matches any date of the run, and a dated-differently row too', () => {
    const index = buildFindingsIndex([finding({ plannedDate: '2026-12-01', dateExpiring: null })])
    const production = toProductions([showing()])[0]
    expect(savedForProduction(index, production)).toHaveLength(1)
  })

  it('ignores a row with no name', () => {
    const index = buildFindingsIndex([finding({ name: '' })])
    expect(index.byProduction.size).toBe(0)
  })

  describe('where the title is not an identity (§9.70 venues)', () => {
    // Filarmonica heads every orchestral night "Concert simfonic" — a programme
    // category, not a name — so its adapter mints a `productionKey` and four
    // unrelated concerts become four cards. Matching Findings by TITLE undid
    // that: one kept night marked all four "in Wanderlist".
    const concerts = (dates) => toProductions(dates.map((date, i) => showing({
      key: `f${i}`,
      venue: 'Filarmonica George Enescu',
      title: 'Concert simfonic',
      productionKey: `key-${date}`,
      date,
    })))
    const kept = finding({
      name: 'Concert simfonic',
      place: 'Filarmonica George Enescu, Str. Benjamin Franklin 1-3, București',
      plannedDate: '2026-10-08',
      dateExpiring: '2026-10-08',
    })

    it('attributes a kept night to that night alone', () => {
      const index = buildFindingsIndex([kept])
      const productions = concerts(['2026-10-08', '2026-10-09', '2026-10-15', '2026-10-16'])
      expect(productions).toHaveLength(4)
      expect(productions.map((p) => savedForProduction(index, p).length)).toEqual([1, 0, 0, 0])
    })

    it('does not spread one keep across the season, end to end', () => {
      const index = buildFindingsIndex([kept])
      const annotated = annotateSaved(
        concerts(['2026-10-08', '2026-10-09', '2026-10-15', '2026-10-16']),
        index,
      )
      expect(annotated.map((p) => p.saved)).toEqual([true, false, false, false])
      expect(annotated.map((p) => p.savedAll)).toEqual([true, false, false, false])
    })

    it('drops a dateless row rather than attributing it to every concert', () => {
      // The deliberate cost. A row with no date cannot be pinned to one of a
      // season's identically-titled nights, so attributing it to all of them is
      // worse than to none — one silent omission beats four false claims.
      const index = buildFindingsIndex([finding({
        name: 'Concert simfonic',
        place: 'Filarmonica George Enescu, Str. Benjamin Franklin 1-3, București',
        plannedDate: null,
        dateExpiring: null,
      })])
      const productions = concerts(['2026-10-08', '2026-10-09'])
      expect(productions.map((p) => savedForProduction(index, p).length)).toEqual([0, 0])
    })

    it('leaves a venue whose title IS an identity exactly as it was', () => {
      // Excelsior names its shows. A row dated outside the listed run still
      // counts there — usually a keep for a date the theatre has since dropped.
      const index = buildFindingsIndex([finding({ plannedDate: '2026-12-01', dateExpiring: null })])
      const production = toProductions([showing()])[0]
      expect(production.productionKey).toBeNull()
      expect(savedForProduction(index, production)).toHaveLength(1)
    })
  })
})

describe('annotateSaved', () => {
  const run = toProductions([
    showing({ key: 'a', date: '2026-09-05' }),
    showing({ key: 'b', date: '2026-09-06' }),
    showing({ key: 'c', date: '2026-09-07' }),
  ])

  it('counts which dates of a run are saved, rather than flagging the whole run', () => {
    // The overstatement this replaces: keeping one night of a three-week run and
    // having the card claim the entire production was in Wanderlist.
    const [production] = annotateSaved(run, buildFindingsIndex([finding()]))
    expect(production.saved).toBe(true)
    expect(production.savedAll).toBe(false)
    expect([...production.savedDates]).toEqual(['2026-09-05'])
  })

  it('knows when the whole run is saved', () => {
    const index = buildFindingsIndex([
      finding({ id: 'a', plannedDate: '2026-09-05' }),
      finding({ id: 'b', plannedDate: '2026-09-06' }),
      finding({ id: 'c', plannedDate: '2026-09-07' }),
    ])
    const [production] = annotateSaved(run, index)
    expect(production.savedAll).toBe(true)
    expect(production.savedDates.size).toBe(3)
  })

  it('counts DATES, not showings, so a double bill on one night can be fully kept', () => {
    // Excelsior lists Tomcat at 17:00 and at 20:00 on the same date — two
    // showings, two keys, ONE date and one possible keep. Counting showings made
    // savedAll unreachable for any such run: "hide what's already in Wanderlist"
    // could never hide it, and the chip read "1 of 2 dates kept" for a date that
    // was entirely kept.
    const doubleBill = toProductions([
      showing({ key: 'x', date: '2026-09-05', time: '17:00' }),
      showing({ key: 'y', date: '2026-09-05', time: '20:00' }),
    ])
    const [production] = annotateSaved(doubleBill, buildFindingsIndex([finding({ plannedDate: '2026-09-05' })]))
    expect(production.showings).toHaveLength(2)
    expect(production.dateCount).toBe(1)
    expect(production.savedAll).toBe(true)
  })

  it('leaves everything unsaved against an empty index', () => {
    const [production] = annotateSaved(run, EMPTY_INDEX)
    expect(production.saved).toBe(false)
    expect(production.savedDates.size).toBe(0)
  })

  it('preserves the production it was given', () => {
    const [production] = annotateSaved(run, EMPTY_INDEX)
    expect(production.showings).toHaveLength(3)
    expect(production.title).toBe('Marile speranțe')
  })
})

describe('another showing is not "in Wanderlist"', () => {
  // ARCUB's "Cineva are să vină" on 7 Dec read "in Wanderlist" because the only
  // Findings row was the 9 Sep night, attended (2026-12-06).
  const tomorrow = toProductions([showing({ date: '2026-12-07' })])

  it('names a night you went to as seen, in the quiet voice, and does not count it as saved', () => {
    const [p] = annotateSaved(tomorrow, buildFindingsIndex([finding({ plannedDate: '2026-09-09', attended: true })]))
    expect(p.saved).toBe(false)
    expect(p.elsewhere).toEqual({ kind: 'seen', date: '2026-09-09' })
    expect(wanderlistLabel(p)).toEqual({ text: 'seen 9 Sept', tone: 'quiet' })
  })

  it('names another kept night as kept for that date', () => {
    const [p] = annotateSaved(tomorrow, buildFindingsIndex([finding({ plannedDate: '2026-12-12' })]))
    expect(p.saved).toBe(false)
    expect(wanderlistLabel(p).text).toMatch(/^kept for 12 Dec/)
  })

  it('prefers the latest night you went to over a later kept one', () => {
    const index = buildFindingsIndex([
      finding({ id: 'a', plannedDate: '2026-03-01', attended: true }),
      finding({ id: 'b', plannedDate: '2026-09-09', attended: true }),
      finding({ id: 'c', plannedDate: '2026-12-20' }),
    ])
    const [p] = annotateSaved(tomorrow, index)
    expect(p.elsewhere).toEqual({ kind: 'seen', date: '2026-09-09' })
  })

  it('still calls a row with no date at all "in Wanderlist": nothing says it is another night', () => {
    const [p] = annotateSaved(tomorrow, buildFindingsIndex([finding({ plannedDate: null, dateExpiring: null })]))
    expect(p.saved).toBe(true)
    expect(wanderlistLabel(p)).toEqual({ text: 'in Wanderlist', tone: 'saved' })
  })

  it('this night kept but already ticked Attended says so', () => {
    const [p] = annotateSaved(tomorrow, buildFindingsIndex([finding({ plannedDate: '2026-12-07', attended: true })]))
    expect(p.saved).toBe(true)
    expect(p.markedAttended).toBe(true)
    expect(wanderlistLabel(p)).toEqual({ text: 'in Wanderlist · marked attended', tone: 'saved' })
  })

  it('a night you skipped is said so, and one skipped on another date is not "seen" or "kept"', () => {
    const [here] = annotateSaved(tomorrow, buildFindingsIndex([finding({ plannedDate: '2026-12-07', skipped: true })]))
    expect(wanderlistLabel(here)).toEqual({ text: 'in Wanderlist · skipped', tone: 'saved' })
    const [other] = annotateSaved(tomorrow, buildFindingsIndex([finding({ plannedDate: '2026-09-09', skipped: true })]))
    expect(wanderlistLabel(other)).toBeNull()
  })

  it('this night kept beats another seen night', () => {
    const index = buildFindingsIndex([
      finding({ id: 'a', plannedDate: '2026-09-09', attended: true }),
      finding({ id: 'b', plannedDate: '2026-12-07' }),
    ])
    expect(wanderlistLabel(annotateSaved(tomorrow, index)[0])).toEqual({ text: 'in Wanderlist', tone: 'saved' })
  })

  it('says nothing when Wanderlist has nothing', () => {
    expect(wanderlistLabel(annotateSaved(tomorrow, EMPTY_INDEX)[0])).toBeNull()
  })
})
