// @vitest-environment happy-dom
/** Asking Open Library, interrupted every way it can be: what was answered stays, and only the rest is asked. */
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryStore, type KeyValueStore } from '../shared/kvStore'
import App from './App'
import type { Asking } from './lib/openLibrary'
import { EMPTY, type Book, type Library } from './domain'
import { LIBRARY } from './store/backup'

configure({ asyncUtilTimeout: 6000 })
vi.setConfig({ testTimeout: 20000 })
const NAMES = ['Apple', 'Birch', 'Cedar', 'Daisy', 'Elder']
const b = (title: string, i: number): Book => ({ id: title, kobo: title, title, author: `${title} Writer`, format: 'EPUB', status: 'finished', percent: 100, secsRead: 0, added: '2026-01-01', finished: `2026-03-0${i + 1}`, tags: [], shelves: [], mine: {}, gone: null, hasCover: false })
const shelf = async (books = NAMES.map(b)) => { const s = memoryStore(); await s.set(LIBRARY, { ...EMPTY, books } satisfies Library); return s }
const online = (on: boolean) => { Object.defineProperty(navigator, 'onLine', { configurable: true, value: on }); window.dispatchEvent(new Event(on ? 'online' : 'offline')) }
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('marginalia:showing', '"mine"'); location.hash = '#/insights'; URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {} })
afterEach(() => { cleanup(); online(true) })

/** A library that answers as it is told, and remembers what it was asked. `hold` keeps a question open until it is let go. */
function library(answer: (title: string, times: number) => number | 'half' | 'hold' | object = () => 200) {
  const asked: string[] = []
  const free: (() => void)[] = []
  const asking: Asking = {
    wait: async () => {},
    fetch: (async (u: string, init?: RequestInit) => {
      const q = new URL(u).searchParams
      const who = q.get('author') ?? q.get('q')!
      const title = NAMES.find((n) => who.toLowerCase().startsWith(n.toLowerCase())) ?? who
      asked.push(title)
      const a = answer(title, asked.filter((x) => x === title).length)
      if (a === 'hold') await new Promise<void>((r, no) => { free.push(r); init?.signal?.addEventListener('abort', () => no(new Error('gone'))) })
      if (typeof a === 'number' && a !== 200) return new Response('', { status: a })
      if (a === 'half') return new Response('{"docs":[')
      return new Response(JSON.stringify({ docs: [{ key: `/works/${title}`, title: q.get('author') ? `${title} again` : title, author_name: [`${title} Writer`], first_publish_year: 1950, edition_count: 9 }] }))
    }) as typeof fetch,
  }
  return { asked, asking, letGo: () => free.splice(0).forEach((f) => f()) }
}
const open = (store: KeyValueStore, asking: Asking) => render(<App store={store} now={() => new Date('2026-12-28T12:00:00')} asking={asking} />)
const press = async (name: string | RegExp, of: HTMLElement = document.body) => { const x = await within(of).findByRole('button', { name }); await act(async () => { fireEvent.click(x) }) }
const done = async (store: KeyValueStore) => (await store.get<Library>(LIBRARY))!.books.filter((x) => x.asked).map((x) => x.title)
const text = () => (document.body.textContent ?? '').replace(/\s+/g, ' ')

describe('looking books up', () => {
  it('goes on by itself after the page was closed, with the ones left, and counts on from where it was', async () => {
    const store = await shelf()
    const one = library((t) => (t === 'Cedar' ? 'hold' : 200))
    const page = open(store, one.asking)
    await press('Look up 5 books')
    await waitFor(() => expect(text()).toContain('Open Library has been asked about 2 of 5 books. Now Cedar'))
    page.unmount()
    expect(await done(store)).toEqual(['Apple', 'Birch'])
    const two = library()
    open(store, two.asking)
    await waitFor(async () => expect(await done(store)).toEqual(NAMES))
    expect(two.asked).toEqual(['Cedar', 'Daisy', 'Elder'])
    // Nothing is left to go on with next time.
    await waitFor(async () => expect(await store.get('look:unfinished')).toBeUndefined())
  })
  it('stops when you say so, and then waits for you', async () => {
    const store = await shelf()
    const one = library((t) => (t === 'Birch' ? 'hold' : 200))
    const page = open(store, one.asking)
    await press('Look up 5 books')
    await waitFor(() => expect(text()).toContain('asked about 1 of 5'))
    await press('Stop')
    await screen.findByRole('button', { name: 'Look up the other 4 books' })
    expect(await store.get('look:unfinished')).toBeUndefined()
    page.unmount()
    const two = library()
    open(store, two.asking)
    await press('Look up the other 4 books')
    await waitFor(async () => expect(await done(store)).toHaveLength(5))
    expect(two.asked).not.toContain('Apple')
  })
  it('isn’t held up by one book it chokes on, or by half an answer', async () => {
    const store = await shelf()
    const one = library((t, times) => (t === 'Apple' ? 422 : t === 'Birch' ? 500 : t === 'Cedar' && times === 1 ? 'half' : 200))
    open(store, one.asking)
    await press('Look up 5 books')
    await screen.findByText(/Open Library knew 3 of the 3 books. 2 books got no answer/)
    // No answer is not "doesn't know it": those two are still to be asked.
    expect(await done(store)).toEqual(['Cedar', 'Daisy', 'Elder'])
    await screen.findByRole('button', { name: 'Look up the other 2 books' })
  })
  it('gives up after three in a row, says how far it got, and can be tried at once', async () => {
    const store = await shelf()
    let down = true
    const one = library((t) => (down && t !== 'Apple' ? 503 : 200))
    open(store, one.asking)
    await press('Look up 5 books')
    await waitFor(() => expect(text()).toContain('Open Library isn’t answering just now. 1 of 5 books are done.'))
    expect(one.asked).not.toContain('Elder')
    expect(await store.get('look:unfinished')).toBe(true)
    down = false
    await press('Try now')
    await waitFor(async () => expect(await done(store)).toHaveLength(5))
    expect(one.asked.filter((x) => x === 'Apple')).toHaveLength(1)
  })
  it('waits while you’re offline, and goes on when you’re back', async () => {
    const store = await shelf()
    let there = true
    const one = library((t) => (there || t === 'Apple' ? 200 : 503))
    open(store, { ...one.asking, wait: async () => { if (one.asked.length === 1) there = false } })
    await press('Look up 5 books')
    await waitFor(() => expect(text()).toContain('isn’t answering'))
    await act(async () => { online(false) })
    await waitFor(() => expect(text()).toContain('You’re offline. 1 of 5 books are done. The rest follow when you’re back online.'))
    there = true
    await act(async () => { online(true) })
    await waitFor(async () => expect(await done(store)).toHaveLength(5))
  })
})

