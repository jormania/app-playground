// @vitest-environment happy-dom
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeTables } from '../shared/fakeNotionTables'
import { memoryStore, type KeyValueStore } from '../shared/kvStore'
import App from './App'
import type { ProviderProps } from './app/state'
import type { Library } from './domain'
import { anExport, ep, HARBOUR, HISTORY } from './lib/fixtures/trakt'
import { LIBRARY } from './store/backup'

configure({ asyncUtilTimeout: 6000 })
vi.setConfig({ testTimeout: 20000 })
const now = () => new Date('2026-04-01T12:00:00')
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear()
  location.hash = ''
  vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const words = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ')
const page = () => words(screen.getByRole('main'))
const go = async (hash: string) => { await act(async () => { location.hash = hash; window.dispatchEvent(new HashChangeEvent('hashchange')) }) }
const press = async (name: string | RegExp, in_: HTMLElement = document.body) => { const b = await within(in_).findByRole('button', { name }); await act(async () => { fireEvent.click(b) }) }
const open = async (props: Omit<ProviderProps, 'children'> = {}) => { render(<App store={memoryStore()} now={now} {...props} />); await screen.findByRole('heading', { level: 1 }) }
const mine = () => localStorage.setItem('end-credits:showing', '"mine"')
const add = async (file: File) => { const input = (await screen.findAllByLabelText(/Choose the ZIP|Add an export/))[0]; await act(async () => { fireEvent.change(input, { target: { files: [file] } }) }) }
const kept = async (store: KeyValueStore) => (await store.get<Library>(LIBRARY))!

describe('the demo', () => {
  it('opens on what was watched last, and keeps nothing on the device', async () => {
    const store = memoryStore()
    await open({ store })
    expect(words(screen.getByRole('heading', { level: 1 }))).toMatch(/^This week, 1 movie and \d+ episodes\.$/)
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toMatch(/Derry Girls/)
    expect(await store.keys()).toEqual([])
  })
  it('has every place, each with a name of its own', async () => {
    await open()
    for (const [hash, name] of [['#/diary', 'Diary'], ['#/library', 'Library'], ['#/insights', 'Insights'], ['#/settings', 'Settings'],
      // Addresses from before, which a shortcut or a link may still have.
      ['#/progress', 'Library'], ['#/titles', 'Library'], ['#/stremio', 'Library'], ['#/year', 'Insights']] as const) {
      await go(hash)
      expect(await screen.findByRole('heading', { level: 1, name })).toBeTruthy()
    }
  })
  it('shows what it filled in, and lets you say that you skipped it, one by one or all at once', async () => {
    await open()
    await go('#/library/watched')
    await press(/^Filters/)
    await press('With episodes filled in')
    expect(screen.getByRole('main').querySelector('[data-title="demo-dark"]')).toBeTruthy()
    await go('#/title/demo-dark')
    expect(page()).toMatch(/S2 E4, S2 E5 were missing from your history and filled in/)
    await press('I skipped them')
    expect(screen.queryByRole('button', { name: 'S2 E4, watched, filled in' })).toBeNull()
    await press('Undo')
    await press('S2 E4, watched, filled in')
    expect(page()).toMatch(/Filled in, because you watched the episodes around it\. It has the date of the next one/)
    await press('I skipped it')
    expect(screen.getByRole('button', { name: 'S2 E4, skipped' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'S2 E5, watched, filled in' })).toBeTruthy()
  })
  it('asks what it can’t tell, once, and takes an answer back', async () => {
    await open()
    const asks = () => screen.queryByRole('button', { name: /^The Leftovers.*from the end of season 1/ })
    const answers = () => screen.getByRole('group', { name: 'Your answer for The Leftovers' })
    await press('Yes', answers())
    expect(asks()).toBeNull()
    await press('Undo')
    expect(asks()).toBeTruthy()
    await press('Still watching', answers())
    expect(asks()).toBeNull()
  })
  it('opens a day of the calendar, and the year', async () => {
    await open()
    await go('#/diary/2026-03')
    expect(screen.getByRole('heading', { name: 'March 2026' })).toBeTruthy()
    const day = screen.getByRole('main').querySelector('button[data-lit]')!
    await act(async () => { fireEvent.click(day) })
    const shown = () => [...screen.getByRole('main').querySelectorAll('section h3')].map(words)
    expect(shown()).toHaveLength(1)
    // The whole month runs from its first day to its last.
    await press('Show the whole month')
    const dates = shown().map((d) => Number(d.match(/(\d+) March/)![1]))
    expect(dates.length).toBeGreaterThan(1)
    expect(dates).toEqual([...dates].sort((a, b) => a - b))
    await press('Show one day')
    expect(shown()).toHaveLength(1)
    await go('#/insights/all')
    await press('When')
    expect(page()).toMatch(/By day of the week/)
    await press('Genres and cast')
    expect(page()).toMatch(/Genres.*Countries/)
    await press(/^Comedy/)
    expect(await screen.findByRole('heading', { level: 1, name: 'Library' })).toBeTruthy()
    expect(page()).toMatch(/Playtime/)
    expect(page()).not.toMatch(/Stalker/)
    // The section stays as you left it, and the year is the one asked for.
    await go('#/insights/2025')
    expect(screen.getByRole('button', { name: '2025' }).getAttribute('aria-pressed')).toBe('true')
    await press('Titles')
    expect(page()).toMatch(/Movies/)
  })
  it('hides what you dropped everywhere, and brings it back', async () => {
    await open()
    const has = async (hash: string) => { await go(hash); const all = screen.queryByRole('button', { name: 'Show the whole month' }); if (all) await press('Show the whole month'); return /Koyaanisqatsi|Derry Girls/.test(page()) }
    await go('#/title/demo-derry-girls')
    await press('I’ve dropped it')
    expect([await has('#/library/dropped'), await has('#/diary/2026-03')]).toEqual([true, true])
    await go('#/settings')
    await act(async () => { fireEvent.click(screen.getByRole('checkbox', { name: /Hide what I’ve dropped/ })) })
    for (const h of ['#/diary/2026-03', '#/now', '#/insights/all', '#/library/dropped', '#/library/watched', '#/library/unwatched']) expect(await has(h)).toBe(false)
    expect(screen.queryByRole('button', { name: /^Dropped/ })).toBeNull()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Koyaan' } })
    await waitFor(() => expect(page()).toMatch(/Nothing|No /))
    expect(page()).not.toMatch(/Koyaanisqatsi/)
    await go('#/settings')
    await act(async () => { fireEvent.click(screen.getByRole('checkbox', { name: /Hide what I’ve dropped/ })) })
    expect(await has('#/library/dropped')).toBe(true)
  })
})

