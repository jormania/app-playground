// @vitest-environment happy-dom
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { clearHandoff, entryHref, hrefTo, readHandoff, takeHandoff } from './handoff.js'
import { countByDay, findIn, publish, readLedger, sameEvent } from './ledger.js'
import { setShared, sharedElsewhere } from './settings.js'
import { weeksFrom } from './useDays.js'
import { kindsIn, KINDS } from './kinds.js'
import { WORDS } from './words.js'
import { loadPreset, modeOf, themeMode, wanderlistTheme } from '../wanderlist/theme.js'

const relay = vi.hoisted(() => ({ notionProxy: vi.fn() }))
vi.mock('../shared/notionClient.ts', () => relay)

beforeEach(() => { localStorage.clear(); window.history.replaceState(null, '', '/x') })
const now = new Date(2026, 11, 22, 20, 0)

describe('from one app to the next', () => {
  test('the day, the kind, the words and the event go along, and come out as they went in', () => {
    const along = { day: '2026-12-24', kind: 'concert', find: 'trio nocturn', event: 'teatrul odeon::hamlet' }
    const href = hrefTo('marquee', along)
    expect(href).toMatch(/^\/marquee-react\.html#\/at\?/)
    expect(readHandoff(href.slice(href.indexOf('#')))).toEqual(along)
  })
  test('nothing to carry is a plain link; nonsense in the address is no hand-off', () => {
    expect(hrefTo('radar', { day: null, kind: null })).toBe('/radar-b-react.html')
    for (const bad of ['', '#/entry/abc', '#/at?', '#/at?day=soon&kind=opera']) expect(readHandoff(bad)).toBeNull()
  })
  test('it is read once: the address is clean afterwards, and somebody else’s hash is left alone', () => {
    window.location.hash = '#/at?day=2026-12-24'
    expect(takeHandoff().day).toBe('2026-12-24')
    clearHandoff()
    expect(window.location.hash).toBe('')
    window.location.hash = '#/entry/abc'
    clearHandoff()
    expect(window.location.hash).toBe('#/entry/abc')
  })
  test('an entry’s link needs a real Notion id', () => {
    expect(entryHref('4f6b2a5e-0c1d-4a6e-9b1a-2f3c4d5e6f70')).toBe('/wanderlist-react.html#/entry/4f6b2a5e0c1d4a6e9b1a2f3c4d5e6f70')
    expect(entryHref('demo-1')).toBeNull()
    expect(entryHref(null)).toBeNull()
  })
})

describe('what each app knows of the others', () => {
  const show = (over = {}) => ({ id: 'a', title: 'Hamlet', venue: 'Teatrul Odeon', dates: ['2026-12-23', '2026-12-28'], kind: 'play', ...over })
  test('only what is ahead is written, and demo data is never read as real', () => {
    publish('marquee', [show(), show({ id: 'old', dates: ['2026-12-01'] }), show({ id: 'far', dates: ['2027-09-01'] }), show({ id: 'expo', dates: [], running: true })], { now })
    expect(readLedger('marquee').map((i) => i.id)).toEqual(['a', 'expo'])
    expect(readLedger('marquee', { demo: true })).toEqual([])
    expect(readLedger('radar')).toEqual([])
    localStorage.setItem('city:marquee', '{"v":2,"items":[1]}')
    expect(readLedger('marquee')).toEqual([])
  })
  test('counts by day, and finds words without their accents', () => {
    const items = [show(), show({ id: 'b', title: 'Livada de vișini', dates: ['2026-12-23'] })]
    expect([...countByDay(items)]).toEqual([['2026-12-23', 2], ['2026-12-28', 1]])
    expect(findIn(items, 'visini odeon').map((i) => i.id)).toEqual(['b'])
    expect(findIn(items, '  ')).toEqual([])
  })
  test('the same event needs its title and its place, and a title alone needs a day in common', () => {
    const items = [show(), show({ id: 'duo', title: 'Duo', venue: null, dates: ['2026-12-25'] })]
    expect(sameEvent(items, { title: 'HAMLET', venue: 'Teatrul Odeon, Calea Victoriei 40', dates: [] })?.id).toBe('a')
    expect(sameEvent(items, { title: 'Hamlet', venue: 'Teatrul Bulandra', dates: ['2026-12-23'] })).toBeNull()
    expect(sameEvent(items, { title: 'Duo', venue: 'Control', dates: ['2026-12-25'] })?.id).toBe('duo')
    expect(sameEvent(items, { title: 'Duo', venue: 'Control', dates: ['2026-12-26'] })).toBeNull()
    // Short names are not found inside longer ones.
    expect(sameEvent(items, { title: 'Duo Artis', venue: 'Control', dates: ['2026-12-25'] })).toBeNull()
  })
})

describe('one choice for the three apps', () => {
  const prefs = (key) => JSON.parse(localStorage.getItem(key))
  test('a change is written to each app’s own settings, beside what is there', () => {
    localStorage.setItem('marquee_prefs', '{"hideKept":true}')
    setShared('swipe', false)
    setShared('compact', true)
    expect(prefs('radarb_prefs')).toEqual({ swipe: false, compact: true })
    expect(prefs('marquee_prefs')).toEqual({ hideKept: true, swipeEnabled: false, compactList: true })
    expect(prefs('wanderlist_view_prefs')).toEqual({ swipe: false, compact: true })
  })
  test('an app that was never told takes what the others say', () => {
    expect(sharedElsewhere('swipe', 'radar')).toBeUndefined()
    localStorage.setItem('marquee_prefs', '{"swipeEnabled":false}')
    expect(sharedElsewhere('swipe', 'radar')).toBe(false)
    expect(sharedElsewhere('swipe', 'marquee')).toBeUndefined()
  })
  test('light and dark reach Wanderlist as the two halves of the palette it has', () => {
    localStorage.setItem('wanderlist_atlas', '1')
    localStorage.setItem('wanderlist_theme', 'atlas-day')
    setShared('theme', 'dark')
    expect(prefs('radarb_prefs').theme).toBe('dark')
    expect(loadPreset()).toBe('atlas-night')
    expect(themeMode()).toBe('dark')
    setShared('theme', 'light')
    expect(loadPreset()).toBe('atlas-day')
  })
  test('“As the phone” follows it, until a palette is picked by hand', () => {
    localStorage.setItem('wanderlist_atlas', '1')
    let night = true
    vi.stubGlobal('matchMedia', (q) => ({ matches: q.includes('dark') && night, addEventListener() {}, removeEventListener() {} }))
    wanderlistTheme('system')
    expect(modeOf(loadPreset())).toBe('dark')
    expect(themeMode()).toBe('system')
    night = false
    expect(modeOf(loadPreset())).toBe('light')
    localStorage.setItem('wanderlist_theme', 'octagon')
    expect(loadPreset()).toBe('octagon')
    expect(themeMode()).not.toBe('system')
    vi.unstubAllGlobals()
  })
})

describe('the days', () => {
  test('whole weeks from today, never fewer than one, across a clock change and a year', () => {
    expect(weeksFrom('2026-12-29')).toHaveLength(7)
    expect(weeksFrom('2026-12-29', '2027-01-05')).toHaveLength(14)
    expect(weeksFrom('2026-12-29', '2027-01-05').at(-1)).toBe('2027-01-11')
    expect(new Set(weeksFrom('2027-03-22', '2027-04-02')).size).toBe(14)
    expect(weeksFrom('2026-12-29', '2099-01-01')).toHaveLength(91)
  })
})

describe('the kinds, and the words', () => {
  test('one order everywhere, and only what is there', () => {
    expect(kindsIn(['concert', 'play', 'concert', null], (x) => x)).toEqual([{ kind: 'play', count: 1 }, { kind: 'concert', count: 2 }])
    expect(KINDS[0]).toBe('play')
  })
  test('Romanian says everything English does', () => {
    expect(Object.keys(WORDS.ro).sort()).toEqual(Object.keys(WORDS.en).sort())
    for (const k of Object.keys(WORDS.en)) expect([...WORDS.ro[k].matchAll(/\{\w+\}/g)].map(String).sort(), k).toEqual([...WORDS.en[k].matchAll(/\{\w+\}/g)].map(String).sort())
  })
})

describe('when Notion says to slow down', () => {
  test('it waits and asks again, but only for that', async () => {
    const { patientProxy } = await import('./patient.js')
    vi.useFakeTimers()
    const busy = Object.assign(new Error('slow'), { status: 429 })
    relay.notionProxy.mockReset().mockRejectedValueOnce(busy).mockRejectedValueOnce(busy).mockResolvedValue('ok')
    const answer = patientProxy('t', 'pages')
    await vi.runAllTimersAsync()
    expect(await answer).toBe('ok')
    expect(relay.notionProxy).toHaveBeenCalledTimes(3)
    relay.notionProxy.mockReset().mockRejectedValue(Object.assign(new Error('no'), { status: 401 }))
    await expect(patientProxy('t', 'pages')).rejects.toThrow('no')
    expect(relay.notionProxy).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})
