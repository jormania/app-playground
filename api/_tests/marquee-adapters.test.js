// The adapters, against markup actually served by the four sites on 2026-08-26
// (api/_lib/marquee/__fixtures__/). Trimmed to a handful of rows each, but not
// edited — every quirk asserted below is one the real page has.

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

import excelsior, { freeSeats } from '../_lib/marquee/excelsior.js'
import eventbook from '../_lib/marquee/eventbook.js'
import filarmonica from '../_lib/marquee/filarmonica.js'
import jsonld from '../_lib/marquee/jsonld.js'
import oveit, { vendorFromUrl } from '../_lib/marquee/oveit.js'
import iabilet, { seatsNote } from '../_lib/marquee/iabilet.js'
import tnb from '../_lib/marquee/tnb.js'
import mystage from '../_lib/marquee/mystage.js'
import { dropCovered } from '../_lib/marquee/touring.js'
import cndb, { isCourse, registrationForm } from '../_lib/marquee/cndb.js'
import grivita from '../_lib/marquee/grivita.js'
import salaradio, { parseMeridiemTime } from '../_lib/marquee/salaradio.js'
import quantic, { startTimeOf } from '../_lib/marquee/quantic.js'
import expirat from '../_lib/marquee/expirat.js'
import { listingBlocks } from '../_lib/marquee/iabiletRows.js'
import { ADAPTERS } from '../_lib/marquee/registry.js'
import odeon, { parseLocationLine } from '../_lib/marquee/odeon.js'
import { dropUmbrellaListings } from '../_lib/marquee/jsonld.js'
import { inferYear, slug, eventKey, parseTime, parseIsoDateTime, decodeEntities, dedupe, makeEvent, proseParagraphs } from '../_lib/marquee/shared.js'
import { assess, scanVenue, horizonFor, failureReason, looksLikeWaitingRoom, isWaitingRoomUrl, probeWaitingRoom, HORIZON_DAYS, MOVIE_HORIZON_DAYS, STATUS } from '../_lib/marquee/scan.js'
import { judge } from '../_lib/marquee/health.js'
import { summarize } from '../_lib/marquee/diff.js'

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../_lib/marquee/__fixtures__')
const fixture = (name) => readFileSync(join(FIXTURES, name), 'utf8')

const AUG = new Date('2026-08-26T09:00:00Z')

describe('shared helpers', () => {
  describe('inferYear — the piece most likely to be quietly wrong', () => {
    it('reads a month still ahead as this year', () => {
      expect(inferYear('27', 'Aug', AUG)).toBe('2026-08-27')
      expect(inferYear('1', 'Oct', AUG)).toBe('2026-10-01')
    })

    it('rolls a month already past into next year', () => {
      // A programme read in December that lists "10 Ian" means January, not a
      // January eleven months gone.
      expect(inferYear('10', 'Ian', new Date('2026-12-15T09:00:00Z'))).toBe('2027-01-10')
    })

    it('keeps a just-passed date inside the current month rather than jumping a year', () => {
      // Listings routinely still show yesterday's show. Reading that as next year
      // would put a phantom event 12 months out and fake a "new event" every scan.
      expect(inferYear('24', 'Aug', AUG)).toBe('2026-08-24')
    })

    it('understands Romanian month names that differ from English', () => {
      expect(inferYear('3', 'Noi', AUG)).toBe('2026-11-03')
      expect(inferYear('3', 'Mai', AUG)).toBe('2027-05-03')
      expect(inferYear('3', 'Iun', AUG)).toBe('2027-06-03')
    })

    it('returns null for nonsense instead of a plausible wrong date', () => {
      expect(inferYear('40', 'Aug', AUG)).toBeNull()
      expect(inferYear('3', 'Smarch', AUG)).toBeNull()
      expect(inferYear(null, null, AUG)).toBeNull()
    })
  })

  it('slug folds diacritics so a title tweak cannot fake a new event', () => {
    expect(slug('Marile speranțe')).toBe('marile-sperante')
    expect(slug('Marile sperante')).toBe(slug('Marile speranțe'))
    expect(slug('Cinema Muzeul Țăranului')).toBe('cinema-muzeul-taranului')
  })

  it('eventKey is venue + date + title, and the time when there is one', () => {
    expect(eventKey('Teatrul Excelsior', '2026-09-05', 'Marile speranțe'))
      .toBe('teatrul-excelsior:2026-09-05:marile-sperante')
    expect(eventKey('Teatrul Excelsior', '2026-09-23', 'Tomcat', '20:00'))
      .toBe('teatrul-excelsior:2026-09-23T20:00:tomcat')
    // Two showings on one day are two events, not one.
    expect(eventKey('X', '2026-09-23', 'T', '17:00')).not.toBe(eventKey('X', '2026-09-23', 'T', '20:00'))
  })

  it('decodes the numeric entities eventbook emits for every diacritic', () => {
    expect(decodeEntities('Dou&#259;zeci &#537;i')).toBe('Douăzeci și')
  })

  it('parseTime rejects impossible clock values rather than passing them on', () => {
    expect(parseTime('la ora 19:00')).toBe('19:00')
    expect(parseTime('99:99')).toBeNull()
    expect(parseTime('35 lei')).toBeNull()
  })

  describe('proseParagraphs — skip past the boilerplate, not a synopsis parser', () => {
    it('takes the first real paragraphs, skipping short label lines', () => {
      const html = '<p>7 lei</p><p>A real synopsis paragraph, long enough to actually be a sentence about the show.</p>'
      expect(proseParagraphs(html)).toBe('A real synopsis paragraph, long enough to actually be a sentence about the show.')
    })

    it('stops at `max`, even when a later paragraph would also qualify', () => {
      const html = '<p>First real paragraph, easily past the length floor this filter uses.</p>'
        + '<p>Second real paragraph, also easily past the length floor this filter uses.</p>'
        + '<p>Third real paragraph, which should never be reached because max defaults to two.</p>'
      const result = proseParagraphs(html)
      expect(result).toContain('First real paragraph')
      expect(result).toContain('Second real paragraph')
      expect(result).not.toContain('Third real paragraph')
    })

    it('returns null rather than an empty string when nothing qualifies', () => {
      expect(proseParagraphs('<p>7 lei</p><p>90 lei</p>')).toBeNull()
      expect(proseParagraphs('')).toBeNull()
    })
  })

  it('makeEvent clips an overlong description at a word boundary, never mid-word', () => {
    const long = 'word '.repeat(200).trim()
    const event = makeEvent({ venue: 'V', title: 'T', date: '2026-09-01', description: long })
    expect(event.description.length).toBeLessThanOrEqual(501) // 500 + the ellipsis char
    expect(event.description.endsWith('…')).toBe(true)
    expect(event.description.endsWith(' …')).toBe(false) // no stray space before it
    const short = makeEvent({ venue: 'V', title: 'T', date: '2026-09-01', description: 'A short one.' })
    expect(short.description).toBe('A short one.')
    const none = makeEvent({ venue: 'V', title: 'T', date: '2026-09-01' })
    expect(none.description).toBeNull()
  })

  it('makeEvent folds a doubled separator in a hall so it never reads as a second hall', () => {
    // Real bug: Oveit's own `location` field is free text typed per event —
    // "Ateneul Roman / sala mare" and "Ateneul Roman // sala mare" showed up
    // as two separate hall chips for the same real hall.
    const a = makeEvent({ venue: 'Filarmonica George Enescu', title: 'X', date: '2026-09-01', hall: 'Ateneul Roman / sala mare' })
    const b = makeEvent({ venue: 'Filarmonica George Enescu', title: 'Y', date: '2026-09-02', hall: 'Ateneul Roman // sala mare' })
    expect(a.hall).toBe(b.hall)
    expect(a.hall).toBe('Ateneul Roman / sala mare')
  })

  it('dedupe keeps the first of a repeated key', () => {
    const a = { key: 'x', title: 'first' }
    expect(dedupe([a, { key: 'x', title: 'second' }, { key: 'y' }])).toEqual([a, { key: 'y' }])
  })

  describe('parseIsoDateTime — Teatrul Odeon’s own dates never zero-pad', () => {
    it('reads a properly zero-padded ISO string, as every other JSON-LD source does', () => {
      expect(parseIsoDateTime('2026-09-12T20:00+00:00')).toEqual({ date: '2026-09-12', time: '20:00' })
    })

    it('reads Odeon’s own un-padded month/day/hour without misreading the time', () => {
      // The real bug: a fixed slice(11, 16) assumed the "T" always sits at
      // index 10, which single-digit month or day shifts left — every Odeon
      // event read as dateless (and, before the date check even ran, the
      // time slice landed on "0:00+" instead of "20:00").
      expect(parseIsoDateTime('2026-9-12T20:00+0:00')).toEqual({ date: '2026-09-12', time: '20:00' })
      expect(parseIsoDateTime('2026-9-2T9:05+0:00')).toEqual({ date: '2026-09-02', time: '09:05' })
    })

    it('reads a date with no time at all', () => {
      expect(parseIsoDateTime('2026-09-12')).toEqual({ date: '2026-09-12', time: null })
    })

    it('is null/null for garbage rather than throwing', () => {
      expect(parseIsoDateTime('not a date')).toEqual({ date: null, time: null })
      expect(parseIsoDateTime(undefined)).toEqual({ date: null, time: null })
    })
  })
})