describe('without Notion', () => {
  it('takes nothing in: no export, and nothing by hand', async () => {
    mine()
    const store = memoryStore()
    await open({ store })
    expect(words(screen.getByRole('heading', { level: 1 }))).toBe('Every movie and every episode, kept in Notion.')
    expect(screen.queryByLabelText(/Choose the ZIP/)).toBeNull()
    expect(screen.queryByRole('button', { name: /^Add/ })).toBeNull()
    await go('#/diary')
    await press('Add')
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'A Cold Coast' } })
    await press('Add', dialog)
    expect(await screen.findByText(/Connect Notion first/)).toBeTruthy()
    expect((await store.get<Library>(LIBRARY))?.titles ?? []).toEqual([])
  })
})

describe('an export', () => {
  it('is done only once every row is in Notion, and another device then has it all', async () => {
    mine()
    const n = fakeTables()
    const store = memoryStore()
    await open({ store, link: n.link })
    await screen.findByText(/Notion is connected/)
    await add(anExport())
    await screen.findByText('Everything is in Notion.')
    const lib = await kept(store)
    expect([n.rows(/titles/i).length, n.rows(/diary/i).length]).toEqual([lib.titles.length, lib.viewings.length])
    expect(lib.viewings.every((v) => v.notionId && !v.unsent)).toBe(true)
    cleanup()
    const phone = memoryStore()
    await open({ store: phone, link: n.link })
    await waitFor(async () => expect((await kept(phone))?.viewings.length).toBe(lib.viewings.length))
    await screen.findByRole('slider')
    // The same export again, on the phone: nothing in it is new.
    await go('#/settings')
    await screen.findByText(/Last export added/)
    await add(anExport([...HISTORY, ep(99, '2026-03-20T20:00:00.000Z', HARBOUR, 1, 6)]))
    await screen.findByText('Everything is in Notion.')
    expect(page()).toMatch(/1 viewing: 1 episode/)
    expect(n.rows(/diary/i).length).toBe(lib.viewings.length + 1)
  })
  it('looks the titles up, fills in what nobody noted, and copies the posters to Notion', async () => {
    mine()
    const n = fakeTables()
    const store = memoryStore()
    const asked: string[] = []
    const catalogue: ProviderProps['catalogue'] = async (_, imdb) => ({ name: 'x', genres: ['Drama'], country: 'Nowhere', runtime: '50 min', poster: `https://images.metahub.space/poster/small/${imdb}/img` })
    const credits: ProviderProps['credits'] = async (all) => new Map(all.map((imdb) => [imdb, { cast: ['Ann Nobody'], by: [] }]))
    await open({ store, link: n.link, catalogue, credits, posterAt: async (url) => { asked.push(url); return /tt200001/.test(url) ? null : new Blob(['x'.repeat(600)], { type: 'image/webp' }) } })
    await screen.findByText(/Notion is connected/)
    await add(anExport())
    await screen.findByText('Everything is in Notion.')
    expect(page()).toMatch(/1 missing episode was filled in/)
    const lib = await kept(store)
    expect(lib.viewings.find((v) => v.episode === 3)).toMatchObject({ by: 'app', at: '2026-03-04' })
    expect(lib.titles.find((t) => t.title === 'The Harbour')!.details).toMatchObject({ genres: ['Drama'], countries: ['Nowhere'], cast: ['Ann Nobody'] })
    await waitFor(() => expect(n.covers.size).toBe(1))
    // A larger one than on the screen; the one that isn't to be had is asked for once.
    expect([...new Set(asked)].sort()).toEqual(['https://images.metahub.space/poster/medium/tt100001/img', 'https://images.metahub.space/poster/medium/tt200001/img'])
    expect(asked).toHaveLength(2)
    await waitFor(async () => expect((await kept(store)).titles.filter((t) => t.cover)).toHaveLength(1))
    cleanup()
    // Another device sees that the row has one.
    await open({ store: memoryStore(), link: n.link, catalogue, credits, posterAt: async (url) => { asked.push(url); return null } })
    await screen.findByRole('slider')
    await waitFor(() => expect(asked.slice(2)).toEqual(['https://images.metahub.space/poster/medium/tt200001/img']))
  })
  it('asks nobody anything once that is switched off', async () => {
    mine()
    localStorage.setItem('end-credits:settings', JSON.stringify({ lookUp: false }))
    let asked = 0
    await open({ link: fakeTables().link, catalogue: async () => { asked += 1; return null }, credits: async () => { asked += 1; return new Map() } })
    await screen.findByText(/Notion is connected/)
    await add(anExport())
    await screen.findByText('Everything is in Notion.')
    expect(asked).toBe(0)
  })
  it('says what is left when Notion stops halfway, and goes on from there', async () => {
    mine()
    const n = fakeTables()
    await open({ link: n.link })
    await screen.findByText(/Notion is connected/)
    let left = 3
    n.refuseWhen((path, body) => (path === 'pages' && body.parent && left-- <= 0 ? 500 : null))
    await add(anExport())
    await screen.findByText(/\d+ rows still to send to Notion/)
    expect(screen.queryByText('Everything is in Notion.')).toBeNull()
    n.refuseWhen(null)
    if (screen.queryByRole('button', { name: 'Send the rest' })) await press('Send the rest')
    await screen.findByText('Everything is in Notion.')
  })
  it('refuses a file that isn’t one', async () => {
    mine()
    await open({ link: fakeTables().link })
    await screen.findByText(/Notion is connected/)
    await add(new File(['hello'], 'photo.zip'))
    await waitFor(() => expect(page()).toMatch(/isn’t|not a|couldn’t/i))
  })
})

