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

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('settings', () => {
  it('an empty store gives the defaults, and persists the migration under yoru:settings', () => {
    const s = loadSettings()
    expect(s).toMatchObject({ ...DEFAULT_SETTINGS, mixVersion: 2 })
    expect(JSON.parse(localStorage.getItem('yoru:settings')).mixVersion).toBe(2)
  })

  it('round trips, and a mix of the current version is merged over the defaults', () => {
    saveSettings({ ...DEFAULT_SETTINGS, minutes: 30, mixVersion: 2, mix: { rain: 1 } })
    const s = loadSettings()
    expect(s.minutes).toBe(30)
    expect(s.mix).toEqual({ ...DEFAULT_MIX, rain: 1 })
  })

  it('a mix saved under an older curve is reset to the defaults', () => {
    localStorage.setItem('yoru:settings', JSON.stringify({ minutes: 45, mix: { rain: 1 } }))
    const s = loadSettings()
    expect(s.minutes).toBe(45)
    expect(s.mix).toEqual(DEFAULT_MIX)
    expect(JSON.parse(localStorage.getItem('yoru:settings')).mixVersion).toBe(2)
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
    expect(JSON.parse(localStorage.getItem('yoru:active'))).toEqual({ startedAt: 1, totalSec: 900, nightKey: nightKey() })
    expect(loadActiveSession()).toMatchObject({ startedAt: 1, totalSec: 900 })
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
