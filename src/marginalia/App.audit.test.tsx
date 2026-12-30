// @vitest-environment happy-dom
/** The whole app under what the audit of 2026-12-30 tried on it (MARGINALIA_AUDIT.md): broken sync, a full disk, odd backups. */
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeTables } from '../shared/fakeNotionTables'
import { memoryStore, type KeyValueStore } from '../shared/kvStore'
import App from './App'
import { TABLES, koboDb, type Row } from './lib/fixtures/koboDb'
import { book } from './lib/fixtures/epub'
import { readKobo } from './lib/kobo'
import { mergeReading } from './lib/merge'
import { EMPTY, type Library } from './domain'
import { LIBRARY, parseBackup, fileOf } from './store/backup'
vi.mock('../shared/photo', async (o) => ({ ...(await o<object>()), resizePhoto: async (b: Blob) => b }))
configure({ asyncUtilTimeout: 5000 }); vi.setConfig({ testTimeout: 20000 })
const now = () => new Date('2026-12-28T12:00:00')
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); location.hash = ''; localStorage.setItem('marginalia:showing', '"mine"'); vi.stubGlobal('fetch', async () => new Response(null, { status: 404 })); URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {} })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
const lib = async (n = 20, change: (t: Record<string, Row[]>) => void = () => {}, was: Library = EMPTY) => { const t = TABLES(); change(t); return mergeReading(was, { device: 'Kobo', kobo: await readKobo(await koboDb(t)), calibre: [], starts: {} }, new Date(2026, 11, n, 12)).library }
const open = async (store: KeyValueStore, link?: any) => { render(<App store={store} now={now} link={link} />); await screen.findByRole('heading', { level: 1 }) }
const kept = async (s: KeyValueStore) => (await s.get<Library>(LIBRARY))!
const idle = (s: KeyValueStore) => waitFor(async () => { const l = await kept(s); expect([...l.books, ...l.notes].some((x) => x.unsent)).toBe(false) })

