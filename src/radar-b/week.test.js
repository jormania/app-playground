import { describe, expect, it } from 'vitest'
import { weekAhead } from './week.js'
import { emptyFilters } from './search.js'
import { normalizeEvent } from './model.js'
import { makeT } from './i18n.js'

const now = new Date('2026-12-22T10:00:00+02:00')
const ev = (id, start, over = {}) => normalizeEvent({ hasTime: true, id, radarId: id, name: id, start, venue: 'Control', ...over })
const week = (pool, over = {}) => weekAhead(pool, { filters: emptyFilters(), now, intake: { hideAttended: true, hideDismissed: true, hideIdeas: true, hideNonEvents: true }, dismissed: new Set(), t: makeT('en'), ...over })

describe('the week strip', () => {
  it('is seven days from today, each leading to a lens that shows it', () => {
    const days = week([ev('a', '2026-12-22T21:00:00+02:00'), ev('b', '2026-12-23T19:00:00+02:00'), ev('c', '2026-12-26T19:00:00+02:00'), ev('d', '2026-12-28T19:00:00+02:00')])
    expect(days.map((d) => d.date)).toEqual(['22', '23', '24', '25', '26', '27', '28'].map((n) => `2026-12-${n}`))
    expect(days.map((d) => d.view)).toEqual(['tonight', 'tomorrow', null, null, 'week', null, 'later'])
    expect(days.map((d) => d.count)).toEqual([1, 1, 0, 0, 1, 0, 1])
  })

  it('counts what the stream would show: not what is hidden, started or filtered out', () => {
    const pool = [ev('early', '2026-12-22T09:00:00+02:00'), ev('gone', '2026-12-23T19:00:00+02:00'), ev('jazz', '2026-12-23T20:00:00+02:00', { category: 'concert' })]
    expect(week(pool, { dismissed: new Set(['gone']) }).map((d) => d.count).slice(0, 2)).toEqual([0, 1])
    expect(week(pool, { filters: { ...emptyFilters(), categories: ['movie'] } }).every((d) => d.count === 0)).toBe(true)
  })
})
