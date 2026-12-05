// @vitest-environment happy-dom
// Pins the Cabinet's persisted state — keys, defaults, and survival of a throwing
// localStorage — so the private read/write helpers can lean on src/shared/storage.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  loadOrder, saveOrder, loadLastOpened, recordOpened, clearLastOpened,
  loadSort, saveSort, loadLinkHintDismissed, dismissLinkHint,
} from './storage.js'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('defaults on an empty store', () => {
  it('order null, stats {}, sort manual, hint not dismissed', () => {
    expect(loadOrder()).toBeNull()
    expect(loadLastOpened()).toEqual({})
    expect(loadSort()).toBe('manual')
    expect(loadLinkHintDismissed()).toBe(false)
  })
})

describe('round trips under the cabinet: prefix', () => {
  it('order', () => {
    saveOrder(['a.html', 'b.html'])
    expect(localStorage.getItem('cabinet:order')).toBe('["a.html","b.html"]')
    expect(loadOrder()).toEqual(['a.html', 'b.html'])
  })

  it('sort', () => {
    saveSort('az')
    expect(localStorage.getItem('cabinet:sort')).toBe('"az"')
    expect(loadSort()).toBe('az')
  })

  it('link hint', () => {
    dismissLinkHint()
    expect(localStorage.getItem('cabinet:linkHintDismissed')).toBe('true')
    expect(loadLinkHintDismissed()).toBe(true)
  })

  it('opened stats count up and stamp the time; clear wipes only them', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1234)
    recordOpened('x.html')
    recordOpened('x.html')
    recordOpened('y.html')
    expect(loadLastOpened()).toEqual({
      'x.html': { count: 2, last: 1234 },
      'y.html': { count: 1, last: 1234 },
    })
    saveSort('recent')
    clearLastOpened()
    expect(loadLastOpened()).toEqual({})
    expect(loadSort()).toBe('recent')
  })
})

describe('a hostile store', () => {
  it('corrupt JSON reads as the default', () => {
    localStorage.setItem('cabinet:order', '{nope')
    localStorage.setItem('cabinet:lastOpened', '{nope')
    expect(loadOrder()).toBeNull()
    expect(loadLastOpened()).toEqual({})
  })

  it('a throwing setItem is swallowed', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    expect(() => { saveOrder(['a']); saveSort('az'); dismissLinkHint(); recordOpened('a'); clearLastOpened() }).not.toThrow()
  })

  it('a throwing getItem reads as the default', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
    expect(loadOrder()).toBeNull()
    expect(loadSort()).toBe('manual')
  })
})
