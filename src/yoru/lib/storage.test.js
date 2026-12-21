// @vitest-environment happy-dom
// Pins Yoru's persisted state — keys, defaults, the mix-version migration, the
// same-night rule for an in-progress session, and survival of a throwing
// localStorage — so the private read/write helpers can lean on src/shared/storage.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  DEFAULT_SETTINGS, DEFAULT_MIX,
  loadSettings, saveSettings,
  loadActiveSession, saveActiveSession, clearActiveSession,
} from './storage.js'
import { nightKey } from './night'
import { LAYER_TAPER, LAYER_TRIM_DB, taper } from './soundscape'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('settings', () => {
  it('an empty store gives the defaults, and persists the migration under yoru:settings', () => {
    const s = loadSettings()
    expect(s).toMatchObject({ ...DEFAULT_SETTINGS, mixVersion: 3 })
    expect(JSON.parse(localStorage.getItem('yoru:settings')).mixVersion).toBe(3)
  })

  it('round trips, and a mix of the current version is merged over the defaults', () => {
    saveSettings({ ...DEFAULT_SETTINGS, minutes: 30, mixVersion: 3, mix: { rain: 1 } })
    const s = loadSettings()
    expect(s.minutes).toBe(30)
    expect(s.mix).toEqual({ ...DEFAULT_MIX, rain: 1 })
  })

  it('a mix saved under an older curve is reset to the defaults', () => {
    localStorage.setItem('yoru:settings', JSON.stringify({ minutes: 45, mix: { rain: 1 } }))
    const s = loadSettings()
    expect(s.minutes).toBe(45)
    expect(s.mix).toEqual(DEFAULT_MIX)
    expect(JSON.parse(localStorage.getItem('yoru:settings')).mixVersion).toBe(3)
  })

  it('a v2 mix is converted, not reset: the same loudness at a new number, saved mixes too, once', () => {
    const mix = { ...DEFAULT_MIX, rain: 4, stream: 6, drone: 5, volume: 7 }
    localStorage.setItem('yoru:settings', JSON.stringify({ mixVersion: 2, mix, customMixes: [{ id: 'a', name: 'mine', mix }] }))
    const s = loadSettings()
    expect(s.mix).toMatchObject({ rain: 4, volume: 7 })
    for (const key of ['stream', 'drone']) {
      const before = taper(mix[key] / 10, LAYER_TAPER)
      const after = taper(s.mix[key] / 10, LAYER_TAPER) * 10 ** (LAYER_TRIM_DB[key] / 20)
      expect(Math.abs(20 * Math.log10(after / before))).toBeLessThan(0.5)
    }
    expect(s.customMixes).toEqual([{ id: 'a', name: 'mine', mix: s.mix }])
    expect(loadSettings()).toEqual(s) // a second load changes nothing
  })

  it('corrupt JSON reads as the defaults', () => {
    localStorage.setItem('yoru:settings', '{not json')
    expect(loadSettings().minutes).toBe(DEFAULT_SETTINGS.minutes)
  })
})

describe('the in-progress session', () => {
  it('is null on an empty store', () => {
    expect(loadActiveSession()).toBeNull()
  })

  it('round trips under yoru:active, stamped with tonight', () => {
    saveActiveSession({ startedAt: 1, totalSec: 900 })
    expect(JSON.parse(localStorage.getItem('yoru:active'))).toEqual({ startedAt: 1, totalSec: 900, mixVersion: 3, nightKey: nightKey() })
    expect(loadActiveSession()).toMatchObject({ startedAt: 1, totalSec: 900 })
  })

  it('a night begun before the rescale resumes sounding as it did', () => {
    localStorage.setItem('yoru:active', JSON.stringify({ startedAt: 1, mix: { rain: 4, stream: 6 }, nightKey: nightKey() }))
    expect(loadActiveSession().mix).toEqual({ rain: 4, stream: 2.6 })
    saveActiveSession({ startedAt: 1, mix: { stream: 2.6 } })
    expect(loadActiveSession().mix).toEqual({ stream: 2.6 })
  })

  it("another night's session is discarded and removed", () => {
    localStorage.setItem('yoru:active', JSON.stringify({ startedAt: 1, nightKey: 'long-ago' }))
    expect(loadActiveSession()).toBeNull()
    expect(localStorage.getItem('yoru:active')).toBeNull()
  })

  it('a non-object value is ignored, and clear removes it', () => {
    localStorage.setItem('yoru:active', '"nope"')
    expect(loadActiveSession()).toBeNull()
    saveActiveSession({ startedAt: 2 })
    clearActiveSession()
    expect(localStorage.getItem('yoru:active')).toBeNull()
  })
})

describe('a throwing localStorage', () => {
  it('never takes the app down', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('denied') })
    expect(() => { saveSettings(DEFAULT_SETTINGS); saveActiveSession({}); clearActiveSession() }).not.toThrow()
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
    expect(loadSettings().minutes).toBe(DEFAULT_SETTINGS.minutes)
    expect(loadActiveSession()).toBeNull()
  })
})
