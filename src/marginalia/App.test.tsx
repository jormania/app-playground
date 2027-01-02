// @vitest-environment happy-dom
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeTables } from '../shared/fakeNotionTables'
import { memoryStore, type KeyValueStore } from '../shared/kvStore'
import App from './App'
import { SIDE, TABLES, koboDb, type Row } from './lib/fixtures/koboDb'
import { book } from './lib/fixtures/epub'
import { CALIBRE } from './lib/fixtures/calibreDb'
import type { ProviderProps } from './app/state'
import { EMPTY, type Library } from './domain'
import { LIBRARY } from './store/backup'

// No canvas here, and a picture never finishes loading.
vi.mock('../shared/photo', async (original) => ({ ...(await original<object>()), resizePhoto: async (b: Blob) => b }))
configure({ asyncUtilTimeout: 6000 })
vi.setConfig({ testTimeout: 20000 })

const now = () => new Date('2026-12-28T12:00:00')
const SLOW = { timeout: 20_000 }
let copied = ''
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear()
  location.hash = ''
  copied = ''
  vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }))
  URL.createObjectURL = () => 'blob:cover'
  URL.revokeObjectURL = () => {}
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { copied = t } } })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const words = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ')
const page = () => words(screen.getByRole('main'))
const go = async (hash: string) => { await act(async () => { location.hash = hash; window.dispatchEvent(new HashChangeEvent('hashchange')) }) }
/** Waits for the button: a press before it may still be turning the page. */
const press = async (name: string | RegExp, in_: HTMLElement = document.body) => { const b = await within(in_).findByRole('button', { name }); await act(async () => { fireEvent.click(b) }) }
const open = async (props: Omit<ProviderProps, 'children'> = {}) => { render(<App store={memoryStore()} now={now} {...props} />); await screen.findByRole('heading', { level: 1 }) }
const mine = () => localStorage.setItem('marginalia:showing', '"mine"')

/** What a folder picker hands over for a Kobo. */
async function kobo(change: (t: Record<string, Row[]>) => void = () => {}, more: Record<string, File> = {}) {
  const tables = TABLES()
  change(tables)
  const files: Record<string, File> = {
    '.kobo/KoboReader.sqlite': new File([(await koboDb(tables)) as BlobPart], 'KoboReader.sqlite'), '.kobo/version': new File(['N418,4.9.77,4.38.23171,4.9.77,4.9.77,00000000-0000-0000-0000-000000000388'], 'version'),
    'Thoreau, Henry David/Walden - Henry David Thoreau.kepub.epub': book(), ...more,
  }
  return Object.entries(files).map(([path, f]) => { Object.defineProperty(f, 'webkitRelativePath', { value: `KOBOeReader/${path}`, configurable: true }); return f })
}
/** From the news on the front page, where the button is once there are books. */
const read = async (files: File[]) => { if (!screen.queryAllByLabelText(/Read the Kobo/).length) await go('#/today/news'); const input = (await screen.findAllByLabelText(/Read the Kobo/))[0]; await act(async () => { fireEvent.change(input, { target: { files } }) }) }
const kept = async (store: KeyValueStore) => (await store.get<Library>(LIBRARY))!

describe('the demo', () => {
  it('opens on the book being read, and a reading says what is new', async () => {
    await open()
    expect(words(screen.getByRole('heading', { level: 1 }))).toBe('You’re reading 5 books.')
    // The one read last is in front on the shelf, and the page below is open at it.
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toMatch(/^Moby-Dick, Herman Melville\. .*52% in/)
    expect(words(screen.getByRole('region', { name: 'Where you are' }))).toMatch(/^Where you areMoby-Dick/)
    await go('#/today/news')
    await press('Read the Kobo')
    const news = screen.getByRole('region', { name: 'What’s new' })
    await waitFor(() => expect(words(news)).toMatch(/In the 4 days since you last connected the Kobo/))
    expect(words(news)).toMatch(/of reading/)
    // Once each, however much happened to it.
    const titles = [...news.querySelectorAll('li p button')].map((b) => b.textContent)
    expect(titles.length).toBeGreaterThan(0)
    expect(new Set(titles).size).toBe(titles.length)
    // What was new before that is a page of its own.
    await go('#/history')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('History')
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThanOrEqual(3)
  })
  it('goes along the shelf, and what is below follows', async () => {
    await open()
    const slider = screen.getByRole('slider')
    const says = () => slider.getAttribute('aria-valuetext')!
    await act(async () => { fireEvent.keyDown(slider, { key: 'ArrowRight' }) })
    // It may still be rolling in, past the others: what counts is where it comes to rest.
    await waitFor(() => expect(says()).toMatch(/^A Room of One’s Own/))
    await waitFor(() => expect(words(screen.getByRole('region', { name: 'Where you are' }).querySelector('article')!)).toContain(says().split(/,|\. /)[0]))
    expect(words(screen.getByRole('region', { name: 'Where you are' }).querySelector('article')!)).not.toContain('Moby-Dick')
    await press('Finished')
    await waitFor(() => expect(says()).toContain('Finished'))
    expect(screen.getByRole('button', { name: 'Finished' }).getAttribute('aria-pressed')).toBe('true')
    // What you are not in the middle of has no place to open at.
    expect(words(screen.getByRole('region', { name: 'Where you are' }))).not.toContain('100%')
    // Back to what you are reading is back to the one you opened last.
    await press('Reading')
    await waitFor(() => expect(says()).toMatch(/^Moby-Dick/))
    await press('Not started')
    await waitFor(() => expect(says()).toContain('Not started'))
  })
  it('has every book you are in the middle of one press away', async () => {
    await open()
    const group = screen.getByRole('group', { name: 'The books you’re reading' })
    const books = within(group).getAllByRole('button')
    expect(books).toHaveLength(5)
    expect(books.map((b) => b.getAttribute('aria-current'))).toEqual(['true', null, null, null, null])
    const other = books[2].getAttribute('aria-label')!.split(',')[0]
    await act(async () => { books[2].click() })
    expect(words(screen.getByRole('region', { name: 'Where you are' }).querySelector('article')!)).toContain(other)
    // The shelf goes there too, and what isn't being read leaves the choice alone.
    await waitFor(() => expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toContain(other))
    await press('Not started')
    await waitFor(() => expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toContain('Not started'))
    await act(async () => { await new Promise((r) => setTimeout(r, 200)) })
    expect(books[2].getAttribute('aria-current')).toBe('true')
    await act(async () => { books[2].click() })
    await waitFor(() => expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toContain(other))
  })
  it('has two halves: what you are reading, and what is new, with a dot until you have seen it', async () => {
    await open()
    const order = () => screen.getAllByRole('region').map((r) => r.getAttribute('aria-label') ?? r.querySelector('h2')?.textContent ?? '')
    const inOrder = (names: string[]) => { const at = names.map((n) => order().findIndex((o) => o.startsWith(n))); expect(at).not.toContain(-1); expect(at).toEqual([...at].sort((x, y) => x - y)) }
    expect(location.hash).toBe('#/today/reading')
    inOrder(['Where you are', 'Your reading goal'])
    expect(order()).not.toContain('The Kobo')
    await press('What’s new, not seen yet')
    expect(location.hash).toBe('#/today/news')
    inOrder(['What’s new', 'To do', 'The Kobo'])
    expect(order()).not.toContain('Where you are')
    // Seen now, and the page opens again where you left it.
    await go('#/books')
    await go('#/today')
    expect(location.hash).toBe('#/today/news')
    await press('Reading now')
    expect(screen.getByRole('button', { name: 'What’s new' })).toBeTruthy()
  })
  it('never asks Open Library, and says it is a demo', async () => {
    await open()
    expect(page()).toContain('You’re looking at a demo')
    expect(screen.queryByRole('button', { name: /^Look up/ })).toBeNull()
  })
})

