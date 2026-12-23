// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stoicCopy } from '../daily-stoic/lib/copy'
// @ts-expect-error plain JS
import { lawCopy } from '../law-of-the-day/lib/copy'
import laws from '../law-of-the-day/data/laws.json'
// @ts-expect-error plain JS
import { lexi5Copy } from '../lexi5/lib/copy'
import { matDaysCopy } from '../mat-days/app/copy'
import { MatDaysRepo } from '../mat-days/store/repo'
import { fakeNotion } from './fakeNotion'
import { memoryStore } from './kvStore'
import { CopyNotice, NotionCopyPanel } from './NotionCopyPanel'
import { createNotionCopy, spare, type Copy, type CopySource, type NotionCopy } from './notionCopy'

const PAGE = 'a'.repeat(32)
const HELD = { connected: true, busy: false, held: { id: 'b', at: '2026-12-23T10:00:00Z', n: 5, words: '5 entries, commitments and notes', key: 'k' } }
let N: ReturnType<typeof fakeNotion>
let restarts = 0
let downloads: string[] = []
const get = (k: string) => JSON.parse(localStorage.getItem(k) ?? 'null')
const set = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v))
const on = (source: CopySource) => createNotionCopy({ ...source, restart: () => { restarts++ } }, () => ({ call: N.call, files: N.files }))

/** One browser at a time: its storage is swapped in, and what it leaves is kept. */
const devices = new Map<string, Record<string, string>>()
let current = ''
function onDevice(name: string) {
  if (current) devices.set(current, { ...localStorage })
  localStorage.clear()
  for (const [k, v] of Object.entries(devices.get(name) ?? {})) localStorage.setItem(k, v)
  current = name
  N.tick()
}
const files = (title: string) => N.copies(PAGE).filter((b) => b.file.caption[0].text.content.startsWith(`${title} · `))

beforeEach(() => {
  N = fakeNotion(); N.blocks.set(PAGE, [])
  localStorage.clear(); devices.clear(); current = ''; restarts = 0; downloads = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { downloads.push(this.download) })
  URL.createObjectURL = vi.fn(() => 'blob:x'); URL.revokeObjectURL = vi.fn()
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers() })

const answer = (n: number) => set('lawofday:history', Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, { answered: 1, correct: 1 }])))
const link = (c: NotionCopy) => c.source.connect({ token: 'ntn_t', page: PAGE })
function law(name: string, n: number) { onDevice(name); const c = on(lawCopy.source); link(c); if (n) answer(n); return c }

