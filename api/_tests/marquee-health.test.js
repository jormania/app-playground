// Venue health (MARQUEE.md §9.98): what kind of failure a scan met, how good a
// successful read looks, and what a venue's own history says about today.
//
// Every case here is a fixture or a hand-built response. No live site is a
// dependency of this file; the live checks recorded in §9.98 were made once,
// by hand, and their evidence is in the trimmed fixtures.

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { scanVenue, STATUS, statusSentence } from '../_lib/marquee/scan.js'
import {
  KIND, VERDICT, kindOfError, kindOfStatus, jsRendered, inspectEvents, validDate,
  judge, backoffFor, accessStreak, trustOf, median, BACKOFF_AFTER,
} from '../_lib/marquee/health.js'
import { venueKey, entryOf, addEntry, failureStreak, saveHealth, loadHealth, pickHealth, MAX_ENTRIES, HEALTH_KEY } from '../_lib/marquee/history.js'

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../_lib/marquee/__fixtures__')
const fixture = (name) => readFileSync(join(FIXTURES, name), 'utf8')
const AUG = new Date('2026-08-26T09:00:00Z')

const excelsior = { id: 'v1', name: 'Teatrul Excelsior', url: 'https://teatrul-excelsior.ro/program/', adapter: 'excelsior' }
const generic = { id: 'v2', name: 'Some Hall', url: 'https://hall.example/program/', adapter: 'jsonld' }
const filarmonica = { id: 'v3', name: 'Filarmonica', url: 'https://filarmonicaenescu.ro/', adapter: 'filarmonica' }
const noEnrich = { enrich: false }

/** A response with headers, the way undici hands one back. */
const respond = (status, body, type = 'text/html; charset=UTF-8') => async () => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (h) => (h.toLowerCase() === 'content-type' ? type : null) },
  text: async () => body,
  json: async () => JSON.parse(body),
})
const throwing = (cause) => async () => { throw new TypeError('fetch failed', { cause: new Error(cause) }) }

