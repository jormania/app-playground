// @vitest-environment jsdom
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryStore, type KeyValueStore } from '../shared/kvStore'
import App from './App'
import { EMPTY, type Library } from './domain'
import { album } from './lib/audio/fixtures/make'
import { mergeReading } from './lib/merge'
import { scanPlayer } from './lib/scan'
import type { SourceFile } from './lib/source'
import { notion } from './store/fixtures/fakeNotion'
import { setUp } from './store/notion'

// jsdom has no canvas and never finishes loading a picture.
vi.mock('../shared/photo', async (original) => ({ ...(await original<object>()), resizePhoto: async (b: Blob) => b }))

const now = () => new Date('2026-12-28T12:00:00')
let copied = ''
beforeEach(() => {
  localStorage.clear()
  location.hash = ''
  copied = ''
  URL.createObjectURL = () => 'blob:cover'
  URL.revokeObjectURL = () => {}
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { copied = t } } })
})
afterEach(cleanup)

const words = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ')
const go = async (hash: string) => { await act(async () => { location.hash = hash; window.dispatchEvent(new HashChangeEvent('hashchange')) }) }
const press = (name: string | RegExp, within_: HTMLElement = document.body) => fireEvent.click(within(within_).getByRole('button', { name }))
// The demo's reading is paced and takes most of a second by itself, so the usual second of waiting runs out on a busy machine.
configure({ asyncUtilTimeout: 6000 })
vi.setConfig({ testTimeout: 20000 })
const open = async (store: KeyValueStore = memoryStore()) => { render(<App store={store} now={now} />); await screen.findByRole('heading', { level: 1 }) }
/** What a folder picker hands over: files that know their path under the folder. */
const picked = async (top: string, files: SourceFile[]) => Promise.all(files.map(async (f) => { const file = await f.open(); Object.defineProperty(file, 'webkitRelativePath', { value: `${top}/${f.path}` }); return file }))
const choose = async (label: RegExp, files: File[]) => { const input = screen.getByLabelText(label); await act(async () => { fireEvent.change(input, { target: { files } }) }) }

const HARBOUR = 'Album/Ann Lee/1999 - Harbour'
const player = (o = {}) => [...album(HARBOUR, 'Ann Lee', 'Harbour', '1999', 4, o), ...album('OST/2004 - Night Train', 'Bo', 'Night Train', '2004', 3)]

describe('the demo', () => {
  it('goes the whole round: read, ticked off, followed up', async () => {
    await open()
    expect(words(screen.getByRole('heading', { level: 1 }))).toContain('34 albums by 13 artists. 10 need a look.')
    press('Read the player')
    const news = (await screen.findByText(/^Ticked off your list:/)).closest('section')!
    await waitFor(() => expect(words(news)).toMatch(/Afterimage/))
    expect(words(news)).toContain('One still needs you.')
    expect(words(news)).toContain('Track 7 is missing')
    press('Add to the to-do list', news)
    await go('#/todo')
    expect(words(screen.getByRole('region', { name: 'To find' }))).toContain('Tessera, Afterimage (2005)')
  })
  it('checks new files, and hands over what passes', async () => {
    await open()
    await go('#/new')
    press(/Check the Music folder/)
    // One of them was waited for: its job has its files, and nobody had to say so.
    const on = await screen.findByRole('region', { name: 'On your list' })
    expect(words(on)).toContain('Choirboys')
    expect(await screen.findByText(/Choirboys arrived/)).toBeTruthy()
    expect(words(screen.getByRole('region', { name: 'Ordinary Thunder' }))).toContain('Worse than the one you have')
    const meridian = screen.getByRole('region', { name: 'Meridian' })
    press(/Use 2021/, meridian)
    press('Add it to the player anyway', meridian)
    await go('#/todo')
    press('Copy for the skill')
    await waitFor(() => expect(copied).toContain('Replace Vera Lund, Choirboys (1998)\n   new files: "Choirboys FLAC" in the music folder\n   on the player: "Album/Vera Lund/1998 - Choirboys", now MP3 128, 12 tracks'))
    expect(copied).toContain('Add Hollis Ferriter, Meridian (2021)')
  })
})