describe('each app, from one device to another', () => {
  const season = { order: laws.map((l) => l.id), position: 4 }
  const apps: [string, NotionCopy, Record<string, unknown>, RegExp][] = [
    ['Law of the Day', lawCopy, { 'lawofday:season': season, 'lawofday:history': { 3: { answered: 2 }, 7: { answered: 1 } }, 'lawofday:streak': 9, 'lawofday:bestStreak': 12 }, /^2 laws answered$/],
    ['Lexi5', lexi5Copy, { lexi5_stats: { standard: { gamesPlayed: 41 }, custom: { gamesPlayed: 1 } }, lexi5_history: { 'standard:Wed Dec 23 2026': true }, lexi5_custom_dict: ['crane', 'slate'] }, /^42 games played$/],
    ['Daily Stoic', stoicCopy, { 'daily-stoic:commitments': [{ id: 'a', text: 'I will…', status: 'open' }], 'daily-stoic:dichotomy': [], 'daily-stoic:reflection-3': 'x', 'daily-stoic:mood-3': 'calm' }, /^2 entries, commitments and notes$/],
  ]
  it.each(apps)('%s comes back whole, and no key travels', async (title, real, data, words) => {
    const connect = (c: NotionCopy) => { localStorage.setItem('daily-stoic:notion-token', 'ntn_secret'); c.source.connect({ token: 'ntn_secret', page: PAGE }) }
    onDevice('phone')
    for (const [k, v] of Object.entries(data)) set(k, v)
    const phone = on(real.source); connect(phone)
    expect(await phone.sync({ look: true })).toBe(true)
    expect(files(title)).toHaveLength(1)
    expect(await phone.sync({ look: true })).toBe(false)
    const kept = await new Response(new Blob([[...N.uploads.values()][0]!]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
    expect(kept).not.toMatch(/ntn_|copy-page|notion-copy/)

    onDevice('laptop')
    const laptop = on(real.source); connect(laptop)
    N.writes.length = 0
    await laptop.sync({ look: true })
    expect(laptop.view().held?.words).toMatch(words)
    expect(N.writes).toEqual([])
    await laptop.restore()
    for (const [k, v] of Object.entries(data)) expect(get(k), k).toEqual(v)
    expect(restarts).toBe(1)
    // Setting up changed nothing, so neither writes, and the phone isn't asked.
    expect(await laptop.sync({ look: true })).toBe(false)
    expect(laptop.view().held).toBeUndefined()
    onDevice('phone')
    expect(await on(real.source).sync({ look: true })).toBe(false)
    expect(files(title)).toHaveLength(1)
  })

  it('Mat Days comes back whole from its database', async () => {
    const mat = (store = memoryStore()) => { const repo = new MatDaysRepo(store); return { repo, c: on({ ...matDaysCopy.source, build: () => repo.exportBackup(), put: (b) => repo.restoreBackup(b) }) } }
    onDevice('phone')
    const phone = mat(); link(phone.c)
    expect(await phone.c.sync({ look: true })).toBe(false) // nothing to keep yet
    await phone.repo.putSessions([{ id: 's1', title: 'Day 1' }, { id: 's2', title: 'Day 2' }] as never)
    await phone.repo.putHistory({ id: 'h1', sessionId: 's1', date: '2026-12-20', createdAt: '2026-12-20T08:00:00Z' } as never)
    expect(await phone.c.sync()).toBe(true)
    await phone.repo.putPreferences({ ...(await phone.repo.load()).preferences, lastBackupAt: '2026-12-23T10:00:00Z' })
    expect(await phone.c.sync()).toBe(false) // a backup saved here is no change
    onDevice('laptop')
    const laptop = mat(); link(laptop.c)
    await laptop.c.sync({ look: true })
    expect(laptop.c.view()).toMatchObject({ held: { words: '1 practice, 2 videos' }, mine: undefined })
    await laptop.c.restore()
    const [a, b] = await Promise.all([phone.repo.load(), laptop.repo.load()])
    expect(b.sessions).toEqual(a.sessions); expect(b.history).toEqual(a.history)
    expect(await laptop.c.sync()).toBe(false)
  })
})

describe('two devices', () => {
  it('one left behind writes nothing, keeps what it had, and can take the newer one', async () => {
    let phone = law('phone', 5); await phone.sync({ look: true })
    const laptop = law('laptop', 0); await laptop.sync({ look: true }); await laptop.restore()
    answer(6); expect(await laptop.sync()).toBe(true)
    onDevice('phone'); phone = on(lawCopy.source); answer(7)
    N.writes.length = 0
    expect(await phone.sync()).toBe(false)
    expect(N.writes).toEqual([])
    expect(phone.view()).toMatchObject({ held: { n: 6 }, mine: { n: 7 } })
    expect(Object.keys(get('lawofday:history'))).toHaveLength(7)
    await phone.restore()
    expect(downloads).toEqual([expect.stringMatching(/^law-of-the-day-before-restore-/)])
    expect(Object.keys(get('lawofday:history'))).toHaveLength(6)
    answer(8); expect(await phone.sync()).toBe(true)
  })

  it('or keep its own, and the other one stays in Notion', async () => {
    await law('phone', 5).sync({ look: true })
    const laptop = law('laptop', 1)
    await laptop.sync({ look: true })
    expect(await laptop.sync({ takeOver: true })).toBe(true)
    expect(files('Law of the Day').map((b) => b.file.caption[0].text.content.split(' · ')[1])).toEqual(['5 laws answered', '1 law answered'])
    onDevice('phone'); const phone = on(lawCopy.source); await phone.sync({ look: true })
    expect(phone.view().held?.n).toBe(1)
  })

  it('a new device opened first writes no empty copy', async () => {
    const laptop = law('laptop', 0)
    set('lawofday:season', { order: laws.map((l) => l.id), position: 0 })
    expect(await laptop.sync({ look: true })).toBe(false)
    expect(N.writes).toEqual([])
    const phone = law('phone', 30)
    expect(await phone.sync({ look: true })).toBe(true)
  })

  it('a copy deleted by hand holds nobody up', async () => {
    const phone = law('phone', 2); await phone.sync({ look: true })
    N.tick(); answer(3); await phone.sync()
    N.drop(files('Law of the Day').at(-1)!.id)
    N.tick(); answer(4)
    expect(await phone.sync()).toBe(true)
  })
})

describe('what can go wrong', () => {
  it('two apps on one page never take each other’s copy', async () => {
    const phone = law('phone', 5); await phone.sync({ look: true })
    const lexi = on(lexi5Copy.source); link(lexi)
    await lexi.sync({ look: true })
    expect(lexi.view().held).toBeUndefined()
    set('lexi5_stats', { standard: { gamesPlayed: 1 } })
    expect(await lexi.sync()).toBe(true)
    expect(files('Law of the Day')).toHaveLength(1)
  })

  it('a failed upload changes nothing in Notion, says so, and is tried again', async () => {
    const phone = law('phone', 5); await phone.sync({ look: true })
    answer(6); const send = N.files.send
    N.files.send = async () => { throw new TypeError('offline') }
    expect(await phone.sync()).toBe(false)
    expect(phone.view().error).toMatch(/can’t be reached/)
    expect(files('Law of the Day')).toHaveLength(1)
    N.files.send = send
    expect(await phone.sync()).toBe(true)
    expect(phone.view().error).toBeUndefined()
  })

  it('a spoiled file is passed over for the one before, and with none nothing here changes', async () => {
    const phone = law('phone', 5); await phone.sync({ look: true }); N.tick(); answer(6); await phone.sync()
    const ids = [...N.uploads.keys()]
    N.uploads.set(ids[1]!, new TextEncoder().encode('{"app":"lexi5","version":1}').buffer)
    const laptop = law('laptop', 1); await laptop.sync({ look: true })
    expect((await laptop.restore()).n).toBe(5)
    N.uploads.set(ids[0]!, new TextEncoder().encode('{}').buffer)
    answer(2)
    await expect(laptop.restore()).rejects.toThrow('Nothing here was changed')
    expect(Object.keys(get('lawofday:history'))).toHaveLength(2)
  })

  it('without a connection nothing is asked of Notion', async () => {
    onDevice('phone'); answer(5)
    const spy = vi.fn(); const c = createNotionCopy(lawCopy.source, spy as never)
    const stop = c.start(); await c.sync({ look: true }); stop()
    expect(spy).not.toHaveBeenCalled()
  })

  it('keeps the newest, one for each earlier day, and never lets a larger one go', () => {
    const c = (id: string, at: string, n = 1): Copy => ({ id, at, n, words: '', key: id })
    const list = [c('big', '2026-12-10T10', 99), c('old', '2026-12-11T10'), ...[18, 19, 20, 21].map((d) => c(`d${d}`, `2026-12-${d}T10`)), c('m', '2026-12-22T08'), c('x', '2026-12-22T09'), c('y', '2026-12-22T10')]
    expect(spare(list, 1).map((x) => x.id)).toEqual(['m', 'old'])
  })
})

describe('while the app is open', () => {
  it('looks at once, saves no more than every five minutes, and on leaving', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    const settle = async () => { for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 0)) }
    const phone = law('phone', 1)
    const stop = phone.start(); await settle()
    expect(files('Law of the Day')).toHaveLength(1)
    answer(2); vi.advanceTimersByTime(60_000); await settle()
    expect(files('Law of the Day')).toHaveLength(1)
    vi.advanceTimersByTime(5 * 60_000); await settle()
    expect(phone.view().made && files('Law of the Day').at(-1)!.file.caption[0].text.content).toMatch(/2 laws/)
    answer(3)
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange')); await settle()
    expect(files('Law of the Day').at(-1)!.file.caption[0].text.content).toMatch(/3 laws/)
    stop()
  })
})