describe('source access: every failure names its kind (§9.98)', () => {
  it('a healthy page is ok, carries no kind, and reports its HTTP status and cost', async () => {
    const r = await scanVenue(excelsior, { now: AUG, fetchImpl: respond(200, fixture('excelsior.html')), ...noEnrich })
    expect(r.status).toBe(STATUS.OK)
    expect(r.kind).toBeNull()
    expect(r.http).toBe(200)
    expect(r.requests).toBeGreaterThan(0)
    expect(Number.isFinite(r.ms)).toBe(true)
  })

  it('403 with no readable page is a refusal, not a breakage', async () => {
    const r = await scanVenue(excelsior, { now: AUG, fetchImpl: respond(403, '') })
    expect(r.status).toBe(STATUS.UNREACHABLE)
    expect(r.kind).toBe(KIND.ACCESS_DENIED)
    expect(r.detail).toMatch(/refused/)
  })

  it('429 is a rate limit, and is never parsed through', async () => {
    const r = await scanVenue(excelsior, { now: AUG, fetchImpl: respond(429, fixture('excelsior.html')) })
    expect(r.status).toBe(STATUS.THROTTLED)
    expect(r.kind).toBe(KIND.RATE_LIMITED)
    expect(r.events).toEqual([])
  })

  it('404 says the page moved, and asks for the URL to be edited', async () => {
    const r = await scanVenue(excelsior, { now: AUG, fetchImpl: respond(404, '') })
    expect(r.kind).toBe(KIND.NOT_FOUND)
    expect(r.detail).toMatch(/no longer exists/)
    expect(r.detail).toMatch(/edit the URL/)
  })

  it('a 5xx with nothing in it is a site error; a 5xx carrying the programme is still read (§9.61)', async () => {
    const down = await scanVenue(excelsior, { now: AUG, fetchImpl: respond(503, '') })
    expect(down.kind).toBe(KIND.SERVER_ERROR)
    expect(down.status).toBe(STATUS.UNREACHABLE)
    const served = await scanVenue(excelsior, { now: AUG, fetchImpl: respond(500, fixture('excelsior.html')), ...noEnrich })
    expect(served.status).toBe(STATUS.OK)
    expect(served.servedStatus).toBe(500)
  })

  it('a 5xx error page that fails the gate reports the status, with its kind', async () => {
    const r = await scanVenue(excelsior, { now: AUG, fetchImpl: respond(502, `<html><body>${'Bad gateway. '.repeat(80)}</body></html>`) })
    expect(r.status).toBe(STATUS.UNREACHABLE)
    expect(r.kind).toBe(KIND.SERVER_ERROR)
  })

  it('timeout, DNS, reset, refused and TLS each name themselves', async () => {
    const hang = async (url, init) => new Promise((_, reject) => {
      init?.signal?.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; reject(e) })
    })
    expect((await scanVenue(excelsior, { now: AUG, fetchImpl: hang, timeoutMs: 5 })).kind).toBe(KIND.TIMEOUT)
    expect((await scanVenue(excelsior, { now: AUG, fetchImpl: throwing('getaddrinfo ENOTFOUND teatrul-excelsior.ro') })).kind).toBe(KIND.DNS)
    // TNB, 2026-10-24 and 2026-12-04: the connection reset on every path, robots.txt included.
    expect((await scanVenue(excelsior, { now: AUG, fetchImpl: throwing('read ECONNRESET') })).kind).toBe(KIND.CONNECTION)
    expect((await scanVenue(excelsior, { now: AUG, fetchImpl: throwing('connect ECONNREFUSED 1.2.3.4:443') })).kind).toBe(KIND.CONNECTION)
    expect((await scanVenue(excelsior, { now: AUG, fetchImpl: throwing('unable to verify the first certificate') })).kind).toBe(KIND.TLS)
  })

  it('a redirect loop with no queue behind it is a loop', async () => {
    const r = await scanVenue(excelsior, { now: AUG, fetchImpl: throwing('redirect count exceeded') })
    expect(r.status).toBe(STATUS.THROTTLED)
    expect(r.kind).toBe(KIND.REDIRECT_LOOP)
  })

  it('a Queue-it waiting room is named as one', async () => {
    const queued = async (url, init) => {
      if (init?.redirect === 'manual') {
        return { status: 302, headers: { get: (h) => (h === 'location' ? 'https://royaltickets.queue-it.net/?c=x' : null) } }
      }
      throw new TypeError('fetch failed', { cause: new Error('redirect count exceeded') })
    }
    const r = await scanVenue(excelsior, { now: AUG, fetchImpl: queued })
    expect(r.kind).toBe(KIND.WAITING_ROOM)
    expect(r.detail).toMatch(/queue-it\.net/)
  })

  it('a Cloudflare-style challenge served at 200 is a bot check', async () => {
    const page = '<html><head><title>Just a moment...</title></head><body>Enable JavaScript and cookies to continue<script src="/cdn-cgi/challenge-platform/h/b/orchestrate/jsch/v1"></script></body></html>'.padEnd(2000, ' ')
    const r = await scanVenue(excelsior, { now: AUG, fetchImpl: respond(200, page) })
    expect(r.status).toBe(STATUS.THROTTLED)
    expect(r.kind).toBe(KIND.BOT_CHECK)
  })

  it('a JavaScript shell is called what it is, not a markup change', async () => {
    const shell = `<!doctype html><html><head><title>Bilete</title><script src="/static/js/main.3896b178.js"></script></head><body><noscript>You need to enable JavaScript to run this app.</noscript><div id="root"></div>${'<link rel="preload" href="/x.css">'.repeat(30)}</body></html>`
    const r = await scanVenue(generic, { now: AUG, fetchImpl: respond(200, shell) })
    expect(r.status).toBe(STATUS.PARSER_BROKEN)
    expect(r.kind).toBe(KIND.JS_RENDERED)
    expect(r.detail).toMatch(/empty shell/)
  })

  it('a programme drawn by an embedded widget names the widget’s host (Odeon, §9.95)', async () => {
    const page = `<html><body><h1>Program - Teatrul Odeon</h1><p>${'Programul lunii se va anunța ulterior. '.repeat(60)}</p><script src="https://projects.doimih.net/hub/api/embed/program.js?tenant=tenant-teatrul-odeon&amp;api_key=REDACTED"></script></body></html>`
    const r = await scanVenue(generic, { now: AUG, fetchImpl: respond(200, page) })
    expect(r.kind).toBe(KIND.JS_RENDERED)
    expect(r.detail).toMatch(/projects\.doimih\.net/)
    // The key in the page is never repeated back.
    expect(r.detail).not.toMatch(/api_key|REDACTED/)
  })

  it('malformed JSON from a feed is the feed, not the network', async () => {
    const r = await scanVenue(filarmonica, { now: AUG, fetchImpl: respond(200, '{"data": [', 'application/json') })
    expect(r.kind).toBe(KIND.MALFORMED_FEED)
    expect(r.status).toBe(STATUS.PARSER_BROKEN)
    expect(r.detail).not.toMatch(/Could not reach/)
  })

  it('an HTML page answering a JSON request reads as a page in front of the feed', async () => {
    const r = await scanVenue(filarmonica, { now: AUG, fetchImpl: respond(200, '<html>One moment, please…</html>') })
    expect(r.kind).toBe(KIND.MALFORMED_FEED)
    expect(r.status).toBe(STATUS.UNREACHABLE)
    expect(r.detail).toMatch(/web page instead of data/)
  })

  it('an empty but legitimate programme says how much was read (CNDB, 2026-12-04)', async () => {
    const r = await scanVenue(excelsior, { now: AUG, horizonDays: 0, fetchImpl: respond(200, fixture('excelsior.html')), ...noEnrich })
    expect(r.status).toBe(STATUS.EMPTY)
    expect(r.kind).toBe(KIND.EMPTY)
    expect(r.parsed).toBeGreaterThan(0)
    expect(r.detail).toMatch(/the page was read \(\d+ entries/)
  })

  it('statusSentence never forecasts and never blames the reader', () => {
    for (const s of [401, 403, 404, 410, 500, 503, 418]) {
      expect(statusSentence(s)).not.toMatch(/markup|parser|reader/i)
    }
  })

  it('kindOfStatus and kindOfError cover the edges', () => {
    expect(kindOfStatus(429)).toBe(KIND.RATE_LIMITED)
    expect(kindOfStatus(410)).toBe(KIND.NOT_FOUND)
    expect(kindOfStatus(418)).toBe(KIND.HTTP_ERROR)
    expect(kindOfError('no answer within 15s')).toBe(KIND.TIMEOUT)
    expect(kindOfError('fetch failed (other side closed)')).toBe(KIND.CONNECTION)
    expect(kindOfError('fetch failed (getaddrinfo EAI_AGAIN x)')).toBe(KIND.DNS)
    expect(kindOfError('fetch failed')).toBe(KIND.NETWORK)
  })

  it('the trace is only handed back when asked for', async () => {
    const quiet = await scanVenue(excelsior, { now: AUG, fetchImpl: respond(200, fixture('excelsior.html')), ...noEnrich })
    expect(quiet.trace).toBeUndefined()
    const traced = await scanVenue(excelsior, { now: AUG, fetchImpl: respond(200, fixture('excelsior.html')), diagnostics: true, ...noEnrich })
    expect(traced.trace[0]).toMatchObject({ url: excelsior.url, status: 200, ok: true, contentType: 'text/html; charset=UTF-8' })
    expect(traced.trace[0].bytes).toBeGreaterThan(1000)
  })

  it('enrich:false skips the third hop and costs no seat-map requests', async () => {
    const calls = []
    const recording = async (url, init = {}) => { calls.push(init.method ?? 'GET'); return respond(200, fixture('excelsior.html'))() }
    await scanVenue(excelsior, { now: AUG, fetchImpl: recording, enrich: false })
    expect(calls).not.toContain('POST')
  })
})