describe('starting over', () => {
  it('takes the new music off the screen too', async () => {
    await open()
    await go('#/new')
    press(/Check the Music folder/)
    expect(await screen.findByRole('region', { name: 'Meridian' })).toBeTruthy()
    await go('#/settings')
    press('Reset the demo')
    await go('#/new')
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Meridian' })).toBeNull())
  })
})

describe('the fader', () => {
  it('follows a finger that presses or goes sideways, not one that scrolls the page', async () => {
    const wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400)
    await open()
    const fader = screen.getByRole('slider')
    const at = () => fader.getAttribute('aria-valuenow')
    const touch = (type: string, x: number, y: number) => { const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1 }); Object.assign(e, { pointerType: 'touch', pointerId: 1 }); fireEvent(fader, e) }
    const start = at()
    touch('pointerdown', 5000, 10)
    touch('pointermove', 5002, 80)
    touch('pointercancel', 5002, 80)
    expect(at()).toBe(start)
    touch('pointerdown', 5000, 10)
    touch('pointerup', 5000, 10)
    await waitFor(() => expect(at()).toBe('34'))
    touch('pointerdown', 5000, 10)
    touch('pointermove', -5000, 10)
    await waitFor(() => expect(at()).toBe('1'))
    wide.mockRestore()
  })
})

