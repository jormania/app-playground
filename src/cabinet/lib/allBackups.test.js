// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PARTS, buildAll, readAll, restoreAll } from './allBackups'

// The apps that keep data in IndexedDB have their own backup tests; here the ones in localStorage
// stand for the rest, through the real modules.
const local = PARTS.filter((p) => ['cabinet', 'daily-stoic', 'law-of-the-day', 'lexi5', 'tempo', 'touch-grass', 'yoru'].includes(p.id))
const find = { ts: 1_760_000_000_000, durationMinutes: 20, tier: 'common', discovery: { name: 'A mossy wall', description: 'Green on the north side.' } }
const noCopy = { keepCopy: async () => {} }

beforeEach(() => localStorage.clear())

describe('one backup for every app', () => {
  it('names each part once', () => {
    expect(new Set(PARTS.map((p) => p.id)).size).toBe(PARTS.length)
    for (const p of PARTS) expect(p.title && p.what, p.id).toBeTruthy()
  })

  it('holds only apps with something in them, and never a key or a token', async () => {
    localStorage.setItem('cabinet:order', JSON.stringify(['tempo-react.html']))
    localStorage.setItem('tg-react-history', JSON.stringify([find]))
    for (const k of ['claude:key', 'tg_api_key', 'daily-stoic:notion-token', 'daily-stoic:anthropic-key', 'lawofday:anthropicKey', 'keypath:anthropicKey']) localStorage.setItem(k, '"sk-ant-secret ntn_secret"')
    const { file, failed } = await buildAll(local)
    expect(failed).toEqual([])
    expect(Object.keys(file.apps).sort()).toEqual(['cabinet', 'touch-grass'])
    expect(JSON.stringify(file)).not.toMatch(/secret/)
  })

  it('comes back whole on an empty phone', async () => {
    localStorage.setItem('cabinet:order', JSON.stringify(['a.html', 'b.html']))
    localStorage.setItem('tg-react-history', JSON.stringify([find]))
    const text = JSON.stringify((await buildAll(local)).file)
    localStorage.clear()
    const read = await readAll(text, local)
    expect(read.ok).toBe(true)
    expect(await restoreAll(read.found, noCopy)).toEqual({ done: ['The Cabinet', 'Touch Grass'], failed: [] })
    expect(JSON.parse(localStorage.getItem('cabinet:order'))).toEqual(['a.html', 'b.html'])
    expect(JSON.parse(localStorage.getItem('tg-react-history'))).toHaveLength(1)
  })

  it('restores only the chosen apps', async () => {
    localStorage.setItem('cabinet:order', JSON.stringify(['a.html']))
    localStorage.setItem('tg-react-history', JSON.stringify([find]))
    const text = JSON.stringify((await buildAll(local)).file)
    localStorage.clear()
    const { found } = await readAll(text, local)
    await restoreAll(found.filter((f) => f.part.id === 'touch-grass'), noCopy)
    expect(localStorage.getItem('cabinet:order')).toBeNull()
  })

  const part = (id, over = {}) => ({ id, title: id, what: id, open: async () => ({ build: () => ({ id }), check: (value) => ({ ok: true, value }), put: vi.fn(), last: () => null, mark: () => {}, ...over }) })

  it('names an app that fails, and carries on with the others', async () => {
    const parts = [part('one', { build: () => { throw new Error('x') } }), part('two')]
    const { file, failed } = await buildAll(parts)
    expect(failed).toEqual(['one'])
    expect(file.apps).toEqual({ two: { id: 'two' } })
    const bad = part('three', { put: () => { throw new Error('full') } })
    expect(await restoreAll([{ part: bad, ok: true, value: {} }, { part: parts[1], ok: true, value: {} }], noCopy)).toEqual({ done: ['two'], failed: ['three'] })
  })

  it('changes nothing when what is here can’t be copied first', async () => {
    const put = vi.fn()
    const p = part('one', { put, build: () => { throw new Error('x') } })
    await expect(restoreAll([{ part: p, ok: true, value: {} }])).rejects.toThrow(/nothing was changed/)
    expect(put).not.toHaveBeenCalled()
  })

  it('refuses other files, one app’s own backup, and a newer format', async () => {
    expect((await readAll('nope')).error).toMatch(/isn’t a backup/)
    expect((await readAll('{"app":"tempo"}')).error).toMatch(/one app’s own/)
    expect((await readAll('{"app":"all-my-apps","version":2,"apps":{}}')).error).toMatch(/newer/)
  })
})