describe('parser health: what a read looks like', () => {
  const ev = (over) => ({ key: Math.random().toString(36), title: 'X', date: '2026-09-01', time: '19:00', image: 'i', price: 10, link: 'l', ticketState: 'open', ...over })

  it('validDate accepts only real ISO dates', () => {
    expect(validDate('2026-09-01')).toBe(true)
    expect(validDate('2026-9-1')).toBe(false)
    expect(validDate('2026-02-30')).toBe(false)
    expect(validDate('')).toBe(false)
  })

  it('counts rows the parser dropped, duplicates folded and invalid dates', () => {
    const a = ev({ key: 'a' })
    const raw = [a, { ...a }, null, ev({ key: 'b', date: '2026-9-1' })]
    const events = [a, raw[3]]
    const q = inspectEvents(raw, events, { now: AUG })
    expect(q).toMatchObject({ rows: 4, dropped: 1, duplicates: 1, invalidDates: 1 })
  })

  it('reports field coverage as percentages', () => {
    const events = [ev({ image: null }), ev({}), ev({ price: null }), ev({})]
    expect(inspectEvents(events, events, { now: AUG }).coverage).toMatchObject({ image: 75, price: 75, time: 100 })
  })

  it('a read whose dates are mostly unreadable fails the gate', async () => {
    const page = `<html><body>${'<p>filler</p>'.repeat(60)}<script type="application/ld+json">${JSON.stringify([
      { '@type': 'Event', name: 'A', startDate: '2026-9-12T20:00' },
      { '@type': 'Event', name: 'B', startDate: '2026-9-13T20:00' },
      { '@type': 'Event', name: 'C', startDate: '2026-09-14T20:00' },
    ])}</script></body></html>`
    const r = await scanVenue(generic, { now: AUG, fetchImpl: respond(200, page) })
    // The generic reader may already normalise these; either it reads them all,
    // or the gate refuses — what it must never do is keep a garbage date.
    if (r.status === STATUS.OK) expect(r.events.every((e) => validDate(e.date))).toBe(true)
    else expect(r.kind).toBe(KIND.NO_DATES)
  })

  it('a changed HTML structure with a real body is a parser failure, not empty', async () => {
    const changed = `<html><body>${'<section class="new-layout"><h2>Ceva</h2></section>'.repeat(40)}</body></html>`
    const r = await scanVenue(excelsior, { now: AUG, fetchImpl: respond(200, changed) })
    expect(r.status).toBe(STATUS.PARSER_BROKEN)
    expect(r.kind).toBe(KIND.PARSER)
  })
})

