// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { loadViewPrefs } from './store.js'

const KEY = 'wanderlist_view_prefs'

describe('the Going-only switch became the Going tab (2026-12-30)', () => {
  beforeEach(() => localStorage.clear())

  it('opens on the Going tab when the switch was left on over Backlog', () => {
    localStorage.setItem(KEY, JSON.stringify({ status: 'todo', goingOnly: true, byDay: true }))
    const prefs = loadViewPrefs()
    expect(prefs.status).toBe('going')
    expect('goingOnly' in prefs).toBe(false)
  })

  it('keeps another tab as it was, and drops the old switch', () => {
    localStorage.setItem(KEY, JSON.stringify({ status: 'attended', goingOnly: true, byDay: true }))
    expect(loadViewPrefs()).toMatchObject({ status: 'attended' })
    localStorage.setItem(KEY, JSON.stringify({ status: 'todo', goingOnly: false, byDay: true }))
    expect(loadViewPrefs()).toMatchObject({ status: 'todo' })
  })
})