describe('Stremio', () => {
  const ITEM = { _id: 'tt9000001', name: 'A Cold Coast', type: 'movie', removed: false, temp: false, _ctime: '2026-03-01T10:00:00.000Z', _mtime: '2026-03-02T10:00:00.000Z', poster: 'https://images.metahub.space/p.jpg', state: { timeOffset: 1_200_000, duration: 6_000_000, lastWatched: '2026-03-02T10:00:00.000Z', timesWatched: 0, flaggedWatched: 0, video_id: 'tt9000001' } }
  it('is signed in to, read, and forgotten, and its key goes nowhere else', async () => {
    mine()
    const n = fakeTables()
    const asked: [string, Record<string, unknown>][] = []
    const stremio: ProviderProps['stremio'] = async (method: string, body: unknown) => { asked.push([method, body as Record<string, unknown>]); return method === 'login' ? { authKey: 'SECRET-KEY' } : method === 'datastoreGet' ? [ITEM] : {} }
    await open({ link: n.link, stremio })
    await go('#/settings')
    fireEvent.change(screen.getByLabelText(/Your Stremio email/), { target: { value: 'a@b.c' } })
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'pass' } })
    await press('Connect')
    await screen.findByText(/^Updated today, 12:00\./i)
    await go('#/library')
    await screen.findByRole('button', { name: 'In library' })
    expect(screen.getByRole('link', { name: 'Open A Cold Coast in Stremio' }).getAttribute('href')).toBe('https://web.stremio.com/#/detail/movie/tt9000001')
    expect(page()).toMatch(/A Cold Coast/)
    await waitFor(() => expect(n.rows(/titles/i).length).toBe(1))
    // Dropped, it is no longer part way, though Stremio goes on saying so.
    await press(/A Cold Coast/, screen.getByRole('main'))
    await screen.findByRole('heading', { level: 1, name: 'A Cold Coast' })
    expect(page()).toMatch(/20% watched/)
    await press('I’ve dropped it')
    await go('#/library/dropped')
    expect(page()).toMatch(/A Cold Coast/)
    await press('Continue')
    expect(page()).toMatch(/Nothing in progress/)
    expect(JSON.stringify(n.rows(/./))).not.toMatch(/SECRET-KEY|pass"/)
    // Only ever asked, never told.
    expect([...new Set(asked.map(([m]) => m))]).toEqual(['login', 'datastoreGet'])
    await go('#/settings')
    await press('Disconnect Stremio')
    await press('Disconnect', screen.getByRole('dialog'))
    expect(localStorage.getItem('end-credits:stremio')).toBeNull()
  })
  it('shows everything there, or only the movies or the series, and the counts go with it', async () => {
    mine()
    localStorage.setItem('end-credits:stremio', JSON.stringify({ key: 'K', own: true }))
    const wait = (id: string, name: string, type: string) => ({ ...ITEM, _id: id, name, type, state: {} })
    await open({ link: fakeTables().link, stremio: async () => [ITEM, wait('tt9000003', 'Low Tide', 'movie'), wait('tt9000004', 'Night Ferry', 'series'), wait('tt9000005', 'Salt Road', 'series')] })
    await go('#/stremio')
    await press(await screen.findByRole('button', { name: 'Not watched' }).then(() => 'Not watched'))
    const what = () => within(screen.getByRole('group', { name: 'Movies or series' })).getAllByRole('button').map((b) => b.textContent)
    expect(what()).toEqual(['All 3', 'Movies 1', 'Series 2'])
    await press('Series 2')
    expect(page()).toMatch(/Night Ferry/)
    expect(page()).toMatch(/Salt Road/)
    expect(page()).not.toMatch(/Low Tide/)
    // The choice stays from one to the next, and after a title's page.
    await press('Continue')
    expect(page()).toMatch(/No series here\./)
    expect(what()).toEqual(['All 1', 'Movies 1', 'Series 0'])
    await press('Not watched')
    await press(/Night Ferry/, screen.getByRole('main'))
    await screen.findByRole('heading', { level: 1, name: 'Night Ferry' })
    await go('#/library/unwatched')
    expect(screen.getByRole('button', { name: 'Series 2' }).getAttribute('aria-pressed')).toBe('true')
    await press('All 3')
    expect(page()).toMatch(/Low Tide/)
    // And the library as Stremio has it: all four, with its own ways to sort them, which mean nothing where nothing was watched.
    await press('In library')
    expect(what()).toEqual(['All 4', 'Movies 2', 'Series 2'])
    expect(page()).toMatch(/Low Tide.*Night Ferry.*Salt Road/)
    expect(screen.getByRole('option', { name: 'Z–A' })).toBeTruthy()
    await press('Not watched')
    expect(screen.queryByRole('option', { name: 'Z–A' })).toBeNull()
    expect(screen.queryByRole('option', { name: 'Most watched' })).toBeNull()
  })
  it('takes no earlier season for watched, until you mark it', async () => {
    mine()
    const store = memoryStore()
    await store.set(LIBRARY, { titles: [{ id: 's', kind: 'series', title: 'Night Ferry', aired: 9, details: { on: '2027-01-01', seasons: [3, 3, 3] }, mine: {} }], viewings: [{ id: 'v', title: 's', at: '2026-12-30', season: 3, episode: 1, by: 'hand' }] })
    await open({ store, link: fakeTables().link })
    await go('#/title/s')
    expect(page()).toMatch(/1 of 9 episodes watched/)
    expect(screen.queryByRole('button', { name: /^S1 E1,/ })).toBeNull()
    await press('Mark season 2 as watched')
    expect(page()).toMatch(/4 of 9 episodes watched/)
    await press('Undo')
    await press('Mark all 2 as watched')
    expect(page()).toMatch(/7 of 9 episodes watched/)
    await waitFor(async () => expect((await kept(store)).titles[0].mine.marks?.['1x3']).toBe('seen'))
  })
  it('is asked as soon as what Notion has is known, and doesn’t wait for what is still being sent', async () => {
    mine()
    localStorage.setItem('end-credits:stremio', JSON.stringify({ key: 'K', own: true }))
    const [n, store] = [fakeTables(), memoryStore()]
    await store.set('library', { titles: [{ id: 'own-1', kind: 'film', title: 'Salt Road', mine: {}, unsent: { facts: true, mine: true } }], viewings: [] })
    // Notion takes this row, and never answers.
    const link = { ...n.link, call: ((r: { method?: string; path?: string }) => (r.method === 'POST' && r.path === 'pages' ? new Promise(() => {}) : n.link.call(r as never))) as typeof n.link.call }
    const asked = vi.fn(async () => [ITEM])
    await open({ link, stremio: asked, store })
    await waitFor(() => expect(asked).toHaveBeenCalled())
    await go('#/stremio')
    expect(await screen.findByRole('button', { name: 'In library' })).toBeTruthy()
  })
  it('is asked each time the app is opened, and what was watched since goes into the diary and into Notion', async () => {
    mine()
    localStorage.setItem('end-credits:stremio', JSON.stringify({ key: 'K', own: true }))
    const [n, store] = [fakeTables(), memoryStore()]
    let [item, asked] = [ITEM as object, 0]
    const stremio: ProviderProps['stremio'] = async () => { asked += 1; return [item] }
    await open({ link: n.link, stremio, store })
    await waitFor(() => expect(n.rows(/titles/i).length).toBe(1))
    expect([asked, n.rows(/diary/i).length]).toEqual([1, 0])
    cleanup()
    // Finished that afternoon, and the app is opened in the evening.
    item = { ...ITEM, state: { ...ITEM.state, timeOffset: 0, timesWatched: 1, flaggedWatched: 1, lastWatched: '2026-04-01T14:05:00.000Z' } }
    await open({ link: n.link, stremio, store, now: () => new Date('2026-04-01T20:00:00') })
    expect(await screen.findByText(/Added from Stremio: A Cold Coast\./)).toBeTruthy()
    await waitFor(() => expect(n.rows(/diary/i).length).toBe(1))
    expect(n.rows(/diary/i)[0].properties).toMatchObject({ 'Noted by': { select: { name: 'Stremio' } }, Watched: { date: { start: expect.stringContaining('2026-04-01T') } } })
    cleanup()
    // Another device, with the same account and nothing of its own: the same diary, and nothing twice.
    await open({ link: n.link, stremio, store: memoryStore(), now: () => new Date('2026-04-01T21:00:00') })
    await waitFor(() => expect(asked).toBe(3))
    await go('#/diary')
    await waitFor(() => expect(page()).toMatch(/A Cold Coast/))
    expect(n.rows(/diary/i).length).toBe(1)
  })
  it('opens on the day it is, and what is upcoming stands on its own day', async () => {
    mine()
    const [T, V] = [{ id: 'tt9000002', imdb: 'tt9000002', kind: 'series' as const, title: 'Harbour Lights', mine: {}, details: { on: '2026-04-01', next: { key: '1x3', day: '2026-04-08' }, later: [{ key: '1x4', day: '2026-04-15' }, { key: '1x5', day: '2026-04-15' }] } }, { title: 'tt9000002', season: 1, by: 'hand' as const }]
    const store = memoryStore({ [LIBRARY]: { titles: [T], viewings: [{ ...V, id: 'a', episode: 1, at: '2026-04-01' }, { ...V, id: 'b', episode: 2, at: '2026-04-01' }] } })
    await open({ store })
    // The next of each series on the front page, and all of them in the diary's calendar.
    expect(page()).toMatch(/Upcoming.*Harbour Lights ?S1 E3/)
    await go('#/diary')
    await screen.findAllByText('Harbour Lights')
    expect(page()).not.toMatch(/S1 E3/)
    const on8 = screen.getByRole('main').querySelector('[data-day="2026-04-08"]')!
    await act(async () => { fireEvent.click(on8) })
    expect(page()).toMatch(/S1 E3, upcoming/)
    expect(page()).not.toMatch(/S1 E1/)
  })
  it('isn’t asked while Notion can’t be reached', async () => {
    mine()
    localStorage.setItem('end-credits:stremio', JSON.stringify({ key: 'K', own: true }))
    const n = fakeTables()
    n.refuseWhen(() => 401)
    let asked = 0
    await open({ link: n.link, stremio: async () => { asked += 1; return [ITEM] } })
    await go('#/library')
    expect(await screen.findByText(/Notion can’t be reached, so Stremio wasn’t checked/)).toBeTruthy()
    expect(asked).toBe(0)
  })
})

