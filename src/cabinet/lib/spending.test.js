// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { MODEL_HAIKU, MODEL_SONNET } from '../../shared/models.js'
import { createUsageLedger } from '../../shared/apiUsage'
import { anatomy, before, byApp, byHour, forecast, pieces, price, rowsIn, timeline, toCsv, total, undatedRows, unusualDays } from './spending'
import { cleanRecord, spendingSource } from './spendingData'
import { LEDGERS } from './ledgers'
import { merge } from '../../../scripts/append-check-spend.mjs'

const NOW = new Date(2026, 11, 22, 15, 0).getTime()
let n = 0
const row = (day, over = {}) => ({ id: `r${n++}`, t: new Date(2026, 11, day, 9, 30).getTime(), app: 'a', job: 'Finds', model: MODEL_HAIKU, input: 1000, output: 100, cacheRead: 0, cacheWrite: 0, searches: 0, dollars: 0.01, device: 'me', ...over })
beforeEach(() => localStorage.clear())

describe('what was spent before requests were logged', () => {
  it('is the ledger less the log, so nothing is counted twice', () => {
    const ledger = createUsageLedger({ app: 'a', key: 'a:usage', since: '2026-12-01', categories: [{ label: 'Finds', ops: ['find'] }] })
    const million = { input_tokens: 1_000_000 } // $0.10
    for (const d of [3, 4, 5]) ledger.recordUsage(MODEL_HAIKU, million, new Date(2026, 11, d), 'find')
    ledger.recordUsage(MODEL_HAIKU, million, new Date(2026, 11, 6))
    const log = [row(5, { dollars: 0.1 })]
    const rest = undatedRows([ledger], log, 'me')
    expect(rest).toEqual([
      expect.objectContaining({ t: null, month: '2026-12', job: 'Finds', requests: 2, dollars: expect.closeTo(0.2), model: MODEL_HAIKU }),
      expect.objectContaining({ job: 'Not sorted', requests: 1, dollars: expect.closeTo(0.1) }),
    ])
    expect(total([...log, ...rest]).dollars).toBeCloseTo(0.4)
    // Another device's requests don't come off this one's ledger.
    expect(undatedRows([ledger], [row(5, { device: 'other' })], 'me')[0].requests).toBe(3)
  })

  it('counts in a month and a year, not in a week', () => {
    const rows = [row(20), { t: null, month: '2026-12', app: 'a', job: 'Finds', model: null, requests: 4, dollars: 1, device: 'me' }]
    expect(total(rowsIn(rows, { kind: 'month', month: '2026-12' }, NOW)).requests).toBe(5)
    expect(total(rowsIn(rows, { kind: 'year' }, NOW)).requests).toBe(5)
    expect(total(rowsIn(rows, { kind: 'week' }, NOW)).requests).toBe(1)
  })
})

describe('the reports', () => {
  it('ranks apps by cost, with their jobs', () => {
    const [first, second] = byApp([row(1), row(1, { app: 'b', job: 'X', dollars: 0.5 }), row(2)])
    expect([first.key, first.jobs[0].key, second.key, second.requests]).toEqual(['b', 'X', 'a', 2])
  })

  it('has a bar for every day and month, the empty ones too', () => {
    expect(timeline([], { kind: 'week' }, NOW)).toHaveLength(7)
    const month = timeline([row(1), row(31)], { kind: 'month', month: '2026-12' }, NOW)
    expect([month.length, month[0].requests, month[30].requests]).toEqual([31, 1, 1])
    // October has a 25-hour day here; it still has 31 days.
    expect(timeline([], { kind: 'month', month: '2026-10' }, NOW)).toHaveLength(31)
    const year = timeline([row(1)], { kind: 'year' }, NOW)
    expect([year.length, year[0].month, year[11].requests]).toEqual([12, '2026-01', 1])
    expect(byHour([row(1)])[9].requests).toBe(1)
  })

  it('forecasts from whole days only, and not before there are three', () => {
    expect(forecast([row(20), row(21)], NOW)).toBeNull()
    // A cent a day from the 15th to the 21st; today still to come at that pace, and nine days after it.
    const rows = [15, 16, 17, 18, 19, 20, 21].map((d) => row(d))
    expect(forecast(rows, NOW).dollars).toBeCloseTo(0.07 + 0.01 + 0.09)
  })

  it('counts today as what it has cost so far when that is more than the pace', () => {
    const rows = [15, 16, 17, 18, 19, 20, 21].map((d) => row(d))
    const today = [{ ...row(22), dollars: 0.05 }]
    expect(forecast([...rows, ...today], NOW).dollars).toBeCloseTo(0.07 + 0.05 + 0.09)
  })

  it('compares with the stretch before only when the log covers it', () => {
    expect(before([row(12), row(20)], { kind: 'week' }, NOW)).toBeNull()
    expect(before([row(8), row(12), row(20)], { kind: 'week' }, NOW).requests).toBe(1)
  })

  it('points at a day three times the usual, once there is a usual', () => {
    const days = [1, 2, 3, 4, 5, 6, 7].map((d) => row(d)).concat(row(7, { dollars: 0.09 }))
    const points = timeline(days, { kind: 'month', month: '2026-12' }, NOW)
    expect(unusualDays(points).map((d) => Math.round(d.times))).toEqual([10])
    expect(unusualDays(points.slice(4))).toEqual([])
  })

  it('splits a request into reading, writing, cache and searches that add up', () => {
    const a = anatomy([row(1, { model: MODEL_SONNET, input: 1e6, output: 1e5, cacheRead: 1e6, searches: 2 })])
    expect([a.read, a.written, a.cached, a.searches]).toEqual([2, 1, expect.closeTo(0.1), 0.02])
    expect(a.saved).toBeCloseTo(1.9)
  })

  it('prices small things readably', () => {
    expect([1.05, 0.42, 0.049, 0.01, 0.0004, 0.00001, 0, null].map(price)).toEqual(['$1.05', '42¢', '4.9¢', '1¢', '0.04¢', 'under 0.01¢', '$0', 'not priced'])
  })

  it('writes a spreadsheet no cell of which runs as a formula', () => {
    const csv = toCsv([row(1, { job: '=cmd()' }), row(1, { job: 'a, b' })], (a) => a, () => 'me')
    expect(csv).toContain("2026-12-01 09:30,a,'=cmd()")
    expect(csv).toContain('"a, b"')
  })
})

