// @vitest-environment happy-dom
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ComponentType } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Films from '../end-credits/App'
import { buildDemo as films } from '../end-credits/data/demo'
import Music from '../liner-notes/App'
import { buildDemo as music } from '../liner-notes/data/demo'
import Books from '../marginalia/App'
import { buildDemo as books } from '../marginalia/data/demo'
import { memoryStore, type KeyValueStore } from '../shared/kvStore'
import { APPS, type AppId } from './apps'

/** What is the same in all three, asked of each. Words or ways that are one app's own are in its own tests. */
vi.mock('../shared/photo', async (original) => ({ ...(await original<object>()), resizePhoto: async (b: Blob) => b }))
configure({ asyncUtilTimeout: 6000 })
vi.setConfig({ testTimeout: 20000 })
const now = () => new Date('2026-12-28T12:00:00')
const ROOMS: { id: AppId; key: string; App: ComponentType<{ store: KeyValueStore; now: () => Date }>; lib: () => object; things: string; one: string; list: string; note: RegExp }[] = [
  { id: 'music', key: 'liner-notes', App: Music, lib: () => music(now()), things: 'albums', one: 'album', list: 'albums', note: /Which edition/ },
  { id: 'books', key: 'marginalia', App: Books, lib: () => books(now()), things: 'books', one: 'book', list: 'books', note: /What stayed with you/ },
  { id: 'films', key: 'end-credits', App: Films, lib: () => films(now()), things: 'titles', one: 'title', list: 'library', note: /What stayed with you/ },
]
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear()
  location.hash = ''
  vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }))
  URL.createObjectURL = () => 'blob:cover'
  URL.revokeObjectURL = () => {}
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
const words = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ')
const go = async (hash: string) => { await act(async () => { location.hash = hash; window.dispatchEvent(new HashChangeEvent('hashchange')) }) }
const press = async (name: string | RegExp, in_: HTMLElement = document.body) => { const b = await within(in_).findByRole('button', { name }); await act(async () => { fireEvent.click(b) }) }

describe.each(ROOMS)('$key', ({ id, key, App, lib, things, one, list, note }) => {
  const open = async (store: KeyValueStore = memoryStore()) => { render(<App store={store} now={now} />); await screen.findByRole('heading', { level: 1 }); return store }
  const mine = (linked = false) => { localStorage.setItem(`${key}:showing`, '"mine"'); if (linked) localStorage.setItem(`${key}:settings`, JSON.stringify({ notionToken: 'ntn_test', notionPage: '0123456789abcdef0123456789abcdef', lookUp: false })) }
  type Thing = { id: string; gone?: unknown }
  const first = (): Thing => ((lib() as Record<string, Thing[]>)[things]).find((t) => !t.gone)!

  it('leads to the other two, and says which one this is', async () => {
    await open()
    for (const other of ROOMS) {
      const links = screen.queryAllByRole('link', { name: new RegExp(APPS[other.id].name) })
      if (other.id === id) for (const l of links) expect(l.getAttribute('href')).toMatch(/^#/)
      else expect(links.map((l) => l.getAttribute('href'))).toContain(APPS[other.id].href)
    }
  })
  it('opens a page by its address, and one that isn’t there without falling over', async () => {
    location.hash = `#/${one}/${encodeURIComponent(first().id)}`
    await open()
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy()
    await go(`#/${one}/no%2Fsuch%20thing%`)
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
    await go('#/nowhere/at/all')
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })
  it('steps through the list with the arrow keys, but not out of a text box or with a modifier', async () => {
    await open()
    await go(`#/${list}`)
    const card = (await waitFor(() => { const c = document.querySelectorAll<HTMLElement>(`[data-${one}]`); expect(c.length).toBeGreaterThan(2); return c }))[1]
    await act(async () => { fireEvent.click(card.matches('a, button') ? card : card.querySelector<HTMLElement>('a, button') ?? card) })
    await screen.findByRole('button', { name: 'Back' })
    const here = location.hash
    await act(async () => { fireEvent.keyDown(document.body, { key: 'ArrowRight', altKey: true }) })
    await act(async () => { fireEvent.keyDown(screen.getByPlaceholderText(note), { key: 'ArrowRight' }) })
    expect(location.hash).toBe(here)
    await act(async () => { fireEvent.keyDown(document.body, { key: 'ArrowRight' }) })
    await waitFor(() => expect(location.hash).not.toBe(here))
    await act(async () => { fireEvent.keyDown(document.body, { key: 'ArrowLeft' }) })
    await waitFor(() => expect(location.hash).toBe(here))
  })
  /** Something changed here that can't have reached Notion: the relay in these tests is down. */
  const write = async () => { await go(`#/${one}/${encodeURIComponent(first().id)}`); const box = await screen.findByPlaceholderText(note); await act(async () => { fireEvent.change(box, { target: { value: 'A word of mine' } }) }); await go('#/') }
  it('keeps what you type of one, also when you leave at once', async () => {
    // Connected: End Credits takes nothing of yours before.
    mine(true)
    const store = await open(memoryStore({ library: lib() }))
    await write()
    await waitFor(async () => expect(JSON.stringify(await store.get('library'))).toContain('A word of mine'))
  })
  it('asks before it erases what is yours, and touches nothing on No', async () => {
    mine()
    const store = await open(memoryStore({ library: lib() }))
    await go('#/settings')
    await press('Erase everything')
    const q = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'))
    expect(words(q)).toMatch(/Erase everything on this device\?/)
    await press(/Cancel|No|Keep/, q)
    expect(((await store.get<Record<string, unknown[]>>('library'))!)[things].length).toBeGreaterThan(0)
    await press('Erase everything')
    await press('Erase everything', await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog')))
    await waitFor(async () => expect(((await store.get<Record<string, unknown[]>>('library'))?.[things] ?? []).length).toBe(0))
  })
  it('says what would be lost that Notion doesn’t have', async () => {
    mine(true)
    await open(memoryStore({ library: lib() }))
    await write()
    await go('#/settings')
    await press('Erase everything')
    expect(words(await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog')))).toMatch(/\d+ changes? made here (isn’t|aren’t) in Notion yet and would be lost/)
  })
  it('says on the front page that Notion can’t be reached, with a way to try again', async () => {
    mine(true)
    // Refused at once: what is only busy is waited out first (src/shared/patient.ts).
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ message: 'API token is invalid.' }), { status: 401 }))
    await open(memoryStore({ library: lib() }))
    await write()
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy()
  })
  it('says on the front page that there is no connection, and works all the same', async () => {
    mine(true)
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await open(memoryStore({ library: lib() }))
    expect(words(document.body)).toMatch(/offline/i)
    await go(`#/${list}`)
    await waitFor(() => expect(document.querySelectorAll(`[data-${one}]`).length).toBeGreaterThan(0))
  })
  it('opens with nothing in it, and on things it doesn’t know', async () => {
    mine()
    await open()
    for (const h of [`#/${list}`, '#/insights', '#/settings', '#/']) { await go(h); expect(screen.getByRole('heading', { level: 1 })).toBeTruthy() }
  })
  it('follows what another tab, or the Cabinet, puts back', async () => {
    mine()
    const store = await open(memoryStore({ library: {} }))
    await store.set('library', lib())
    const c = new BroadcastChannel(key); c.postMessage('changed'); c.close()
    await go(`#/${list}`)
    await waitFor(() => expect(document.querySelectorAll(`[data-${one}]`).length).toBeGreaterThan(0))
  })
})