describe('on a phone', () => {
  it('starts with Notion, not with a player it can’t read, and leaves out what is the computer’s', async () => {
    localStorage.setItem('liner-notes:showing', '"mine"')
    const real = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: q.includes('coarse'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof matchMedia
    vi.stubGlobal('showDirectoryPicker', () => {})
    try {
      await open()
      expect(screen.getByText('Your player, on your phone.')).toBeTruthy()
      expect(screen.getByRole('link', { name: 'Connect Notion' }).getAttribute('href')).toBe('#/settings')
      expect(screen.queryByRole('button', { name: /Read the player/ })).toBeNull()
      await go('#/settings')
      expect(screen.queryByText('Watch the Music folder')).toBeNull()
      expect(screen.getByLabelText('Memory card')).toBeTruthy()
    } finally { window.matchMedia = real; vi.unstubAllGlobals() }
  })
})

describe('one finding', () => {
  it('goes away when it is checked again and solved, and says so when it is not', async () => {
    await open()
    await go('#/albums')
    press(/^Filters/)
    fireEvent.change(screen.getByLabelText('Needs a look'), { target: { value: 'low' } })
    await act(async () => { press(/The Long Row/) })
    await go(location.hash)
    expect(await screen.findByText('The bitrate is too low')).toBeTruthy()
    press('Check again')
    await waitFor(() => expect(screen.queryByText('The bitrate is too low')).toBeNull())
    expect(screen.getByText(/“Low bitrate” is sorted for The Long Row/)).toBeTruthy()
  })
})
describe('what is typed', () => {
  it('is not lost by closing the form', async () => {
    await open()
    await go('#/todo')
    press('Add a job')
    fireEvent.change(screen.getByLabelText(/Artist, or/), { target: { value: 'Cy' } })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(await screen.findByText('Leave without saving?')).toBeTruthy()
    press('Keep writing')
    expect((screen.getByLabelText(/Artist, or/) as HTMLInputElement).value).toBe('Cy')
  })
  it('is told when the album is on the player, or on the list, already', async () => {
    await open()
    await go('#/todo')
    press('Add a job')
    const type = (artist: string, title: string) => { fireEvent.change(screen.getByLabelText(/Artist, or/), { target: { value: artist } }); fireEvent.change(screen.getByLabelText('Album'), { target: { value: title } }) }
    type('Vera Lund', 'Choirboys')
    expect(screen.getByText(/On the player already, in MP3 128/)).toBeTruthy()
    type('Tessera', 'Afterimage')
    expect(screen.getByText('This album is on your to-do list already.')).toBeTruthy()
    type('Tessera', 'Nothing Like It')
    expect(screen.queryByText(/already/)).toBeNull()
  })
  it('and done is cleared at once, and comes back at once', async () => {
    await open()
    press('Read the player')
    await waitFor(() => expect(words(screen.getByText(/^Ticked off your list:/))).toContain('Afterimage'))
    await go('#/todo')
    const before = within(screen.getByRole('region', { name: 'Done' })).getAllByRole('listitem').length
    expect(before).toBeGreaterThan(1)
    press(`Clear all ${before}`)
    expect(screen.queryByRole('region', { name: 'Done' })).toBeNull()
    press('Undo')
    expect(within(screen.getByRole('region', { name: 'Done' })).getAllByRole('listitem')).toHaveLength(before)
  })
  it('over a new release stays while you look elsewhere', async () => {
    await open()
    await go('#/new')
    press(/Check the Music folder/)
    const region = await screen.findByRole('region', { name: 'Meridian' })
    fireEvent.change(within(region).getByLabelText('Album'), { target: { value: 'Meridian Two' } })
    await go('#/player')
    await go('#/new')
    expect(screen.getByRole('region', { name: 'Meridian Two' })).toBeTruthy()
  })
})
describe('new albums that pass', () => {
  it('go on the list with one button, and the rest is left for you', async () => {
    await open()
    press('Use my own')
    await go('#/new')
    await choose(/Check the Music folder/, await picked('Music', [...album('a', 'Ann Lee', 'New One', '2001', 3), ...album('b', 'Bo', 'New Two', '2002', 3), ...album('c', 'Cy', 'Low', '2003', 3, { kbps: 128 })]))
    press(await screen.findByRole('button', { name: 'Add the 2 good ones to the to-do list' }).then((b) => b.textContent!.trim()))
    expect(screen.queryByRole('button', { name: /that pass|Put both/ })).toBeNull()
    expect(within(screen.getByRole('region', { name: 'Low' })).getByRole('button', { name: 'Add it to the player anyway' })).toBeTruthy()
    await go('#/todo')
    press('Copy for the skill')
    await waitFor(() => expect(copied).toContain('Add Ann Lee, New One (2001)'))
    expect(copied).toContain('Add Bo, New Two (2002)')
    expect(copied).not.toContain('Low')
  })
})
describe('several at once', () => {
  it('go on the list, each for its own trouble, and come off with one Undo', async () => {
    await open()
    await go('#/albums')
    press(/^Filters/)
    fireEvent.change(screen.getByLabelText('Needs a look'), { target: { value: 'any' } })
    press('Choose several')
    const bar = await screen.findByRole('region', { name: 'Chosen albums' })
    expect(words(bar)).toContain('10 chosen')
    press('Continue', bar)
    press('Add to the to-do list', screen.getByRole('dialog'))
    const said = await screen.findByText(/added to your to-do list$/)
    const n = Number(said.textContent!.split(' ')[0])
    expect(n).toBeGreaterThan(2)
    expect(screen.queryByRole('region', { name: 'Chosen albums' })).toBeNull()
    await go('#/todo')
    const before = screen.getAllByRole('listitem').length
    press('Undo')
    await waitFor(() => expect(screen.getAllByRole('listitem').length).toBe(before - n))
  })
})

describe('your own player', () => {
  it('lets an album that left the player go, without a word of it', async () => {
    await open()
    press('Use my own')
    await choose(await screen.findByLabelText(/Read the player/) && /Read the player/, await picked('F', player()))
    await waitFor(() => expect(words(document.body)).toContain('2 albums'))
    await choose(/Read the player/, await picked('F', player().filter((f) => f.path.startsWith('Album/'))))
    await waitFor(() => expect(words(screen.getByRole('heading', { level: 1 }))).toContain('1 album'), { timeout: 4000 })
    expect(words(document.body)).not.toMatch(/No longer|Night Train/)
    await go('#/albums')
    expect(screen.queryByRole('button', { name: /Night Train|No longer on the player/ })).toBeNull()
  })
  it('is read, flagged, put on the list, and ticked off by the next reading', async () => {
    await open()
    press('Use my own')
    await screen.findByText('Connect the player and let me read it.')
    await choose(/Read the player/, await picked('F', player({ kbps: 128 })))
    await waitFor(() => expect(words(screen.getByRole('heading', { level: 1 }))).toContain('2 albums by 2 artists. 1 needs a look.'), { timeout: 4000 })
    fireEvent.click(screen.getByRole('button', { name: '1 needs a look.' }))
    await go('#/albums')
    fireEvent.click(await screen.findByRole('button', { name: /Harbour/ }))
    await go(location.hash)
    expect(screen.getByText('Every track is 128 kbps')).toBeTruthy()
    press('Choose how to fix it')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('radio', { name: 'I have them' }))
    press('Add to the to-do list', screen.getByRole('dialog'))
    await go('#/player')
    await choose(/Read the player/, await picked('F', player()))
    await screen.findByText('Ticked off your list: Harbour.', {}, { timeout: 4000 })
    expect(words(screen.getByRole('heading', { level: 1 }))).toContain('All in order.')
  })
  it('goes on when the catalogue turns it away, and asks again at the end about what got no answer', async () => {
    const tries = new Map<string, number>()
    const tracks = (n: number, t: string) => Array.from({ length: n }, (_, i) => ({ track_position: i + 1, disk_number: 1, title: `${t} ${i + 1}`, duration: 62 }))
    const fetch_ = (async (u: string) => {
      const title = /Harbour|album\/1\//.test(decodeURIComponent(u)) ? 'Harbour' : 'Night Train'
      const n = (tries.get(title) ?? 0) + 1
      tries.set(title, n)
      if (title === 'Harbour' && n <= 6) return new Response(JSON.stringify({ error: { code: 4, message: 'Quota limit exceeded' } }))
      const count = title === 'Harbour' ? 5 : 3
      return new Response(JSON.stringify({ data: /tracks/.test(u) ? tracks(count, 'Song') : [{ id: title === 'Harbour' ? 1 : 2, title, nb_tracks: count, artist: { name: '' } }] }))
    }) as unknown as typeof fetch
    render(<App store={memoryStore()} now={now} asking={{ fetch: fetch_, wait: async () => {} }} />)
    await screen.findByRole('heading', { level: 1 })
    press('Use my own')
    await choose(await screen.findByLabelText(/Read the player/) && /Read the player/, await picked('F', player()))
    fireEvent.click(await screen.findByRole('button', { name: 'Check 2 albums' }, { timeout: 4000 }))
    expect(await screen.findByText('2 albums checked. 1 has tracks missing.', {}, { timeout: 4000 })).toBeTruthy()
    expect(tries.get('Harbour')).toBeGreaterThan(6)
  })
  it('refuses a folder that isn’t the player, and changes nothing', async () => {
    localStorage.setItem('liner-notes:showing', '"mine"')
    await open()
    await choose(/Read the player/, await picked('Downloads', album('Some album', 'A', 'B', '2000', 1)))
    expect(await screen.findByText(/That doesn’t look like the player/)).toBeTruthy()
    expect(screen.getByText('Connect the player and let me read it.')).toBeTruthy()
  })
  it('asks before believing that most of it has gone', async () => {
    localStorage.setItem('liner-notes:showing', '"mine"')
    await open()
    const many = Array.from({ length: 8 }, (_, i) => album(`Album/A/200${i} - Part ${i}`, 'A', `Part ${i}`, `200${i}`, 1)).flat()
    await choose(/Read the player/, await picked('F', many))
    await waitFor(() => expect(words(screen.getByRole('heading', { level: 1 }))).toContain('8 albums'))
    await choose(/Read the player/, await picked('F', many.slice(0, 1)))
    press('Leave it as it was', await screen.findByRole('dialog'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(words(screen.getByRole('heading', { level: 1 }))).toContain('8 albums')
  })
  it('keeps your word that something is fine, and takes a removal back', async () => {
    await open()
    await go('#/albums')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'fold tessera' } })
    fireEvent.click(await screen.findByRole('button', { name: /^Fold/ }))
    await go(location.hash)
    press('It’s fine, don’t warn me')
    expect(await screen.findByRole('heading', { name: 'All in order' })).toBeTruthy()
    await go('#/todo')
    press(/Vera Lund, Choirboys/)
    press('Delete this job', screen.getByRole('dialog'))
    await waitFor(() => expect(words(screen.getByRole('region', { name: 'To find' }))).toContain('Nothing on the shopping list.'))
    press('Undo')
    expect(await screen.findByRole('button', { name: /Vera Lund, Choirboys/ })).toBeTruthy()
  })
})

