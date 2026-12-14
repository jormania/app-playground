// @vitest-environment happy-dom
// Pins Law of the Day's persisted state — keys under lawofday:, defaults, round
// trips, the one-entry fresh-scenario cache, and survival of a throwing
// localStorage — so the private read/write helpers can lean on src/shared/storage.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  loadSeason, saveSeason, loadLastShownDate, saveLastShownDate,
  loadLastAnsweredDate, saveLastAnsweredDate, loadStreak, saveStreak,
  loadBestStreak, saveBestStreak, loadHistory, saveHistory,
  loadDifficulty, saveDifficulty, loadSeasonsCompleted, saveSeasonsCompleted,
  loadAnthropicKey, saveAnthropicKey, loadFreshContent, saveFreshContent,
} from './storage.js'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('defaults', () => {
  it('an empty store gives each key its fallback', () => {
    expect(loadSeason()).toBeNull()
    expect(loadLastShownDate()).toBeNull()
    expect(loadLastAnsweredDate()).toBeNull()
    expect(loadStreak()).toBe(0)
    expect(loadBestStreak()).toBe(0)
    expect(loadHistory()).toEqual({})
    expect(loadDifficulty()).toBe('standard')
    expect(loadSeasonsCompleted()).toBe(0)
    expect(loadAnthropicKey()).toBe('')
    expect(loadFreshContent('2026-12-14', 3)).toBeNull()
  })
})

describe('round trips under lawofday:', () => {
  it('each value is stored as JSON under its own prefixed key', () => {
    saveSeason({ order: [3, 1, 2], position: 1 })
    saveLastShownDate('2026-12-14')
    saveLastAnsweredDate('2026-12-13')
    saveStreak(4)
    saveBestStreak(9)
    saveHistory({ 3: { correct: true } })
    saveDifficulty('hard')
    saveSeasonsCompleted(2)
    saveAnthropicKey('sk-test')
    expect(loadSeason()).toEqual({ order: [3, 1, 2], position: 1 })
    expect(loadLastShownDate()).toBe('2026-12-14')
    expect(loadLastAnsweredDate()).toBe('2026-12-13')
    expect(loadStreak()).toBe(4)
    expect(loadBestStreak()).toBe(9)
    expect(loadHistory()).toEqual({ 3: { correct: true } })
    expect(loadDifficulty()).toBe('hard')
    expect(loadSeasonsCompleted()).toBe(2)
    expect(loadAnthropicKey()).toBe('sk-test')
    expect(JSON.parse(localStorage.getItem('lawofday:streak'))).toBe(4)
    expect(JSON.parse(localStorage.getItem('lawofday:difficulty'))).toBe('hard')
  })

  it('a streak of zero, once saved, still reads as zero', () => {
    saveStreak(0)
    expect(loadStreak()).toBe(0)
  })
})

describe('fresh scenario', () => {
  it('is returned only for the day and law it was written for, and keeps just the text', () => {
    saveFreshContent('2026-12-14', 3, { scenarioText: 's', explanationText: 'e', extra: 'dropped' })
    expect(loadFreshContent('2026-12-14', 3)).toEqual({ dateKey: '2026-12-14', lawId: 3, scenarioText: 's', explanationText: 'e' })
    expect(loadFreshContent('2026-12-15', 3)).toBeNull()
    expect(loadFreshContent('2026-12-14', 4)).toBeNull()
  })

  it("yesterday's entry is replaced, not kept beside it", () => {
    saveFreshContent('2026-12-13', 2, { scenarioText: 'a', explanationText: 'b' })
    saveFreshContent('2026-12-14', 3, { scenarioText: 'c', explanationText: 'd' })
    expect(loadFreshContent('2026-12-13', 2)).toBeNull()
    expect(loadFreshContent('2026-12-14', 3).scenarioText).toBe('c')
  })
})

describe('a broken store', () => {
  it('corrupt JSON reads as the fallback', () => {
    localStorage.setItem('lawofday:streak', '{nope')
    localStorage.setItem('lawofday:history', '{nope')
    expect(loadStreak()).toBe(0)
    expect(loadHistory()).toEqual({})
  })

  it('a throwing setItem or getItem never escapes', () => {
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('quota') })
    expect(() => saveStreak(3)).not.toThrow()
    vi.spyOn(localStorage, 'getItem').mockImplementation(() => { throw new Error('denied') })
    expect(loadStreak()).toBe(0)
    expect(loadSeason()).toBeNull()
  })
})
