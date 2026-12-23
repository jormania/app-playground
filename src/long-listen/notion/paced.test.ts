import { afterEach, beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => { vi.resetModules(); vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

/** The relay as api/_shared.js has it: 20 calls in ten seconds, a refused one counted too. */
function relay() {
  const hits: number[] = []
  let taken = 0
  vi.stubGlobal('fetch', vi.fn(async () => {
    hits.push(Date.now())
    if (hits.filter((t) => Date.now() - t < 10_000).length > 20) return Response.json({ message: 'Too many requests — try again shortly.' }, { status: 429 })
    taken++
    return Response.json({ id: 'x' })
  }))
  return { taken: () => taken, busy: () => { for (let i = 0; i < 20; i++) hits.push(Date.now()) } }
}

it('a restored journey’s 205 rows all go through, even with the relay busy at the start', async () => {
  const { relayCaller } = await import('./mirror')
  const r = relay()
  r.busy()
  const call = relayCaller('t')
  const all = (async () => { for (let i = 0; i < 205; i++) await call({ path: `pages/${i}`, method: 'PATCH', body: {} }) })()
  await vi.advanceTimersByTimeAsync(4 * 60_000)
  await all
  expect(r.taken()).toBe(205)
})

it('sends again what is safe to repeat, and never a page or a block that may have gone in', async () => {
  const { relayCaller } = await import('./mirror')
  const call = relayCaller('t')
  const fetch = vi.fn(async () => Response.json({ message: 'timeout' }, { status: 504 }))
  vi.stubGlobal('fetch', fetch)
  for (const c of [{ path: 'pages', method: 'POST' }, { path: 'blocks/b/children', method: 'PATCH' }] as const) {
    fetch.mockClear()
    await expect(call(c)).rejects.toThrow('timeout')
    expect(fetch).toHaveBeenCalledTimes(1)
  }
  fetch.mockClear()
  fetch.mockImplementationOnce(async () => Response.json({}, { status: 504 })).mockImplementationOnce(async () => Response.json({ id: 'p' }))
  const again = call({ path: 'pages/p', method: 'PATCH' })
  await vi.advanceTimersByTimeAsync(5000)
  expect(await again).toEqual({ id: 'p' })
})