describe('judging a result against the venue’s own history', () => {
  const okEntry = (events, coverage = { image: 95, price: 90, time: 100, tickets: 100 }) => ({ status: 'ok', kind: null, events, coverage, at: '2026-08-20T18:00:00Z' })
  const history = (...entries) => ({ entries })
  const result = (n, extra = {}) => ({ status: n ? 'ok' : 'empty', events: Array.from({ length: n }, () => ({})), ...extra })

  it('a normal count is healthy', () => {
    expect(judge(result(28), history(okEntry(30), okEntry(31), okEntry(29))).verdict).toBe(VERDICT.HEALTHY)
  })

  it('a significant drop is partial, says "possibly", and asks to keep the missing showings', () => {
    const j = judge(result(2), history(okEntry(30), okEntry(31), okEntry(29)))
    expect(j.verdict).toBe(VERDICT.PARTIAL)
    expect(j.partial).toBe(true)
    expect(j.note).toMatch(/possibly/)
    expect(j.note).toMatch(/not reported as cancelled/)
  })

  it('no false positive without a baseline, or with a small usual count', () => {
    expect(judge(result(2), history(okEntry(30))).partial).toBe(false)
    expect(judge(result(1), history(okEntry(6), okEntry(5), okEntry(7))).partial).toBe(false)
    // A quieter month — half the usual — is still healthy.
    expect(judge(result(15), history(okEntry(30), okEntry(31), okEntry(29))).verdict).toBe(VERDICT.HEALTHY)
  })

  it('zero events from a busy venue is still healthy-empty, with the usual count as context', () => {
    const j = judge(result(0), history(okEntry(30), okEntry(31), okEntry(29)))
    expect(j.verdict).toBe(VERDICT.EMPTY)
    expect(j.partial).toBe(false)
    expect(j.note).toMatch(/Usually lists about 30/)
  })

  it('a field the venue always had and has now lost is flagged, without discarding the read', () => {
    const now = result(20, { quality: { coverage: { image: 0, price: 90, time: 100, tickets: 100 } } })
    const j = judge(now, history(okEntry(20), okEntry(21), okEntry(19)))
    expect(j.verdict).toBe(VERDICT.FIELD_LOSS)
    expect(j.note).toMatch(/^Posters missing/)
    expect(j.partial).toBe(false)
  })

  it('failures map onto verdicts by kind', () => {
    expect(judge({ status: 'throttled', kind: KIND.BOT_CHECK }).verdict).toBe(VERDICT.BLOCKED)
    expect(judge({ status: 'throttled', kind: KIND.RATE_LIMITED }).verdict).toBe(VERDICT.RATE_LIMITED)
    expect(judge({ status: 'throttled', kind: KIND.WAITING_ROOM }).verdict).toBe(VERDICT.BLOCKED)
    expect(judge({ status: 'unreachable', kind: KIND.CONNECTION }).verdict).toBe(VERDICT.BLOCKED)
    expect(judge({ status: 'unreachable', kind: KIND.TIMEOUT }).verdict).toBe(VERDICT.NETWORK)
    expect(judge({ status: 'parser-broken', kind: KIND.JS_RENDERED }).verdict).toBe(VERDICT.JS_ONLY)
    expect(judge({ status: 'parser-broken', kind: KIND.PARSER }).verdict).toBe(VERDICT.PARSER)
    expect(judge({ status: 'unsupported' }).verdict).toBe(VERDICT.UNSUPPORTED)
    expect(judge({ status: 'skipped', kind: KIND.SKIPPED }).verdict).toBe(VERDICT.SKIPPED)
  })

  it('median is the middle value', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([1, 2, 3, 4])).toBe(3)
    expect(median([])).toBeNull()
  })
})