describe('sync in the app', () => {
  it('stopped halfway by an error, it goes on and makes nothing twice', async () => {
    const fake = fakeTables(); const s = memoryStore({ [LIBRARY]: await lib() }); let n = 0
    fake.refuseWhen((p) => (p === 'pages' && ++n === 3 ? 502 : null))
    await open(s, fake.link); await waitFor(() => expect(document.body.textContent).toContain('Can’t reach Notion'))
    cleanup(); await open(s, fake.link); await idle(s)
    expect([fake.rows(/Books/).length, fake.rows(/Notes/).length]).toEqual([3, 2])
  })
  it('a book row deleted in Notion takes its notes along to the new one', async () => {
    const fake = fakeTables(); const s = memoryStore({ [LIBRARY]: await lib() })
    await open(s, fake.link); await idle(s); cleanup()
    const w = fake.rows(/Books/).findIndex((r) => r.properties.Name.title[0].text.content === 'Walden'); fake.rows(/Books/).splice(w, 1)
    await open(s, fake.link); await waitFor(() => expect(fake.rows(/Books/)).toHaveLength(3)); await idle(s); await new Promise((r) => setTimeout(r, 300))
    const id = fake.rows(/Books/).find((r) => r.properties.Name.title[0].text.content === 'Walden').id
    expect(fake.rows(/Notes/).map((r) => r.properties.Book.relation[0].id)).toEqual([id, id])
  })
  it('two rows of one book become one, with what you said of it', async () => {
    const fake = fakeTables(); const s = memoryStore({ [LIBRARY]: await lib() })
    await open(s, fake.link); await idle(s); cleanup()
    const w = fake.rows(/Books/).find((r) => r.properties.Name.title[0].text.content === 'Walden')
    const twin = structuredClone(w); twin.id = 'aaa-twin'; twin.properties.Verdict = { select: { name: 'Loved it' } }; fake.rows(/Books/).push(twin)
    await open(s, fake.link); await new Promise((r) => setTimeout(r, 600))
    expect((await kept(s)).books.find((b) => b.title === 'Walden')!.mine.verdict).toBe('loved')
    expect(fake.rows(/Books/)).toHaveLength(3)
  })
  it('the databases thrown away: nothing kept here goes with them', async () => {
    const l0 = await lib(); const l = await lib(21, (t) => { t.content = t.content.filter((r) => !String(r.ContentID).includes('Walden')) ; t.Bookmark = t.Bookmark.map((b) => ({ ...b, VolumeID: 'x' })) }, l0)
    const fake = fakeTables(); const s = memoryStore({ [LIBRARY]: { ...l, wants: [{ id: 'w1', title: 'Piranesi', author: 'Susanna Clarke', on: '2026-12-01', unsent: true }] } })
    await open(s, fake.link); await idle(s); await waitFor(async () => expect((await kept(s)).wants[0].notionId).toBeTruthy()); cleanup()
    fake.dbs.clear(); await open(s, fake.link); await waitFor(() => expect(fake.dbs.size).toBe(3)); await new Promise((r) => setTimeout(r, 800))
    const k = await kept(s); expect([k.books.length, k.notes.length, k.wants.length]).toEqual([3, 2, 1])
  })
})
describe('storage', () => {
  it('a store that is full says so, and the app doesn’t claim to have read it', async () => {
    const s = memoryStore(); const real = s.update; s.update = (async (k: string, f: any) => { if (k === LIBRARY) throw new DOMException('Full', 'QuotaExceededError'); return real(k, f) }) as any
    await open(s)
    const t = TABLES(); const fs = [['.kobo/KoboReader.sqlite', new File([(await koboDb(t)) as BlobPart], 'KoboReader.sqlite')], ['Thoreau, Henry David/Walden - Henry David Thoreau.kepub.epub', book()]].map(([p, f]: any) => { Object.defineProperty(f, 'webkitRelativePath', { value: `K/${p}` }); return f })
    const input = (await screen.findAllByLabelText(/Read the Kobo/))[0]; await act(async () => { fireEvent.change(input, { target: { files: fs } }) })
    await waitFor(() => expect(document.body.textContent).toContain('couldn’t be saved'))
    await new Promise((r) => setTimeout(r, 300))
    expect(document.body.textContent).not.toMatch(/3 books and 2 notes read/)
  })
  it('a library that can’t be opened isn’t shown as an empty one', async () => {
    const s = memoryStore({ [LIBRARY]: await lib() }); s.get = async () => { throw new Error('IndexedDB is broken') }
    await act(async () => { render(<App store={s} now={now} />) }); await new Promise((r) => setTimeout(r, 200))
    expect(document.body.textContent).toMatch(/broken|couldn’t be opened/)
  })
  it('a backup keeps the preferences', async () => {
    localStorage.setItem('marginalia:settings', JSON.stringify({ calibre: 'My Library', askLibrary: true, notionToken: 'secret' }))
    const { deviceBackup } = await import('./store/backup'); const b = deviceBackup(memoryStore({ [LIBRARY]: await lib() })); const file = await b.build(); const s = JSON.stringify(file); expect(s).toContain('My Library'); expect(s).not.toContain('secret')
    localStorage.setItem('marginalia:settings', JSON.stringify({ notionToken: 'secret' })); await b.put(file!); expect(JSON.parse(localStorage.getItem('marginalia:settings')!)).toMatchObject({ calibre: 'My Library', askLibrary: true, notionToken: 'secret' })
  })
  it('a backup with garbage around the books is refused or cleaned, never a crash', async () => {
    const f = fileOf(await lib())!
    const r = parseBackup(JSON.parse(JSON.stringify({ ...f, library: { ...f.library, reading: 'x', elsewhere: 5 } })))
    if (r.ok) { const { restored } = await import('./store/backup'); const s = memoryStore({ [LIBRARY]: restored(r.value) }); await open(s); expect(document.querySelector('h1')).toBeTruthy(); expect((await kept(s)).reading === null || typeof (await kept(s)).reading === 'object').toBe(true) }
  })
})
