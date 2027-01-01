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
    expect(words(screen.getByRole('heading', { level: 1 }))).toMatch(/^This week, 1 film and \d+ episodes\. You’re in the middle of \d series\./)
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toMatch(/Derry Girls/)
    expect(await store.keys()).toEqual([])
  })
  it('has every place, each with a name of its own', async () => {
    await open()
    for (const [hash, name] of [['#/diary', 'Diary'], ['#/progress', 'Progress'], ['#/titles', 'Titles'], ['#/year', 'Diary'], ['#/stremio', 'Stremio'], ['#/settings', 'Settings']] as const) {
      await go(hash)
      expect(await screen.findByRole('heading', { level: 1, name })).toBeTruthy()
    }
  })
  it('shows what it filled in, and lets you say that you skipped it, one by one or all at once', async () => {
    await open()
    await go('#/progress/filled')
    const row = () => screen.getByRole('button', { name: /^Dark/ }).closest('li')!
    expect(words(row())).toMatch(/S2 E4 to E5/)
    await press('I skipped them', row())
    expect(screen.queryByRole('button', { name: /^Dark/ })).toBeNull()
    await press('Undo')
    expect(words(row())).toMatch(/S2 E4 to E5/)
    await go('#/title/demo-dark')
    await press('S2 E4, watched, filled in')
    expect(page()).toMatch(/Nobody noted it.*the day of the next one/)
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
    await press('Not yet', answers())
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
    await go('#/year/all')
    expect(page()).toMatch(/By day of the week.*What kind.*Where it was made/)
    await press(/^Comedy/)
    expect(await screen.findByRole('heading', { level: 1, name: 'Titles' })).toBeTruthy()
    expect(page()).toMatch(/Playtime/)
    expect(page()).not.toMatch(/Stalker/)
    await go('#/year/2025')
    expect(page()).toMatch(/Every evening.*Films/)
  })
})