describe('a Kobo of your own', () => {
  it('is read whole: books, places, notes, and what only the files know', async () => {
    mine()
    const store = memoryStore()
    await open({ store })
    expect(page()).toContain('The app only reads')
    await read(await kobo())
    await waitFor(async () => expect((await kept(store)).books.every((b) => b.bytes !== undefined)).toBe(true))
    expect(words(screen.getByRole('heading', { level: 1 }))).toBe('You’re reading one book.')
    expect(words(screen.getByRole('region', { name: 'Where you are' }))).toContain('Walden')
    await go('#/today/news')
    expect(page()).toContain('Updated today from your Kobo Libra 2')
    const l = await kept(store)
    expect(l.books.map((b) => b.title).sort()).toEqual(['The Odyssey', 'Vol 01', 'Walden'])
    const walden = l.books.find((b) => b.title === 'Walden')!
    expect(walden).toMatchObject({ hasCover: true, words: 1000 })
    expect(walden.chapters?.map((c) => c.title)).toEqual(['Economy', 'Reading', 'Spring'])
    // Half way down the second of three chapters, by how long each is.
    expect(l.notes.find((n) => n.said)?.at).toBeCloseTo(0.25, 1)
    await go('#/notes')
    expect(page()).toContain('Which ones were mine?')
  })
  it('says what happened between two readings', async () => {
    mine()
    const store = memoryStore()
    await open({ store })
    await read(await kobo())
    await waitFor(async () => expect((await kept(store)).books.every((b) => b.bytes !== undefined)).toBe(true))
    await read(await kobo((t) => { Object.assign(t.content[0], { ___PercentRead: 85, ChapterIDBookmarked: `${SIDE}Thoreau, Henry David/Walden - Henry David Thoreau.kepub.epub!!OEBPS/c3.xhtml#kobo.1.1`, DateLastRead: '2026-12-27T21:00:00Z' }); t.content = t.content.filter((r) => r.Title !== 'The Odyssey') }))
    const news = await screen.findByRole('region', { name: 'What’s new' })
    await waitFor(() => expect(words(news)).toMatch(/Walden40% → to 85%/))
    expect(words(news)).toContain('Spring')
    expect(words(news)).toContain('No longer on your KoboThe Odyssey')
    expect((await kept(store)).books.find((b) => b.title === 'The Odyssey')?.gone).toBe('2026-12-28')
  })
  it('says so when it is another drive, and changes nothing', async () => {
    mine()
    await open()
    await read([Object.defineProperty(new File(['x'], 'a.txt'), 'webkitRelativePath', { value: 'USB/a.txt' })])
    expect(await screen.findByText(/doesn’t look like a Kobo/)).toBeTruthy()
  })
  it('keeps what you say of a book, and a book you forget can come back', async () => {
    mine()
    const store = memoryStore()
    await open({ store })
    await read(await kobo())
    await waitFor(async () => expect((await kept(store)).books.every((b) => b.bytes !== undefined)).toBe(true))
    await read(await kobo((t) => { t.content = t.content.filter((r) => r.Title !== 'The Odyssey') }))
    await waitFor(async () => expect((await kept(store)).books.some((b) => b.gone)).toBe(true))
    const odyssey = (await kept(store)).books.find((b) => b.gone)!
    await go(`#/book/${odyssey.id}`)
    await press('Loved it')
    fireEvent.change(screen.getByLabelText('Your thoughts on it'), { target: { value: 'Again, in ten years.' } })
    await waitFor(async () => expect((await kept(store)).books.find((b) => b.gone)?.mine).toMatchObject({ verdict: 'loved', note: 'Again, in ten years.' }))
    await press('Forget this book')
    await waitFor(async () => expect((await kept(store)).books.find((b) => b.id === odyssey.id)?.dropped).toBe(true))
    await press('Undo')
    await waitFor(async () => expect((await kept(store)).books.find((b) => b.id === odyssey.id)?.dropped).toBeUndefined())
  })
  it('does with the database alone, and says what is lost by it', async () => {
    mine()
    const store = memoryStore()
    await open({ store })
    await read([new File([(await koboDb(TABLES())) as BlobPart], 'KoboReader.sqlite')])
    expect(await screen.findByText(/except covers, lengths and subjects/)).toBeTruthy()
    expect((await kept(store)).books).toHaveLength(3)
  })
  it('sends what was said in the very moment another sending ends', async () => {
    mine()
    const { link, dbs } = fakeTables()
    // The lock of the tab, let go when the test says so: the sending is over by then, and nobody looks again.
    let letGo = () => {}
    let held = false
    const locks = { request: async (name: string, _: unknown, fn: () => Promise<void>) => { await fn(); if (name === 'marginalia:sync' && !held) { held = true; await new Promise<void>((r) => { letGo = r }) } } }
    const lock = vi.spyOn(navigator, 'locks', 'get').mockReturnValue(locks as unknown as LockManager)
    const store = memoryStore()
    await store.set(LIBRARY, { ...EMPTY, reading: { at: '2026-12-20T10:00:00.000Z', device: 'Kobo' }, books: [{ id: 'a', kobo: 'a', title: 'The Long Pier', author: 'Ana Weir', format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', tags: [], shelves: [], chapters: [], mine: {} }] } as unknown as Library)
    await open({ store, link })
    await waitFor(() => expect(held).toBe(true))
    await go('#/today/reading')
    await press('Set a goal')
    await press('Set the goal', screen.getByRole('dialog'))
    const said = () => [...dbs.values()][0].description[0]?.plain_text ?? ''
    expect(said()).not.toMatch(/Reading goal/)
    await act(async () => { letGo() })
    await waitFor(() => expect(said()).toMatch(/Reading goal/))
    lock.mockRestore()
  })
  it('goes to Notion and comes back on another device', async () => {
    mine()
    const { link, dbs } = fakeTables()
    const store = memoryStore()
    await open({ store, link })
    await read(await kobo())
    // A machine busy with the other tests takes its time over a whole sync.
    await waitFor(() => expect([...dbs.values()].map((d) => d.rows.length)).toEqual([3, 2, 0]), SLOW)
    await waitFor(async () => expect((await kept(store)).books.every((b) => b.notionId && !b.unsent)).toBe(true), SLOW)
    // The goal is one for every device.
    await go('#/today/reading')
    await press('Set a goal')
    const form = screen.getByRole('dialog')
    fireEvent.click(within(form).getByRole('radio', { name: 'Hours a week' }))
    await press('Set the goal', form)
    expect(page()).toContain('3 hours a week.')
    await waitFor(() => expect([...dbs.values()][0].description[0]?.plain_text ?? '').toMatch(/Reading goal: 3 hours a week/), SLOW)
    cleanup()
    await open({ link })
    await screen.findByRole('heading', { level: 1, name: 'You’re reading one book.' })
    expect(page()).toContain('3 hours a week.')
    await go('#/notes')
    expect(page()).toContain('Which ones were mine?')
  }, 60_000)
})

describe('Calibre', () => {
  /** A folder the browser was given, as much of one as the app asks of it. */
  const folder = (name: string, files: Record<string, File>) => ({ name, kind: 'directory', files, queryPermission: async () => 'granted', getFileHandle: async function (this: { files: Record<string, File> }, f: string) { if (!this.files[f]) throw new DOMException('', 'NotFoundError'); return { getFile: async () => this.files[f] } } })
  /** A handle goes into IndexedDB whole; a copy of this one would lose its functions. */
  const keepsHandles = (): KeyValueStore => {
    const [store, handles] = [memoryStore(), new Map<string, unknown>()]
    return { ...store, get: async <T,>(k: string) => (handles.has(k) ? (handles.get(k) as T) : store.get<T>(k)), set: async (k, v) => { if (k.startsWith('handle:')) handles.set(k, v); else await store.set(k, v) }, replace: async (d, p) => { d.forEach((k) => handles.delete(k)); await store.replace(d, p) } }
  }
  const file = async (change: (t: Record<string, Row[]>) => void = () => {}, at = 1) => { const t = CALIBRE(); change(t); return new File([(await koboDb(t)) as BlobPart], 'metadata.db', { lastModified: at }) }

  it('sorts the books on the Kobo, and follows a change in the library by itself', async () => {
    mine()
    const store = keepsHandles()
    await open({ store })
    await read(await kobo())
    await waitFor(async () => expect((await kept(store)).books.every((b) => b.bytes !== undefined)).toBe(true))
    const shelf = folder('My Books', { 'metadata.db': await file() })
    cleanup()
    vi.stubGlobal('showDirectoryPicker', async () => shelf)
    await open({ store })
    await go('#/calibre')
    await press('Choose the library')
    const only = await screen.findByRole('region', { name: 'In Calibre, not on the Kobo' })
    expect(words(only)).toContain('Strength to Love')
    expect(words(only)).not.toContain('Walden')
    expect(words(screen.getByRole('region', { name: 'Only on the Kobo' }))).toContain('Vol 01')
    await waitFor(async () => expect((await kept(store)).books.find((b) => b.title === 'Walden')).toMatchObject({ uuid: 'u-walden', tags: ['Nature', 'Essays'] }))
    // Changed in Calibre: seen at one look, read at the next.
    shelf.files['metadata.db'] = await file((t) => { t.tags[0].name = 'Philosophy'; t.books.pop() }, 2)
    for (let i = 0; i < 2; i++) await act(async () => { window.dispatchEvent(new Event('focus')); await new Promise((r) => setTimeout(r, 60)) })
    await waitFor(async () => expect((await kept(store)).books.find((b) => b.title === 'Walden')!.tags).toEqual(['Nature', 'Philosophy']))
    expect(page()).not.toContain('Strength to Love')
    // Its page leads to its own record there.
    await go(`#/book/${(await kept(store)).books.find((b) => b.title === 'Walden')!.id}`)
    await press('More about this book')
    expect(screen.getByRole('link', { name: 'Find Walden in Calibre' }).getAttribute('href')).toBe('calibre://show-book/My_Books/1')
  })
  it('compares nothing before the Kobo has been read', async () => {
    mine()
    vi.stubGlobal('showDirectoryPicker', async () => folder('My Books', { 'metadata.db': await file() }))
    await open({ store: keepsHandles() })
    await go('#/calibre')
    await press('Choose the library')
    expect(await screen.findByText(/Read your Kobo too/)).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'In Calibre, not on the Kobo' })).toBeNull()
  })
  it('refuses a folder that isn’t a library, and changes nothing', async () => {
    mine()
    const store = keepsHandles()
    await open({ store })
    vi.stubGlobal('showDirectoryPicker', async () => folder('Pictures', {}))
    await go('#/calibre')
    await press('Choose the library')
    expect(await screen.findByText(/That folder isn’t a Calibre library/)).toBeTruthy()
    expect(await store.get('calibre:library')).toBeUndefined()
  })
  it('never suggests or counts what is only there', async () => {
    await open()
    await go('#/calibre')
    expect(words(screen.getByRole('region', { name: 'In Calibre, not on the Kobo' }))).toContain('The Secret Garden')
    for (const at of ['today/reading', 'books', 'next', 'insights']) { await go(`#/${at}`); expect(page(), at).not.toContain('The Secret Garden') }
  })
})

describe('what needs a look', () => {
  const toDo = () => screen.getByRole('region', { name: /^To look at/ })
  it('lists each book once, leads there from Reading, and leaves it be once you say it is fine', async () => {
    await open()
    await go('#/today/news')
    expect(words(screen.getByRole('region', { name: 'To do' }))).toContain('6 books have something missing or wrong')
    fireEvent.click(screen.getByRole('link', { name: 'Open your to-do list' }))
    await go('#/todo')
    expect(toDo().querySelectorAll('[data-book]')).toHaveLength(8)
    await press('Essays is fine as it is', toDo())
    await waitFor(() => expect(toDo().querySelectorAll('[data-book]')).toHaveLength(7))
    await press('Show the 1 you said is fine')
    await press('Warn me again about Essays')
    await waitFor(() => expect(toDo().querySelectorAll('[data-book]')).toHaveLength(8))
  })
  it('puts it on the list, hands it over in one message, and takes it off again', async () => {
    await open()
    await go('#/todo')
    await act(async () => { fireEvent.click(within(toDo()).getAllByRole('button', { name: /^Put all \d on the list$/ })[0]) })
    await press('Put scan_0417 final on the list')
    await press('Copy for the skill')
    await waitFor(() => expect(copied).not.toBe(''))
    expect(copied).toMatch(/^Use the book-library skill for this\./)
    expect(copied).toMatch(/scan_0417 final\n {3}format: EPUB\n {3}fix: title, author, sort, year, about/)
    await press(/scan_0417 final/, screen.getByRole('region', { name: /^Ready for the skill/ }))
    await press('Take it off the list')
    await waitFor(() => expect(words(toDo())).toContain('scan_0417 final'))
  })
  it('shows the check-up on the book’s own page, and fills in there what needs no skill', async () => {
    await open()
    await go('#/todo')
    await press('Fill it in for Why We Sleep')
    expect(await screen.findByRole('dialog', { name: 'Edit details' })).toBeTruthy()
    await press('Cancel')
    await press(/^Essays ?Michel/, toDo())
    const own = await screen.findByRole('region', { name: /^What needs a look/ })
    expect(words(own)).toMatch(/No description in English.*The other 10 checks passed/)
    await press('It’s fine, don’t warn me', own)
    await waitFor(() => expect(screen.queryByRole('region', { name: /^What needs a look/ })).toBeNull())
  })
  it('names the book that is in no collection, and leaves that to you', async () => {
    await open()
    await go('#/todo')
    const kind = screen.getByRole('heading', { name: /^Not in a collection/ }).parentElement!.parentElement!
    expect(words(kind)).toMatch(/Why We Sleep.*It’s in none of your collections/)
    expect(words(kind)).toMatch(/Only you can do this, on the Kobo/)
    expect(within(kind).queryByRole('button', { name: /on the list$/ })).toBeNull()
  })
})
describe('what you thought of them', () => {
  const some = (n: number): Library => ({ ...EMPTY, books: Array.from({ length: n }, (_, i) => ({ id: `r${i}`, kobo: `r${i}`, title: `Read ${i}`, author: `Ann ${i}`, tags: ['Fiction', 'Science fiction'], shelves: [], format: 'EPUB' as const, status: 'finished' as const, percent: 100, secsRead: 9000, added: '2025-01-01', finished: `2026-0${i + 1}-10`, mine: {} })) as unknown as Library['books'] })
  const home = async (lib: Library) => { mine(); const store = memoryStore(); await store.set(LIBRARY, lib); await open({ store }); return store }
  it('asks about one just finished, and takes one tap for it', async () => {
    const lib = some(4)
    lib.books[3].finished = '2026-12-20'
    const store = await home(lib)
    await go('#/today/news')
    const ask = await screen.findByRole('region', { name: 'How was it?' })
    expect(words(ask)).toMatch(/Read 3/)
    await press('Loved it', ask)
    await waitFor(async () => expect((await kept(store)).books[3].mine.verdict).toBe('loved'))
    // And then about the rest, all in one go.
    expect(words(await screen.findByRole('region', { name: 'How were they?' }))).toMatch(/You’ve finished 3 books/)
    await press('Not now')
    expect(screen.queryByRole('region', { name: /^How w(as|ere)/ })).toBeNull()
  })
  it('goes through them one tap each, latest first, and back along the line', async () => {
    const store = await home(some(3))
    await go('#/rate')
    const now_ = () => words(screen.getByRole('heading', { level: 2 }))
    expect(now_()).toBe('Read 2')
    expect(page()).toMatch(/1 of 3/)
    await press('Loved it')
    expect(now_()).toBe('Read 1')
    await press('Liked it')
    await press('The one before')
    await press('So-so')
    expect(now_()).toBe('Read 0')
    await press('Skip it')
    expect(page()).toMatch(/2 books rated. You skipped 1/)
    await waitFor(async () => expect((await kept(store)).books.map((b) => b.mine.verdict)).toEqual([undefined, 'so-so', 'loved']))
    await press('Go through the one you skipped')
    expect(now_()).toBe('Read 0')
  })
})
describe('your collections', () => {
  it('stand each under its own name, a book in two of them in both', async () => {
    await open()
    await go('#/books')
    await press('By collection')
    const of = (name: string) => screen.getByRole('region', { name })
    expect(words(of('Always here'))).toMatch(/Walden/)
    expect(words(of('Out of doors'))).toMatch(/Walden/)
    expect(words(of('In no collection'))).toMatch(/Why We Sleep/)
    const all = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label')).filter(Boolean)
    expect(all.at(-1)).toBe('In no collection')
    await press(/^Walden/, of('Always here'))
    await press('The collection Out of doors')
    await screen.findByRole('region', { name: 'Out of doors' })
    expect(screen.queryByRole('region', { name: 'Always here' })).toBeNull()
  })
})

describe('reading a passage again', () => {
  it('brings one at a time and nothing else', async () => {
    await open()
    await go('#/again')
    const one = () => { const all = document.querySelectorAll('blockquote'); expect(all).toHaveLength(1); return all[0].textContent }
    const first = one()
    await press('Show another')
    expect(one()).not.toBe(first)
  })
})

describe('choosing', () => {
  it('has the authors enjoyed, each closed until asked, and neither genres never tried nor first lines', async () => {
    await open()
    await go('#/next/find')
    const part = screen.getByRole('region', { name: 'Authors you enjoyed' })
    expect(part.querySelectorAll('[data-book], img')).toHaveLength(0)
    const row = within(part).getAllByRole('button', { expanded: false })[0]
    await act(async () => { row.click() })
    expect(row.parentElement!.querySelectorAll('[data-book]').length).toBeGreaterThan(0)
    // The owner had both taken out of here (2026-12-31).
    expect(screen.queryByRole('region', { name: /Genres|First lines/ })).toBeNull()
  })
  it('shows how a book begins and what is worth knowing, and puts it on the pile', async () => {
    await open()
    await go('#/next')
    await press('Look inside The Sign of the Four', screen.getByRole('heading', { name: 'The Sign of the Four' }).closest('li')!)
    const box = await screen.findByRole('dialog')
    expect(words(box)).toContain('Sherlock Holmes took his bottle')
    expect(words(box)).toMatch(/\d+ pages, about/)
    await press('Add to your pile', box)
    expect(words(screen.getByRole('region', { name: 'Your pile' }))).toContain('The Sign of the Four')
  })
  it('keeps a list of books to find, and says when you have one already', async () => {
    await open()
    await go('#/next/find')
    await press('Add a book')
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Walden' } })
    expect(page()).toContain('You already have Walden')
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Fiasco' } })
    fireEvent.change(screen.getByLabelText('Author'), { target: { value: 'Stanisław Lem' } })
    await press('Save')
    const list = screen.getByRole('region', { name: 'Books to find' })
    expect(words(list)).toContain('Fiasco')
    await press('Take Fiasco off your list', list)
    expect(words(list)).not.toContain('Fiasco')
    await press('Undo')
    await waitFor(() => expect(words(list)).toContain('Fiasco'))
  })
  it('ticks off what was wanted once it is on the Kobo', async () => {
    mine()
    const store = memoryStore({ [LIBRARY]: { books: [], notes: [], wants: [{ id: 'w1', title: 'Walden', author: 'Henry David Thoreau', on: '2026-12-01' }], reading: null, past: [] } })
    await open({ store })
    await read(await kobo())
    await waitFor(async () => expect((await kept(store)).wants[0].found).toBe('2026-12-28'))
  })
  it('takes a book shared from another app, once', async () => {
    history.replaceState(null, '', '/marginalia-react.html?text=Piranesi%20by%20Susanna%20Clarke%20https%3A%2F%2Fexample.org%2Fp')
    await open()
    expect(await screen.findByLabelText('Title')).toHaveProperty('value', 'Piranesi')
    expect(screen.getByLabelText('Author')).toHaveProperty('value', 'Susanna Clarke')
    expect(location.search).toBe('')
    // It goes on your own list, and not in the example.
    await waitFor(() => expect(page()).not.toContain('You’re looking at a demo'))
    await press('Save')
    await waitFor(() => expect(words(screen.getByRole('region', { name: 'Books to find' }))).toContain('Susanna Clarke'))
  })
})

describe('new ways to choose', () => {
  it('shows one opening at a time, with nobody’s name on it until you ask', async () => {
    await open()
    await go('#/next')
    expect(screen.getByRole('link', { name: 'Pick by first lines' }).getAttribute('href')).toBe('#/lines')
    await go('#/lines')
    await screen.findByRole('heading', { level: 1, name: 'First lines' })
    const text = () => document.querySelector('main [class*="beginning"]')!.textContent
    const first = text()
    expect(screen.queryByRole('button', { name: 'Look inside' })).toBeNull()
    await press('Which book is it?')
    // It stays there when it goes on the pile, and after a look at its page.
    await press('Add to your pile')
    expect(text()).toBe(first)
    expect(screen.getByRole('button', { name: 'On your pile' })).toBeTruthy()
    await go('#/books')
    await go('#/lines')
    expect(text()).toBe(first)
    await press('Another opening')
    expect(text()).not.toBe(first)
    expect(screen.getByRole('button', { name: 'Which book is it?' })).toBeTruthy()
  })
  it('goes from a prize to its winners, sifted by whether you have them, and puts them on the list to find', async () => {
    await open()
    await go('#/next/find')
    const part = await screen.findByRole('region', { name: 'Prize winners' })
    expect(words(part)).toMatch(/\d+ read · \d+ on your Kobo · \d+ you don’t have/)
    await press(/^See the winners/, part)
    await screen.findByRole('heading', { level: 1, name: 'Prize winners' })
    await act(async () => { fireEvent.change(screen.getByRole('combobox', { name: 'Winners of' }), { target: { value: 'booker' } }) })
    await screen.findByRole('heading', { level: 1, name: 'Booker Prize' })
    expect(location.hash).toBe('#/prizes/booker')
    expect(page()).not.toMatch(/Hugo Award for Best Novel\d/)
    // Another prize from the menu, with the books right under it, and all of them again.
    const choose = async (value: string) => { await act(async () => { fireEvent.change(screen.getByRole('combobox', { name: 'Winners of' }), { target: { value } }) }) }
    await choose('nebula')
    await screen.findByRole('heading', { level: 1, name: 'Nebula Award for Best Novel' })
    expect(page()).toMatch(/62 winners/)
    await press('Clear all')
    await screen.findByRole('heading', { level: 1, name: 'Prize winners' })
    expect(location.hash).toBe('#/prizes')
    await choose('booker')
    await press(/^Don’t have/)
    expect(page()).toMatch(/winners/)
    const add = (await screen.findAllByRole('button', { name: /^Add .* to your books to find$/ }))[0]
    const title = add.getAttribute('aria-label')!.replace(/^Add (.*) to your books to find$/, '$1')
    await act(async () => { fireEvent.click(add) })
    expect(words(add)).toMatch(/Added/)
    await press('See the list')
    const list = await screen.findByRole('region', { name: 'Books to find' })
    expect(words(list)).toContain(title)
    expect(words(list)).toMatch(/Won the Booker Prize, \d{4}/)
  })
  it('says of an author what you read, what is there and what to look for, each time', async () => {
    await open()
    await go('#/next/find')
    const part = await screen.findByRole('region', { name: 'Authors you enjoyed' })
    await press(/^Stanisław Lem/, part)
    expect(words(part)).toMatch(/You’ve read.*Solaris.*On your Kobo, not read.*To look for.*The Cyberiad/)
    await press('Add The Invincible to your books to find', part)
    expect(words(screen.getByRole('region', { name: 'Books to find' }))).toContain('The Invincible')
  })
  it('asks what an author you open wrote, by itself, and says so when there is nothing on the Kobo', async () => {
    mine()
    const store = memoryStore()
    await store.set(LIBRARY, { ...EMPTY, reading: { on: '2026-12-20', name: 'Kobo' }, books: [{ id: 'a', kobo: 'a', title: 'Solaris', author: 'Stanisław Lem', format: 'EPUB', status: 'finished', percent: 100, finished: '2026-03-01', secsRead: 9000, added: '2026-01-01', tags: [], shelves: [], chapters: [], mine: { verdict: 'loved' } }] } as unknown as Library)
    const asked: string[] = []
    const doc = (title: string) => ({ key: title, title, author_name: ['Stanisław Lem'], first_publish_year: 1970, edition_count: 5, language: ['eng'] })
    const fetch = (async (u: string) => { asked.push(u); return new Response(JSON.stringify({ docs: [doc('Solaris'), doc('Fiasco'), doc('Eden')] })) }) as typeof globalThis.fetch
    await open({ store, asking: { fetch, wait: async () => {} } })
    await go('#/next/find')
    const part = await screen.findByRole('region', { name: 'Authors you enjoyed' })
    expect(asked).toHaveLength(0)
    await press(/^Stanisław Lem/, part)
    await within(part).findByRole('button', { name: 'Add Fiasco to your books to find' })
    expect(words(part)).toMatch(/You’ve readSolaris.*Nothing else of theirs is there\.To look for/)
    // What else they wrote, whether they are alive, and what is new.
    expect(asked).toHaveLength(3)
    // And their other book's page says the same, without asking again.
    await go('#/book/a')
    const more = await screen.findByRole('region', { name: 'More by Stanisław Lem' })
    await press('Add Eden to your books to find', more)
    expect((await kept(store)).wants.map((w) => w.title)).toEqual(['Eden'])
    expect(asked).toHaveLength(3)
  })
  it('looks for what is new by the authors you enjoyed, once you ask, with a way onto the list', async () => {
    mine()
    const store = memoryStore()
    await store.set(LIBRARY, { ...EMPTY, reading: { on: '2026-12-20', name: 'Kobo' }, books: [{ id: 'a', kobo: 'a', title: 'The Long Pier', author: 'Ana Weir', format: 'EPUB', status: 'finished', percent: 100, finished: '2026-03-01', secsRead: 9000, added: '2026-01-01', tags: [], shelves: [], chapters: [], mine: { verdict: 'loved' } }] } as unknown as Library)
    const doc = (title: string, year: number) => ({ key: title, title, author_name: ['Ana Weir'], author_key: ['A1'], first_publish_year: year, edition_count: 5, language: ['eng'] })
    const asked: string[] = []
    const fetch = (async (u: string) => { asked.push(u); return new Response(JSON.stringify({ docs: /authors/.test(u) ? [{ name: 'Ana Weir', work_count: 3 }] : [doc('The Long Pier', 2017), doc('Harbour Lights', 2026)] })) }) as typeof globalThis.fetch
    await open({ store, asking: { fetch, wait: async () => {} } })
    await go('#/next/find')
    const part = await screen.findByRole('region', { name: 'Authors you enjoyed' })
    expect(asked).toHaveLength(0)
    await press('Look them up on Open Library', part)
    await press('Add Harbour Lights to your books to find', part)
    expect(words(part)).toMatch(/Ana Weir.*You loved The Long Pier.*Harbour Lights.*Published in 2026/)
    expect((await kept(store)).wants).toMatchObject([{ title: 'Harbour Lights', author: 'Ana Weir', why: 'By an author you enjoyed, published in 2026' }])
  })
  it('finds what is new by itself, on whatever page you are, and says so on the front page until you hide it', async () => {
    mine()
    localStorage.setItem('marginalia:settings', JSON.stringify({ askLibrary: true }))
    const store = memoryStore()
    await store.set(LIBRARY, { ...EMPTY, reading: { at: '2026-12-01T10:00:00Z', device: 'Kobo' }, books: [{ id: 'a', kobo: 'a', title: 'The Long Pier', author: 'Ana Weir', format: 'EPUB', status: 'finished', percent: 100, finished: '2026-03-01', secsRead: 9000, added: '2026-01-01', tags: [], shelves: [], mine: { verdict: 'loved' }, gone: null, hasCover: false }] } as unknown as Library)
    const doc = (title: string, year: number) => ({ key: title, title, author_name: ['Ana Weir'], author_key: ['A1'], first_publish_year: year, edition_count: 5, language: ['eng'] })
    const fetch = (async (u: string) => new Response(JSON.stringify({ docs: /authors/.test(u) ? [{ name: 'Ana Weir', work_count: 3 }] : [doc('The Long Pier', 2017), doc('Harbour Lights', 2026)] }))) as typeof globalThis.fetch
    await open({ store, asking: { fetch, wait: async () => {} } })
    // In a section of its own, which says that you don't have it: under "new" it was taken for one on the Kobo.
    await press(/^What’s new/)
    const part = await screen.findByRole('region', { name: 'Recently published' })
    expect(words(part)).toMatch(/You don’t have it on your Kobo\. Add puts a book on your books to find.*Harbour Lights/)
    // Four weeks without the Kobo: that is said as well.
    expect(words(screen.getByRole('region', { name: 'What’s new' }))).toContain('The Kobo was last read on 1 December. Connect it to bring this up to date.')
    await press('Add Harbour Lights to your books to find', part)
    expect((await kept(store)).wants).toMatchObject([{ title: 'Harbour Lights', why: 'By an author you enjoyed, published in 2026' }])
    await press('Hide this', part)
    expect(page()).not.toContain('Harbour Lights')
  })
  it('leads from Recently published to the authors in Next, with as many books there as it says', async () => {
    mine()
    const names = ['Ada Ash', 'Ben Birch', 'Cy Cedar', 'Di Dale', 'Ed Elm', 'Flo Fir', 'Gus Gorse']
    const store = memoryStore()
    await store.set(LIBRARY, { ...EMPTY, reading: { at: '2026-12-20T10:00:00Z', device: 'Kobo' }, books: names.map((author, i) => ({ id: `b${i}`, kobo: `b${i}`, title: `Old ${i}`, author, format: 'EPUB', status: 'finished', percent: 100, finished: '2026-03-01', secsRead: 9000, added: '2026-01-01', tags: [], shelves: [], mine: {}, gone: null, hasCover: false })) } as unknown as Library)
    const idea = (author: string, title: string) => ({ key: title, title, author, year: 2026 })
    await store.set('fresh', Object.fromEntries(names.map((n, i) => [n, { on: '2026-12-28', of: i ? [idea(n, `New ${i}`)] : ['One', 'Two', 'Three'].map((x) => idea(n, `New ${x}`)) }])))
    const seen: string[] = []
    Element.prototype.scrollIntoView = function (this: Element) { seen.push(this.querySelector('h2')?.textContent ?? '') }
    try {
      await open({ store })
      await press(/^What’s new/)
      await press('See all 9', await screen.findByRole('region', { name: 'Recently published' }))
      const part = await screen.findByRole('region', { name: 'Authors you enjoyed' })
      expect(location.hash).toBe('#/next/find')
      expect(seen).toEqual(['Authors you enjoyed'])
      expect(within(part).getAllByRole('button', { name: /^Add New/ })).toHaveLength(9)
      // On an ordinary visit it starts short again.
      await go('#/today/news')
      await go('#/next/find')
      expect(within(await screen.findByRole('region', { name: 'Authors you enjoyed' })).getAllByRole('button', { name: /^Add New/ }).length).toBeLessThan(9)
    } finally { delete (Element.prototype as Partial<Element>).scrollIntoView }
  })
  it('leads from New in Calibre to the books that are only there, all of them', async () => {
    mine()
    const store = memoryStore()
    await store.set(LIBRARY, { ...EMPTY, reading: { at: '2026-12-20T10:00:00Z', device: 'Kobo' }, books: [{ id: 'a', kobo: 'a', title: 'The Long Pier', author: 'Ana Weir', format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', tags: [], shelves: [], mine: {}, gone: null, hasCover: false }] } as unknown as Library)
    await store.set('calibre:library', { sig: '1', name: 'Shelf', at: '2026-12-28T10:00:00Z', books: Array.from({ length: 45 }, (_, id) => ({ id, uuid: `u${id}`, title: `Arrival ${id}`, author: `Writer ${id}`, tags: [], added: id < 40 ? '2026-12-20' : '2026-03-01' })) })
    const seen: string[] = []
    Element.prototype.scrollIntoView = function (this: Element) { seen.push(this.querySelector('h2')?.textContent ?? '') }
    try {
      await open({ store })
      await press(/^What’s new/)
      await press('See all 40', await screen.findByRole('region', { name: 'New in Calibre' }))
      const part = await screen.findByRole('region', { name: 'In Calibre, not on the Kobo' })
      expect(location.hash).toBe('#/calibre')
      expect(seen).toEqual(['In Calibre, not on the Kobo'])
      expect(words(part).match(/Arrival \d+/g)).toHaveLength(40)
    } finally { delete (Element.prototype as Partial<Element>).scrollIntoView }
  })
  it('looks for new books on a phone too, whose books were looked up on the computer, unless you switched it off there', async () => {
    const books = [{ id: 'a', kobo: 'a', title: 'The Long Pier', author: 'Ana Weir', format: 'EPUB', status: 'finished', percent: 100, finished: '2026-03-01', secsRead: 9000, added: '2026-01-01', tags: [], shelves: [], mine: {}, gone: null, hasCover: false, asked: { on: '2026-12-01', key: 'k', year: 2017 } }]
    const asks = async (settings: object) => {
      mine()
      localStorage.setItem('marginalia:settings', JSON.stringify(settings))
      const store = memoryStore()
      await store.set(LIBRARY, { ...EMPTY, elsewhere: { at: '2026-12-27T10:00:00Z' }, books } as unknown as Library)
      await open({ store, asking: { fetch: (async () => new Response('{"docs":[]}')) as typeof globalThis.fetch, wait: async () => {} } })
      return () => JSON.parse(localStorage.getItem('marginalia:settings')!).askLibrary
    }
    const on = await asks({ askLibrary: false })
    await waitFor(() => expect(on()).toBe(true))
    cleanup()
    expect((await asks({ askLibrary: false, askSaid: true }))()).toBe(false)
  })
  it('has two halves with an address each, and comes back to the one you were in', async () => {
    await open()
    await go('#/next')
    expect(location.hash).toBe('#/next/kobo')
    expect(screen.queryByRole('region', { name: 'Books to find' })).toBeNull()
    await press('To look for')
    expect(location.hash).toBe('#/next/find')
    expect(screen.getAllByRole('region').map((x) => words(x.querySelector('h2')!))).toEqual(['Books to find', 'Prize winners', 'Authors you enjoyed'])
    // Who has a new book stands first, with a way onto the list that needs no other press.
    const part = screen.getByRole('region', { name: 'Authors you enjoyed' })
    expect(words(part.querySelector('li')!)).toMatch(/^George Saunders.*Vigil.*Published in 2026.*Add/)
    await press('Add Vigil to your books to find', part)
    await go('#/books')
    await go('#/next')
    expect(location.hash).toBe('#/next/find')
    expect(words(screen.getByRole('region', { name: 'Books to find' }))).toContain('Vigil')
    await press('On your Kobo')
    expect(page()).toMatch(/\d+ books fit/)
  })
  it('sets a goal, says how far you are, and takes it back with Undo', async () => {
    await open()
    const part = await screen.findByRole('region', { name: 'Your reading goal' })
    expect(words(part)).toMatch(/\d+ of 15 books in 2026/)
    await press('Change your goal', part)
    await press('Remove the goal', screen.getByRole('dialog'))
    await screen.findByRole('region', { name: 'A reading goal' })
    await press('Undo')
    expect(words(await screen.findByRole('region', { name: 'Your reading goal' }))).toMatch(/of 15 books/)
  })
  it('puts a few winners on the list in one go, and takes them off again', async () => {
    mine()
    const store = memoryStore()
    await store.set(LIBRARY, { ...EMPTY, reading: { on: '2026-12-20', name: 'Kobo' }, books: [{ id: 'a', kobo: 'a', title: 'Solaris', author: 'Stanisław Lem', format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', tags: [], shelves: [], chapters: [], mine: {} }] } as unknown as Library)
    sessionStorage.clear()
    await open({ store })
    await go('#/prizes')
    await press(/^Don’t have/)
    await act(async () => { fireEvent.change(screen.getByRole('searchbox', { name: 'Find a winner' }), { target: { value: 'atwood' } }) })
    await press('Add all 2 to your list')
    expect((await kept(store)).wants.filter((w) => !w.dropped).map((w) => w.title).sort()).toEqual(['The Blind Assassin', 'The Testaments'])
    await press('Undo')
    await waitFor(async () => expect((await kept(store)).wants.filter((w) => !w.dropped)).toEqual([]))
  })
  it('forgets a wish nothing on the Kobo can meet any more', async () => {
    sessionStorage.setItem('marginalia:visit', JSON.stringify({ wish: { shelf: 'A collection long gone', genre: 'No such genre' } }))
    await open()
    await go('#/next')
    expect(page()).toMatch(/\d+ books fit/)
  })
  it('takes a genre from Insights to Next', async () => {
    await open()
    await go('#/insights')
    const part = await screen.findByRole('region', { name: 'Your interests' })
    for (const b of within(part).getAllByRole('button', { expanded: false })) { await act(async () => { fireEvent.click(b) }); if (within(part).queryByRole('button', { name: 'Find another one to read' })) break }
    await press('Find another one to read', part)
    await screen.findByRole('heading', { level: 1, name: 'Next' })
    expect(page()).toMatch(/book fits|books fit/)
    expect(screen.getByRole('button', { name: /Clear/ })).toBeTruthy()
  })
  it('says on the page of a book you read what is like it', async () => {
    await open()
    await go('#/books')
    fireEvent.click((await screen.findAllByRole('button', { name: /^Solaris/ }))[0])
    const part = await screen.findByRole('region', { name: 'More like this' })
    expect(words(part)).toMatch(/On your Kobo, not started/)
    expect(words(part)).toMatch(/Roadside Picnic/)
  })
})

describe('insights', () => {
  it('says what was read, month by month and by genre, and nothing of what is still to be read', async () => {
    await open()
    await go('#/insights')
    expect(page()).toMatch(/\d+ books? finished in 2026/)
    // What you are reading now is Today's. Here are only those you haven't opened for long.
    expect(screen.queryByRole('region', { name: 'What you’re reading' })).toBeNull()
    const left = screen.getByRole('region', { name: 'Not opened in a while' })
    expect(left.textContent).toMatch(/Last opened \d+ \w+/)
    expect(left.textContent).not.toContain('Moby-Dick')
    const interests = screen.getByRole('region', { name: 'Your interests' })
    expect(within(interests).getAllByRole('button', { name: /\d+ books?/ }).length).toBeGreaterThan(5)
    expect(page()).not.toMatch(/still to read|unread|books? waiting/)
    await press('form', interests)
    const row = within(interests).getByRole('button', { name: /^Essays/ })
    await act(async () => { row.click() })
    // As many books under it as it says, and none before you ask.
    expect(row.parentElement!.querySelectorAll('[data-book]')).toHaveLength(Number(/(\d+) books?/.exec(row.getAttribute('aria-label') ?? row.textContent!)![1]))
    await act(async () => { row.click() })
    expect(row.parentElement!.querySelectorAll('[data-book]')).toHaveLength(0)
    // What looks ahead is in Next, and only there.
    expect(page()).not.toMatch(/came back to|haven’t tried|authors you enjoyed/)
  })
})

describe('the books you loved', () => {
  it('are one press away in Books, and not shown a second time', async () => {
    await open()
    await go('#/insights')
    const part = await screen.findByRole('region', { name: 'Your taste' })
    expect(part.querySelectorAll('[data-book]')).toHaveLength(0)
    const go_ = within(part).getByRole('button', { name: /^See the \d+ books you loved$/ })
    const n = /\d+/.exec(words(go_))![0]
    await act(async () => { go_.click() })
    expect(location.hash).toBe('#/books')
    expect(page()).toContain(`${n} books`)
  })
})

describe('what you finished', () => {
  it('shows a month’s books when it is pressed, and all of them again', async () => {
    await open()
    await go('#/insights')
    const part = screen.getByRole('region', { name: 'Books you’ve finished' })
    const covers = () => part.querySelectorAll('[data-book]').length
    const all = covers()
    const month = within(part).getByRole('button', { name: /^February 2026: 3 books/ })
    await act(async () => { month.click() })
    expect(covers()).toBe(3)
    await act(async () => { month.click() })
    expect(covers()).toBe(all)
    await press('2025', part)
    expect(words(part)).toMatch(/You finished \d+ books in 2025\./)
  })
})

describe('finding your way', () => {
  it('hands the keyboard to the page that opened', async () => {
    await open()
    const b = await screen.findByRole('button', { name: /^Moby-Dick ?Herman/ })
    b.focus()
    await press(/^Moby-Dick ?Herman/)
    await screen.findByRole('button', { name: 'Edit details' })
    expect(document.activeElement).toBe(screen.getByRole('main'))
  })
  it('filters, opens a book, steps to the next and comes back', async () => {
    await open()
    await go('#/books')
    await press('Filters')
    fireEvent.change(screen.getByLabelText('Form'), { target: { value: 'Essays' } })
    const n = Number(/(\d+) books/.exec(page())![1])
    expect(n).toBeGreaterThan(1)
    const cards = document.querySelectorAll<HTMLElement>('main button[data-book]')
    expect(cards).toHaveLength(n)
    await act(async () => { cards[0].click() })
    await waitFor(() => expect(page()).toContain(`1 of ${n}`))
    await press('The next book')
    await waitFor(() => expect(page()).toContain(`2 of ${n}`))
  })
  it('corrects what the app got wrong, and leaves alone what it got right', async () => {
    const store = memoryStore()
    await open({ store })
    await press(/^Moby-Dick ?Herman/)
    await press('Edit details')
    const box = screen.getByRole('dialog')
    fireEvent.change(within(box).getByLabelText('Form'), { target: { value: 'Non-fiction' } })
    await press('Save', box)
    await waitFor(() => expect(within(screen.getByRole('main')).getByRole('button', { name: 'Non-fiction' })).toBeTruthy())
    const b = (await store.get<Library>('demo-library'))!.books.find((x) => x.title === 'Moby-Dick')!
    expect(b.mine.type).toBe('Non-fiction')
    expect(b.mine.genres).toBeUndefined()
    expect(b.mine.year).toBeUndefined()
  })
  it('sets an author’s other books the same, when asked', async () => {
    const store = memoryStore()
    await open({ store })
    const books = async () => (await store.get<Library>('demo-library'))!.books
    const lem = (await books()).find((b) => b.title === 'Solaris')!
    await go(`#/book/${lem.id}`)
    await press('Edit details')
    const box = screen.getByRole('dialog')
    await press('Philosophy', box)
    fireEvent.click(within(box).getByLabelText(/^Use the same for the other book/))
    await press('Save', box)
    await waitFor(async () => expect((await books()).filter((b) => b.author === lem.author).every((b) => b.mine.genres?.includes('Philosophy'))).toBe(true))
  })
  it('doesn’t suggest what is already on your pile', async () => {
    await open()
    await go('#/next')
    const put = async (n: number) => act(async () => { fireEvent.click(screen.getAllByRole('button', { name: /^Add .* to your pile$/ })[n]) })
    const title = words(screen.getAllByRole('heading', { level: 2 })[0])
    await put(0)
    // It stays while you look; the next time you come, it is only on the pile.
    expect(words(screen.getAllByRole('heading', { level: 2 })[0])).toBe(title)
    await go('#/books')
    await go('#/next')
    expect(words(screen.getByRole('region', { name: 'Your pile' }))).toContain(title)
    expect(screen.getAllByRole('heading', { level: 2 }).slice(0, 3).map(words)).not.toContain(title)
  })
  it('deals three, each with its reasons, and three others', async () => {
    await open()
    await go('#/next')
    const titles = () => screen.getAllByRole('heading', { level: 2 }).slice(0, 3).map(words)
    const first = titles()
    expect(first).toHaveLength(3)
    // Putting one on the pile leaves the others where they are.
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: /^Add .* to your pile$/ })[0]) })
    expect(titles()).toEqual(first)
    await press('Show three others')
    expect(titles().some((t) => first.includes(t))).toBe(false)
    fireEvent.change(screen.getByLabelText('I’d like'), { target: { value: 'pictures' } })
    expect(page()).toMatch(/Manga/)
  })
  it('adds a later thought to a note, stars it and copies it with where it is from', async () => {
    const store = memoryStore()
    await open({ store })
    await go('#/notes')
    fireEvent.change(screen.getByLabelText('Find a note'), { target: { value: 'true places' } })
    const note = screen.getByRole('article')
    await press('Add a thought', note)
    fireEvent.change(within(note).getByLabelText('What do you think of it now?'), { target: { value: 'Still true.' } })
    await press('Save', note)
    expect(words(note)).toContain('Still true.')
    await press('Copy this note', note)
    await waitFor(() => expect(copied).toContain('Moby-Dick'))
    expect(copied).toContain('Still true.')
  })
})
