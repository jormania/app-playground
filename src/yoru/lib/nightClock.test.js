// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createClock } from './nightClock'

beforeEach(() => vi.useFakeTimers())
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

function stubWorker() {
  const made = []
  vi.stubGlobal('Worker', class {
    constructor() { this.sent = []; this.terminated = false; made.push(this) }
    postMessage(m) { this.sent.push(m) }
    terminate() { this.terminated = true }
  })
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  return made
}

describe('the night clock', () => {
  it('runs jobs on the worker, never on the page\'s own timers', () => {
    const made = stubWorker()
    const fn = vi.fn()
    const clock = createClock()
    clock.every(400, fn)
    vi.advanceTimersByTime(5000)
    expect(fn).not.toHaveBeenCalled()
    expect(made[0].sent).toEqual([{ id: 1, ms: 400 }])
    made[0].onmessage({ data: 1 })
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('stop ends everything, including a message already on its way', () => {
    const made = stubWorker()
    const fn = vi.fn()
    const clock = createClock()
    clock.every(400, fn)
    const late = made[0].onmessage
    clock.stop()
    late({ data: 1 })
    expect(fn).not.toHaveBeenCalled()
    expect(made[0].terminated).toBe(true)
  })

  it('falls back to page timers when there is no worker', () => {
    vi.stubGlobal('Worker', undefined)
    const fn = vi.fn()
    const clock = createClock()
    clock.every(400, fn)
    vi.advanceTimersByTime(1000)
    expect(fn).toHaveBeenCalledTimes(2)
    clock.stop()
    vi.advanceTimersByTime(1000)
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('and when the worker fails after starting', () => {
    const made = stubWorker()
    const fn = vi.fn()
    const clock = createClock()
    clock.every(400, fn)
    made[0].onerror()
    vi.advanceTimersByTime(1000)
    expect(fn).toHaveBeenCalledTimes(2)
    clock.stop()
  })
})