describe('books once taken for unknown', () => {
  it('are asked about again by themselves, once, also where it had said no, and the ones it knew are left alone', async () => {
    localStorage.setItem('marginalia:settings', JSON.stringify({ askLibrary: true }))
    const old = { on: '2026-12-20' }
    const store = await shelf(NAMES.map(b).map((x, i) => ({ ...x, asked: i === 0 ? { ...old, key: '/works/Apple' } : i === 4 ? { ...old, unknown: true as const } : old })))
    const one = library()
    const page = open(store, { ...one.asking, fetch: (async (u: string, i?: RequestInit) => (u.includes('daisy') ? (one.asked.push('Daisy'), new Response('{"docs":[]}')) : one.asking.fetch!(u, i))) as typeof fetch })
    await screen.findByText('Open Library knew 3 of the 4 books.')
    expect(one.asked).toEqual(['Birch', 'Cedar', 'Daisy', 'Elder'])
    const now = (await store.get<Library>(LIBRARY))!.books.map((x) => x.asked)
    expect(now.map((x) => x!.key ?? x!.unknown)).toEqual(['/works/Apple', '/works/Birch', '/works/Cedar', true, '/works/Elder'])
    page.unmount()
    const two = library()
    open(store, two.asking)
    await screen.findByRole('region', { name: 'Your interests' })
    await act(async () => { await new Promise((r) => setTimeout(r, 1800)) })
    expect(two.asked).toEqual([])
  })
})

describe('looking authors up', () => {
  it('goes on while you’re on another screen, and asks only about the ones left', async () => {
    location.hash = '#/next/find'
    const store = await shelf()
    let hold = true
    const one = library((t) => (hold && t === 'Cedar' ? 'hold' : 200))
    open(store, one.asking)
    const part = await screen.findByRole('region', { name: 'Authors you enjoyed' })
    await press('Look them up on Open Library', part)
    await waitFor(() => expect(text()).toContain('Now Cedar Writer'))
    const before = one.asked.length
    const go = async (h: string) => { await act(async () => { location.hash = h; window.dispatchEvent(new HashChangeEvent('hashchange')) }) }
    await go('#/books')
    hold = false
    await act(async () => { one.letGo() })
    await waitFor(async () => expect(Object.keys((await store.get<object>('ideas')) ?? {})).toHaveLength(5))
    // One press: what each wrote, and after that what they brought out lately, with nobody asked about twice for the same.
    expect(one.asked.slice(0, 5).sort()).toEqual([...NAMES].sort())
    expect(before).toBeLessThan(5)
    await waitFor(async () => expect(Object.keys((await store.get<object>('fresh')) ?? {})).toHaveLength(5))
    await go('#/next/find')
    expect(text()).toContain('From Open Library, today')
  })
  it('keeps what it has when stopped, and offers the others', async () => {
    location.hash = '#/next/find'
    const store = await shelf()
    const one = library((t) => (t === 'Cedar' ? 'hold' : 200))
    open(store, one.asking)
    const part = await screen.findByRole('region', { name: 'Authors you enjoyed' })
    await press('Look them up on Open Library', part)
    await waitFor(() => expect(text()).toContain('Now Cedar Writer'))
    await press('Stop', part)
    await within(part).findByRole('button', { name: 'Look up the other 3 authors' })
  })
})
