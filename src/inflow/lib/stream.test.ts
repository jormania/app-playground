import { describe, expect, it } from 'vitest'
import { easedPath, stream } from './stream'
import { inWords, spanLabel } from './period'

const pay = (date: string, amountRon: number) => ({ date, amountRon })
const dec = { from: '2026-12-01', to: '2026-12-31' }, nov = { from: '2026-11-01', to: '2026-11-30' }

describe('the running line', () => {
  it('adds up to the period’s total and stops at today; the one before runs to its end', () => {
    const s = stream([pay('2026-12-01', 100), pay('2026-12-22', 50)], [pay('2026-11-02', 30), pay('2026-11-30', 70)], dec, nov, '2026-12-22')
    expect(s.steps).toBe(31)
    expect(s.current).toHaveLength(23)
    expect(s.current.slice(0, 2)).toEqual([0, 100])
    expect(s.current.at(-1)).toBe(150)
    expect(s.previous.at(-1)).toBe(100)
  })
  it('runs a finished period, and a whole year, to the end without losing a payment', () => {
    const y = { from: '2025-01-01', to: '2025-12-31' }
    const s = stream([pay('2025-01-01', 1), pay('2025-06-30', 2), pay('2025-12-31', 4)], [], y, { from: '2024-01-01', to: '2024-12-31' }, '2026-12-22')
    expect(s.current).toHaveLength(s.steps + 1)
    expect(s.current.at(-1)).toBe(7)
  })
  it('handles a single day, and a period that hasn’t begun', () => {
    const d = { from: '2026-12-22', to: '2026-12-22' }
    expect(stream([pay('2026-12-22', 5)], [], d, { from: '2026-12-21', to: '2026-12-21' }, '2026-12-22').current).toEqual([0, 5])
    expect(stream([], [], { from: '2027-01-01', to: '2027-01-31' }, dec, '2026-12-22').current).toEqual([0])
  })
  it('draws a path through every point', () => {
    expect(easedPath([[0, 10], [10, 0]])).toBe('M0,10 C5,10 5,0 10,0')
  })
})

describe('a custom period’s name', () => {
  it('is written as people write dates', () => {
    expect(spanLabel('2026-12-05', '2026-12-20')).toBe('5 – 20 Dec 2026')
    expect(spanLabel('2026-11-28', '2026-12-05')).toBe('28 Nov – 5 Dec 2026')
    expect(spanLabel('2025-12-20', '2026-01-05')).toBe('20 Dec 2025 – 5 Jan 2026')
    expect(spanLabel('2026-12-05', '2026-12-05')).toBe('5 Dec 2026')
  })
  it('keeps its capitals inside a sentence', () => {
    expect(inWords('This month')).toBe('this month')
    expect(inWords('5 – 20 Dec 2026')).toBe('5 – 20 Dec 2026')
  })
})