describe('backing off a venue that keeps refusing', () => {
  const refused = (at, kind = KIND.BOT_CHECK) => ({ status: 'throttled', kind, at })
  const now = new Date('2026-12-04T18:00:00Z')

  it('asks every night until the third refusal in a row', () => {
    const rec = { entries: [refused('2026-12-03T18:00:00Z'), refused('2026-12-02T18:00:00Z')] }
    expect(backoffFor(rec, now).skip).toBe(false)
  })

  it('then waits, and the wait grows to a week but never longer', () => {
    const three = { entries: [refused('2026-12-03T18:00:00Z'), refused('2026-12-02T18:00:00Z'), refused('2026-12-01T18:00:00Z')] }
    expect(backoffFor(three, now)).toMatchObject({ skip: true, streak: BACKOFF_AFTER, until: '2026-12-05' })
    const many = { entries: Array.from({ length: 9 }, () => refused('2026-12-01T18:00:00Z')) }
    expect(backoffFor(many, now).until).toBe('2026-12-08')
  })

  it('never backs off a parser failure or a timeout — those are ours to watch', () => {
    const parser = { entries: Array.from({ length: 5 }, () => ({ status: 'parser-broken', kind: KIND.PARSER, at: '2026-12-03T18:00:00Z' })) }
    expect(backoffFor(parser, now).skip).toBe(false)
    const slow = { entries: Array.from({ length: 5 }, () => ({ status: 'unreachable', kind: KIND.TIMEOUT, at: '2026-12-03T18:00:00Z' })) }
    expect(backoffFor(slow, now).skip).toBe(false)
  })

  it('a skip does not reset or extend the streak', () => {
    const rec = { entries: [{ kind: KIND.SKIPPED, status: 'skipped', at: '2026-12-04T10:00:00Z' }, refused('2026-12-03T18:00:00Z'), refused('2026-12-02T18:00:00Z'), refused('2026-12-01T18:00:00Z')] }
    expect(accessStreak(rec)).toBe(3)
  })

  it('one success ends the streak', () => {
    const rec = { entries: [{ status: 'ok', kind: null, at: '2026-12-03T18:00:00Z' }, refused('2026-12-02T18:00:00Z'), refused('2026-12-01T18:00:00Z'), refused('2026-11-30T18:00:00Z')] }
    expect(backoffFor(rec, now).skip).toBe(false)
  })
})

