import { describe, it, expect } from 'vitest'
import { onThisDayMatches, computeReminderState } from './reminders.js'

const entries = [
  { id: '1', date: '2024-07-12', title: 'the espresso foam' },
  { id: '2', date: '2025-07-12', title: 'a stranger held the door' },
  { id: '3', date: '2026-07-11', title: 'not today' },
]

describe('onThisDayMatches', () => {
  it('finds past entries sharing the same month + day, any year', () => {
    const matches = onThisDayMatches(entries, new Date(2026, 6, 12))
    expect(matches).toEqual([
      { date: '2025-07-12', title: 'a stranger held the door' },
      { date: '2024-07-12', title: 'the espresso foam' },
    ])
  })
  it('is empty with no match', () => {
    expect(onThisDayMatches(entries, new Date(2026, 0, 1))).toEqual([])
  })
  it('falls back to "untitled" for a titleless entry', () => {
    const matches = onThisDayMatches([{ id: '9', date: '2020-03-04', title: '' }], new Date(2026, 2, 4))
    expect(matches).toEqual([{ date: '2020-03-04', title: 'untitled' }])
  })
})

describe('computeReminderState', () => {
  const now = new Date(2026, 6, 12)
  it('marks todayLogged when today already has an entry', () => {
    const withToday = [...entries, { id: '4', date: '2026-07-12', title: 'today' }]
    const state = computeReminderState(withToday, { enabled: true, date: now })
    expect(state.todayLogged).toBe('2026-07-12')
  })
  it('leaves todayLogged empty when nothing is written yet today', () => {
    const state = computeReminderState(entries, { enabled: true, date: now })
    expect(state.todayLogged).toBe('')
  })
  it('carries onThisDay matches and the enabled flag through', () => {
    const state = computeReminderState(entries, { enabled: true, date: now })
    expect(state.enabled).toBe(true)
    expect(state.onThisDay).toHaveLength(2)
  })
  it('defaults enabled to false when not passed', () => {
    expect(computeReminderState(entries, { date: now }).enabled).toBe(false)
  })
  it('defaults per-type wants to true, carries them through when set', () => {
    expect(computeReminderState(entries, { date: now }).wantNudge).toBe(true)
    expect(computeReminderState(entries, { date: now }).wantOnThisDay).toBe(true)
    const state = computeReminderState(entries, { date: now, wantNudge: false, wantOnThisDay: false })
    expect(state.wantNudge).toBe(false)
    expect(state.wantOnThisDay).toBe(false)
  })
})

// The worker's own decision code, loaded the way the worker loads it.
import { readFileSync } from 'fs'
import { resolve } from 'path'
const core = (() => {
  const root = {}
  new Function('self', readFileSync(resolve(__dirname, '../../public/journal-reminders-core.js'), 'utf8'))(root)
  return root.jodRemindersCore
})()

describe('the worker, waking on a later day than the snapshot', () => {
  // Snapshot taken on 12 July with a delight written that day; the worker wakes on 13 July.
  const snapshot = computeReminderState(
    [...entries, { id: '4', date: '2026-07-12', title: 'today' }, { id: '5', date: '2025-07-13', title: 'the fig tree' }],
    { enabled: true, date: new Date(2026, 6, 12) },
  )
  const evening13 = new Date(2026, 6, 13, 21, 30)

  it('still nudges on the 13th: the 12th being written says nothing about the 13th', () => {
    expect(core.due(snapshot, evening13, {}).map(n => n.kind)).toContain('nudge')
  })
  it('does not nudge the day the delight is written', () => {
    expect(core.due(snapshot, new Date(2026, 6, 12, 21, 30), {}).map(n => n.kind)).not.toContain('nudge')
  })
  it("announces the 13th's own past delights, not the 12th's", () => {
    const n = core.due(snapshot, evening13, {}).find(x => x.kind === 'onThisDay')
    expect(n.body).toBe('On this day: the fig tree (2025).')
  })
  it('fires each kind at most once a day, and nothing before its hour or when disabled', () => {
    expect(core.due(snapshot, evening13, { nudge: '2026-07-13', onThisDay: '2026-07-13' })).toEqual([])
    expect(core.due(snapshot, new Date(2026, 6, 13, 18, 0), {})).toEqual([])
    expect(core.due({ ...snapshot, enabled: false }, evening13, {})).toEqual([])
  })
  it("trusts an old-format snapshot's matches only on the day it was taken", () => {
    const old = { enabled: true, todayLogged: '', onThisDay: [{ date: '2025-07-12', title: 'x' }], computedFor: '2026-07-12' }
    expect(core.due(old, new Date(2026, 6, 12, 20), {}).map(n => n.kind)).toEqual(['onThisDay'])
    expect(core.due(old, new Date(2026, 6, 13, 20), {})).toEqual([])
  })
})