describe('without Notion', () => {
  it('takes nothing in: no export, and nothing by hand', async () => {
    mine()
    const store = memoryStore()
    await open({ store })
    expect(words(screen.getByRole('heading', { level: 1 }))).toBe('Every film and every episode, kept in Notion.')
    expect(screen.queryByLabelText(/Choose the ZIP/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Add one/ })).toBeNull()
    await go('#/diary')
    await press('Add one')
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'A Cold Coast' } })
    await press('Add it', dialog)
    expect(await screen.findByText(/kept in Notion. Connect it first/)).toBeTruthy()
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
    await screen.findByText(/Last added/)
    // The same export again, on the phone: nothing in it is new.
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
    await open({ store, link: n.link, catalogue, posterAt: async (url) => { asked.push(url); return /tt200001/.test(url) ? null : new Blob(['x'.repeat(600)], { type: 'image/webp' }) } })
    await screen.findByText(/Notion is connected/)
    await add(anExport())
    await screen.findByText('Everything is in Notion.')
    expect(page()).toMatch(/One episode nobody noted|1 episode nobody noted/)
    const lib = await kept(store)
    expect(lib.viewings.find((v) => v.episode === 3)).toMatchObject({ by: 'app', at: '2026-03-04' })
    expect(lib.titles.find((t) => t.title === 'The Harbour')!.details).toMatchObject({ genres: ['Drama'], countries: ['Nowhere'] })
    await waitFor(() => expect(n.covers.size).toBe(1))
    // A larger one than on the screen; the one that isn't to be had is asked for once.
    expect([...new Set(asked)].sort()).toEqual(['https://images.metahub.space/poster/medium/tt100001/img', 'https://images.metahub.space/poster/medium/tt200001/img'])
    expect(asked).toHaveLength(2)
    await waitFor(async () => expect((await kept(store)).titles.filter((t) => t.cover)).toHaveLength(1))
    cleanup()
    // Another device sees that the row has one.
    await open({ store: memoryStore(), link: n.link, catalogue, posterAt: async (url) => { asked.push(url); return null } })
    await screen.findByText(/Last added/)
    await waitFor(() => expect(asked.slice(2)).toEqual(['https://images.metahub.space/poster/medium/tt200001/img']))
  })
  it('asks the catalogue nothing once that is switched off', async () => {
    mine()
    localStorage.setItem('end-credits:settings', JSON.stringify({ lookUp: false }))
    let asked = 0
    await open({ link: fakeTables().link, catalogue: async () => { asked += 1; return null } })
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
    await screen.findByText(/Not finished: \d+ rows still to go/)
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
    await go('#/stremio')
    fireEvent.change(screen.getByLabelText(/Your Stremio email/), { target: { value: 'a@b.c' } })
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'pass' } })
    await press('Connect')
    await screen.findByRole('button', { name: 'Continue watching 1' })
    expect(screen.getByRole('link', { name: 'Open A Cold Coast in Stremio' }).getAttribute('href')).toBe('https://web.stremio.com/#/detail/movie/tt9000001')
    expect(page()).toMatch(/A Cold Coast/)
    await waitFor(() => expect(n.rows(/titles/i).length).toBe(1))
    // Dropped, it is no longer part way, though Stremio goes on saying so.
    await press(/A Cold Coast/, screen.getByRole('main'))
    await screen.findByRole('heading', { level: 1, name: 'A Cold Coast' })
    expect(page()).toMatch(/Part way: 20%/)
    await press('I’ve dropped it')
    await go('#/stremio')
    await press('Not watched 1')
    expect(page()).toMatch(/A Cold Coast Dropped|A Cold CoastDropped/)
    await press('Continue watching')
    expect(page()).toMatch(/You’re not in the middle of anything/)
    expect(JSON.stringify(n.rows(/./))).not.toMatch(/SECRET-KEY|pass"/)
    // Only ever asked, never told.
    expect([...new Set(asked.map(([m]) => m))]).toEqual(['login', 'datastoreGet'])
    await go('#/settings')
    await press('Disconnect Stremio')
    await press('Disconnect', screen.getByRole('dialog'))
    expect(localStorage.getItem('end-credits:stremio')).toBeNull()
  })
  it('shows everything there, or only the films or the series, and the counts go with it', async () => {
    mine()
    localStorage.setItem('end-credits:stremio', JSON.stringify({ key: 'K', own: true }))
    const wait = (id: string, name: string, type: string) => ({ ...ITEM, _id: id, name, type, state: {} })
    await open({ link: fakeTables().link, stremio: async () => [ITEM, wait('tt9000003', 'Low Tide', 'movie'), wait('tt9000004', 'Night Ferry', 'series'), wait('tt9000005', 'Salt Road', 'series')] })
    await go('#/stremio')
    await press(await screen.findByRole('button', { name: 'Not watched 3' }).then(() => 'Not watched 3'))
    const what = () => within(screen.getByRole('group', { name: 'What' })).getAllByRole('button').map((b) => b.textContent)
    expect(what()).toEqual(['Everything 3', 'Films 1', 'Series 2'])
    await press('Series 2')
    expect(page()).toMatch(/Night Ferry/)
    expect(page()).toMatch(/Salt Road/)
    expect(page()).not.toMatch(/Low Tide/)
    // The parts count what they would show, and the choice stays from one to the next, and after a title's page.
    await press('Continue watching')
    expect(page()).toMatch(/No series here\./)
    expect(what()).toEqual(['Everything 1', 'Films 1', 'Series 0'])
    await press('Not watched 2')
    await press(/Night Ferry/, screen.getByRole('main'))
    await screen.findByRole('heading', { level: 1, name: 'Night Ferry' })
    await go('#/stremio/unwatched')
    expect(screen.getByRole('button', { name: 'Series 2' }).getAttribute('aria-pressed')).toBe('true')
    await press('Everything 3')
    expect(page()).toMatch(/Low Tide/)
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
    expect(await screen.findByRole('button', { name: 'Continue watching 1' })).toBeTruthy()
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
  it('opens on the day it is, and what comes out later stands on its own day', async () => {
    mine()
    const [T, V] = [{ id: 'tt9000002', imdb: 'tt9000002', kind: 'series' as const, title: 'Harbour Lights', mine: {}, details: { on: '2026-04-01', next: { key: '1x3', day: '2026-04-08' } } }, { title: 'tt9000002', season: 1, by: 'hand' as const }]
    const store = memoryStore({ [LIBRARY]: { titles: [T], viewings: [{ ...V, id: 'a', episode: 1, at: '2026-04-01' }, { ...V, id: 'b', episode: 2, at: '2026-04-01' }] } })
    await open({ store })
    await go('#/diary')
    await screen.findAllByText('Harbour Lights')
    expect(page()).not.toMatch(/comes out$|S1 E3 comes out/)
    const on8 = screen.getByRole('main').querySelector('[data-day="2026-04-08"]')!
    await act(async () => { fireEvent.click(on8) })
    expect(page()).toMatch(/S1 E3 comes out/)
    expect(page()).not.toMatch(/S1 E1/)
  })
  it('isn’t asked while Notion can’t be reached', async () => {
    mine()
    localStorage.setItem('end-credits:stremio', JSON.stringify({ key: 'K', own: true }))
    const n = fakeTables()
    n.refuseWhen(() => 401)
    let asked = 0
    await open({ link: n.link, stremio: async () => { asked += 1; return [ITEM] } })
    await go('#/stremio')
    expect(await screen.findByText(/Notion can’t be reached, so Stremio wasn’t asked/)).toBeTruthy()
    expect(asked).toBe(0)
  })
})

it('a cinema visit added by hand is in the diary with its place, and in Notion', async () => {
  mine()
  const n = fakeTables()
  await open({ link: n.link })
  await go('#/diary')
  await press('Add one')
  const d = screen.getByRole('dialog')
  fireEvent.change(within(d).getByLabelText(/^Title/), { target: { value: 'A Cold Coast' } })
  fireEvent.change(within(d).getByLabelText(/^Where/), { target: { value: 'Cinema Aurora' } })
  await press('Add it', d)
  await waitFor(() => expect(page()).toMatch(/A Cold Coast.*Cinema Aurora/))
  await waitFor(() => expect(n.rows(/diary/i).length).toBe(1))
})
