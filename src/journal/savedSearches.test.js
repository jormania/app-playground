// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { getSavedSearches, saveSearch, removeSavedSearch, isSavedSearch } from './store.js'

beforeEach(() => localStorage.clear())

describe('saved searches', () => {
  it('saves newest first, treating case and spacing as the same search', () => {
    saveSearch('#light', 'all', new Date(2026, 0, 1))
    saveSearch('@Mara', 'all', new Date(2026, 0, 2))
    saveSearch('  #LIGHT ', 'all', new Date(2026, 0, 3))
    expect(getSavedSearches().map(s => s.query)).toEqual(['#LIGHT', '@Mara'])
    expect(isSavedSearch('#light')).toBe(true)
  })
  it('keeps the scope as part of the search', () => {
    saveSearch('fog', 'text')
    expect(isSavedSearch('fog', 'text')).toBe(true)
    expect(isSavedSearch('fog', 'all')).toBe(false)
    removeSavedSearch('fog', 'all')
    expect(getSavedSearches()).toHaveLength(1)
    removeSavedSearch('fog', 'text')
    expect(getSavedSearches()).toEqual([])
  })
  it('ignores empty searches, caps the list, and survives bad storage', () => {
    saveSearch('   ')
    expect(getSavedSearches()).toEqual([])
    for (let i = 0; i < 30; i++) saveSearch(`q${i}`)
    expect(getSavedSearches()).toHaveLength(24)
    expect(getSavedSearches()[0].query).toBe('q29')
    localStorage.setItem('jod_saved_searches', '{not json')
    expect(getSavedSearches()).toEqual([])
  })
})
