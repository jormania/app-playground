import { describe, expect, it } from 'vitest'
import { whereNextMoment } from './shaping'

describe('whereNextMoment', () => {
  it('is early until most of the week is heard', () => {
    expect(whereNextMoment(['heard', 'not-started', 'not-started'], '2026-12-22', '2026-12-27')).toEqual({ kind: 'early' })
  })
  it('is closing once two thirds are heard', () => {
    expect(whereNextMoment(['heard', 'skipped', 'not-started'], '2026-12-22', '2026-12-27')).toEqual({ kind: 'closing' })
  })
  it('is out of music when everything is heard with days left, and closing on the last day', () => {
    expect(whereNextMoment(['heard', 'skipped', 'heard'], '2026-12-24', '2026-12-27')).toEqual({ kind: 'outOfMusic', daysLeft: 3 })
    expect(whereNextMoment(['heard', 'heard'], '2026-12-27', '2026-12-27')).toEqual({ kind: 'closing' })
  })
  it('is never out of music when nothing was heard', () => {
    expect(whereNextMoment(['skipped', 'skipped'], '2026-12-22', '2026-12-27')).toEqual({ kind: 'early' })
  })
})
