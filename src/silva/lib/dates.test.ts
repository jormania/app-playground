import { describe, it, expect } from 'vitest'
import { formatShortDate } from './dates'

describe('formatShortDate', () => {
  const today = new Date('2026-12-05T12:00:00')
  it('omits the year when it is this year', () => {
    expect(formatShortDate('2026-08-20', today)).toBe('20 Aug')
    expect(formatShortDate('2025-01-02', today)).toBe('2 Jan 2025')
  })
  it('returns anything else unchanged', () => {
    expect(formatShortDate('last spring', today)).toBe('last spring')
  })
})
