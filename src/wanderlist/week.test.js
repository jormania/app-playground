import { describe, expect, it } from 'vitest'
import { weekAhead } from './week.js'
import { loadPreset, THEME_KEY } from './theme.js'

describe('the week strip', () => {
  const day = (entries, i = 0) => weekAhead(entries, '2026-12-29')[i]
  it('runs seven days from today, across the year', () => {
    expect(weekAhead([], '2026-12-29').map((d) => d.date)).toEqual(['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'])
    expect(day([]).count).toBe(0)
  })
  it('marks going, planned and last days, and leaves out what is attended', () => {
    const on = { plannedDate: '2026-12-29' }
    const d = day([{ ...on, going: true }, { ...on, going: true }, on, { dateExpiring: '2026-12-29' }, { ...on, attended: true }])
    expect(d.count).toBe(4)
    expect(d.parts).toEqual([{ kind: 'going', n: 2 }, { kind: 'planned', n: 1 }, { kind: 'expires', n: 1 }])
    expect(d.plan).toBe('going')
    expect(day([{ ...on }]).plan).toBe('planned')
    expect(d.title).toBe('2 going, 1 planned, 1 expiring')
  })
  it('counts an item once when it is both planned and expiring that day', () => {
    expect(day([{ plannedDate: '2026-12-29', dateExpiring: '2026-12-29' }]).count).toBe(1)
  })
})

describe('the move to Atlas', () => {
  const store = (init) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } }
  it('moves the old default once, light to light and dark to dark, and keeps a later choice', () => {
    const s = store({ [THEME_KEY]: 'solarized-dark' })
    expect(loadPreset(s)).toBe('atlas-night')
    s.setItem(THEME_KEY, 'solarized-dark')
    expect(loadPreset(s)).toBe('solarized-dark')
    expect(loadPreset(store({ [THEME_KEY]: 'solarized-light' }))).toBe('atlas-day')
  })
  it('leaves a palette somebody picked', () => {
    expect(loadPreset(store({ [THEME_KEY]: 'octagon' }))).toBe('octagon')
  })
})
