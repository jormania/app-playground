// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { runScan, loadSnapshot, saveSnapshot, loadLastScan, testSource, loadVenueHealth } from './scanClient.js'

// The client half of the scan had no tests at all: the diff itself was covered
// (changes.test.js), but the wiring around it — which venues count as having
// answered, what gets carried forward when one doesn't, and what the saved scan
// remembers about the check BEFORE it — was not.

const venue = (over = {}) => ({
  id: 'v1', name: 'Teatrul Excelsior', url: 'https://teatrul-excelsior.ro/program/',
  adapter: 'excelsior', status: 'active', category: 'play', ...over,
})

const event = (over = {}) => ({
  key: 'excelsior:2026-09-05T20:00:tomcat',
  venue: 'Teatrul Excelsior', title: 'Tomcat', date: '2026-09-05', time: '20:00',
  ticketState: 'none', ...over,
})

/** A stand-in endpoint: whatever it is handed comes back as the scan result. */
const endpoint = (body) => async () => ({ ok: true, json: async () => body })

const answered = (events, over = {}) => ({
  scannedAt: '2026-08-27T09:00:00.000Z',
  venues: [{ venue: 'Teatrul Excelsior', status: 'ok', events }],
  events,
  ...over,
})

beforeEach(() => { localStorage.clear() })

describe('runScan', () => {
  it('says so, and asks for nothing, when every venue is paused', async () => {
    const result = await runScan([venue({ status: 'paused' })], { fetchImpl: endpoint(answered([])) })
    expect(result.nothingToScan).toBe(true)
    expect(result.events).toEqual([])
  })

  it('establishes a baseline silently on the first check', async () => {
    const result = await runScan([venue()], { fetchImpl: endpoint(answered([event()])) })
    expect(result.hadSnapshot).toBe(false)
    expect(result.changes).toEqual([])
    expect(Object.keys(loadSnapshot().events)).toHaveLength(1)
  })

  it('reports what changed against the check before it', async () => {
    await runScan([venue()], { fetchImpl: endpoint(answered([event()])) })
    const result = await runScan([venue()], {
      fetchImpl: endpoint(answered([event({ ticketState: 'open' })])),
    })
    expect(result.changes.map((c) => c.kind)).toEqual(['tickets-opened'])
  })

  it('does not call another evening of a film already showing new, and still tells you of a return', async () => {
    const cinema = venue({ name: 'Cinema', category: 'movie' })
    const film = (key, over = {}) => event({ key, venue: 'Cinema', title: 'Sirât', ...over })
    const scan = (events, options) => runScan([cinema], { ...options, fetchImpl: endpoint({ ...answered(events), venues: [{ venue: 'Cinema', status: 'ok', events }] }) })
    await scan([film('a')])
    const next = [film('a'), film('b', { date: '2026-09-06' }), film('c', { title: 'Paper Tiger' })]
    expect((await scan(next)).changes.map((c) => c.title)).toEqual(['Paper Tiger'])
    // The evening left out is remembered, so it is not found again.
    expect(loadSnapshot().events.b).toBeTruthy()
    const watched = await scan([...next, film('d', { date: '2026-09-07', ticketState: 'open' })], { watching: [loadSnapshot().events.a.production] })
    expect(watched.changes.map((c) => c.kind)).toEqual(['returned'])
  })

  it('remembers WHEN the previous check ran, so a reload keeps the claim honest', async () => {
    // "Nothing new since Tuesday" is a claim about the gap between two checks.
    // Held only in component state, the earlier end of it was lost on reload and
    // the strip fell back to reporting the gap as ending at the very check you
    // were looking at ("nothing new since earlier today", after a week's gap).
    await runScan([venue()], { fetchImpl: endpoint(answered([event()], { scannedAt: '2026-08-20T09:00:00.000Z' })) })
    const second = await runScan([venue()], { fetchImpl: endpoint(answered([event()])) })
    expect(second.previousScanAt).toBe('2026-08-20T09:00:00.000Z')
    expect(loadLastScan().previousScanAt).toBe('2026-08-20T09:00:00.000Z')
  })

  it('carries a silent venue’s programme forward instead of calling it cancelled', async () => {
    // A throttled venue contributes no events. Letting that absence clear its
    // snapshot would empty the app on every hiccup and refill it next time as if
    // everything were brand new.
    saveSnapshot({
      scannedAt: '2026-08-26T09:00:00.000Z',
      events: { [event().key]: { ticketState: 'none', date: '2026-09-05', title: 'Tomcat', venue: 'Teatrul Excelsior', time: '20:00' } },
    })
    const throttled = {
      scannedAt: '2026-08-27T09:00:00.000Z',
      venues: [{ venue: 'Teatrul Excelsior', status: 'throttled', events: [] }],
      events: [],
    }
    const result = await runScan([venue()], { fetchImpl: endpoint(throttled) })
    expect(result.changes).toEqual([])
    expect(loadSnapshot().events[event().key]).toBeTruthy()
  })

  it('surfaces the endpoint’s own message rather than a bare status code', async () => {
    const failing = async () => ({ ok: false, status: 429, json: async () => ({ message: 'Too many requests — try again shortly.' }) })
    await expect(runScan([venue()], { fetchImpl: failing })).rejects.toThrow(/Too many requests/)
  })
})

