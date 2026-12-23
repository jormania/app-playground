import { describe, expect, it } from 'vitest'
import { plansByDay, toLedger, weekAhead } from './week.js'
import { emptyFilters } from './search.js'
import { normalizeEvent } from './model.js'
import { makeT } from './i18n.js'

const now = new Date('2026-12-22T10:00:00+02:00')
const ev = (id, start, over = {}) => normalizeEvent({ hasTime: true, id, radarId: id, name: id, start, venue: 'Control', ...over })
const week = (pool, over = {}) => weekAhead(pool, { filters: emptyFilters(), now, intake: { hideAttended: true, hideDismissed: true, hideIdeas: true, hideNonEvents: true }, dismissed: new Set(), t: makeT('en'), ...over })

describe('the week strip', () => {
  it('is whole weeks from today, as many as the last event needs, and never fewer than one', () => {
    const days = week([ev('a', '2026-12-22T21:00:00+02:00'), ev('b', '2026-12-23T19:00:00+02:00'), ev('c', '2026-12-26T19:00:00+02:00'), ev('d', '2026-12-28T19:00:00+02:00')])
    expect(days.map((d) => d.date)).toEqual(['22', '23', '24', '25', '26', '27', '28'].map((n) => `2026-12-${n}`))
    expect(days.map((d) => d.count)).toEqual([1, 1, 0, 0, 1, 0, 1])
    expect(week([]).length).toBe(7)
    expect(week([ev('far', '2027-01-06T19:00:00+02:00')]).at(-1).date).toBe('2027-01-11')
  })

  it('rings a day something is planned on in Wanderlist', () => {
    const plans = plansByDay([{ id: 'x', name: 'Hamlet', plannedDate: '2026-12-24', plannedTime: '19:00' }, { id: 'y', name: 'Seen', plannedDate: '2026-12-25', attended: true }])
    const days = week([], { plans })
    expect(days.filter((d) => d.plan).map((d) => [d.date, d.plan])).toEqual([['2026-12-24', 'planned']])
    expect(week([], { plans, planDays: false }).some((d) => d.plan)).toBe(false)
    expect(days[2].title).toContain('1 planned')
  })

  it('counts what the stream would show: not what is hidden, started or filtered out', () => {
    const pool = [ev('early', '2026-12-22T09:00:00+02:00'), ev('gone', '2026-12-23T19:00:00+02:00'), ev('jazz', '2026-12-23T20:00:00+02:00', { category: 'concert' })]
    expect(week(pool, { dismissed: new Set(['gone']) }).map((d) => d.count).slice(0, 2)).toEqual([0, 1])
    expect(week(pool, { filters: { ...emptyFilters(), categories: ['movie'] } }).every((d) => d.count === 0)).toBe(true)
  })
})

describe('what the other two apps read', () => {
  it('puts a run of days on each of them, and a long run on none', () => {
    const items = toLedger([
      ev('fest', '2026-12-23', { hasTime: false, end: '2026-12-25' }),
      ev('expo', '2026-11-01', { hasTime: false, end: '2027-02-01' }),
      ev('over', '2026-12-20T19:00:00+02:00'),
    ], now)
    expect(items.map((i) => [i.id, i.dates, i.running])).toEqual([
      ['fest', ['2026-12-23', '2026-12-24', '2026-12-25'], false],
      ['expo', [], true],
    ])
  })
})
