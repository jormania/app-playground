// @vitest-environment happy-dom
// Pins Tempo's persisted state — keys, defaults, and survival of a throwing
// localStorage — so the private read/write helpers can lean on src/shared/storage.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  loadModeConfig, saveModeConfig, loadPreferences, savePreferences,
  loadLastOpened, recordOpened, loadOrder, saveOrder,
  loadActiveSession, saveActiveSession, clearActiveSession,
  loadRoutinesRaw, saveRoutines, loadActiveRoutineId, saveActiveRoutineId,
} from './storage.js'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('defaults on an empty store', () => {
  it('returns the fallback or null', () => {
    expect(loadModeConfig('box', { a: 1 })).toEqual({ a: 1 })
    expect(loadPreferences({ sound: true })).toEqual({ sound: true })
    expect(loadLastOpened()).toEqual({})
    expect(loadOrder(['x'])).toEqual(['x'])
    expect(loadActiveSession()).toBeNull()
    expect(loadRoutinesRaw()).toBeNull()
    expect(loadActiveRoutineId()).toBeNull()
  })
})

describe('round trips under the tempo: prefix', () => {
  it('mode config and preferences', () => {
    saveModeConfig('box', { n: 4 })
    expect(localStorage.getItem('tempo:config:box')).toBe('{"n":4}')
    expect(loadModeConfig('box', null)).toEqual({ n: 4 })
    savePreferences({ sound: false })
    expect(localStorage.getItem('tempo:preferences')).toBe('{"sound":false}')
    expect(loadPreferences({})).toEqual({ sound: false })
  })

  it('order is only honoured as an array', () => {
    saveOrder(['a', 'b'])
    expect(loadOrder(['z'])).toEqual(['a', 'b'])
    localStorage.setItem('tempo:order', '"nope"')
    expect(loadOrder(['z'])).toEqual(['z'])
  })

  it('active session saves and clears', () => {
    saveActiveSession({ id: 1 })
    expect(localStorage.getItem('tempo:active')).toBe('{"id":1}')
    expect(loadActiveSession()).toEqual({ id: 1 })
    clearActiveSession()
    expect(localStorage.getItem('tempo:active')).toBeNull()
    expect(loadActiveSession()).toBeNull()
  })

  it('routines and the open routine id', () => {
    saveRoutines([{ id: 'r' }])
    saveActiveRoutineId('r')
    expect(loadRoutinesRaw()).toEqual([{ id: 'r' }])
    expect(loadActiveRoutineId()).toBe('r')
    saveActiveRoutineId(null)
    expect(loadActiveRoutineId()).toBeNull()
  })

  it('opened stats count up and stamp the time', () => {
    vi.spyOn(Date, 'now').mockReturnValue(99)
    recordOpened('m')
    recordOpened('m')
    expect(loadLastOpened()).toEqual({ m: { count: 2, last: 99 } })
  })
})

describe('a hostile store', () => {
  it('corrupt JSON reads as the fallback', () => {
    localStorage.setItem('tempo:preferences', '{nope')
    expect(loadPreferences({ ok: 1 })).toEqual({ ok: 1 })
  })

  it('a throwing setItem / removeItem is swallowed', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('denied') })
    expect(() => { saveOrder(['a']); recordOpened('a'); clearActiveSession() }).not.toThrow()
  })

  it('a throwing getItem reads as the fallback', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
    expect(loadPreferences({ d: 1 })).toEqual({ d: 1 })
    expect(loadActiveSession()).toBeNull()
  })
})