describe('the source test’s trust verdict', () => {
  const evs = (n, over = {}) => Array.from({ length: n }, () => ({ date: '2026-09-01', time: '19:00', link: 'x', ...over }))
  const q = (over = {}) => ({ invalidDates: 0, duplicates: 0, coverage: { time: 100, link: 100 }, ...over })

  it('ready when read, dated and plentiful', () => {
    expect(trustOf({ status: 'ok', events: evs(10), quality: q() }).level).toBe('ready')
  })
  it('uncertain when empty — an empty page cannot prove a reader works', () => {
    const t = trustOf({ status: 'empty', events: [], parsed: 12 })
    expect(t.level).toBe('uncertain')
    expect(t.reasons[0]).toMatch(/12 entries/)
  })
  it('uncertain on very few events or missing times', () => {
    expect(trustOf({ status: 'ok', events: evs(2), quality: q() }).level).toBe('uncertain')
    expect(trustOf({ status: 'ok', events: evs(10), quality: q({ coverage: { time: 10, link: 100 } }) }).reasons.join(' ')).toMatch(/start time/)
  })
  it('no when the source could not be read, with its reason', () => {
    expect(trustOf({ status: 'throttled', detail: 'bot check', events: [] })).toEqual({ level: 'no', reasons: ['bot check'] })
  })
})

describe('the bounded history', () => {
  const memStore = () => { const m = new Map(); return { m, get: async (k) => m.get(k) ?? null, set: async (k, v) => { m.set(k, v); return true } } }

  it('one key per programme, however the URL was typed', () => {
    expect(venueKey('https://www.cndb.ro/calendar/')).toBe(venueKey('http://cndb.ro/calendar'))
    expect(venueKey('cndb.ro/Calendar')).toBe('cndb.ro/calendar')
  })

  it('keeps the newest ten, and remembers the last success past them', () => {
    let rec = addEntry(null, entryOf({ status: 'ok', events: [{}, {}] }, { at: '2026-11-01T00:00:00Z' }), { name: 'X' })
    for (let i = 0; i < 12; i++) rec = addEntry(rec, entryOf({ status: 'throttled', kind: KIND.BOT_CHECK, events: [] }, { at: `2026-11-${String(i + 2).padStart(2, '0')}T00:00:00Z` }))
    expect(rec.entries).toHaveLength(MAX_ENTRIES)
    expect(rec.lastOkAt).toBe('2026-11-01T00:00:00Z')
    expect(rec.lastOkEvents).toBe(2)
    expect(failureStreak(rec)).toBe(MAX_ENTRIES)
  })

  it('a failed entry records that the previous programme was carried', () => {
    expect(entryOf({ status: 'unreachable', events: [] }).carried).toBe(true)
    expect(entryOf({ status: 'ok', events: [{}] }).carried).toBe(false)
    expect(entryOf({ status: 'ok', events: [{}] }, { judged: { partial: true, note: 'n' } })).toMatchObject({ carried: true, detail: 'n' })
  })

  it('a skipped run is not an attempt and not a failure', () => {
    let rec = addEntry(null, entryOf({ status: 'ok', events: [{}] }, { at: '2026-11-01T00:00:00Z' }))
    rec = addEntry(rec, entryOf({ status: 'skipped', kind: KIND.SKIPPED, events: [] }, { at: '2026-11-02T00:00:00Z' }))
    expect(rec.lastAttemptAt).toBe('2026-11-01T00:00:00Z')
    expect(failureStreak(rec)).toBe(0)
  })

  it('stores no page bodies and no event lists', () => {
    const e = entryOf({ status: 'ok', events: [{ title: 'secret show', description: 'long' }], body: '<html>' })
    expect(JSON.stringify(e)).not.toMatch(/secret show|<html>/)
  })

  it('saves, prunes venues gone quiet, and hands out only what was asked for', async () => {
    const store = memStore()
    const now = new Date('2026-12-04T00:00:00Z')
    await saveHealth({
      'a.ro/p': { entries: [{ at: '2026-12-01T00:00:00Z' }] },
      'old.ro/p': { entries: [{ at: '2026-01-01T00:00:00Z' }] },
    }, { store, now })
    const map = await loadHealth({ store })
    expect(Object.keys(map)).toEqual(['a.ro/p'])
    expect(store.m.has(HEALTH_KEY)).toBe(true)
    expect(pickHealth(map, ['https://a.ro/p/', 'https://b.ro/'])).toEqual({ 'https://a.ro/p/': map['a.ro/p'] })
  })

  it('a store that throws costs nothing but the record', async () => {
    const broken = { get: async () => { throw new Error('down') }, set: async () => { throw new Error('down') } }
    expect(await loadHealth({ store: broken })).toEqual({})
    expect(await saveHealth({}, { store: broken })).toBe(false)
  })
})