describe('on screen', () => {
  it('asks before anything here is replaced, and offers it in one tap when there is nothing to lose', async () => {
    await law('phone', 5).sync({ look: true })
    const laptop = law('laptop', 1)
    const { container } = render(<CopyNotice copy={laptop} />)
    expect(container.textContent).toBe('')
    await act(async () => { await laptop.sync({ look: true }) })
    expect(screen.getByText(/5 laws answered\. This device has 1 law answered\./)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Restore the copy' }))
    expect(Object.keys(get('lawofday:history'))).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }))
    await waitFor(() => expect(container.textContent).toBe(''))
    expect(Object.keys(get('lawofday:history'))).toHaveLength(5)
    cleanup()

    const tablet = law('tablet', 0)
    render(<CopyNotice copy={tablet} />)
    await act(async () => { await tablet.sync({ look: true }) })
    expect(screen.getByText(/Nothing here would be lost/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Keep what is here' })).toBeNull()
  })

  it('connects from Settings with any token and page, and makes the first copy', async () => {
    onDevice('phone'); answer(3)
    const c = on(lawCopy.source)
    render(<NotionCopyPanel copy={c} />)
    fireEvent.change(screen.getByLabelText('Notion token'), { target: { value: 'ntn_own' } })
    fireEvent.change(screen.getByLabelText('Law of the Day page'), { target: { value: `https://www.notion.so/Mine-${PAGE}` } })
    fireEvent.click(screen.getByRole('button', { name: 'Test and connect' }))
    expect(await screen.findByText(/Last copy saved 23 December/)).toBeTruthy()
    expect(files('Law of the Day')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    expect(screen.getByText(/kept only on this device/)).toBeTruthy()
    expect(Object.keys(get('lawofday:history'))).toHaveLength(3)
  })
})

// A new device meets this screen before any other: found in a browser, where the offer was missing from it.
it('Daily Stoic offers the copy on its very first screen', async () => {
  const { default: Onboarding } = await import('../daily-stoic/components/Onboarding')
  vi.spyOn(stoicCopy, 'view').mockReturnValue(HELD)
  render(<Onboarding onComplete={() => {}} />)
  expect(screen.getByRole('button', { name: 'Restore the copy' })).toBeTruthy()
})