describe('what comes from outside', () => {
  it('is dropped or refused when it isn’t a request', () => {
    expect(cleanRecord(row(1))).toBeTruthy()
    for (const bad of [null, {}, row(1, { dollars: -1 }), row(1, { input: '5' }), row(1, { app: 'x'.repeat(500) }), row(1, { t: Infinity })]) expect(cleanRecord(bad)).toBeNull()
    const read = (v) => spendingSource().read(JSON.stringify(v))
    expect(read({ app: 'other' }).ok).toBe(false)
    expect(read({ app: 'spending', version: 1, requests: [{}], undated: [] }).error).toMatch(/damaged/)
    expect(read({ app: 'spending', version: 1, requests: [row(1)], undated: [], device: { id: 'x', name: 'Windows computer' } }).detail).toMatch(/Windows computer/)
  })

  it('a check’s requests are kept once, however often the push is retried', () => {
    expect(merge([{ id: 'a', t: NOW }], [{ id: 'a', t: NOW }, { id: 'b', t: NOW - 1 }], NOW).map((r) => r.id)).toEqual(['b', 'a'])
  })
})

describe('the ledgers', () => {
  const read = (dir) => readdirSync(dir, { withFileTypes: true }).map((e) => (e.isDirectory() ? read(`${dir}/${e.name}`) : /\.(jsx?|tsx?)$/.test(e.name) && !/\.test\./.test(e.name) ? readFileSync(`${dir}/${e.name}`, 'utf8') : '')).join('\n')

  it('include every app that makes one', () => {
    const made = readdirSync('src', { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== 'shared' && e.name !== 'cabinet')
      .flatMap((e) => [...read(`src/${e.name}`).matchAll(/createUsageLedger\(\{\s*app: '([^']+)'/g)].map((m) => m[1]))
    expect(made.length).toBeGreaterThan(8)
    expect(LEDGERS.map((l) => l.app)).toEqual(expect.arrayContaining(made))
  })

  it('name apps the registry knows', async () => {
    const { APPS } = await import('../../apps-registry')
    const files = APPS.map((a) => a.file.replace(/\.html$/, ''))
    for (const l of LEDGERS) expect(files).toContain(l.app)
  })
})

describe('the bar under the sum', () => {
  const app = (key, dollars) => ({ key, dollars })
  it('gives each app its share, and puts the slivers together', () => {
    const parts = pieces([app('a', 8), app('b', 1.5), app('c', 0.3), app('d', 0.2), app('e', 0)])
    expect(parts.map((p) => p.keys)).toEqual([['a'], ['b'], ['c', 'd']])
    expect(parts.map((p) => p.part)).toEqual([0.8, 0.15, 0.05].map((x) => expect.closeTo(x)))
  })
  it('names a lone sliver, and is empty when nothing was paid for', () => {
    expect(pieces([app('a', 9.9), app('b', 0.1)]).map((p) => p.keys)).toEqual([['a'], ['b']])
    expect(pieces([app('a', 0)])).toEqual([])
  })
})