describe('Teatrul Excelsior', () => {
  const venue = { name: 'Teatrul Excelsior', url: 'https://teatrul-excelsior.ro/program/', adapter: 'excelsior' }
  const events = excelsior.parse([{ body: fixture('excelsior.html') }], { venue, now: AUG })

  it('reads every agenda row', () => {
    expect(events).toHaveLength(6)
  })

  it('reads a showing whole', () => {
    expect(events[0]).toMatchObject({
      venue: 'Teatrul Excelsior',
      title: 'Tomcat',
      date: '2026-09-23',
      time: '17:00',
      ticketState: 'sold-out',
    })
    expect(events[0].link).toMatch(/^https:\/\/teatrul-excelsior\.ro\/spectacol\//)
  })

  it('reads both ticket states off the markup, without inferring either', () => {
    expect(events.map((e) => e.ticketState)).toEqual([
      'sold-out', 'open', 'open', 'open', 'open', 'open',
    ])
  })

  it('keeps two showings of one production on one day apart, with their own ticket states', () => {
    // Tomcat plays twice on 23 Sep: 17:00 is sold out, 20:00 is on sale. Keying on
    // venue+date+title alone collapsed these into one row that reported SOLD OUT
    // for both — the app lying about a show you could still get into.
    const tomcat = events.filter((e) => e.title === 'Tomcat')
    expect(tomcat).toHaveLength(2)
    expect(tomcat.map((e) => e.date)).toEqual(['2026-09-23', '2026-09-23'])
    expect(tomcat.map((e) => e.time)).toEqual(['17:00', '20:00'])
    expect(tomcat.map((e) => e.ticketState)).toEqual(['sold-out', 'open'])
    expect(new Set(tomcat.map((e) => e.key)).size).toBe(2)
    expect(dedupe(tomcat)).toHaveLength(2)
  })

  it('gives one production across several dates one key each', () => {
    const meta = events.filter((e) => e.title === 'Metamorfoza')
    expect(meta.map((e) => e.date)).toEqual(['2026-09-24', '2026-09-25', '2026-09-26', '2026-09-26'])
    expect(new Set(meta.map((e) => e.key)).size).toBe(4)
  })

  it('asks for one detail page per DISTINCT production, not per showing', () => {
    // Tomcat and Metamorfoza between them are 6 rows in the fixture but only 2
    // distinct links — a run's dates all share one detail page.
    const follow = excelsior.follow([{ body: fixture('excelsior.html') }])
    expect(follow.map((r) => r.url).sort()).toEqual([
      'https://teatrul-excelsior.ro/spectacol/metamorfoza/',
      'https://teatrul-excelsior.ro/spectacol/tomcat/',
    ])
  })

  describe('posters — the listing has none; only a production’s own detail page does', () => {
    const detailPages = [
      { body: fixture('excelsior-detail-tomcat.html') },
      { body: fixture('excelsior-detail-metamorfoza.html') },
    ]

    it('attaches each production’s own poster, matched by the detail page’s own canonical URL', () => {
      const withPosters = excelsior.parse([{ body: fixture('excelsior.html') }, ...detailPages], { venue, now: AUG })
      const tomcat = withPosters.filter((e) => e.title === 'Tomcat')
      const meta = withPosters.filter((e) => e.title === 'Metamorfoza')
      expect(tomcat.every((e) => e.image === 'https://teatrul-excelsior.ro/wp-content/uploads/2025/04/TOMCAT-vizual-1-scaled-e1746876802831.jpg')).toBe(true)
      expect(meta.every((e) => e.image === 'https://teatrul-excelsior.ro/wp-content/uploads/2025/10/A9100136-1-scaled.jpg')).toBe(true)
    })

    it('is unaffected by the order detail pages come back in', () => {
      const reversed = excelsior.parse([{ body: fixture('excelsior.html') }, ...[...detailPages].reverse()], { venue, now: AUG })
      const tomcat = reversed.find((e) => e.title === 'Tomcat')
      expect(tomcat.image).toContain('TOMCAT-vizual')
    })

    it('leaves a production posterless when its detail page never came back, rather than crashing', () => {
      const onlyOne = excelsior.parse([{ body: fixture('excelsior.html') }, detailPages[0]], { venue, now: AUG })
      const meta = onlyOne.find((e) => e.title === 'Metamorfoza')
      expect(meta.image).toBeNull()
    })

    it('treats a show with no featured image set as a real answer, not a failure', () => {
      // Yoast only emits og:image when a featured image exists; some shows on
      // this very site genuinely don't have one set.
      const withNoCover = excelsior.parse(
        [{ body: fixture('excelsior.html') }, { body: fixture('excelsior-detail-no-cover.html') }],
        { venue, now: AUG },
      )
      expect(withNoCover.every((e) => e.image === null)).toBe(true)
    })

    it('reads the real synopsis off the same detail page it already fetches for the poster', () => {
      const withDetails = excelsior.parse([{ body: fixture('excelsior.html') }, ...detailPages], { venue, now: AUG })
      const tomcat = withDetails.find((e) => e.title === 'Tomcat')
      expect(tomcat.description).toContain('Jess')
      expect(tomcat.description).not.toContain('premieră pe țară') // too short to qualify, correctly skipped
    })

    it('reads the real per-date ticket state off the same detail page, not the listing’s (§9.51)', () => {
      // The bug as reported: "Metamorfoza" showed as buyable on every date —
      // the listing's own "Cumpără bilete" column says exactly that for all
      // four rows — while the real site marked every one "Sold out". The
      // detail page (already fetched here for posters/synopsis) carries the
      // real per-showing state; it should win.
      const withDetails = excelsior.parse([{ body: fixture('excelsior.html') }, ...detailPages], { venue, now: AUG })
      const meta = withDetails.filter((e) => e.title === 'Metamorfoza')
      expect(meta).toHaveLength(4)
      expect(meta.every((e) => e.ticketState === 'sold-out')).toBe(true)
    })

    it('reproduces the reported case: both showings SOLD OUT in the listing (§9.81)', () => {
      // 2026-09-16, verbatim from the live page: BOTH of Tomcat's 23 Sept
      // showings marked SOLD OUT, while its detail page still offered "Alege
      // locurile" on each and the ticketing back-end still held two free seats
      // apiece. Marquee showed "2 left" twice under a programme page that said
      // the opposite — the contradiction that prompted the rule.
      const listing = fixture('excelsior.html').replace(
        /(el-column-tickets[\s\S]*?)Cump[ăa]r[ăa] bilete/g,
        '$1SOLD OUT',
      )
      const events = excelsior.parse([{ body: listing }, ...detailPages], { venue, now: AUG })
      const tomcat = events.filter((e) => e.title === 'Tomcat')
      // Both stay OPEN, because the detail page and the seat map both say so
      // and measuring the whole programme (§9.82) showed the detail page is not
      // the careless source. What changes is that the disagreement is carried.
      expect(tomcat.map((e) => e.ticketState)).toEqual(['open', 'open'])
      expect(tomcat.map((e) => e.listingSoldOut)).toEqual([true, true])
      // And both are still asked about — the count is precisely what tells two
      // seats apart from none on a night the theatre calls gone.
      expect(excelsior.enrich([{ body: listing }, ...detailPages])).toHaveLength(2)
    })

    it('still ignores the listing’s BUY button, which is what §9.51 actually found', () => {
      // The half of §9.51 that did not age: "Cumpără bilete" is printed on
      // every row whatever the truth. Metamorfoza's four dates say exactly that
      // in the listing and "Sold out" on the detail page, and the detail page
      // must still win — otherwise this change would have traded one wrong
      // answer for four.
      const withDetails = excelsior.parse([{ body: fixture('excelsior.html') }, ...detailPages], { venue, now: AUG })
      const meta = withDetails.filter((e) => e.title === 'Metamorfoza')
      expect(meta).toHaveLength(4)
      expect(meta.every((e) => e.ticketState === 'sold-out')).toBe(true)
    })

    it('carries the listing’s SOLD OUT as a caveat, without resolving it (§9.82)', () => {
      // Tomcat's listing row marks 17:00 SOLD OUT; its detail page offers
      // "Alege locurile" for both showings. §9.81 briefly let the listing win.
      // Measuring every sold-out showing on the live programme settled it the
      // other way: on eleven of thirteen the two sources agree exactly and the
      // seat map confirms zero seats, so the detail page is not the careless
      // one — and where they disagree the seats are real enough to show.
      const withDetails = excelsior.parse([{ body: fixture('excelsior.html') }, ...detailPages], { venue, now: AUG })
      const tomcat = withDetails.filter((e) => e.title === 'Tomcat')
      expect(tomcat.map((e) => e.time)).toEqual(['17:00', '20:00'])
      expect(tomcat.map((e) => e.ticketState)).toEqual(['open', 'open'])
      // Only the contradicted showing is marked. The flag is never set on a
      // night nobody disagreed about, or it would mean nothing.
      expect(tomcat.map((e) => e.listingSoldOut)).toEqual([true, false])
    })

    it('never marks a showing contested when the listing merely shows its buy button', () => {
      // Metamorfoza: listing says "Cumpără bilete" on all four, detail says
      // Sold out on all four. That is not a disagreement worth flagging — it is
      // §9.51's static call-to-action being worth nothing, as it always was.
      const withDetails = excelsior.parse([{ body: fixture('excelsior.html') }, ...detailPages], { venue, now: AUG })
      const meta = withDetails.filter((e) => e.title === 'Metamorfoza')
      expect(meta.every((e) => e.ticketState === 'sold-out')).toBe(true)
      expect(meta.every((e) => e.listingSoldOut === false)).toBe(true)
    })

    describe('seat counts behind an “Alege locurile” button (§9.68)', () => {
      const seatMap = (name) => JSON.parse(fixture(name))
      const oneLeft = () => seatMap('excelsior-seatmap-one-left.json')
      const noneLeft = () => seatMap('excelsior-seatmap-none-left.json')

      it('counts only genuinely FREE seats — a held one is not one you can buy', () => {
        // The fixture is the live response for Familia Addams' 8 Sept showing,
        // trimmed: one free seat, some sold, some sitting in other people's
        // baskets. Counting the held ones would recreate the overcount this
        // whole hop exists to fix.
        expect(freeSeats(oneLeft())).toBe(1)
        expect(freeSeats(noneLeft())).toBe(0)
      })

      it('reads a response that never came back as unknown, not as zero', () => {
        // Null and 0 are different answers and both are real: null is "we
        // couldn't read this", 0 is "the button is up and the house is gone".
        expect(freeSeats(undefined)).toBeNull()
        expect(freeSeats('not json')).toBeNull()
        expect(freeSeats(JSON.stringify({ result: 1, data: {} }))).toBeNull()
      })

      it('asks only about showings the detail page itself says are on sale', () => {
        // Metamorfoza's four dates are all sold out; Tomcat's two are open.
        // A sold-out night's state already says everything, so it is never
        // asked about — that is what keeps this hop small.
        const requests = excelsior.enrich(detailPages)
        expect(requests).toHaveLength(2)
        expect(requests.every((r) => r.method === 'POST')).toBe(true)
        expect(requests.map((r) => r.tag.when)).toEqual(['2026-09-23T17:00', '2026-09-23T20:00'])
        expect(requests.every((r) => r.tag.canonical === 'https://teatrul-excelsior.ro/spectacol/tomcat/')).toBe(true)
      })

      it('sends each showing’s OWN ticketing id, read from above its date header', () => {
        // The ids are per-showing and printed just before their own date
        // header; picking them up forwards would hand every showing the NEXT
        // one's seats.
        const ids = excelsior.enrich(detailPages)
          .map((r) => JSON.parse(new URLSearchParams(r.body).get('data')).eventInstanceId)
        expect(ids).toEqual([70017, 70020])
      })

      it('attaches the count to the right showing, by tag and not by order', () => {
        const requests = excelsior.enrich(detailPages)
        const answered = [
          // Deliberately reversed: every request goes to the same URL, so the
          // tag is the only thing keeping one showing's seats off another's.
          { tag: requests[1].tag, json: noneLeft() },
          { tag: requests[0].tag, json: oneLeft() },
        ]
        const events = excelsior.parse(
          [{ body: fixture('excelsior.html') }, ...detailPages, ...answered],
          { venue, now: AUG },
        )
        const tomcat = events.filter((e) => e.title === 'Tomcat')
        expect(tomcat.map((e) => e.time)).toEqual(['17:00', '20:00'])
        expect(tomcat.map((e) => e.seatsLeft)).toEqual([1, 0])
      })

      it('leaves seatsLeft null when the hop never ran, rather than guessing', () => {
        const events = excelsior.parse([{ body: fixture('excelsior.html') }, ...detailPages], { venue, now: AUG })
        expect(events.every((e) => e.seatsLeft === null)).toBe(true)
        // …and the ticket states it already read are untouched by any of this.
        expect(events.filter((e) => e.title === 'Tomcat').every((e) => e.ticketState === 'open')).toBe(true)
      })

      it('never pairs a count with a state that came from the listing’s fallback column', () => {
        // No detail pages: every state here is the listing's static
        // "Cumpără bilete", which §9.51 established is not a live signal. A
        // real number beside it would read far more confident than the pair
        // deserves.
        const answered = [{ tag: { kind: 'seats', canonical: 'https://teatrul-excelsior.ro/spectacol/tomcat/', when: '2026-09-23T20:00' }, json: oneLeft() }]
        const events = excelsior.parse([{ body: fixture('excelsior.html') }, ...answered], { venue, now: AUG })
        expect(events.every((e) => e.seatsLeft === null)).toBe(true)
        // The guard doing the work: the 20:00 showing reads `open` off the
        // listing's buy button, and only the detail-page requirement keeps a
        // real number from being pinned to a signal that is not one.
        const late = events.find((e) => e.title === 'Tomcat' && e.time === '20:00')
        expect(late.ticketState).toBe('open')
        expect(late.seatsLeft).toBeNull()
      })
    })

    it('falls back to the listing’s own column when the detail fetch never came back', () => {
      // No detail pages at all here — the same call the top-level `events`
      // fixture in this describe already makes — must still read the
      // listing's signal exactly as before this existed.
      expect(events.find((e) => e.title === 'Tomcat' && e.time === '17:00').ticketState).toBe('sold-out')
    })
  })
})

describe('eventbook', () => {
  const venue = {
    name: 'Cinema Elvira Popescu',
    url: 'https://eventbook.ro/hall/cinema-elvire-popesco',
    adapter: 'eventbook',
    config: 'cinema-elvire-popesco',
  }
  const pages = [{ body: fixture('eventbook.html') }]
  const events = eventbook.parse(pages, { venue })

  it('skips the ticket-carnet rows, which are listed like showings but have no date', () => {
    // Five blocks in the fixture; the first two are carnets.
    expect(events).toHaveLength(3)
    expect(events.every((e) => !/carnet/i.test(e.title))).toBe(true)
  })

  it('reads a showing whole, with the year and time the site actually prints', () => {
    expect(events[0]).toMatchObject({
      venue: 'Cinema Elvira Popescu',
      date: '2026-08-26',
      time: '18:00',
      ticketState: 'open',
    })
    expect(events[0].link).toMatch(/^https:\/\/eventbook\.ro\/film\//)
    expect(events[0].title.length).toBeGreaterThan(2)
  })

  it('reads the poster off eventbook’s own CDN — it was there all along, just never extracted', () => {
    expect(events[0].image).toMatch(/^https:\/\/storage\.googleapis\.com\/.*\.webp$/)
    expect(events.every((e) => e.image)).toBe(true)
  })

  it('reads the price off the same block — it was there too, just never extracted', () => {
    expect(events.every((e) => e.price === 27)).toBe(true)
  })

  it('takes the leading number and ignores a trailing tariff name', () => {
    // "27 lei (Bilet Întreg)" — seen on the live site, not (yet) in this fixture.
    const withTariffName = eventbook.parse([{
      body: '<div id="performance">'
        + '<a href="/film/x" class="text-dark event-title d-block text-uppercase text-decoration-none">'
        + '<h5>Test Film</h5></a>'
        + '<span class="msym">calendar_month</span> 26 Aug 2026'
        + '<span class="msym">schedule</span> 18:00'
        + '<span class="text-muted">price:</span> 27 lei (Bilet Întreg)'
        + '<a href="/x" class="add_in_cart"></a>'
        + '</div>',
    }], { venue })
    expect(withTariffName[0].price).toBe(27)
  })

  it('discovers its own pagination from page 1', () => {
    const more = eventbook.follow(pages, { venue })
    expect(more.length).toBeGreaterThan(0)
    expect(more[0].url).toBe('https://eventbook.ro/hall/cinema-elvire-popesco?page=2')
    expect(more.every((r) => !/page=1\b/.test(r.url))).toBe(true)
  })

  it('reads a time for every showing', () => {
    // The time is bare text after the icon span, behind ~40 spaces of template
    // indentation. A length-capped match ran out before reaching it and every
    // showing silently lost its time — which no other assertion would notice.
    expect(events.every((e) => /^\d{2}:\d{2}$/.test(e.time))).toBe(true)
  })

  it('does not re-list a showing that appears on two pages', () => {
    const twice = eventbook.parse([...pages, ...pages], { venue })
    expect(dedupe(twice)).toHaveLength(3)
  })

  describe('Club Control — a real bug caught from a phone screenshot (2026-08-26)', () => {
    const clubVenue = { name: 'Club Control', url: 'https://eventbook.ro/hall/club-control', adapter: 'eventbook', config: 'club-control' }
    const clubEvents = eventbook.parse([{ body: fixture('eventbook-club-control.html') }], { venue: clubVenue })

    it('matches a `/music/` link, not only `/film/` — every Club Control listing used to get none at all', () => {
      expect(clubEvents.every((e) => e.link?.startsWith('https://eventbook.ro/music/'))).toBe(true)
    })

    it('falls back to the last time folded into the date line when there is no dedicated schedule span', () => {
      // "3 septembrie 2026, Open doors: 19:30 | Concert: 20:30 | Club night:
      // 22:00" — no <span class="msym">schedule</span> at all in this block,
      // unlike every other one. 22:00 (the actual ticketed slot) is also what
      // the SAME night's other, normally-formatted listing block says.
      const noScheduleSpan = clubEvents[0]
      expect(noScheduleSpan.date).toBe('2026-09-03')
      expect(noScheduleSpan.time).toBe('22:00')
    })

    it('collapses eventbook’s own two separate listing blocks for one night into one showing once the time agrees', () => {
      // The site itself lists this night as two blocks (likely a per-room or
      // per-tariff split on eventbook's end) with otherwise-identical title,
      // date and link — once time resolves the same way for both, they carry
      // the same key and the app's own dedupe (scan.js) collapses them. Two
      // survive out of this parse() call directly (dedupe runs one level up,
      // proven already by "does not re-list…" above) — this just proves the
      // KEY now actually matches between them, which it didn't before the
      // time fix.
      expect(clubEvents).toHaveLength(2)
      expect(new Set(clubEvents.map((e) => e.key)).size).toBe(1)
    })
  })
})

describe('Filarmonica (Strapi feed)', () => {
  const venue = { name: 'Filarmonica George Enescu', adapter: 'filarmonica', url: 'https://www.filarmonicaenescu.ro/ro/evenimente' }
  const events = filarmonica.parse([{ json: JSON.parse(fixture('filarmonica.json')) }], { venue })

  it('maps the feed rows', () => {
    expect(events).toHaveLength(3)
    expect(events[0]).toMatchObject({
      venue: 'Filarmonica George Enescu',
      title: 'Recital cameral',
      date: '2026-09-29',
      hall: 'Ateneul Român · Sala Mare',
    })
  })

  it('reads Bucharest wall time, not the stored UTC hour', () => {
    // The feed stores 16:00Z for a concert the venue prints as 19:00.
    expect(events[0].time).toBe('19:00')
  })

  it('trusts the feed’s own button state, not the presence of a ticket URL', () => {
    // Rows labelled "Cumpără bilete" routinely carry no ticketUrl — reading the URL
    // as the signal reported concerts with tickets on sale as having none.
    expect(events[0].ticketState).toBe('sold-out') // buyLabel "Sold Out" + disableBuy
    expect(events[1].ticketState).toBe('open')     // buyLabel set, ticketUrl absent
    expect(events[1].ticketsUrl).toBeNull()
  })

  it('flattens the feed’s block-editor description into plain text', () => {
    // Strapi's rich-text format nests text runs inside blocks inside an array —
    // real programme content (soloists, pieces), just not a plain string.
    expect(events[0].description).toContain('Martha Argerich')
    expect(events[0].description).toContain('pian')
  })

  it('keys a production on its programme, not on the feed’s category heading', () => {
    // The two vocal-simfonic rows are the SAME concert on consecutive nights —
    // identical programme, identical poster, different slug — and must group as
    // one production. The recital shares neither and must not join them (§9.70).
    expect(events[1].productionKey).toBe(events[2].productionKey)
    expect(events[0].productionKey).not.toBe(events[1].productionKey)
  })

  it('splits two different concerts that share a heading', () => {
    // The bug this exists for: "Recital cameral" is what Filarmonica calls every
    // chamber recital of the season, so grouping by title collapsed a month of
    // unrelated concerts into one card wearing the first one's poster and price.
    const feed = JSON.parse(fixture('filarmonica.json'))
    const other = structuredClone(feed.data[0])
    other.attributes.slug = 'recital-cameral-7702'
    other.attributes.startDateAndTime = '2026-10-03T16:00:00.000Z'
    other.attributes.endDateAndTime = '2026-10-03T18:00:00.000Z'
    other.attributes.description = [
      { type: 'heading', children: [{ text: 'Cvintetul V Coloris', type: 'text' }] },
    ]
    other.attributes.media = { data: { attributes: { url: 'https://fge-strapi.s3.eu-central-1.amazonaws.com/v_coloris.jpg' } } }
    feed.data.push(other)

    const parsed = filarmonica.parse([{ json: feed }], { venue })
    const recitals = parsed.filter((e) => e.title === 'Recital cameral')
    expect(recitals).toHaveLength(2)
    expect(recitals[0].productionKey).not.toBe(recitals[1].productionKey)
  })

  it('falls back to the poster, then the slug, when a row has no programme text', () => {
    // Weaker discriminators, in descending order of how well they identify a
    // programme — never null while the feed gives any of the three, because a
    // null key drops the row back onto title grouping, which is the bug.
    const feed = JSON.parse(fixture('filarmonica.json'))
    const bare = structuredClone(feed.data[0])
    bare.attributes.description = null
    const noPoster = structuredClone(bare)
    noPoster.attributes.media = null
    feed.data.push(bare, noPoster)

    const parsed = filarmonica.parse([{ json: feed }], { venue })
    const [posterKeyed, slugKeyed] = parsed.slice(-2).map((e) => e.productionKey)
    expect(posterKeyed).toBeTruthy()
    expect(slugKeyed).toBeTruthy()
    expect(posterKeyed).not.toBe(slugKeyed)
  })

  it('asks the feed for events that have not ended yet, soonest first', () => {
    const [req] = filarmonica.requests(venue, { now: AUG })
    expect(req.json).toBe(true)
    expect(decodeURIComponent(req.url)).toContain('endDateAndTime][$gte]=2026-08-26')
    expect(decodeURIComponent(req.url)).toContain('sort[0]=startDateAndTime:asc')
  })
})

describe('Oveit (the ticketing platform, as a source)', () => {
  const venue = {
    name: 'Filarmonica George Enescu',
    adapter: 'oveit',
    url: 'https://oveit.com/hub/org/l7PDAr7y',
    config: 'l7PDAr7y',
  }
  const pages = [{ json: JSON.parse(fixture('oveit.json')) }]
  const events = oveit.parse(pages, { venue })

  it('reads the vendor id out of a hub URL', () => {
    expect(vendorFromUrl('https://oveit.com/hub/org/l7PDAr7y')).toBe('l7PDAr7y')
    expect(vendorFromUrl('https://oveit.com/hub/event/QzvN4wzk')).toBeNull()
    expect(vendorFromUrl('not a url')).toBeNull()
  })

  it('maps the feed rows', () => {
    expect(events).toHaveLength(3)
    expect(events[0]).toMatchObject({
      venue: 'Filarmonica George Enescu',
      title: 'Recital cameral',
      date: '2026-09-29',
      ticketState: 'open',
      price: 150,
    })
    expect(events[0].hall).toMatch(/Ateneul/)
    expect(events[0].ticketsUrl).toBe('https://oveit.com/hub/event/QzvN4wzk')
  })

  it('reads the venue’s own wall clock, not the stored UTC hour', () => {
    // 16:00Z is the 19:00 printed on the ticket.
    expect(events[0].time).toBe('19:00')
  })

  it('never claims sold out — the feed has no such flag', () => {
    // Absent price means "no price published", not "gone". Inventing a sold-out
    // state from silence is exactly the false precision this app refuses.
    const noPrice = oveit.parse([{ json: { events: [{
      id: 'x', name: 'Concert', timeInterval: { startsAt: '2026-10-01T16:00:00.000000Z' },
      minmaxticketsprices: { minPrice: 0, maxPrice: 0 },
    }] } }], { venue })
    expect(noPrice[0].ticketState).toBe('none')
    expect(noPrice[0].price).toBeNull()
    expect(events.some((e) => e.ticketState === 'sold-out')).toBe(false)
  })

  it('gives each concert its own identity when the vendor names them all the same', () => {
    // The bug this exists for, on Filarmonica's real autumn season (three pages,
    // captured live 2026-09-12): the venue heads four unrelated concerts "Recital
    // cameral", two more "Stagiunea de marți seara" and two "Recital vocal". Keyed
    // by title they grouped into 14 cards, and the recital card claimed four dates
    // under Martha Argerich's poster at 150 lei — the 3 October one is a wind
    // quintet at 70 (§9.70). `productionKey` is what programme.js groups on;
    // toProductions itself is tested on the src side (api/_lib imports no src).
    const season = [1, 2, 3].map((n) => ({ json: JSON.parse(fixture(`oveit-season-p${n}.json`)) }))
    const rows = oveit.parse(season, { venue })
    expect(rows).toHaveLength(19)
    expect(new Set(rows.map((e) => e.productionKey)).size).toBe(19)

    const recitals = rows.filter((e) => e.title === 'Recital cameral')
    expect(recitals.map((e) => e.date)).toEqual(['2026-09-29', '2026-10-03', '2026-10-28', '2026-10-31'])
    expect(recitals.map((e) => e.price)).toEqual([150, 70, 70, 70])
    expect(new Set(recitals.map((e) => e.productionKey)).size).toBe(4)
    // Four concerts, four posters and four links — the merged card showed the
    // first night's of each for all of them.
    expect(new Set(recitals.map((e) => e.image)).size).toBe(4)
    expect(new Set(recitals.map((e) => e.link)).size).toBe(4)
  })

  it('still groups a run that reuses one poster across its nights', () => {
    // The reason the key is the poster and not the row id: each Oveit row is one
    // ticketed night, so an id-keyed identity would split a vendor selling the
    // same show on consecutive evenings — the case grouping exists for.
    const run = { events: [
      { id: 'a', name: 'Tomcat', timeInterval: { startsAt: '2026-10-01T17:00:00.000000Z' },
        cover: { original: 'https://cdn.example/tomcat.jpg' }, minmaxticketsprices: { minPrice: 60, maxPrice: 0 } },
      { id: 'b', name: 'Tomcat', timeInterval: { startsAt: '2026-10-02T17:00:00.000000Z' },
        cover: { original: 'https://cdn.example/tomcat.jpg' }, minmaxticketsprices: { minPrice: 60, maxPrice: 0 } },
    ] }
    const rows = oveit.parse([{ json: run }], { venue })
    expect(rows[0].productionKey).toBe(rows[1].productionKey)
  })

  it('falls back to title grouping for a row with no poster', () => {
    // Silence is not evidence that two nights are different concerts, so a
    // coverless row keeps the behaviour every Oveit vendor had before the key.
    const bare = { events: [
      { id: 'a', name: 'Concert', timeInterval: { startsAt: '2026-10-01T17:00:00.000000Z' }, minmaxticketsprices: { minPrice: 60, maxPrice: 0 } },
    ] }
    expect(oveit.parse([{ json: bare }], { venue })[0].productionKey).toBeNull()
  })

  it('pages until the feed says nothing is left', () => {
    // Page size is read from the page in hand rather than assumed. This fixture
    // is trimmed to 3 rows (the live page carries 8), so 4 remaining reads as two
    // more pages instead of one. That is the safe direction to be wrong in: an
    // extra request returns an empty page, whereas under-counting would silently
    // drop the tail of a season.
    const more = oveit.follow(pages, { venue })
    expect(more.map((r) => r.url)).toEqual([2, 3].map((n) =>
      `https://membership-api.oveit.com/v1/vendor/l7PDAr7y/events?page=${n}&include=type,timeInterval,dateTimeFormat,location,cover,currency,minmaxticketsprices,seatingChart,tickets`))

    expect(oveit.follow([{ json: { events: [], remainingEvents: 0 } }], { venue })).toEqual([])
  })

  it('stops at a page cap rather than looping if remainingEvents never falls', () => {
    const runaway = oveit.follow([{ json: { events: [{}], remainingEvents: 9999 } }], { venue })
    expect(runaway.length).toBeLessThanOrEqual(7)
  })

  it('asks for nothing when the URL names no vendor', () => {
    expect(oveit.requests({ ...venue, config: null, url: 'https://oveit.com/hub' })).toEqual([])
  })
})

describe('iabilet (a venue page that fans out into weekly bundles — Cinema Europa)', () => {
  const venue = {
    name: 'Cinema Europa',
    adapter: 'iabilet',
    url: 'https://www.iabilet.ro/bilete-cinema-europa-venue-5877/',
    config: '5877',
  }
  const bundlePage = { body: fixture('iabilet-bundle.html') }
  // **The venue page as iabilet serves it since 2026-10-18** (§9.94): no
  // schema.org markup anywhere on it, the programme in `event-list-item` rows.
  // Three single-day screenings and three multi-day weekend bundles, which is
  // the same mix the JSON-LD carried — the markup changed, the structure did
  // not. `iabilet-venue.html` and `iabilet-venue-mixed.html` were the two
  // earlier shapes of this page and are gone with the reader that read them.
  const venuePage = { url: venue.url, body: fixture('iabilet-rows-europa.html') }
  const mixedVenue = venuePage
  const pipeBundle = {
    url: 'https://www.iabilet.ro/bilete-keanu-reeves-weekend-131369/',
    body: fixture('iabilet-bundle-pipe.html'),
  }
  const screeningPage = {
    url: 'https://www.iabilet.ro/bilete-jesus-del-cerro-lansare-de-carte-proiectie-hawaii-133141/',
    body: fixture('iabilet-screening.html'),
  }

  it('finds the child bundle links on the venue page', () => {
    // A multi-day row is a themed weekend whose showings live on its own page;
    // the venue page names it and nothing more. The test that used to live here
    // also asserted the venue page listed NO individual showings, which stopped
    // being true in 2026-09 (§9.90) and is asserted properly below.
    const bundles = iabilet.follow([venuePage], { venue, now: AUG })
      .filter((r) => /weekend/i.test(r.url))
    expect(bundles.length).toBe(3)
    expect(bundles[0].url).toBe('https://www.iabilet.ro/bilete-sold-out-weekend-132938/')
  })

  it('reads the rows iabilet left behind when it dropped its listing JSON-LD', () => {
    // The outage this reader was written for: not one `application/ld+json`
    // block survives on the page, and every fact the old reader took from them
    // is still there in the row markup.
    expect(fixture('iabilet-rows-europa.html')).not.toContain('application/ld+json')
    const events = iabilet.parse([venuePage], { venue, now: AUG })
    expect(events.length).toBeGreaterThan(0)
    expect(events.every((e) => e.date && e.title && e.link)).toBe(true)
  })

  it('infers the year the rows no longer carry, forward from the scan date', () => {
    // A row says "21 oct" and nothing else. Read in August that is this
    // October; read in December it would be next year's. The old JSON-LD
    // carried a full ISO timestamp and never needed this.
    const events = iabilet.parse([venuePage], { venue, now: AUG })
    expect(events.every((e) => e.date.startsWith('2026-1'))).toBe(true)
    const nextYear = iabilet.parse([venuePage], { venue, now: new Date('2026-12-20T09:00:00Z') })
    expect(nextYear.every((e) => e.date.startsWith('2027-'))).toBe(true)
  })

  it('reads iabilet’s own low-stock line off a tariff row', () => {
    // Both wordings, live on the site: singular for the last one, plural for
    // the rest. Everything else on a row says nothing about stock.
    expect(seatsNote('<p class="text-danger">Mai sunt doar 4 bilete disponibile</p>')).toBe(4)
    expect(seatsNote('<p class="text-danger">Mai este doar 1 bilet disponibil</p>')).toBe(1)
    expect(seatsNote('<span>Bilet preț întreg</span>')).toBeNull()
    expect(seatsNote(null)).toBeNull()
  })

  it('counts a showing only when every open tariff says how few are left', () => {
    // One silent tariff means iabilet has more of that tier than it warns
    // about, which is not a number — so the showing stays uncounted rather
    // than reporting the loud tier's stock as the whole showing's.
    const row = (name, price, note) => `<div data-is-tariff="1" data-tariff-id="1" data-tariff-name="${name}" data-tariff-sell-price="${price}" data-tariff-sell-currency="RON">`
      + `<span>${name}</span>${note ? `<p class="text-danger">${note}</p>` : ''}</div>`
    const page = (rows) => ({ body: '<script type="application/ld+json">/*<![CDATA[*/'
      + JSON.stringify({ '@type': 'Event', startDate: '2026-09-04T18:00', url: 'https://www.iabilet.ro/bilete-x-1/' })
      + '/*]]>*/</script>' + rows.join('') })

    const both = iabilet.parse([page([
      row('Vineri, 4 septembrie - 18:00 - Solaris - Bilet pret intreg', '30', 'Mai sunt doar 3 bilete disponibile'),
      row('Vineri, 4 septembrie - 18:00 - Solaris - Bilet pret redus', '20', 'Mai sunt doar 3 bilete disponibile'),
    ])], { venue })
    expect(both).toHaveLength(1)
    // One pool counted twice, not six tickets: the largest notice, never the sum.
    expect(both[0].seatsLeft).toBe(3)

    const oneQuiet = iabilet.parse([page([
      row('Vineri, 4 septembrie - 18:00 - Solaris - Bilet pret intreg', '30', 'Mai sunt doar 3 bilete disponibile'),
      row('Vineri, 4 septembrie - 18:00 - Solaris - Bilet pret redus', '20', null),
    ])], { venue })
    expect(oneQuiet[0].seatsLeft).toBeNull()
    expect(oneQuiet[0].ticketState).toBe('open')
  })

  it('ignores a low-stock line on a sold-out tier, and on the weekend pass', () => {
    // A sold-out tier is not an open tariff, so it neither demands a notice nor
    // contributes one. The Abonament row carries a real notice in the live
    // fixture and is dropped before any of this, being a pass and not a showing.
    const events = iabilet.parse([{ body: fixture('iabilet-bundle-hyphen.html') }], { venue })
    expect(fixture('iabilet-bundle-hyphen.html')).toContain('Mai sunt doar 2 bilete disponibile')
    expect(events.every((e) => !/abonament/i.test(e.title))).toBe(true)
    expect(events.every((e) => e.seatsLeft === null)).toBe(true)
  })

  it('reads the showings out of one bundle page, dropping the weekend pass', () => {
    const events = iabilet.parse([bundlePage], { venue })
    // 4 showings in the fixture (Chungking Express, Parasite, Memories of
    // Murder, In the Mood for Love) each sold at two price tiers that must
    // collapse into ONE event — never the two Abonament (subscription) rows,
    // which have no date or time of their own and are not a showing.
    expect(events).toHaveLength(4)
    expect(events.every((e) => !/abonament/i.test(e.title))).toBe(true)
  })

  it('reads a showing whole, at the cheapest still-open price', () => {
    const [chungking] = iabilet.parse([bundlePage], { venue })
    expect(chungking).toMatchObject({
      venue: 'Cinema Europa',
      title: 'Chungking Express',
      date: '2026-08-28',
      time: '18:15',
      ticketState: 'open',
      price: 20, // the discounted tariff, not the 30-lei full price
    })
    expect(chungking.link).toBe('https://www.iabilet.ro/bilete-asian-spotlight-vol-2-130105/')
  })

  it('survives the one malformed tariff string in the fixture', () => {
    // "In the Mood for Love - Bilet preț redus)elevi, studenti, pemsionari)" —
    // a stray parenthesis right after "redus" that must not spill into the
    // title, which the em-dash/"Bilet" split boundary never even looks at.
    const events = iabilet.parse([bundlePage], { venue })
    expect(events.some((e) => e.title === 'In the Mood for Love')).toBe(true)
  })

  it('calls a showing sold out only once every one of its price tiers is', () => {
    // The two Abonament rows are dropped as not-a-showing, but their OWN sold-out
    // state ("Stoc epuizat") must never leak onto a real film's tariff group —
    // there is no shared key between them.
    const events = iabilet.parse([bundlePage], { venue })
    expect(events.every((e) => e.ticketState === 'open')).toBe(true)
  })

  it('reads the bundle’s own year-bearing date, not "today", for its day-and-month rows', () => {
    // The tariff text carries no year ("28 august"); the bundle's own JSON-LD
    // startDate is what anchors it, so a bundle spanning a year boundary reads
    // correctly regardless of when the scan happens to run.
    const events = iabilet.parse([bundlePage], { venue })
    expect(events.every((e) => e.date.startsWith('2026-08'))).toBe(true)
  })

  it('reads the hyphen-only tariff format iaBilet switched to on 2026-09 (no em dash anywhere)', () => {
    // The site dropped the em dash before the title at some point — every
    // separator in "Vineri, 4 septembrie - 18:00 - Dr. Strangelove - Bilet
    // pret intreg" is now a plain hyphen. This broke the parser entirely
    // (Cinema Europa reported "no events could be read") until parseTariffName
    // stopped requiring the em dash.
    const hyphenPage = { body: fixture('iabilet-bundle-hyphen.html') }
    const events = iabilet.parse([hyphenPage], { venue })
    expect(events).toHaveLength(2)
    expect(events.every((e) => !/abonament/i.test(e.title))).toBe(true)
    const strangelove = events.find((e) => e.title === 'Dr. Strangelove')
    expect(strangelove).toMatchObject({
      venue: 'Cinema Europa',
      title: 'Dr. Strangelove',
      date: '2026-09-04',
      time: '18:00',
      ticketState: 'open',
    })
  })

  describe('the pipe separator, and the screenings that are not bundles (§9.90)', () => {
    it('reads a tariff row whose title is introduced by a pipe', () => {
      // The break: iabilet respelled the separator before the film title a
      // THIRD time — em dash, then hyphen, now "18:00 | Speed". Every row on
      // every bundle page stopped parsing at once, Cinema Europa went to zero
      // events, and the health gate reported markup change. It was right.
      const events = iabilet.parse([pipeBundle], { venue })
      expect(events.length).toBeGreaterThan(0)
      expect(events.map((e) => e.title)).toContain('Speed')
      expect(events.find((e) => e.title === 'Speed'))
        .toMatchObject({ date: '2026-10-02', time: '18:00', price: 20 })
    })

    it('reads the bullet separator and the "Tarif" tier name (§9.98)', () => {
      // 2026-12-04: "Vineri, 4 decembrie - 21:00 • The Thing - Tarif intreg".
      // A fourth respelling of the separator, and the tier word changed from
      // "Bilet" to "Tarif" in the same release. Every bundle showing dropped,
      // Cinema Europa fell to 2 events against a floor of 3.
      const events = iabilet.parse([{
        url: 'https://www.iabilet.ro/bilete-cozy-winter-weekend-132962/',
        body: fixture('iabilet-bundle-bullet.html'),
      }], { venue })
      // One event per film, not one per tier: "The Thing - Tarif intreg" and
      // "The Thing - Tarif redus" are the same showing at two prices.
      expect(events.map((e) => e.title)).toEqual([
        'The Chronicles of Narnia: The Lion, the Witch and the Wardrobe',
        'The Thing',
        'The Grand Budapest Hotel',
      ])
      expect(events.find((e) => e.title === 'The Thing'))
        .toMatchObject({ date: '2026-12-04', time: '21:00', price: 20 })
      // The two season-pass rows carry no date and are not showings.
      expect(events.some((e) => /abonament/i.test(e.title))).toBe(false)
    })

    it('still reads the two older spellings', () => {
      // Accepting all three is the point: a reversion must not break this again.
      expect(iabilet.parse([bundlePage], { venue }).length).toBeGreaterThan(0)
      expect(iabilet.parse([{ body: fixture('iabilet-bundle-hyphen.html') }], { venue }).length)
        .toBeGreaterThan(0)
    })

    it('reads a single-day screening straight off the venue page', () => {
      // A single-day row is already most of an Event — name, date, poster,
      // synopsis, price — so the only thing its own page is worth is the hour.
      const events = iabilet.parse([mixedVenue], { venue, now: AUG })
      expect(events).toHaveLength(3)
      expect(events.every((e) => e.image && e.date && e.title)).toBe(true)
      expect(events.map((e) => e.title)).toContain('Proiecție „Fjord”')
    })

    it('reads the ticket state off the row\u2019s own class, which is all that is left of it', () => {
      // The `offers` block is gone with the rest of the JSON-LD. What remains
      // is `event-without-stock` on the row, and a price when there is one to
      // print — so a priced row is buyable, a marked row is sold out, and a row
      // with neither says nothing either way rather than being guessed at.
      const events = iabilet.parse([mixedVenue], { venue, now: AUG })
      const soldOut = events.find((e) => e.title === 'Proiecție „Fjord”')
      expect(soldOut.ticketState).toBe('sold-out')
      expect(soldOut.ticketsUrl).toBeNull()
      const open = events.find((e) => /Jesús/.test(e.title))
      expect(open).toMatchObject({ ticketState: 'open', price: 30 })
    })

    it('strips the campaign tracking iabilet hangs off every link', () => {
      // `?ica_source=VenuePage&ica_medium=site&…` is on every anchor in the
      // row. `link` is the event's identity here — the detail hop fetches it
      // and the cache is keyed on it — so a URL carrying which page you arrived
      // from would key one event two ways the day the campaign name changes.
      const events = iabilet.parse([mixedVenue], { venue, now: AUG })
      expect(events.every((e) => !e.link.includes('ica_source'))).toBe(true)
      expect(events.every((e) => e.link.startsWith('https://www.iabilet.ro/bilete-'))).toBe(true)
    })

    it('leaves a screening without an hour rather than inventing one', () => {
      // A venue-page row carries a date and no clock, the same gap quantic.js
      // found on this host when the JSON-LD was still there.
      const events = iabilet.parse([mixedVenue], { venue, now: AUG })
      expect(events.every((e) => e.time === null)).toBe(true)
      expect(events.every((e) => e.date)).toBe(true)
    })

    it('follows every child, but for two different reasons', () => {
      // §9.90 cut this to the bundles alone, on the grounds that a screening's
      // page would cost a request to learn nothing the venue page had not said.
      // §9.91 put the screenings back, because there WAS one thing: the hour.
      // The difference is that those hops are now cached and the bundles are
      // not — see the caching tests below.
      const followed = iabilet.follow([mixedVenue], { venue, now: AUG })
      expect(followed).toHaveLength(6)
      expect(followed.filter((r) => /weekend/i.test(r.url))).toHaveLength(3)
    })

    it('never emits a showing twice across the two passes', () => {
      const events = iabilet.parse([mixedVenue, pipeBundle], { venue, now: AUG })
      expect(new Set(events.map((e) => e.key)).size).toBe(events.length)
      expect(events.filter((e) => e.time === null)).toHaveLength(3)
      expect(events.filter((e) => e.time !== null).length).toBeGreaterThan(0)
    })

    it('a bundle row contributes nothing until its own page is read', () => {
      // A multi-day row names a weekend and lists none of its films. The three
      // events the venue page yields are its three single-day rows; the
      // weekends arrive only with their children's tariff rows.
      const events = iabilet.parse([venuePage], { venue, now: AUG })
      expect(events).toHaveLength(3)
      expect(events.every((e) => !/weekend/i.test(e.title))).toBe(true)
    })
  })


  describe('the hour a screening keeps on its own page (§9.91)', () => {
    it('gives a one-off screening its start time', () => {
      const events = iabilet.parse([mixedVenue, screeningPage], { venue, now: AUG })
      const screening = events.find((e) => /Jesús/.test(e.title))
      expect(screening.time).toBe('19:00')
      expect(screening.key).toContain('19:00')
    })

    it('leaves a screening whose page was not fetched without an hour', () => {
      // A skipped or failed hop costs that screening its time and nothing else
      // — never a guessed one.
      const events = iabilet.parse([mixedVenue, screeningPage], { venue, now: AUG })
      expect(events.filter((e) => e.time === null).length).toBe(2)
      expect(events.every((e) => e.date && e.title)).toBe(true)
    })

    it('reads a remembered hour exactly as it reads a fetched one', () => {
      const record = iabilet.extractDetail(screeningPage)
      const cached = iabilet.parse([mixedVenue], { venue, now: AUG, details: { [screeningPage.url]: record } })
      const fetched = iabilet.parse([mixedVenue, screeningPage], { venue, now: AUG })
      expect(cached).toEqual(fetched)
    })

    it('follows the bundles FIRST, so the per-scan budget never starves one', () => {
      // A starved screening costs an hour; a starved bundle costs its showings.
      // §9.78's budget is handed out in request order on a cold cache, so the
      // cheap loss has to come last.
      const followed = iabilet.follow([mixedVenue], { venue, now: AUG }).map((r) => r.url)
      expect(followed).toHaveLength(6)
      expect(followed.slice(0, 3).every((u) => /weekend/i.test(u))).toBe(true)
      expect(followed.slice(3).every((u) => !/weekend/i.test(u))).toBe(true)
    })

    it('REFUSES to cache a bundle page, because that page is the programme', () => {
      // detailCache.js's third condition, expressed per page rather than per
      // adapter — the first reader that had to. Remembering a bundle would mean
      // not re-fetching it, and its tariff rows ARE the showings.
      expect(iabilet.extractDetail(pipeBundle)).toBeNull()
      expect(iabilet.extractDetail(screeningPage)).toEqual({ time: '19:00' })
    })

    it('trusts a remembered hour for three days, not the default week', () => {
      expect(iabilet.detailTtlMs).toBe(3 * 24 * 60 * 60 * 1000)
    })
  })

})

describe('tnb (one venue, 7 halls sharing it)', () => {
  const venue = { name: 'Teatrul Național București', url: 'https://www.tnb.ro/ro/bilete-online', adapter: 'tnb' }
  const listing = { url: venue.url, body: fixture('tnb.html') }
  const events = tnb.parse([listing], { venue })

  it('reads every hall off one page — 9 showings across 4 halls in the fixture', () => {
    expect(events).toHaveLength(9)
    const halls = new Set(events.map((e) => e.hall))
    expect(halls).toEqual(new Set(['Amfiteatru', 'Sala Atelier', 'Sala Pictura', 'Sala "Ion Caramitru"', 'Sala Studio']))
  })

  it('reads the numeric day/month/year triplet, not a month name', () => {
    expect(events[0]).toMatchObject({ venue: 'Teatrul Național București', date: '2026-08-26', time: '20:30' })
  })

  it('reads ticket state from the button, not from any implied default', () => {
    // Both states are real markup on this page, not inferred.
    const placebo = events.find((e) => e.title === '(D)efectul Placebo')
    const luizaZan = events.find((e) => e.title === 'Concert Luiza Zan & Muse Quartet')
    expect(placebo.ticketState).toBe('open')
    expect(placebo.ticketsUrl).toBe('https://www.bilet.ro/eveniment/defectul-placebo-18709-64050')
    expect(luizaZan.ticketState).toBe('sold-out')
    expect(luizaZan.ticketsUrl).toBeNull()
  })

  it('fixes TNB’s own percent-mis-encoded ticket href rather than reproducing the 404', () => {
    // The fixture's first row emits `href="https%3A%2F%2Fwww.bilet.ro%2F..."` verbatim
    // — a bug on TNB's own site. A literal href like that 404s if left alone.
    const placebo = events.find((e) => e.title === '(D)efectul Placebo')
    expect(placebo.ticketsUrl).toMatch(/^https:\/\/www\.bilet\.ro\//)
  })

  it('treats the same title twice in one day, same hall, different times, as two showings', () => {
    const copilarie = events.filter((e) => e.title === 'Amintiri din copilărie')
    expect(copilarie).toHaveLength(2)
    expect(copilarie.map((e) => e.time).sort()).toEqual(['11:00', '19:00'])
  })

  describe('posters — one hop per distinct production, matched by request URL', () => {
    const placeboPage = { url: 'https://www.tnb.ro/ro/defectul-placebo-2026', body: fixture('tnb-detail-placebo.html') }
    const luizaPage = { url: 'https://www.tnb.ro/ro/concert-luiza-zan-muse-quartet', body: fixture('tnb-detail-luiza-zan.html') }

    it('discovers one detail request per distinct production link, not per showing', () => {
      const requests = tnb.follow([listing])
      expect(requests).toHaveLength(7) // 9 showings, 2 of them repeat an already-seen title
      expect(requests.map((r) => r.url)).toContain('https://www.tnb.ro/ro/amintiri-din-copilarie')
    })

    it('attaches each production’s own poster', () => {
      const withPosters = tnb.parse([listing, placeboPage, luizaPage], { venue })
      expect(withPosters.find((e) => e.title === '(D)efectul Placebo').image)
        .toBe('https://www.tnb.ro/uploads/articles/2943/2686/small_large_Afis_placebo_2022-Nou13.jpg')
      expect(withPosters.find((e) => e.title === 'Concert Luiza Zan & Muse Quartet').image)
        .toBe('https://www.tnb.ro/uploads/articles/2938/2682/small_Luiza_Zan.jpg')
    })

    it('is unaffected by the order detail pages come back in', () => {
      const reversed = tnb.parse([listing, luizaPage, placeboPage], { venue })
      expect(reversed.find((e) => e.title === '(D)efectul Placebo').image).toContain('Afis_placebo')
    })

    it('leaves a production posterless when its detail page never came back', () => {
      const onlyOne = tnb.parse([listing, placeboPage], { venue })
      expect(onlyOne.find((e) => e.title === 'Concert Luiza Zan & Muse Quartet').image).toBeNull()
    })

    it('leaves a production posterless when its own page genuinely has no cover', () => {
      const noCover = tnb.parse([listing, { url: 'https://www.tnb.ro/ro/defectul-placebo-2026', body: fixture('tnb-detail-no-cover.html') }], { venue })
      expect(noCover.find((e) => e.title === '(D)efectul Placebo').image).toBeNull()
    })

    it('reads the synopsis off the same detail page, past the content-advisory paragraph TNB prints first', () => {
      const withDetails = tnb.parse([listing, placeboPage, luizaPage], { venue })
      const placebo = withDetails.find((e) => e.title === '(D)efectul Placebo')
      expect(placebo.description).toContain('nerecomandat minorilor') // the advisory, kept
      expect(placebo.description).toContain('spectacol viu') // the real synopsis, also kept
    })
  })
})

describe('mystage (Teatrul Unteatru today — any mystage.ro venue the same way)', () => {
  const venue = { name: 'Teatrul Unteatru', url: 'https://www.mystage.ro/locatii/teatrul-unteatru-321', adapter: 'mystage' }
  const events = mystage.parse([{ body: fixture('mystage-unteatru.html') }], { venue })

  it('reads the events straight out of the embedded __NEXT_DATA__ JSON, no HTML parsing', () => {
    expect(events).toHaveLength(3)
    expect(events[0]).toMatchObject({
      venue: 'Teatrul Unteatru',
      title: 'Masacrul',
      date: '2026-08-28',
      time: '19:00',
      hall: null,
      ticketState: 'open',
    })
  })

  it('names a real hall when there is one, and treats mystage’s own "-" placeholder as none', () => {
    const mass = events.find((e) => e.title === 'MASS')
    expect(mass.hall).toBe('Sala Mare')
    expect(events.find((e) => e.title === 'Masacrul').hall).toBeNull()
  })

  it('reads the poster straight from the JSON — no follow() hop needed at all', () => {
    expect(events[0].image).toMatch(/^https:\/\/mystage-static/)
  })

  it('reads the description straight from the JSON too — already plain prose, nothing to extract', () => {
    expect(events[0].description).toContain('Două cupluri')
    // MASS's fixture entry carries no description field at all.
    expect(events.find((e) => e.title === 'MASS').description).toBeNull()
  })

  it('reads ticket state off the seating map, not mystage’s own isAvailable flag (§9.47)', () => {
    // "MASS" is the reported bug: isAvailable: true on the JSON itself, same as
    // every other event on the page, but its one seating category is at
    // available: 0 with no price — which is how mystage writes a house that has
    // sold out, and labels it (§9.107).
    expect(events.find((e) => e.title === 'MASS').ticketState).toBe('sold-out')
    // A real showing with seats left reads open regardless of the flag too.
    expect(events.find((e) => e.title === 'Masacrul').ticketState).toBe('open')
    // So is zero seats with the price still on it.
    expect(events.find((e) => e.title === 'Constructed Sold Out Example').ticketState).toBe('sold-out')
  })

  it('reports the seats its own map has been carrying all along (§9.73)', () => {
    // The same map §9.47 read for ticket state carries `total` beside
    // `available`, per category — 8 of 80 for Masacrul. mystage IS Unteatru's
    // box office, so that map is the house.
    expect(events.find((e) => e.title === 'Masacrul')).toMatchObject({ seatsLeft: 8, seatsTotal: 80 })
  })

  it('counts only categories a buyer can choose, and never counts a closed house', () => {
    // MASS's one category has no price left on it: null, not zero.
    expect(events.find((e) => e.title === 'MASS')).toMatchObject({ seatsLeft: null, seatsTotal: null })
    // A sold-out showing is already fully described by its state, the same
    // rule every other reader follows.
    expect(events.find((e) => e.title === 'Constructed Sold Out Example')).toMatchObject({ seatsLeft: null, seatsTotal: null })
  })

  it('never reports a price of 0 as a real price', () => {
    // mystage's own primary-occurrence price is routinely 0 before a date goes on
    // sale — reporting that as "free" would be false precision, not a real answer.
    expect(events.find((e) => e.title === 'MASS').price).toBeNull()
    expect(events.find((e) => e.title === 'Masacrul').price).toBe(110.17)
  })

  it('builds a working link from the numeric event id even without mystage’s own slug', () => {
    // mystage's routing only keys on the trailing id — any slug text before it is
    // decorative, so a slug built here works even if it doesn't byte-match theirs.
    expect(events[0].link).toBe('https://www.mystage.ro/spectacole/masacrul-3385')
  })

  it('returns nothing rather than throwing when the page carries no __NEXT_DATA__ at all', () => {
    expect(mystage.parse([{ body: '<html><body>no data here</body></html>' }], { venue })).toEqual([])
  })
})

describe('mystage: past the first ten, and companies (§9.107)', () => {
  const NOW = new Date('2026-12-23T10:00:00Z')
  // Padded: scan.js takes a page this small for an empty one.
  const page = (pageProps) => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps } })}</script><!--${'.'.repeat(5000)}-->`
  const seats = (available, price = '50') => ({ 1: { total: 80, available, price } })
  const show = (id, eventId, title, date, over = {}) => ({
    id, eventId, title, date: `${date} 19:00:00`, time: '19:00', venue: { id: '40', name: 'Teatrul de Artă', hallName: '-' }, ...over,
  })
  const venue = { id: 'v', name: 'Teatrul de Artă', url: 'https://www.mystage.ro/locatii/teatrul-de-arta-40', adapter: 'mystage' }
  const listing = page({
    eventIds: ['1', '2', '3'],
    initialEvents: [show('1', '10', 'Unu', '2027-01-05', {
      seating: seats(5), price: { min: { value: 50 } }, otherDates: [{ id: '2', seating: seats(7), price: { min: { value: 50 } } }],
    })],
  })
  const catalogue = page({ events: [show('2', '10', 'Unu', '2027-01-06'), show('3', '30', 'Trei', '2027-01-07'), show('9', '90', 'Altundeva', '2027-01-08')] })
  const production = page({ fetchedEvent: show('3', '30', 'Trei', '2027-01-07', { seating: seats(0, null), price: { min: { value: 0 } } }) })
  const site = (pages) => {
    const asked = []
    return { asked, fetchImpl: async (url) => {
      asked.push(url)
      return pages[url] ? { ok: true, status: 200, text: async () => pages[url] } : { ok: false, status: 503, text: async () => '' }
    } }
  }
  const all = { [venue.url]: listing, 'https://www.mystage.ro/locatii': catalogue, 'https://www.mystage.ro/spectacole/trei-30': production }

  it('lists every show the page names, asking a show’s own page only where its seats are unknown', async () => {
    const { asked, fetchImpl } = site(all)
    const result = await scanVenue(venue, { fetchImpl, now: NOW })
    expect(asked).toEqual(Object.keys(all))
    expect(result.events.map((e) => [e.title, e.date, e.ticketState, e.seatsLeft])).toEqual([
      ['Unu', '2027-01-05', 'open', 5], ['Unu', '2027-01-06', 'open', 7], ['Trei', '2027-01-07', 'sold-out', null],
    ])
  })

  it('still lists a show whose own page failed, and calls an unread catalogue a partial read', async () => {
    const noShow = await scanVenue(venue, { fetchImpl: site({ ...all, 'https://www.mystage.ro/spectacole/trei-30': null }).fetchImpl, now: NOW })
    expect(noShow.events.find((e) => e.title === 'Trei').ticketState).toBe('none')
    const noCatalogue = await scanVenue(venue, { fetchImpl: site({ ...all, 'https://www.mystage.ro/locatii': null }).fetchImpl, now: NOW })
    expect(noCatalogue).toMatchObject({ kind: 'page-missed' })
    expect(noCatalogue.events).toHaveLength(1)
  })

  const company = { id: 'c', name: 'Compania', url: 'https://www.mystage.ro/organizatori/compania-123', adapter: 'mystage' }
  const museum = { id: '71', name: 'Muzeul', hall: 'Sala Oglinzilor', address: 'Calea Victoriei 49-53', city: 'București' }

  it('gives a company’s show the theatre it is really in, and never says Sala twice', () => {
    const [event] = mystage.parse([{ body: page({ initialEvents: [show('1', '1', 'De Profundis', '2027-01-22', { venue: museum })] }) }], { venue: company })
    expect(event).toMatchObject({
      venue: 'Compania', hall: 'Muzeul, Sala Oglinzilor', place: { id: '71', name: 'Muzeul', address: 'Calea Victoriei 49-53, București' },
    })
  })

  it('leaves a night to the theatre’s own row when that is watched too', () => {
    const night = (date, id) => ({ title: 'De Profundis', date, time: '19:00', place: { id, name: 'x' } })
    const row = { id: 'm', name: 'MNAR', url: 'https://www.mystage.ro/locatii/muzeul-71' }
    const run = (own) => dropCovered([
      { venueId: 'c', status: 'ok', events: [night('2027-01-22', '71'), night('2027-01-23', '71'), night('2027-01-22', '11')] }, { venueId: 'm', ...own },
    ], [company, row])[0].events.map((e) => `${e.date} ${e.place.id}`)
    expect(run({ status: 'ok', events: [{ title: 'De Profundis', date: '2027-01-22', time: '19:00' }] })).toEqual(['2027-01-23 71', '2027-01-22 11'])
    // Unread is not "doesn't list it": the app is still carrying what that row last showed.
    expect(run({ status: 'throttled', events: [] })).toEqual(['2027-01-22 11'])
  })
})

describe('generic schema.org reader (Expirat)', () => {
  const venue = { name: 'Expirat Halele Carol', adapter: 'expirat', url: 'https://tickets.expirat.org/' }
  const events = jsonld.parse([{ body: fixture('expirat.html') }], { venue })

  it('reads the Event blocks, CDATA wrapper and all', () => {
    expect(events).toHaveLength(3)
    expect(events[0]).toMatchObject({
      venue: 'Expirat Halele Carol',
      title: 'Ana Coman • Hidden Gems',
      date: '2026-08-26',
      ticketState: 'open',
      price: 50,
    })
    expect(events[0].ticketsUrl).toMatch(/^https:\/\//)
  })

  it('drops a hall that merely repeats the venue name', () => {
    // Expirat's JSON-LD names its location "Expirat Halele Carol" — the venue
    // itself — which rendered as "Expirat Halele Carol · Expirat Halele Carol".
    expect(events.every((e) => e.hall === null)).toBe(true)
  })

  it('reads the description straight off the JSON-LD `description` property', () => {
    expect(events[0].description).toBeTruthy()
    expect(events[0].description.length).toBeGreaterThan(10)
  })

  it('reads a start time off the nearby card text when startDate has none (§9.52)', () => {
    // Every event here has a date-only startDate — this site never puts a
    // time in the JSON-LD at all. "Phunk B, Macanache, Dilimanjaro" is the
    // exact event the bug was reported against: the app showed "Tonight"
    // with no time despite the real page saying "ora 21:30".
    const phunk = events.find((e) => e.title === 'Phunk B, Macanache, Dilimanjaro')
    expect(phunk.time).toBe('21:30')
    const faust = events.find((e) => e.title.startsWith('Faust'))
    expect(faust.time).toBe('22:00')
    // Ana Coman's fixture card carries no "ora" text at all — the fallback
    // must not invent one; still null, same as before this existed.
    expect(events[0].time).toBeNull()
  })

  it('does not borrow a nearby time across more than one event in the same block', () => {
    // A block bundling several events (an @graph, an itemList) has no single
    // "the card right after this" to read a time off — attaching one card's
    // "ora" text to every event in a multi-event block would be a guess, not
    // a read.
    const body = JSON.stringify([
      { '@type': 'Event', name: 'A', startDate: '2026-09-05' },
      { '@type': 'Event', name: 'B', startDate: '2026-09-06' },
    ])
    const page = { body: `<script type="application/ld+json">${body}</script><p>ora 20:00</p>` }
    const [a, b] = jsonld.parse([page], { venue })
    expect(a.time).toBeNull()
    expect(b.time).toBeNull()
  })

  it('finds nothing on a page with no Event objects, rather than inventing structure', () => {
    const page = { body: '<script type="application/ld+json">{"@type":"WebPage","name":"Program"}</script>' }
    expect(jsonld.parse([page], { venue })).toEqual([])
  })

  it('survives a malformed block instead of losing the whole page', () => {
    const broken = { body: '<script type="application/ld+json">{ not json </script>' + fixture('expirat.html') }
    expect(jsonld.parse([broken], { venue })).toHaveLength(3)
  })

  describe('a blank price is not a free ticket', () => {
    // `Number(null)` and `Number('')` are both 0, so an offer carrying either —
    // a common placeholder for "no price published" — used to render a "Free"
    // chip on the card and tag the Wanderlist row `free`.
    const withOffer = (offer) => ({
      body: `<script type="application/ld+json">${JSON.stringify({
        '@type': 'Event', name: 'X', startDate: '2026-09-05T19:00', offers: offer,
      })}</script>`,
    })

    it('reads null and empty-string prices as no price at all', () => {
      expect(jsonld.parse([withOffer({ price: null, url: 'https://t' })], { venue })[0].price).toBeNull()
      expect(jsonld.parse([withOffer({ price: '', url: 'https://t' })], { venue })[0].price).toBeNull()
    })

    it('still reads a real zero as free, and a numeric string as its number', () => {
      expect(jsonld.parse([withOffer({ price: 0 })], { venue })[0].price).toBe(0)
      expect(jsonld.parse([withOffer({ price: '45' })], { venue })[0].price).toBe(45)
    })

    it('does not call a blank-priced offer "on sale" on the strength of the price alone', () => {
      expect(jsonld.parse([withOffer({ price: null })], { venue })[0].ticketState).toBe('none')
      expect(jsonld.parse([withOffer({ price: null, url: 'https://t' })], { venue })[0].ticketState).toBe('open')
    })
  })
})

describe('generic schema.org reader — Quantic (2026-08-27)', () => {
  // Deliberately NOT the `iabilet` adapter, despite the iabilet.ro host: that
  // two-hop reader exists for Cinema Europa's actual shape (one JSON-LD block
  // per WEEKLY BUNDLE, real showings only on a child page). Quantic's own
  // venue page already carries one real, complete Event per show — name, its
  // own url, a date, an image, and (where the venue published one) offers —
  // directly, no bundle/tariff hop needed. Running the bundle reader against
  // this page would fetch each event's own ticket page looking for a
  // multi-showing tariff accordion that isn't there, and find nothing.
  const venue = { name: 'Quantic', adapter: 'quantic', url: 'https://www.iabilet.ro/bilete-quantic-venue-1705/' }
  const events = jsonld.parse([{ body: fixture('quantic.html') }], { venue })

  it('reads real per-event names, dates and posters straight off the venue page', () => {
    expect(events).toHaveLength(6)
    expect(events[0]).toMatchObject({
      venue: 'Quantic',
      title: 'iubim 2ROTI - Editia IX – 2026',
      date: '2026-09-04',
      price: 85,
      ticketState: 'open',
    })
    expect(events.every((e) => e.image)).toBe(true)
  })

  it('is a genuine mix — some events publish offers, some don’t, and each is honest about it', () => {
    // Real data: "Trio Mandili" has no `offers` block at all in this
    // fixture, sitting between two events that do.
    const trio = events.find((e) => e.title.includes('Trio Mandili'))
    expect(trio.ticketState).toBe('none')
    expect(trio.price).toBeNull()
    expect(events.some((e) => e.ticketState === 'open')).toBe(true)
  })

  it('drops the hall — the location just repeats the venue name', () => {
    expect(events.every((e) => e.hall === null)).toBe(true)
  })
})

describe('the health gate', () => {
  const adapter = { minItems: 4 }
  const pages = [{ body: 'x'.repeat(5000) }]
  const good = [{ date: '2026-09-01' }, { date: '2026-09-02' }, { date: '2026-09-03' }, { date: '2026-09-04' }]

  it('passes a healthy scan', () => {
    expect(assess(adapter, pages, good).status).toBe(STATUS.OK)
  })

  it('calls a page that parsed to nothing broken, never empty', () => {
    // The whole point: silence must be loud. An unknown dressed as "nothing
    // on" would hide the breakage this gate exists to catch, so the status
    // stays `parser-broken` even though the CAUSE is genuinely unknown.
    expect(assess(adapter, pages, []).status).toBe(STATUS.PARSER_BROKEN)
  })

  it('names both readings of an empty parse, and asserts neither (\u00a79.95)', () => {
    // It used to say "its markup has probably changed", which was right every
    // time until Teatrul Odeon moved its whole programme into a third-party
    // widget: the page we fetch simply no longer contains it, and no reader of
    // ours needed rewriting. The gate cannot tell the two apart, so it stops
    // pretending it can.
    const { detail } = assess(adapter, pages, [])
    expect(detail).toMatch(/markup changed/i)
    expect(detail).toMatch(/no longer published/i)
    expect(detail).not.toMatch(/probably/i)
  })

  it('catches a partial parse against the venue’s declared floor', () => {
    expect(assess(adapter, pages, good.slice(0, 2)).status).toBe(STATUS.PARSER_BROKEN)
  })

  it('catches a date-format change, which nothing else would notice', () => {
    const undated = good.map((e) => ({ ...e, date: null }))
    expect(assess(adapter, pages, undated).detail).toMatch(/date format/i)
  })

  it('catches a placeholder body served with a 200', () => {
    expect(assess(adapter, [{ body: 'nope' }], good).status).toBe(STATUS.PARSER_BROKEN)
  })
})

describe('a request that never answers', () => {
  const venue = { id: 'v1', name: 'Teatrul Excelsior', url: 'https://teatrul-excelsior.ro/program/', adapter: 'excelsior' }

  it('is abandoned rather than held forever', async () => {
    // Every fetch in a scan is sequential and a scan runs to ~80 of them (TNB's
    // poster hop), so one site that accepts a connection and then goes quiet
    // used to hold the whole function until the platform killed it — taking
    // every venue after it in the loop, and, on the scheduled path, Wanderlist's
    // evening email with it.
    const hang = (url, init) => new Promise((_, reject) => {
      init?.signal?.addEventListener('abort', () => {
        const err = new Error('aborted')
        err.name = 'AbortError'
        reject(err)
      })
    })
    const r = await scanVenue(venue, { now: AUG, fetchImpl: hang, timeoutMs: 10 })
    expect(r.status).toBe(STATUS.UNREACHABLE)
    expect(r.detail).toMatch(/no answer within/i)
    expect(r.events).toEqual([])
  })
})

describe('failureReason — Node hides the reason one level down', () => {
  it('pairs the generic message with the cause that actually says something', () => {
    // Every transport failure arrives as `TypeError: fetch failed`. Reporting
    // only that is what made Excelsior's waiting room (§9.93) indistinguishable
    // from a dead host for a day.
    const err = new TypeError('fetch failed', { cause: new Error('redirect count exceeded') })
    expect(failureReason(err)).toBe('fetch failed (redirect count exceeded)')
  })

  it('does not say the same thing twice', () => {
    expect(failureReason(new Error('socket hang up', { cause: new Error('socket hang up') })))
      .toBe('socket hang up')
  })

  it('falls back when there is nothing to read', () => {
    expect(failureReason(new TypeError('fetch failed'))).toBe('fetch failed')
    expect(failureReason({ cause: { message: 'ENOTFOUND' } })).toBe('ENOTFOUND')
    expect(failureReason(undefined)).toBe('fetch failed')
  })
})

describe('isWaitingRoomUrl', () => {
  it('knows a waiting room by its host, tenant subdomain and all', () => {
    expect(isWaitingRoomUrl('https://royaltickets.queue-it.net/?c=royaltickets&e=prod000')).toBe(true)
    expect(isWaitingRoomUrl('https://queue-it.net/')).toBe(true)
  })

  it('does not match a host that merely contains the name', () => {
    // The trap a substring test would fall into: a venue could perfectly well
    // own queue-it.net.teatrul-excelsior.ro, and a lookalike domain registered
    // by anyone else must not be able to mark a venue as queued.
    expect(isWaitingRoomUrl('https://queue-it.net.example.com/')).toBe(false)
    expect(isWaitingRoomUrl('https://notqueue-it.net/')).toBe(false)
    expect(isWaitingRoomUrl('https://teatrul-excelsior.ro/program/')).toBe(false)
    expect(isWaitingRoomUrl('not a url')).toBe(false)
    expect(isWaitingRoomUrl(undefined)).toBe(false)
  })
})

describe('probeWaitingRoom — one hop instead of twenty', () => {
  const redirectTo = (location) => async (url, init) => {
    // The point of the probe: it must not follow, or it is the loop again.
    expect(init.redirect).toBe('manual')
    return { status: 302, headers: { get: (h) => (h === 'location' ? location : null) } }
  }

  it('names the queue it found, so the Venues tab can say which', async () => {
    const to = 'https://royaltickets.queue-it.net/?c=royaltickets&t=https%3A%2F%2Fteatrul-excelsior.ro%2F'
    expect(await probeWaitingRoom('https://teatrul-excelsior.ro/program/', redirectTo(to)))
      .toBe('royaltickets.queue-it.net')
  })

  it('resolves a relative location before judging it', async () => {
    expect(await probeWaitingRoom('https://teatrul-excelsior.ro/program/', redirectTo('/queue/'))).toBe(null)
  })

  it('an ordinary redirect is not a queue', async () => {
    expect(await probeWaitingRoom('https://x.ro/a', redirectTo('https://x.ro/a/'))).toBe(null)
  })

  it('a page that answers without redirecting is not a queue', async () => {
    const plain = async () => ({ status: 200, headers: { get: () => null } })
    expect(await probeWaitingRoom('https://x.ro/a', plain)).toBe(null)
  })

  it('swallows its own failure \u2014 it only ever upgrades a failure we already have', async () => {
    const dead = async () => { throw new Error('ECONNRESET') }
    expect(await probeWaitingRoom('https://x.ro/a', dead)).toBe(null)
  })
})

describe('looksLikeWaitingRoom', () => {
  it('trusts the probe when it answered', () => {
    expect(looksLikeWaitingRoom({ status: 0, error: 'no answer within 3s', waitingRoom: 'royaltickets.queue-it.net' })).toBe(true)
  })

  it('still reads a redirect loop off the error alone', () => {
    // The fallback for every path that has no probe to hand.
    expect(looksLikeWaitingRoom({ status: 0, error: 'fetch failed (redirect count exceeded)' })).toBe(true)
  })

  it('is not fooled by a page that answered', () => {
    // Only a thrown fetch carries status 0. A 302 that resolved is a redirect
    // the runtime followed to somewhere, which is not a loop.
    expect(looksLikeWaitingRoom({ status: 302, error: 'redirect count exceeded' })).toBe(false)
    expect(looksLikeWaitingRoom({ status: 0, error: 'no answer within 8s' })).toBe(false)
    expect(looksLikeWaitingRoom(undefined)).toBe(false)
  })
})

describe('horizonFor', () => {
  it('gives a cinema a short horizon and everything else the long one', () => {
    // Cinemas list weeks of showings nobody plans a trip around this far out —
    // a blanket rule on the category, not a per-venue setting to remember.
    expect(horizonFor({ category: 'movie' })).toBe(MOVIE_HORIZON_DAYS)
    expect(horizonFor({ category: 'concert' })).toBe(HORIZON_DAYS)
    expect(horizonFor({ category: 'play' })).toBe(HORIZON_DAYS)
    expect(horizonFor({})).toBe(HORIZON_DAYS)
    expect(horizonFor(undefined)).toBe(HORIZON_DAYS)
  })
})

describe('scanVenue', () => {
  const venue = { id: 'v1', name: 'Teatrul Excelsior', url: 'https://teatrul-excelsior.ro/program/', adapter: 'excelsior' }
  const ok = (body) => async () => ({ ok: true, status: 200, text: async () => body, json: async () => ({}) })

  it('returns upcoming events for a healthy venue', async () => {
    const r = await scanVenue(venue, { now: AUG, fetchImpl: ok(fixture('excelsior.html')) })
    expect(r.status).toBe(STATUS.OK)
    expect(r.events.length).toBe(6)
    expect(r.checkedAt).toBe('2026-08-26')
  })

  it('separates "nothing on" from "parser broken"', async () => {
    // Everything falls outside the horizon, so the parse was healthy and there is
    // simply nothing to show. This must never read as a broken reader — that is
    // the distinction the whole health gate exists to preserve.
    const r = await scanVenue(venue, { now: AUG, horizonDays: 0, fetchImpl: ok(fixture('excelsior.html')) })
    expect(r.status).toBe(STATUS.EMPTY)
    expect(r.detail).toMatch(/nothing upcoming/i)
    expect(r.events).toEqual([])
  })

  it('a ticket queue in front of the site is being held at the door, not a breakage', async () => {
    // What Excelsior actually did on 2026-10-03 (§9.93): Queue-it on every page,
    // 302 to royaltickets.queue-it.net, back to the site, round again — twenty
    // times, until undici gave up. Reported as a breakage this would send
    // someone to rewrite a reader that is perfectly fine, and would drop the
    // venue's whole programme as vanished.
    const loop = async () => {
      throw new TypeError('fetch failed', { cause: new Error('redirect count exceeded') })
    }
    const r = await scanVenue(venue, { now: AUG, fetchImpl: loop })
    expect(r.status).toBe(STATUS.THROTTLED)
    expect(r.status).not.toBe(STATUS.PARSER_BROKEN)
    expect(r.detail).toMatch(/redirect loop/i)
    expect(r.detail).toMatch(/not a markup change/i)
    expect(r.events).toEqual([])
  })

  it('a queue that outlasts the timeout is still a queue, not a dead host', async () => {
    // The race the probe exists to stop losing. serverScan narrows the
    // per-request timeout to whatever is left of the cron's budget (§9.89), so
    // late in a run the abort fires before the twentieth redirect and the error
    // says "no answer within 3s". Without the probe that is UNREACHABLE, the
    // venue reads as down, and its whole programme drops out as vanished.
    let call = 0
    const queuedThenSlow = async (url, init) => {
      call += 1
      if (init?.redirect === 'manual') {
        return {
          status: 302,
          headers: { get: (h) => (h === 'location' ? 'https://royaltickets.queue-it.net/?c=royaltickets' : null) },
        }
      }
      const err = new Error('aborted')
      err.name = 'AbortError'
      throw err
    }
    const r = await scanVenue(venue, { now: AUG, fetchImpl: queuedThenSlow })
    expect(call).toBe(2)
    expect(r.status).toBe(STATUS.THROTTLED)
    expect(r.detail).toMatch(/ticket queue/i)
    // **It no longer predicts when the queue lifts** (§9.97). The first version
    // promised "it lifts when the on-sale rush does"; Excelsior's was still on
    // every path, robots.txt included, two months after that rush ended.
    expect(r.detail).not.toMatch(/lifts|rush|try again/i)
    expect(r.detail).toMatch(/royaltickets\.queue-it\.net/)
    expect(r.events).toEqual([])
  })

  it('an ordinary dead host still reads as unreachable, and now says why', async () => {
    const dead = async () => {
      throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND teatrul-excelsior.ro') })
    }
    const r = await scanVenue(venue, { now: AUG, fetchImpl: dead })
    expect(r.status).toBe(STATUS.UNREACHABLE)
    expect(r.detail).toMatch(/ENOTFOUND/)
  })

  describe('the enrichment hop (§9.68)', () => {
    // A fetch that serves the listing, then each detail page, then the seat
    // map — the three hops a real Excelsior scan makes.
    const wired = (calls) => async (url, init = {}) => {
      calls.push({ url, method: init.method ?? 'GET', body: init.body ?? null })
      if (url.endsWith('/program/')) {
        return { ok: true, status: 200, text: async () => fixture('excelsior.html') }
      }
      if (url.includes('ticketingAjax.php')) {
        return { ok: true, status: 200, json: async () => JSON.parse(fixture('excelsior-seatmap-one-left.json')) }
      }
      const name = url.includes('tomcat') ? 'excelsior-detail-tomcat.html' : 'excelsior-detail-metamorfoza.html'
      return { ok: true, status: 200, text: async () => fixture(name) }
    }

    it('POSTs a form-encoded body and lands the count on the showing', async () => {
      const calls = []
      const r = await scanVenue(venue, { now: AUG, fetchImpl: wired(calls) })
      expect(r.status).toBe(STATUS.OK)
      const posts = calls.filter((c) => c.method === 'POST')
      expect(posts).toHaveLength(2) // Tomcat's two open showings, and nothing else
      expect(posts[0].body).toContain('action=ticketsys_action')
      const tomcat = r.events.filter((e) => e.title === 'Tomcat')
      expect(tomcat.map((e) => e.seatsLeft)).toEqual([1, 1])
      // 17:00 is the contested one — a count AND the venue's denial, together.
      expect(tomcat.map((e) => e.listingSoldOut)).toEqual([true, false])
      // Metamorfoza is sold out on every date — never asked about, never counted.
      expect(r.events.filter((e) => e.title === 'Metamorfoza').every((e) => e.seatsLeft === null)).toBe(true)
    })

    it('loses the counts, not the venue, when the ticketing back-end is down', async () => {
      // The whole defence of this hop: seat counts are a nicety and "is this
      // venue readable" is the product. A 503 from the ticketing API must cost
      // exactly the numbers.
      const fetchImpl = async (url) => {
        if (url.includes('ticketingAjax.php')) return { ok: false, status: 503, text: async () => 'down' }
        if (url.endsWith('/program/')) return { ok: true, status: 200, text: async () => fixture('excelsior.html') }
        const name = url.includes('tomcat') ? 'excelsior-detail-tomcat.html' : 'excelsior-detail-metamorfoza.html'
        return { ok: true, status: 200, text: async () => fixture(name) }
      }
      const r = await scanVenue(venue, { now: AUG, fetchImpl })
      expect(r.status).toBe(STATUS.OK)
      expect(r.events.length).toBe(6)
      expect(r.events.every((e) => e.seatsLeft === null)).toBe(true)
      expect(r.events.filter((e) => e.title === 'Tomcat').every((e) => e.ticketState === 'open')).toBe(true)
    })

    it('is skipped entirely by an adapter that declares no enrich', async () => {
      const calls = []
      const r = await scanVenue(
        { ...venue, name: 'Teatrul Odeon', adapter: 'odeon', url: 'https://teatrulodeon.ro/program/' },
        { now: AUG, fetchImpl: async (url, init = {}) => {
          calls.push(init.method ?? 'GET')
          return { ok: true, status: 200, text: async () => fixture('odeon.html') }
        } },
      )
      expect(r.status).toBe(STATUS.OK)
      expect(calls.every((m) => m === 'GET')).toBe(true)
    })
  })

  it('reports a redesigned page as broken, with a detail a human can act on', async () => {
    const r = await scanVenue(venue, { now: AUG, fetchImpl: ok('<div>' + 'x'.repeat(4000) + '</div>') })
    expect(r.status).toBe(STATUS.PARSER_BROKEN)
    expect(r.detail).toMatch(/markup/i)
  })

  it('separates a rate limiter from a broken parser', async () => {
    const feed = { id: 'v2', name: 'Filarmonica George Enescu', url: 'https://www.filarmonicaenescu.ro/ro/evenimente', adapter: 'filarmonica' }
    const r = await scanVenue(feed, { now: AUG, fetchImpl: async () => ({ ok: false, status: 403 }) })
    expect(r.status).toBe(STATUS.THROTTLED)
    expect(r.detail).toMatch(/rate-limiting/i)
  })

  it('reports an unreachable page as unreachable', async () => {
    const r = await scanVenue(venue, { now: AUG, fetchImpl: async () => { throw new Error('ENOTFOUND') } })
    expect(r.status).toBe(STATUS.UNREACHABLE)
  })

  describe('a page served under a bad status line but carrying the whole programme (§9.61)', () => {
    // teatrulmetropolis.ro serves its complete programme — 18 showings,
    // posters, ticket links — under an HTTP 500. A browser renders it and
    // nobody there notices; Marquee reported "The page answered 500" and lost
    // a venue that was, in every way that matters, publishing. The status line
    // is a claim about the request; the health gate is a measurement of what
    // actually arrived, and it is the better arbiter.
    const metropolis = {
      id: 'v3', name: 'Teatrul Metropolis', url: 'https://teatrulmetropolis.ro/program/', adapter: 'metropolis',
    }
    const served = (status, body) => async () => ({ ok: false, status, text: async () => body, json: async () => ({}) })
    const NOW = new Date('2026-09-01T09:00:00Z')

    it('reads it, and records the bad status rather than hiding it', async () => {
      const r = await scanVenue(metropolis, { now: NOW, fetchImpl: served(500, fixture('metropolis-program.html')) })
      expect(r.status).toBe(STATUS.OK)
      expect(r.events.length).toBeGreaterThan(0)
      expect(r.servedStatus).toBe(500)
      // …and that reaches the venue's own Last Result, so a misconfigured
      // site is on the record rather than looking perfectly healthy.
      expect(summarize(r)).toMatch(/served under HTTP 500/)
    })

    it('still reports the status when the body was NOT a programme', async () => {
      // A genuine error page fails the gate, and then the HTTP status is the
      // useful thing to say — never "its markup has probably changed", which
      // would send someone to rewrite a reader that is fine.
      const r = await scanVenue(metropolis, { now: NOW, fetchImpl: served(500, '<h1>Error</h1>' + 'x'.repeat(4000)) })
      expect(r.status).toBe(STATUS.UNREACHABLE)
      expect(r.detail).toMatch(/answered 500/)
    })

    it('names a bot check for what it is, rather than blaming the markup', async () => {
      // The same site, from a different network, answers with a JS challenge
      // and an HTTP *200*. Parsed, that yields nothing — and "its markup has
      // probably changed" would be a lie that costs someone an afternoon.
      const challenge = '<html><head><title>One moment, please...</title></head><body>'
        + '<p>Checking your browser before accessing the site.</p>' + 'x'.repeat(4000) + '</body></html>'
      const r = await scanVenue(metropolis, {
        now: NOW,
        fetchImpl: async () => ({ ok: true, status: 200, text: async () => challenge, json: async () => ({}) }),
      })
      expect(r.status).toBe(STATUS.THROTTLED)
      expect(r.detail).toMatch(/bot check/i)
      expect(r.detail).not.toMatch(/markup/i)
    })

    it('a real programme is never mistaken for a bot check', async () => {
      // The guard only ever speaks when the parse already came back empty, so
      // a venue whose page happens to contain those words still reads fine.
      const r = await scanVenue(metropolis, { now: NOW, fetchImpl: served(500, fixture('metropolis-program.html')) })
      expect(r.status).toBe(STATUS.OK)
    })

    it('an optional enrichment source can fail without taking the venue down (§9.62)', async () => {
      // metropolis.js asks for its mystage page as `optional`. mystage having
      // a bad afternoon must cost a couple of prices, never the programme:
      // reporting Metropolis unreachable while its own page sits there,
      // perfectly readable, would be the tail wagging the dog.
      const joined = { ...metropolis, config: 'https://www.mystage.ro/locatii/teatrul-metropolis-4' }
      const fetchImpl = async (url) => (url === joined.config
        ? { ok: false, status: 503, text: async () => '', json: async () => ({}) }
        : { ok: false, status: 500, text: async () => fixture('metropolis-program.html'), json: async () => ({}) })
      const r = await scanVenue(joined, { now: NOW, fetchImpl })
      expect(r.status).toBe(STATUS.OK)
      expect(r.events.length).toBeGreaterThan(0)
    })

    it('never parses through a rate limiter, whatever it returns', async () => {
      // A rate-limit page is not a programme, and a busy venue must not be
      // reported as a broken one.
      const feed = { id: 'v4', name: 'Filarmonica George Enescu', url: 'https://www.filarmonicaenescu.ro/ro/evenimente', adapter: 'filarmonica' }
      const r = await scanVenue(feed, { now: AUG, fetchImpl: served(429, 'slow down') })
      expect(r.status).toBe(STATUS.THROTTLED)
    })
  })

  it('never throws when a reader does — one bad venue cannot take down a scan', async () => {
    const bad = { ...venue, adapter: 'nope' }
    const r = await scanVenue(bad, { now: AUG, fetchImpl: ok('') })
    expect(r.status).toBe(STATUS.UNSUPPORTED)
    expect(r.events).toEqual([])
  })
})

describe('eventbook — a hall that sells workshops and theatre (Linotip, §9.108)', () => {
  const block = (when) => `<div id="performance"><span>calendar_month</span> ${when}</span>
    <a href="/hall/linotip">x</a><a href="/theater/bilete-ultimul-dans"><div class="event-title"><h5>Ultimul dans</h5></div></a></div>`
  const read = (when) => eventbook.parse([{ body: block(when) }], { venue: { name: 'Linotip', config: 'linotip' } })[0]

  it('starts a range at its start, and links to the show’s own page', () => {
    expect(read('27 decembrie 2026, în intervalul 11:00-14:00')).toMatchObject({
      date: '2026-12-27', time: '11:00', link: 'https://eventbook.ro/theater/bilete-ultimul-dans',
    })
  })

  it('still takes the last of several separate times', () => {
    expect(read('3 septembrie 2026, Open doors: 19:30 | Concert: 20:30 | Club night: 22:00').time).toBe('22:00')
  })
})

describe('eventbook — a hall with ASSIGNED seating (2026-08-27)', () => {
  // Cinema Muzeul Țăranului's Studio Horia Bernea sells numbered seats, and
  // eventbook renders that completely differently: a "Choose seats" link
  // instead of `add_in_cart`, and the price as a heading instead of the
  // `price:` span. 7 of its 10 listings carried neither, so every one of them
  // reported no tickets and no price — while Cinema Elvira Popescu, the same
  // adapter, was 10-for-10 because it sells free seating.
  const venue = { name: 'Cinema Muzeul Țăranului', config: 'cinema-muzeul-taranului-studio-horia-bernea' }
  const events = eventbook.parse([{ body: fixture('eventbook-numbered-seats.html') }], { venue })

  it('reads tickets and price from the seat-picker shape', () => {
    expect(events.length).toBeGreaterThanOrEqual(2)
    expect(events.every((e) => e.ticketState === 'open')).toBe(true)
    expect(events.every((e) => e.price != null && e.price > 0)).toBe(true)
  })

  it('carries the seat picker as the ticket URL — it IS the buy path here', () => {
    const seated = events.find((e) => e.ticketsUrl)
    expect(seated.ticketsUrl).toMatch(/\/performance\/\d+\/venue/)
  })

  it('still reads the ordinary add-to-cart shape in the same page', () => {
    // The fixture holds both shapes; neither may cost the other.
    expect(events.some((e) => e.ticketsUrl === null)).toBe(true)
  })
})

describe('jsonld — a festival summary is not a night out (2026-08-27)', () => {
  it('drops a multi-day umbrella whose own days are listed beside it', () => {
    const rows = [
      { event: 'QFest', date: '2026-09-28', endDate: '2026-10-04' },
      { event: 'Abonamente', date: '2026-09-28', endDate: '2026-10-04' },
      { event: 'Ziua I', date: '2026-09-28', endDate: '2026-09-28' },
      { event: 'Ziua VII', date: '2026-10-04', endDate: '2026-10-04' },
    ]
    expect(dropUmbrellaListings(rows).map((r) => r.event)).toEqual(['Ziua I', 'Ziua VII'])
  })

  it('KEEPS a multi-day event whose parts are not listed separately', () => {
    // Quantic's "iubim 2ROTI" runs 4-6 Sep with no per-day entries; dropping it
    // would lose the only representation of it there is.
    const rows = [
      { event: '2ROTI', date: '2026-09-04', endDate: '2026-09-06' },
      { event: 'Elsewhere', date: '2026-09-08', endDate: '2026-09-08' },
    ]
    expect(dropUmbrellaListings(rows).map((r) => r.event)).toEqual(['2ROTI', 'Elsewhere'])
  })

  it('never lets two umbrellas over one span cancel each other out', () => {
    const rows = [
      { event: 'A', date: '2026-09-01', endDate: '2026-09-05' },
      { event: 'B', date: '2026-09-01', endDate: '2026-09-05' },
    ]
    expect(dropUmbrellaListings(rows)).toHaveLength(2)
  })

  it('is inert for a source with no endDate at all', () => {
    const rows = [{ event: 'X', date: '2026-09-01', endDate: null }]
    expect(dropUmbrellaListings(rows)).toHaveLength(1)
  })
})

describe('Teatrul Odeon (2026-08-27)', () => {
  const venue = { name: 'Teatrul Odeon', adapter: 'odeon', url: 'https://teatrul-odeon.ro/programul-teatrului-odeon-pe-zile/' }
  const events = odeon.parse([{ body: fixture('odeon.html') }], { venue })

  describe('parseLocationLine', () => {
    it('takes the hall and the CHEAPEST tier', () => {
      expect(parseLocationLine('Sala Majestic, Preț bilete: 100 lei Cat. I; 80 lei Cat. II; 50 lei Cat. III'))
        .toEqual({ hall: 'Sala Majestic', price: 50 })
    })

    it('yields a hall with no price, and a price with no hall', () => {
      expect(parseLocationLine('Sala Studio')).toEqual({ hall: 'Sala Studio', price: null })
      expect(parseLocationLine('Preț bilete: 40 lei')).toEqual({ hall: null, price: 40 })
    })

    it('is null/null for nothing at all', () => {
      expect(parseLocationLine('')).toEqual({ hall: null, price: null })
      expect(parseLocationLine(undefined)).toEqual({ hall: null, price: null })
    })
  })

  it('joins the HTML hall/price rows onto the JSON-LD by event id, not by order', () => {
    const priced = events.filter((e) => e.price != null)
    expect(priced.length).toBeGreaterThan(0)
    expect(priced.every((e) => e.ticketState === 'open')).toBe(true)
    // Lysistrata runs five nights in this fixture, all in the same hall at the
    // same cheapest tier — proof the join is per-id rather than positional.
    const lys = events.filter((e) => e.title.startsWith('Lysistrata'))
    expect(lys.length).toBeGreaterThan(1)
    expect(lys.every((e) => e.hall === 'Sala Majestic' && e.price === 50)).toBe(true)
  })

  it('takes a price without a hall when the row publishes only prices', () => {
    // Real case in this fixture, not a contrived one: Odeon's location line is
    // free text, and some rows carry the tier list with no hall in front of it.
    const priceOnly = events.filter((e) => e.price != null && e.hall === null)
    expect(priceOnly.length).toBeGreaterThan(0)
  })

  it('still reads the un-padded dates its JSON-LD emits', () => {
    expect(events.every((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date))).toBe(true)
    expect(events.every((e) => e.time)).toBe(true)
  })

  it('never claims sold-out — the page publishes no availability at all', () => {
    expect(events.every((e) => e.ticketState !== 'sold-out')).toBe(true)
  })
})

describe('tnb — the second detail-page template (2026-08-27)', () => {
  // TNB runs two templates: a one-off event uses `article-image`, and a
  // repertoire production — most of the calendar — uses neither that nor any
  // price on the listing. Its poster is only in og:image and its prices only
  // in a `price_box` on the detail page already being fetched.
  const venue = { name: 'Teatrul Național București' }
  const detail = { url: 'https://www.tnb.ro/ro/secundar', body: fixture('tnb-detail-og-image.html') }

  it('falls back to og:image when article-image is absent', () => {
    const listing = { url: 'x', body: '<div class="day"><div class="number">16</div><div class="month">09</div><div class="year">2026</div><tr><td class="title"><a href="https://www.tnb.ro/ro/secundar"><h1>Secundar</h1></a></td><td class="c2">Sala Mica</td><td class="c3">19:00</td></tr></div>' }
    const events = tnb.parse([listing, detail], { venue })
    expect(events).toHaveLength(1)
    expect(events[0].image).toMatch(/uploads\/spectacles\/.*\.jpg$/)
  })

  it('reads the cheapest tier out of the detail page price box', () => {
    const listing = { url: 'x', body: '<div class="day"><div class="number">16</div><div class="month">09</div><div class="year">2026</div><tr><td class="title"><a href="https://www.tnb.ro/ro/secundar"><h1>Secundar</h1></a></td><td class="c2">Sala Mica</td><td class="c3">19:00</td></tr></div>' }
    const events = tnb.parse([listing, detail], { venue })
    expect(events[0].price).toBe(60)
  })
})

// CNDB (§9.84) — read from the centre's own calendar, because the place its
// tickets are sold (bilet.ro) sits behind a Queue-it waiting room.
describe('cndb (Centrul Național al Dansului București)', () => {
  const venue = { name: 'CNDB', url: 'https://cndb.ro/calendar/', adapter: 'cndb' };
  const page = { url: venue.url, body: fixture('cndb-calendar.html') };
  const events = cndb.parse([page], { venue });

  it('reads a showing per calendar row', () => {
    // Twelve rows in the fixture; four are courses and drop out below.
    expect(events).toHaveLength(8);
    expect(events[0]).toMatchObject({
      title: '11 piese proaspete - Partea I',
      date: '2026-08-07',
      time: '19:30',
      link: 'https://cndb.ro/new_events/11-piese-proaspete-partea-i/',
    });
  });

  it('takes the year from the row rather than inferring it', () => {
    // `data-time="07.08.2026"` carries the full year, which makes this the one
    // reader here immune to inferYear's December/January rollover. A date read
    // out of the visible text would have had to guess.
    expect(events.every((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date))).toBe(true);
    expect(events.map((e) => e.date)).toEqual([...events.map((e) => e.date)].sort());
  });

  it('carries a poster, a link and the subtitle for every showing', () => {
    expect(events.every((e) => e.image?.startsWith('https://cndb.ro/'))).toBe(true);
    expect(events.every((e) => e.link?.startsWith('https://cndb.ro/new_events/'))).toBe(true);
    expect(events.every((e) => typeof e.description === 'string' && e.description.length > 0)).toBe(true);
  });

  it('strips the ?calendar=true&inst=N query from the link', () => {
    // The query says which showing you arrived from — noise in a link meant to
    // survive being saved to Wanderlist.
    expect(events.every((e) => !e.link.includes('?'))).toBe(true);
  });

  it('never claims a ticket state the calendar does not publish', () => {
    // One row in 103 mentioned tickets anywhere. §9.7's rule: silence is
    // `none`, never `open`, and never a sold-out house inferred from nothing.
    expect([...new Set(events.map((e) => e.ticketState))]).toEqual(['none']);
    expect(events.every((e) => e.ticketsUrl === null)).toBe(true);
  });

  it('leaves the hall null rather than guessing it from a title', () => {
    expect(events.every((e) => e.hall === null)).toBe(true);
  });

  describe('courses and workshops are filtered out', () => {
    it('drops the rows the fixture carries', () => {
      const titles = events.map((e) => e.title).join(' | ');
      expect(titles).not.toMatch(/Geometry of chance workshop/);
      expect(titles).not.toMatch(/Cursuri de dans/);
    });

    it('catches the forms the site actually uses', () => {
      expect(isCourse('Geometry of chance workshop')).toBe(true);
      expect(isCourse('Dansezi? Cursuri de dans contemporan')).toBe(true);
      expect(isCourse('Workshop Solène Weinachter')).toBe(true);
      expect(isCourse('Atelier susținut de Ștefania Becheanu')).toBe(true);
    });

    it('errs toward INCLUDING, which is the recoverable direction', () => {
      // An extra workshop on the list costs a glance; a missing premiere costs
      // the evening. Every one of these is a real title from the live season.
      expect(isCourse('ORFEO')).toBe(false);
      expect(isCourse('Polifonia Gesturilor')).toBe(false);
      expect(isCourse('Școala performativă pentru copii')).toBe(false);
      expect(isCourse('Maybe by 2301, we won’t need another feminist show')).toBe(false);
      expect(isCourse('The Choreography of Water')).toBe(false);
    });

    it('matches on whole words, so a title is not caught by a fragment', () => {
      expect(isCourse('Concurs de dans')).toBe(false);
      expect(isCourse('Discursul corpului')).toBe(false);
    });
  });

  it('is registered under the same id on both sides', () => {
    // §9.29's rule: the server registry, the client roster and the Notion
    // select are one vocabulary, and a mismatch silently un-reads a venue.
    expect(ADAPTERS.cndb).toBe(cndb);
    expect(cndb.id).toBe('cndb');
  });

  describe('the registration form (\u00a79.96)', () => {
    const formPage = {
      url: 'https://cndb.ro/new_events/11-piese-proaspete-partea-i/',
      body: fixture('cndb-event-form.html'),
    }
    const longFormPage = {
      url: 'https://cndb.ro/new_events/11-piese-proaspete-partea-ii/',
      body: fixture('cndb-event-form-long.html'),
    }
    const barePage = {
      url: 'https://cndb.ro/new_events/11-piese-proaspete-partea-i/',
      body: fixture('cndb-event-no-form.html'),
    }

    it('reads both shapes of link CNDB publishes', () => {
      expect(registrationForm(fixture('cndb-event-form.html')))
        .toBe('https://forms.gle/zoekaBZyvawosdsg8')
      // The long one arrives with its query &amp;-escaped out of the HTML.
      expect(registrationForm(fixture('cndb-event-form-long.html')))
        .toContain('docs.google.com/forms/d/')
      expect(registrationForm(fixture('cndb-event-form-long.html'))).toContain('&edit_requested=true')
      expect(registrationForm(fixture('cndb-event-form-long.html'))).not.toContain('&amp;')
    })

    it('does not care which heading the venue put above it', () => {
      // "Participare" on one page, "\u00censcriere" on the other, and a third
      // with a form and no heading at all. Matching the sentence would have
      // missed two of the four found on the live site.
      expect(fixture('cndb-event-form.html')).toContain('Participare')
      expect(fixture('cndb-event-form-long.html')).toContain('nscriere')
      expect(registrationForm(fixture('cndb-event-form.html'))).toBeTruthy()
      expect(registrationForm(fixture('cndb-event-form-long.html'))).toBeTruthy()
    })

    it('finds nothing on a page that has no form yet', () => {
      expect(registrationForm(fixture('cndb-event-no-form.html'))).toBeNull()
      expect(registrationForm('')).toBeNull()
      expect(registrationForm(null)).toBeNull()
    })

    it('turns a found form into an OPEN showing with the form as its link', () => {
      const withForm = cndb.parse([page, formPage], { venue })
      const first = withForm.find((e) => e.link === formPage.url)
      expect(first).toMatchObject({
        ticketState: 'open',
        ticketsUrl: 'https://forms.gle/zoekaBZyvawosdsg8',
      })
    })

    it('leaves a showing with no form alone, rather than guessing', () => {
      // \u00a79.7's rule: silence is `none`, never `open` and never a full house
      // inferred from a venue that simply has not said.
      const scanned = cndb.parse([page, barePage], { venue })
      expect(scanned.every((e) => e.ticketState === 'none')).toBe(true)
      expect(scanned.every((e) => e.ticketsUrl === null)).toBe(true)
    })

    it('is what makes a new form a tickets-opened change', () => {
      // The whole point. `diff` already reports a showing going to `open` as
      // `tickets-opened`, so the form reaching the page is the same event as
      // tickets going on sale anywhere else — no new vocabulary, and it lands
      // in the Changed filter, the notification and the evening mail.
      const before = cndb.parse([page, barePage], { venue })
      const after = cndb.parse([page, formPage], { venue })
      const key = after.find((e) => e.link === formPage.url).key
      // The key is unchanged, so the diff reads one showing changing state
      // rather than one vanishing and another appearing.
      expect(before.find((e) => e.link === formPage.url).key).toBe(key)
      expect(before.find((e) => e.key === key).ticketState).toBe('none')
      expect(after.find((e) => e.key === key).ticketState).toBe('open')
    })

    it('follows only the upcoming rows, and never a course', () => {
      const soon = new Date('2026-08-07T09:00:00Z')
      const followed = cndb.follow([page], { venue, now: soon }).map((r) => r.url)
      expect(followed.length).toBeGreaterThan(0)
      expect(followed.every((u) => u.startsWith('https://cndb.ro/new_events/'))).toBe(true)
      expect(new Set(followed).size).toBe(followed.length)
      // A season's worth of past rows is not news, so a later "today" follows less.
      const later = cndb.follow([page], { venue, now: new Date('2026-12-31T09:00:00Z') })
      expect(later.length).toBeLessThan(followed.length)
    })

    it('REMEMBERS a form and never remembers its absence', () => {
      // The asymmetry the feature rests on. A cached "no form yet" would
      // switch off the only thing being watched for, so the empty page stores
      // nothing and is asked again next scan (\u00a79.80 applied where it bites).
      expect(cndb.extractDetail(formPage)).toEqual({ form: 'https://forms.gle/zoekaBZyvawosdsg8' })
      expect(cndb.extractDetail(barePage)).toBeNull()
      expect(cndb.detailTtlMs).toBe(24 * 60 * 60 * 1000)
    })

    it('reads a remembered form exactly as it reads a fetched one', () => {
      const record = cndb.extractDetail(longFormPage)
      const cached = cndb.parse([page], { venue, details: { [longFormPage.url]: record } })
      const fetched = cndb.parse([page, longFormPage], { venue })
      expect(cached).toEqual(fetched)
    })
  })

});

describe('grivita (Teatrul Grivița 53)', () => {
  const venue = { name: 'Teatrul Grivița 53', url: 'https://www.grivita53.ro/', adapter: 'grivita' };
  const body = fixture('grivita.html');
  const events = grivita.parse([{ url: venue.url, body }], { venue });

  it('reads every date of every show, and none for a show with no dates', () => {
    expect(events).toHaveLength(8);
    expect(events[0]).toMatchObject({
      title: 'Până când frumusețea lumii o să-ți stea în gât',
      date: '2026-12-23',
      time: '19:00',
      link: 'https://www.grivita53.ro/spectacol/pn-cnd-frumuseea-lumii-o-s-i-stea-n-gt',
      ticketState: 'open',
    });
    expect(events[0].image).toMatch(/^https:\/\//);
    expect(events[0].ticketsUrl).toMatch(/bilet\.ro/);
    expect(events.at(-1)).toMatchObject({ title: 'GAGARIN 84', date: '2027-01-19' });
  });

  it('believes the theatre’s own button when it says sold out', () => {
    const sold = grivita.parse([{ body: body.replaceAll('CUMPĂRĂ BILET', 'SOLD OUT') }], { venue });
    expect(sold.every((e) => e.ticketState === 'sold-out')).toBe(true);
  });

  it('returns nothing, without throwing, for a page that lost its data', () => {
    expect(grivita.parse([{ body: '<html></html>' }], { venue })).toEqual([]);
    expect(grivita.parse([{ body: body.slice(0, 2500) }], { venue })).toEqual([]);
  });

  it('is registered, and suggested for the theatre’s address', () => {
    expect(ADAPTERS.grivita).toBe(grivita);
  });
});

describe('salaradio (Sala Radio)', () => {
  const venue = { name: 'Sala Radio', url: 'https://salaradio.ro/evenimente/', adapter: 'salaradio' };
  const listing = { url: venue.url, body: fixture('salaradio-evenimente.html') };
  const detailUrl = 'https://salaradio.ro/events/xavier-de-maistre-orchestra-de-camera-radio/';
  const detail = { url: detailUrl, body: fixture('salaradio-event.html') };
  const events = salaradio.parse([listing, detail], { venue });

  it('reads a concert per listing row', () => {
    expect(events).toHaveLength(9);
    expect(events[0]).toMatchObject({
      title: 'Xavier de Maistre – ORCHESTRA DE CAMERĂ RADIO',
      date: '2026-10-14',
      link: detailUrl,
    });
  });

  it('takes the year from the row rather than inferring it', () => {
    // "14/10/2026" prints the year, so this reader never touches inferYear and
    // cannot be caught by the December/January rollover — the same property
    // cndb's data-time gives it.
    expect(events.map((e) => e.date)).toEqual([
      '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-18', '2026-10-22',
      '2026-10-23', '2026-10-28', '2026-10-29', '2026-10-30',
    ]);
  });

  it('follows one page per concert, and no further', () => {
    const urls = salaradio.follow([listing], { venue }).map((r) => r.url);
    expect(urls).toHaveLength(9);
    expect(new Set(urls).size).toBe(9);
    expect(urls.every((u) => u.startsWith('https://salaradio.ro/events/'))).toBe(true);
    expect(urls).not.toContain(venue.url);
  });

  it('takes the start time and the programme off the concert’s own page', () => {
    expect(events[0].time).toBe('19:00');
    expect(events[0].description).toMatch(/Dirijor: David Molard Soriano/);
    expect(events[0].description).toMatch(/G\. Enescu: Pastorala-fantezie/);
  });

  it('leaves a concert whose page was not fetched without a time, not with a wrong one', () => {
    // Eight of the nine have no detail page in this call. A failed or skipped
    // hop costs that concert its time and programme and nothing else — it must
    // never fall back to "everything starts at seven", which is true of most
    // of this hall's calendar and false often enough to matter (the ticket
    // office's own hours name both 19.00 and 17.00 concerts).
    expect(events.slice(1).every((e) => e.time === null)).toBe(true);
    expect(events.slice(1).every((e) => e.description === null)).toBe(true);
    expect(events.slice(1).every((e) => e.title && e.date && e.image)).toBe(true);
  });

  it('never claims a ticket state, because the row’s button is not one', () => {
    // Every row carries the SAME bilete.ro category href — nine times out of
    // nine, on concerts that were not on sale anywhere on the day this was
    // written. A button that is present regardless says nothing about this
    // showing, so §9.7 applies: silence is `none`.
    expect([...new Set(events.map((e) => e.ticketState))]).toEqual(['none']);
    expect(events.every((e) => e.ticketsUrl === null)).toBe(true);
    expect(events.every((e) => e.price === null)).toBe(true);
    // The href IS in the fixture — this is a choice about it, not a parse miss.
    expect(listing.body).toMatch(/bilete\.ro\/categorii\/concerte\/sala-radio/);
  });

  it('leaves the hall null — one stage, named after the venue', () => {
    expect(events.every((e) => e.hall === null)).toBe(true);
  });

  it('carries a poster for every concert', () => {
    expect(events.every((e) => e.image?.startsWith('https://salaradio.ro/wp-content/'))).toBe(true);
  });

  it('remembers what a concert page said, for three days', () => {
    // §9.88 widened detailCache.js's first condition from "is this hop per
    // production?" to "is what it reads static?". A concert's hour and its
    // programme are fixed when the season is announced; only the memory is
    // shortened, because an hour is the thing you act on.
    expect(typeof salaradio.extractDetail).toBe('function');
    expect(salaradio.detailTtlMs).toBe(3 * 24 * 60 * 60 * 1000);
    const record = salaradio.extractDetail(detail);
    expect(record).toEqual({ time: '19:00', description: expect.stringContaining('David Molard Soriano') });
  });

  it('reads a remembered concert exactly as it reads a fetched one', () => {
    const record = salaradio.extractDetail(detail);
    const fromCache = salaradio.parse([listing], { venue, details: { [detailUrl]: record } });
    const fromFetch = salaradio.parse([listing, detail], { venue });
    expect(fromCache).toEqual(fromFetch);
  });

  it('lets a page read THIS scan beat a remembered account of it', () => {
    const stale = { time: '08:00', description: 'yesterday’s note' };
    const events = salaradio.parse([listing, detail], { venue, details: { [detailUrl]: stale } });
    expect(events[0].time).toBe('19:00');
  });

  describe('parseMeridiemTime', () => {
    it('reads the plugin’s twelve-hour English output', () => {
      // The Events Manager locale is en_US even though the page around it is
      // Romanian. parseTime alone would read this as 07:00 and print a morning
      // concert — the bug this function exists to prevent.
      expect(parseMeridiemTime('7:00 pm - 8:45 pm')).toBe('19:00');
      expect(parseMeridiemTime('11:30 am')).toBe('11:30');
    });

    it('handles the two hours that do not simply shift by twelve', () => {
      expect(parseMeridiemTime('12:00 pm')).toBe('12:00');
      expect(parseMeridiemTime('12:15 am')).toBe('00:15');
    });

    it('falls through to 24-hour parsing when there is no marker', () => {
      // So a theme that switches the plugin to 24-hour output keeps working
      // instead of silently halving every evening.
      expect(parseMeridiemTime('19:00')).toBe('19:00');
      expect(parseMeridiemTime('')).toBe(null);
      expect(parseMeridiemTime(null)).toBe(null);
    });
  });

  it('is registered under the same id on both sides', () => {
    expect(ADAPTERS.salaradio).toBe(salaradio);
    expect(salaradio.id).toBe('salaradio');
  });
});


describe('iabiletRows — the reader that replaced iabilet.ro\u2019s JSON-LD (\u00a79.94)', () => {
  const AT = new Date('2026-08-26T09:00:00Z')
  const venuePage = fixture('iabilet-rows-quantic.html')
  const whitelabel = fixture('iabilet-rows-expirat.html')

  it('the outage, in one assertion', () => {
    // On 2026-10-18 iabilet.ro stopped emitting schema.org markup on every
    // listing page it serves. Three venues went to zero events in the same
    // check — Quantic, Cinema Europa, Expirat Halele Carol — and the health
    // gate reported markup change on all three. It had changed.
    for (const f of ['iabilet-rows-quantic.html', 'iabilet-rows-europa.html', 'iabilet-rows-expirat.html']) {
      expect(fixture(f)).not.toContain('application/ld+json')
      expect(listingBlocks(fixture(f), { now: AT }).length).toBeGreaterThan(0)
    }
  })

  it('hands back the shape the JSON-LD used to, so the adapters kept their vocabulary', () => {
    const [first] = listingBlocks(venuePage, { now: AT })
    expect(first).toMatchObject({
      name: expect.any(String),
      url: expect.stringContaining('https://www.iabilet.ro/bilete-'),
      startDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}/),
    })
    expect(first.image).toContain('imgcdn')
  })

  it('reads a multi-day row as a run, which is what tells a weekend from a night', () => {
    // `isBundle` is unchanged — it still asks whether the run ends after it
    // starts. Only where the two dates come from moved, from schema.org's
    // startDate/endDate to the row's own `date-start` and `date-end`.
    const blocks = listingBlocks(fixture('iabilet-rows-europa.html'), { now: AT })
    const runs = blocks.filter((b) => b.endDate)
    expect(runs.length).toBe(3)
    expect(runs.every((b) => b.endDate > b.startDate)).toBe(true)
    expect(blocks.filter((b) => !b.endDate).length).toBe(3)
  })

  it('a single-day row carries no endDate at all, rather than one equal to its start', () => {
    // A block whose end equals its start would read as a run of zero days; the
    // absence is what `isBundle` expects for a single night.
    const singles = listingBlocks(venuePage, { now: AT }).filter((b) => !/Funk Rock/.test(b.name))
    expect(singles.every((b) => b.endDate === undefined)).toBe(true)
  })

  it('infers the year the rows do not carry, and rolls a past month forward', () => {
    // The single most likely thing here to be quietly wrong for two weeks a
    // year. A row says "18 oct" and nothing more.
    expect(listingBlocks(venuePage, { now: AT })[0].startDate).toBe('2026-10-18')
    expect(listingBlocks(venuePage, { now: new Date('2026-12-20T09:00:00Z') })[0].startDate)
      .toBe('2027-10-18')
  })

  it('anchors a run\u2019s end on its own start, not on today', () => {
    // A weekend that opens on 30 December and closes on 1 January must close in
    // the NEXT year. Anchored on "today" instead of on its own first night, its
    // January would roll backwards and the run would end eleven months before
    // it began. Hand-built rather than cut from a fixture, because no live page
    // happened to span a New Year on the day this was written.
    const row = (startDay, startMonth, endDay, endMonth) => `
      <div data-event-list="item" class="row event-list-item event-is-future event-multi-day">
        <a href="/bilete-new-year-weekend-1/"><img src="https://imgcdn3.iabilet.ro/x.jpg" /></a>
        <div class="col-xs-2 col-event-date"><div class="date">
          <div class="date-start"><span class="date-day">${startDay}</span><span class="date-month">${startMonth}</span></div>
          <div class="date-end"><span class="date-day">${endDay}</span><span class="date-month">${endMonth}</span></div>
        </div></div>
        <div class="col-xs-6 main-info"><div class="title"><a href="/bilete-new-year-weekend-1/"><span>New Year Weekend</span></a></div></div>
      </div>`
    const [run] = listingBlocks(row(30, 'dec', 1, 'ian'), { now: AT })
    expect(run.startDate).toBe('2026-12-30')
    expect(run.endDate).toBe('2027-01-01')

    // and the ordinary case is unmoved
    const [plain] = listingBlocks(row(16, 'oct', 18, 'oct'), { now: AT })
    expect(plain).toMatchObject({ startDate: '2026-10-16', endDate: '2026-10-18' })
  })

  it('takes the hour off a whitelabel card, and takes the SHOW\u2019s hour', () => {
    // "marți, 20 octombrie, ora 21:00 acces de la 20:00" — `ora` is the gig and
    // `acces de la` is the doors, and the doors are EARLIER. Reading the last
    // clock on the line would send you an hour early to every row that
    // publishes both, which at Expirat is most of them (\u00a79.87, applied to a
    // second template).
    const blocks = listingBlocks(whitelabel, { now: AT })
    expect(blocks.every((b) => b.startDate.includes('T'))).toBe(true)
    expect(blocks.map((b) => b.startDate)).toContain('2026-10-20T21:00')
    expect(blocks.map((b) => b.startDate)).not.toContain('2026-10-20T20:00')
  })

  it('leaves a venue-page row hourless, because the template prints no hour', () => {
    expect(listingBlocks(venuePage, { now: AT }).every((b) => !b.startDate.includes('T'))).toBe(true)
  })

  it('strips the campaign query off every link', () => {
    for (const html of [venuePage, whitelabel]) {
      expect(html).toContain('ica_source') // it really is on the anchors
      expect(listingBlocks(html, { now: AT }).every((b) => !b.url.includes('ica_source'))).toBe(true)
    }
  })

  it('reads the sold-out marker, which is the only ticket signal a row still carries', () => {
    const blocks = listingBlocks(venuePage, { now: AT })
    expect(blocks.filter((b) => b.soldOut).length).toBe(1)
    expect(blocks.find((b) => b.soldOut).price).toBeNull()
  })

  it('reads "de la 30 lei" as a floor, and nothing at all where there is none', () => {
    const europa = listingBlocks(fixture('iabilet-rows-europa.html'), { now: AT })
    expect(europa.find((b) => /Jesús/.test(b.name)).price).toBe(30)
    // The whitelabel template prints no price anywhere. Null, not zero.
    expect(listingBlocks(whitelabel, { now: AT }).every((b) => b.price === null)).toBe(true)
  })

  it('finds nothing in a page with no rows, rather than inventing structure', () => {
    // What makes the health gate able to report the NEXT change honestly.
    expect(listingBlocks('<html><body><p>nothing here</p></body></html>', { now: AT })).toEqual([])
    expect(listingBlocks('', { now: AT })).toEqual([])
    expect(listingBlocks(null, { now: AT })).toEqual([])
  })
})

describe('expirat (an iabilet whitelabel on the venue\u2019s own domain)', () => {
  const venue = { name: 'Expirat Halele Carol', adapter: 'expirat', url: 'https://tickets.expirat.org/' }
  const listing = { url: venue.url, body: fixture('iabilet-rows-expirat.html') }

  it('is the iabilet reader too, with its own floor', () => {
    expect(expirat.parse).toBe(iabilet.parse)
    expect(expirat.id).toBe('expirat')
    // 3, not Quantic's 6: a club with quiet weeks, and 22 rows in October says
    // nothing about February.
    expect(expirat.minItems).toBe(3)
    expect(ADAPTERS.expirat).toBe(expirat)
  })

  it('reads every row off the one page, timed', () => {
    const events = expirat.parse([listing], { venue, now: AUG })
    expect(events.length).toBe(5)
    expect(events.every((e) => e.venue === 'Expirat Halele Carol')).toBe(true)
    expect(events.filter((e) => e.time).length).toBe(5)
    expect(events.find((e) => /Killa Fonic/.test(e.title))).toMatchObject({
      date: '2026-10-20',
      time: '21:00',
    })
  })

  it('costs exactly one request, because the cards already state their hour', () => {
    // The rule is a test on the data, not a flag per venue: a row whose date
    // already carries a clock is not followed. Quantic's rows carry none and
    // are all followed; these carry theirs and none are.
    expect(expirat.follow([listing], { venue, now: AUG })).toEqual([])
  })

  it('comes out priceless, which is upstream\u2019s loss and not a parsing failure', () => {
    // The `offers` block went with the rest of the JSON-LD and the whitelabel
    // card prints no price to replace it. Recovering it would mean a hop per
    // event — twenty-odd requests a scan for a number that is on the ticket
    // page the card already links to.
    const events = expirat.parse([listing], { venue, now: AUG })
    expect(events.every((e) => e.price === null)).toBe(true)
    expect(events.every((e) => e.link)).toBe(true)
  })

  it('still reads the sold-out card', () => {
    const events = expirat.parse([listing], { venue, now: AUG })
    expect(events.filter((e) => e.ticketState === 'sold-out').length).toBe(1)
  })
})

describe('quantic (iabilet.ro venue page)', () => {
  const venue = { name: 'Quantic', url: 'https://www.iabilet.ro/bilete-quantic-venue-1705/', adapter: 'quantic' };
  // The venue page as iabilet serves it since 2026-10-18 (§9.94): rows, no
  // schema.org markup. `quantic-venue.html` was the JSON-LD shape and is gone
  // with the reader that read it.
  const listing = { url: venue.url, body: fixture('iabilet-rows-quantic.html') };
  const detailUrl = 'https://www.iabilet.ro/bilete-concert-vlad-dobrescu-guests-131445/';
  const detail = { url: detailUrl, body: fixture('quantic-event.html') };

  it('is the iabilet reader under its own name', () => {
    // Three ids, one reader (registry.js). Quantic keeps an id because that is
    // what the Venues tab prints, and its own `minItems` because that floor is
    // the per-venue judgement that catches the next template change — six, for
    // a page that carried 24 rows.
    expect(quantic.parse).toBe(iabilet.parse);
    expect(quantic.id).toBe('quantic');
    expect(quantic.minItems).toBe(6);
  });

  it('reads the listing rows, whole', () => {
    const events = quantic.parse([listing], { venue, now: AUG });
    expect(events.length).toBeGreaterThanOrEqual(3);
    expect(events.every((e) => e.venue === 'Quantic')).toBe(true);
    expect(events.map((e) => e.title)).toContain('Concert Swallow The Sun');
    // The multi-day festival row is a bundle, not a concert: it names a run and
    // its nights live on its own page, so it contributes nothing here.
    expect(events.map((e) => e.title)).not.toContain('Funk Rock Hotel 2026 - Festival Urban');
  });

  it('every row on the page is a bare date — the reason this venue is followed at all', () => {
    // Not a sample: iabilet's venue-page template prints a day and a month and
    // no clock anywhere, which it also did when the JSON-LD was there (§9.87).
    const events = quantic.parse([listing], { venue, now: AUG });
    expect(events.every((e) => e.time === null)).toBe(true);
  });

  it('follows every row, the festival first and the tracking query stripped', () => {
    const urls = quantic.follow([listing], { venue, now: AUG });
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.every((r) => r.url.startsWith('https://www.iabilet.ro/bilete-'))).toBe(true);
    expect(urls.every((r) => !r.url.includes('ica_source'))).toBe(true);
    expect(urls.map((r) => r.url)).not.toContain(venue.url);
    expect(new Set(urls.map((r) => r.url)).size).toBe(urls.length);
    // The bundle leads, because the per-scan budget is spent in this order and
    // a starved bundle costs its nights while a starved concert costs an hour.
    expect(urls[0].url).toContain('funk-rock-hotel');
  });

  describe('a programme longer than one page (§9.106)', () => {
    // The button exactly as the live page prints it: relative, no trailing
    // slash, naming only the page after this one.
    const more = (n) => `<div class="btn-more-container text-center" data-event-list="more">
                <a href="/bilete-quantic-venue-1705?page=${n}" class="btn btn-more">
                    mai mult                </a></div>`
    const row = (title, day, month, id) => `<div data-event-list="item"><div class="row event-list-item">
      <div class="date-start"><span class="date-day">${day}</span><span class="date-month">${month}</span></div>
      <div class="title"><a href="/bilete-${id}/">${title}</a></div></div></div>`
    const first = fixture('iabilet-rows-quantic.html') + more(2)
    const second = row('Concert Second Page', 20, 'nov', 'second-page-900001') + more(3)
    const third = row('Concert Third Page', 28, 'nov', 'third-page-900002')
    const P = (n) => `https://www.iabilet.ro/bilete-quantic-venue-1705?page=${n}`
    const res = (body, status = 200) => ({
      ok: status < 400, status, headers: { get: () => 'text/html' }, text: async () => body,
    })
    const scan = async (site) => {
      const asked = []
      const result = await scanVenue({ ...venue, adapter: 'quantic' }, {
        now: AUG,
        detailStore: { get: async () => null, set: async () => {} },
        fetchImpl: async (url) => { asked.push(url); return site[url] ?? res('', 404) },
      })
      return { result, asked, titles: result.events.map((e) => e.title) }
    }

    it('reads every page, once each, and asks for the later shows’ hours too', async () => {
      const { result, asked, titles } = await scan({ [venue.url]: res(first), [P(2)]: res(second), [P(3)]: res(third) })
      expect(titles).toContain('Concert Swallow The Sun')
      expect(titles).toContain('Concert Second Page')
      expect(titles).toContain('Concert Third Page')
      expect(asked.filter((u) => u.includes('?page='))).toEqual([P(2), P(3)])
      expect(asked).toContain('https://www.iabilet.ro/bilete-second-page-900001/')
      expect(result.kind).toBeNull()
    })

    it.each([['an error', res('', 502)], ['a bot check', res('One moment, please...')]])(
      'keeps the first page when the second is %s, and does not take it as a full answer',
      async (_, broken) => {
        const { result, titles } = await scan({ [venue.url]: res(first), [P(2)]: broken })
        expect(result.status).toBe('ok')
        expect(titles).toContain('Concert Swallow The Sun')
        expect(result.kind).toBe('page-missed')
        expect(judge(result, null)).toMatchObject({ verdict: 'partial', partial: true })
      },
    )

    it('stops at a page it has already read, and at the page cap', async () => {
      const loop = await scan({ [venue.url]: res(first), [P(2)]: res(second.replace('page=3', 'page=2')) })
      expect(loop.asked.filter((u) => u.includes('?page='))).toEqual([P(2)])
      const endless = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [P(i + 2), res(row('X', 20, 'nov', 'x-1') + more(i + 3))]))
      const run = await scan({ [venue.url]: res(first), ...endless })
      expect(run.asked.filter((u) => u.includes('?page='))).toHaveLength(4)
    })
  })

  it('puts the hour on the event it belongs to', () => {
    const events = quantic.parse([listing, detail], { venue, now: AUG });
    const funking = events.find((e) => e.link === detailUrl);
    expect(funking.time).toBe('21:30');
    // Everything else is untouched — one detail page times one night.
    expect(events.filter((e) => e.time).length).toBe(1);
  });

  it('rebuilds the key rather than patching the time onto a finished event', () => {
    // `key` is venue+date+title+TIME (shared.js's eventKey) and is what change
    // detection and the ignore list run on. A patched `.time` would leave a key
    // describing an event that no longer exists, and every newly timed night
    // would read as "gone from the programme" exactly once.
    const before = quantic.parse([listing], { venue, now: AUG }).find((e) => e.link === detailUrl);
    const after = quantic.parse([listing, detail], { venue, now: AUG }).find((e) => e.link === detailUrl);
    expect(before.key).not.toBe(after.key);
    expect(after.key).toContain('21:30');
    // and nothing else about the event moved
    expect(after.price).toBe(before.price);
    expect(after.ticketState).toBe(before.ticketState);
    expect(after.image).toBe(before.image);
    expect(after.title).toBe(before.title);
  });

  it('remembers an hour, for three days, and nothing else', () => {
    // The venue this adapter's caching case was argued on (§9.88): the hour is
    // set weeks ahead, while price and sold-out state come off the listing's
    // JSON-LD and stay ephemeral. The record holds exactly one key.
    expect(typeof quantic.extractDetail).toBe('function');
    expect(quantic.detailTtlMs).toBe(3 * 24 * 60 * 60 * 1000);
    expect(quantic.extractDetail(detail)).toEqual({ time: '21:30' });
  });

  it('reads a remembered hour exactly as it reads a fetched one, key included', () => {
    // Including the key, because the rebuild-not-patch rule has to hold on the
    // cached path too — otherwise a warm scan and a cold one would disagree
    // about an event's identity and every cache expiry would look like a change.
    const record = quantic.extractDetail(detail);
    const fromCache = quantic.parse([listing], { venue, now: AUG, details: { [detailUrl]: record } });
    const fromFetch = quantic.parse([listing, detail], { venue, now: AUG });
    expect(fromCache).toEqual(fromFetch);
    expect(fromCache.find((e) => e.link === detailUrl).key).toContain('21:30');
  });

  it('lets a page read THIS scan beat a remembered account of it', () => {
    const events = quantic.parse([listing, detail], { venue, now: AUG, details: { [detailUrl]: { time: '05:00' } } });
    expect(events.find((e) => e.link === detailUrl).time).toBe('21:30');
  });

  describe('startTimeOf — the show, never the doors', () => {
    const page = (inner) => `<div class="date">\n ${inner} <meta content="2026-09-19">\n</div>`;

    it('reads a published start time', () => {
      expect(startTimeOf(page('duminică, 20 septembrie, ora 19:00'))).toBe('19:00');
    });

    it('prefers "ora" over "acces de la" when a row publishes both', () => {
      // THE bug this ordering exists to prevent: "acces de la" comes second on
      // the line and is EARLIER, so taking the last clock would print a 19:00
      // start for a concert that begins at 20:00 — an hour early, every time,
      // on exactly the rows that are most fully documented.
      expect(startTimeOf(page('marți, 22 septembrie, ora 20:00 acces de la 19:00'))).toBe('20:00');
      expect(startTimeOf(page('miercuri, 23 septembrie, ora 20:00 acces de la 19:00'))).toBe('20:00');
    });

    it('falls back to the door time when that is all the venue prints', () => {
      // Five of the eight rows sampled. Without this fallback the fix would
      // time three nights in eight and leave the club nights blank.
      expect(startTimeOf(page('sâmbătă, 19 septembrie acces de la 22:00'))).toBe('22:00');
      expect(startTimeOf(page('luni, 28 septembrie acces de la 18:00'))).toBe('18:00');
    });

    it('ignores an hour mentioned in prose outside the date block', () => {
      // A description routinely names an hour — "un concert acustic … de la ora
      // 19:00" — which is right often enough to tempt and wrong often enough to
      // matter. The structured block is the venue speaking; the blurb is prose.
      const html = '<div class="descr">pe terasa Quantic, de la ora 09:00</div>'
        + page('sâmbătă, 19 septembrie acces de la 22:00');
      expect(startTimeOf(html)).toBe('22:00');
    });

    it('returns null rather than a wrong hour', () => {
      expect(startTimeOf(page('sâmbătă, 19 septembrie'))).toBe(null);
      expect(startTimeOf('<p>no date block at all</p>')).toBe(null);
      expect(startTimeOf('')).toBe(null);
      expect(startTimeOf(null)).toBe(null);
      expect(startTimeOf(page('ora 99:99'))).toBe(null);
    });
  });

  it('is registered under the same id on both sides', () => {
    expect(ADAPTERS.quantic).toBe(quantic);
    expect(quantic.id).toBe('quantic');
  });
});
