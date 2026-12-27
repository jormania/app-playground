// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import { PAGE_KEY, splitPageUsage, usage } from './usage'

const KEY = 'touch-grass:usage'
const read = (k) => JSON.parse(localStorage.getItem(k))
const tally = { requests: 2, input: 100, output: 50, cacheRead: 0, cacheWrite: 0, searches: 0 }
beforeEach(() => localStorage.clear())

it('moves the static page’s totals out of the React ledger’s months, and leaves its tallies', () => {
  localStorage.setItem(KEY, JSON.stringify({
    '2026-11': { requests: 3, dollars: 0.12 },
    '2026-12': { 'claude-sonnet-5-6': tally, requests: 1, dollars: 0.04 },
  }))
  splitPageUsage()
  expect(read(KEY)).toEqual({ '2026-12': { 'claude-sonnet-5-6': tally } })
  expect(read(PAGE_KEY)).toEqual({ '2026-11': { requests: 3, dollars: 0.12 }, '2026-12': { requests: 1, dollars: 0.04 } })
  // Then the React ledger reads only its own model.
  expect(usage.usageSummary('2026-12').byModel.map((m) => m.model)).toEqual(['claude-sonnet-5-6'])
})

it('adds to what the page already moved, and does nothing a second time', () => {
  localStorage.setItem(PAGE_KEY, JSON.stringify({ '2026-12': { requests: 2, dollars: 0.1 } }))
  localStorage.setItem(KEY, JSON.stringify({ '2026-12': { requests: 1, dollars: 0.05 } }))
  splitPageUsage()
  splitPageUsage()
  expect(read(PAGE_KEY)['2026-12'].requests).toBe(3)
  expect(read(PAGE_KEY)['2026-12'].dollars).toBeCloseTo(0.15)
  expect(read(KEY)).toEqual({})
})

it('a total the two had already spoilt counts as nothing, rather than as NaN', () => {
  localStorage.setItem(KEY, JSON.stringify({ '2026-12': { 'claude-sonnet-5-6': tally, requests: null, dollars: null } }))
  splitPageUsage()
  expect(read(PAGE_KEY)).toEqual({ '2026-12': { requests: 0, dollars: 0 } })
  expect(Number.isNaN(usage.usageSummary('2026-12').requests)).toBe(false)
})

it('leaves a device that never used the static page as it is', () => {
  localStorage.setItem(KEY, JSON.stringify({ '2026-12': { 'claude-sonnet-5-6': tally } }))
  splitPageUsage()
  expect(localStorage.getItem(PAGE_KEY)).toBeNull()
})