describe('jsRendered is consulted only on pages, never on events', () => {
  it('a long real page with a root div is not a shell', () => {
    const page = `<div id="root"></div>${'<p>Real programme text here.</p>'.repeat(200)}`
    expect(jsRendered([{ body: page }])).toBeNull()
  })
})

describe('fewer events than the floor: kept, and warned about (2026-12-16)', () => {
  // Teatrul Metropolis had three nights left before its winter break, under its
  // floor of four. The gate used to throw all three away and show the venue as
  // "not readable"; now they are shown, and the venue is a suspect partial read.
  const metropolis = { id: 'v4', name: 'Teatrul Metropolis', url: 'https://teatrulmetropolis.ro/program/', adapter: 'metropolis' }
  const full = fixture('metropolis-program.html')
  const marker = '<span class="cal-date">'
  let cut = -1
  for (let i = 0; i < 4; i++) cut = full.indexOf(marker, cut + 1)
  const threeRows = full.slice(0, cut)

  it('keeps the three it read, as an ok scan of kind below-floor', async () => {
    const r = await scanVenue(metropolis, { now: AUG, fetchImpl: respond(200, threeRows), ...noEnrich })
    expect(r.status).toBe(STATUS.OK)
    expect(r.kind).toBe(KIND.BELOW_FLOOR)
    expect(r.events).toHaveLength(3)
    expect(r.detail).toMatch(/Only 3 events could be read, fewer than the 4 .* shown anyway/)
  })

  it('is judged a partial read, so nothing it no longer lists is called cancelled', async () => {
    const r = await scanVenue(metropolis, { now: AUG, fetchImpl: respond(200, threeRows), ...noEnrich })
    const h = judge(r, null)
    expect(h.verdict).toBe(VERDICT.PARTIAL)
    expect(h.partial).toBe(true)
    expect(h.note).toBe(r.detail)
  })

  it('still fails a page that read to nothing at all', async () => {
    const r = await scanVenue(metropolis, { now: AUG, fetchImpl: respond(200, `<html><body>${'<p>x</p>'.repeat(200)}</body></html>`), ...noEnrich })
    expect(r.status).toBe(STATUS.PARSER_BROKEN)
    expect(r.events).toEqual([])
  })
})
