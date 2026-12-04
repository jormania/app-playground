import { describe, test, expect } from 'vitest'
import { copyFetchedAt, nextFetchedAt, connectionState, relativeAge } from './freshness.js'
import { fallbackT } from './dates.js'

const t = (k, v = {}) => `${k}${Object.keys(v).length ? JSON.stringify(v) : ''}`

describe('when the copy was read', () => {
  test('the older of the Radar and Wanderlist reads; Suggested does not count', () => {
    expect(copyFetchedAt({ fetchedAt: { events: 200, saved: 100, suggested: 5 } })).toBe(100)
    expect(copyFetchedAt({ cachedAt: 50 })).toBe(50) // a cache from before per-source times
    // Radar never read (first load, Radar down): no age, rather than "just now".
    expect(copyFetchedAt({ fetchedAt: { events: null, saved: 300 } })).toBeNull()
    expect(copyFetchedAt(null)).toBeNull()
  })

  test('a failed source keeps the time it was last read — the copy never looks newer than it is', () => {
    const prev = { fetchedAt: { events: 10, saved: 10, suggested: 10 } }
    expect(nextFetchedAt(prev, { events: true, saved: false, suggested: true }, 99)).toEqual({ events: 99, saved: 10, suggested: 99 })
    expect(nextFetchedAt({ cachedAt: 7 }, { events: false, saved: false, suggested: false }, 99)).toEqual({ events: 7, saved: 7, suggested: 7 })
    expect(nextFetchedAt({}, { events: false, saved: true, suggested: false }, 99)).toEqual({ events: null, saved: 99, suggested: null })
  })
})

describe('connectionState', () => {
  const cache = { fetchedAt: { events: 1000, saved: 1000 } }
  test('one state per situation the reader needs told apart', () => {
    expect(connectionState({ live: false, cache }).state).toBe('demo')
    expect(connectionState({ live: true, online: false, lastResult: 'ok', cache })).toEqual({ state: 'offline', since: 1000 })
    expect(connectionState({ live: true, lastResult: 'failed', cache }).state).toBe('failed')
    expect(connectionState({ live: true, lastResult: 'partial', cache }).state).toBe('partial')
    expect(connectionState({ live: true, lastResult: 'ok', cache }).state).toBe('live')
    expect(connectionState({ live: true, lastResult: null, cache }).state).toBe('cached')
    expect(connectionState({ live: true, lastResult: null, cache: {} }).state).toBe('loading')
  })
})

describe('relativeAge', () => {
  const now = new Date('2026-12-04T15:00:00+02:00')
  test('minutes, hours, then calendar days in Bucharest', () => {
    expect(relativeAge(now.getTime() - 20_000, now, t)).toBe('fresh.justNow')
    expect(relativeAge(now.getTime() - 5 * 60_000, now, t)).toBe('fresh.minutesAgo{"n":5}')
    expect(relativeAge(now.getTime() - 3 * 3600_000, now, t)).toBe('fresh.hoursAgo{"n":3}')
    // 23:30 yesterday is "yesterday", though fewer than 24 hours ago.
    expect(relativeAge(new Date('2026-12-03T23:30:00+02:00').getTime(), now, fallbackT)).toBe('ieri')
    expect(relativeAge(null, now, t)).toBeNull()
  })
})
