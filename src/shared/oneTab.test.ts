import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ANSWER_MS, oneTab, tookOver } from './oneTab'

/** The browser's locks, as far as they are used here: a queue for each name, and a turn that can be taken away. */
function fakeLocks() {
  type Turn = { run: () => void; lose: (e: unknown) => void }
  const held = new Map<string, Turn>()
  const queue = new Map<string, Turn[]>()
  const next = (name: string) => { const t = queue.get(name)?.shift(); if (t) { held.set(name, t); t.run() } else held.delete(name) }
  return {
    request(name: string, a: any, b?: any): Promise<void> {
      const [how, fn] = b ? [a, b] : [{}, a]
      return new Promise<void>((done, fail) => {
        const turn: Turn = { lose: fail, run: () => { void Promise.resolve().then(fn).then(done, fail).finally(() => { if (held.get(name) === turn) next(name) }) } }
        if (how.steal) { held.get(name)?.lose(new DOMException('Lock broken', 'AbortError')); held.set(name, turn); turn.run(); return }
        how.signal?.addEventListener('abort', () => { const q = queue.get(name) ?? []; if (q.includes(turn)) { queue.set(name, q.filter((t) => t !== turn)); fail(how.signal.reason) } })
        if (held.has(name)) queue.set(name, [...(queue.get(name) ?? []), turn])
        else { held.set(name, turn); turn.run() }
      })
    },
  }
}
/** Tabs that hear one another, unless one sleeps. */
const tabs = new Set<FakeChannel>()
let asleep: FakeChannel | null = null
class FakeChannel {
  onmessage: ((e: { data: string }) => void) | null = null
  constructor(readonly name: string) { tabs.add(this) }
  postMessage(data: string) { for (const t of tabs) if (t !== this && t !== asleep && t.name === this.name) queueMicrotask(() => t.onmessage?.({ data })) }
  close() { tabs.delete(this) }
}
beforeEach(() => { vi.useFakeTimers(); tabs.clear(); asleep = null; vi.stubGlobal('navigator', { locks: fakeLocks() }); vi.stubGlobal('BroadcastChannel', FakeChannel) })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('oneTab', () => {
  it('lets one tab work at a time, however long it takes, while it answers', async () => {
    const said: string[] = []
    let finish = () => {}
    const first = oneTab('x', async () => { said.push('first'); await new Promise<void>((f) => { finish = f }); said.push('done') })
    await vi.advanceTimersByTimeAsync(0)
    const second = oneTab('x', async () => { said.push('second') })
    await vi.advanceTimersByTimeAsync(ANSWER_MS * 30)
    expect(said).toEqual(['first'])
    finish()
    await Promise.all([first, second])
    expect(said).toEqual(['first', 'done', 'second'])
    expect([tabs.size, vi.getTimerCount()]).toEqual([0, 0])
  })
  it('takes the turn of a tab that sleeps, which is told so', async () => {
    let signal: AbortSignal | undefined
    const first = oneTab('x', async (s) => { signal = s; await new Promise(() => {}) }).catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(0)
    asleep = [...tabs][0]
    let ran = false
    const second = oneTab('x', async () => { ran = true })
    await vi.advanceTimersByTimeAsync(ANSWER_MS)
    expect(ran).toBe(false)
    await vi.advanceTimersByTimeAsync(ANSWER_MS * 3)
    await second
    expect([ran, signal?.aborted, tookOver(await first)]).toEqual([true, true, true])
  })
  it('passes on what went wrong, and just runs where a browser has no locks', async () => {
    const wrong = oneTab('x', async () => { throw new Error('no') }).catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(0)
    expect(tookOver(await wrong)).toBe(false)
    vi.stubGlobal('navigator', {})
    let ran = false
    await oneTab('x', async () => { ran = true })
    expect(ran).toBe(true)
  })
})
