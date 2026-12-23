import { describe, expect, it } from 'vitest'
import { planMark, withPlanDays } from './plans.js'

describe('planMark', () => {
  it('is filled once you are going to any of them', () => {
    expect([planMark(undefined), planMark([]), planMark([{ going: false }]), planMark([{ going: false }, { going: true }])]).toEqual([null, null, 'planned', 'going'])
  })
})

describe('withPlanDays', () => {
  const plans = new Map([['2026-12-23', [{}]], ['2026-12-29', [{}]], ['2027-03-01', [{}]]])
  const add = (days) => withPlanDays(days, ['2026-12-23', '2026-12-24', '2026-12-29'], plans, (d) => d.key, (key) => ({ key, events: [] }))
  it('puts in a day with only a plan, in order, and none twice or past the strip', () => {
    const full = { key: '2026-12-29', events: ['x'] }
    expect(add([full])).toEqual([{ key: '2026-12-23', events: [] }, full])
  })
  it('gives the same list back when there is nothing to add', () => {
    const days = [{ key: '2026-12-23' }, { key: '2026-12-29' }]
    expect(add(days)).toBe(days)
  })
})