// §9.63 — the watchlist lives in the app; the diff is the only thing that can
// use it, and this is the one wire between them.
describe('runScan, with a watchlist', () => {
  it('hands the watched productions to the diff', async () => {
    await runScan([venue()], { fetchImpl: endpoint(answered([event({ ticketState: 'sold-out' })])) })
    const back = event({ key: 'excelsior:2026-10-10T20:00:tomcat', date: '2026-10-10', ticketState: 'open' })
    const result = await runScan([venue()], {
      fetchImpl: endpoint(answered([back])),
      watching: ['teatrul excelsior::tomcat'],
    })
    expect(result.changes.map((c) => c.kind)).toContain('returned')
  })

  it('leaves the diff exactly as it was when nothing is watched', async () => {
    await runScan([venue()], { fetchImpl: endpoint(answered([event({ ticketState: 'sold-out' })])) })
    const back = event({ ticketState: 'open' })
    const result = await runScan([venue()], { fetchImpl: endpoint(answered([back])) })
    expect(result.changes.map((c) => c.kind)).toEqual(['tickets-opened'])
  })
})

describe('testSource and loadVenueHealth (§9.98)', () => {
  const ok = (body) => vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => body });

  it('asks the endpoint for a test with the venue, and nothing that is not the venue', async () => {
    const fetchImpl = ok({ status: 'ok', trust: { level: 'ready' } });
    const out = await testSource({ id: 'secret-row-id', name: 'X', url: 'https://a.ro/p', adapter: 'jsonld', notes: 'n' }, { fetchImpl });
    expect(out.trust.level).toBe('ready');
    const sent = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(sent).toEqual({ mode: 'test', venue: { name: 'X', url: 'https://a.ro/p', adapter: 'jsonld', config: null, category: null } });
  });

  it('turns an error answer into an error with the server\'s message', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ message: 'No reader.' }) });
    await expect(testSource({ url: 'https://a.ro', adapter: null }, { fetchImpl })).rejects.toThrow('No reader.');
  });

  it('history is best-effort: any failure is an empty map', async () => {
    expect(await loadVenueHealth([], { fetchImpl: vi.fn() })).toEqual({});
    expect(await loadVenueHealth(['https://a.ro'], { fetchImpl: vi.fn().mockRejectedValue(new Error('offline')) })).toEqual({});
    expect(await loadVenueHealth(['https://a.ro'], { fetchImpl: vi.fn().mockResolvedValue({ ok: false, status: 500 }) })).toEqual({});
    expect(await loadVenueHealth(['https://a.ro'], { fetchImpl: ok({ health: { 'https://a.ro': { entries: [] } } }) }))
      .toEqual({ 'https://a.ro': { entries: [] } });
  });
});