describe('with Notion', () => {
  beforeEach(() => localStorage.setItem('liner-notes:showing', '"mine"'))
  it('open in two tabs, a job is sent once', async () => {
    // The browser's own lock, which jsdom doesn't have: one at a time, in order.
    let last: Promise<unknown> = Promise.resolve()
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: (_: string, __: unknown, fn: () => Promise<void>) => (last = last.then(fn, fn)) } })
    try {
      const N = notion()
      const slow = { ...N.link, call: (async (c: never) => { await new Promise((r) => setTimeout(r, 15)); return N.link.call(c) }) as typeof N.link.call }
      await setUp(N.link)
      const store = memoryStore({ library: { ...EMPTY, todos: [{ id: 't1', kind: 'question', state: 'ready', artist: '', title: '', year: '', category: '', folder: '', source: '', detail: 'Which are FLAC?', was: '', added: '2026-12-28', doneOn: null, result: '', unsent: true }] } })
      render(<><App store={store} now={now} link={slow} /><App store={store} now={now} link={slow} /></>)
      await waitFor(() => expect(N.calls.filter((c) => c.endsWith('/query')).length).toBeGreaterThanOrEqual(4), { timeout: 5000 })
      await waitFor(() => expect(N.rows(/To do/)).toHaveLength(1))
      expect(N.calls.filter((c) => c === 'POST pages')).toHaveLength(1)
    } finally { Reflect.deleteProperty(navigator, 'locks') }
  })
  it('an album an earlier version kept as no longer on the player leaves the list and Notion', async () => {
    const N = notion()
    const one = mergeReading(EMPTY, await scanPlayer(album('OST/Glass City', 'Vera Lund', 'Glass City', '2003', 5), {}), now()).library
    const store = memoryStore({ library: one })
    render(<App store={store} now={now} link={N.link} />)
    await waitFor(() => expect(N.rows(/Albums/)).toHaveLength(1), { timeout: 5000 })
    cleanup()
    const kept = (await store.get<Library>('library'))!
    const again = memoryStore({ library: { ...kept, albums: kept.albums.map((a) => ({ ...a, gone: '2026-12-28' })) } })
    render(<App store={again} now={now} link={N.link} />)
    await waitFor(async () => {
      expect(N.rows(/Albums/)).toHaveLength(0)
      expect((await again.get<Library>('library'))!.albums).toHaveLength(0)
    }, { timeout: 5000 })
  })
  it('a database made anew is filled again, and nothing is taken for deleted', async () => {
    const N = notion()
    const here = memoryStore()
    render(<App store={here} now={now} link={N.link} />)
    await choose(await screen.findByLabelText(/Read the player/) && /Read the player/, await picked('F', player()))
    await waitFor(() => expect([...N.dbs.values()][0].description[0]?.plain_text).toContain('2 albums'), { timeout: 5000 })
    cleanup()
    // As on a phone, which never read the player and takes an album without a row to have left it.
    await here.update<Library>('library', (l) => ({ ...l!, reading: null }))
    N.dbs.clear()
    render(<App store={here} now={now} link={N.link} />)
    await waitFor(() => expect(N.rows(/Albums/)).toHaveLength(2), { timeout: 5000 })
    expect(words(screen.getByRole('heading', { level: 1 }))).toContain('2 albums')
  })
  it('a reading here is the library on another device, and moves whole to another page', async () => {
    const N = notion()
    const here = memoryStore()
    render(<App store={here} now={now} link={N.link} />)
    await choose(await screen.findByLabelText(/Read the player/) && /Read the player/, await picked('F', player({ kbps: 128 })))
    await waitFor(() => { expect(N.rows(/Albums/)).toHaveLength(2); expect(N.covers.size).toBe(2); expect([...N.dbs.values()][0].description[0].plain_text).toContain('2 albums') }, { timeout: 5000 })
    cleanup()

    render(<App store={memoryStore()} now={now} link={N.link} />)
    await waitFor(() => expect(words(screen.getByRole('heading', { level: 1 }))).toContain('2 albums by 2 artists. 1 needs a look.'), { timeout: 5000 })
    cleanup()

    const M = notion('another')
    render(<App store={here} now={now} link={M.link} />)
    await waitFor(() => expect(M.rows(/Albums/)).toHaveLength(2), { timeout: 5000 })
    expect(words(screen.getByRole('heading', { level: 1 }))).toContain('2 albums')
    expect(N.rows(/Albums/)).toHaveLength(2)
  })
})