it('a cinema visit added by hand is in the diary with its place, and in Notion', async () => {
  mine()
  const n = fakeTables()
  await open({ link: n.link })
  await go('#/diary')
  await press('Add')
  const d = screen.getByRole('dialog')
  fireEvent.change(within(d).getByLabelText(/^Title/), { target: { value: 'A Cold Coast' } })
  fireEvent.change(within(d).getByLabelText(/^Where/), { target: { value: 'Cinema Aurora' } })
  await press('Add', d)
  await waitFor(() => expect(page()).toMatch(/A Cold Coast.*Cinema Aurora/))
  await waitFor(() => expect(n.rows(/diary/i).length).toBe(1))
})

it('says of a title what its section says, and a date only where there is one', async () => {
  mine()
  localStorage.setItem('end-credits:stremio', JSON.stringify({ key: 'K', own: true }))
  const at = '2026-03-02T10:00:00.000Z'
  const film = (id: string, name: string, state: object) => ({ _id: id, name, type: 'movie', removed: false, temp: false, _ctime: at, _mtime: at, poster: '', state: { timeOffset: 0, duration: 6_000_000, lastWatched: at, timesWatched: 0, flaggedWatched: 0, ...state } })
  const store = memoryStore()
  await open({ store, link: fakeTables().link, stremio: async () => [film('tt9000001', 'Marked By Hand', { timesWatched: 1 }), film('tt9000002', 'Played There', { timesWatched: 1, flaggedWatched: 1 }), film('tt9000003', 'Only Added', {})] })
  await waitFor(async () => expect((await kept(store))?.titles).toHaveLength(3))
  await go('#/library/watched')
  expect(page()).toMatch(/Marked By Hand/)
  expect(page()).toMatch(/Played There/)
  expect(page()).not.toMatch(/Only Added/)
  await go('#/title/tt9000001')
  expect(page()).toMatch(/Watched ?Date unknown.*Marked as watched on 2 March/)
  await go('#/title/tt9000002')
  expect(page()).toMatch(/Watched ?2 March/)
  expect(page()).not.toMatch(/unknown|without dates/)
  await go('#/title/tt9000003')
  expect(page()).toMatch(/Not watched.*In your library since 2 March/)
  expect(page()).not.toMatch(/Last watched/)
})
