import { describe, it, expect } from 'vitest'
import { createSessionClock, SLEEP_THRESHOLD_MS, MAX_GAP_MS } from './sessionClock'

function clocks() {
  const t = { perf: 1000, wall: 1_700_000_000_000 }
  const now = createSessionClock(
    () => t.perf,
    () => t.wall,
  )
  return { t, now }
}

describe('createSessionClock', () => {
  it('follows performance.now() while both clocks agree', () => {
    const { t, now } = clocks()
    t.perf += 5000
    t.wall += 5000
    expect(now()).toBe(6000)
  })

  it('adds the time a device slept, when performance.now() stood still', () => {
    const { t, now } = clocks()
    now()
    t.perf += 100 // barely moved: the monotonic clock was paused
    t.wall += 60_100 // a minute passed in the world
    expect(now()).toBe(1000 + 100 + 60_000)
    // …and keeps the correction afterwards.
    t.perf += 1000
    t.wall += 1000
    expect(now()).toBe(1000 + 1100 + 60_000)
  })

  it('ignores ordinary jitter under the threshold', () => {
    const { t, now } = clocks()
    t.perf += 1000
    t.wall += 1000 + SLEEP_THRESHOLD_MS - 1
    expect(now()).toBe(2000)
  })

  it('ignores a wall clock set backwards or jumped absurdly far', () => {
    const { t, now } = clocks()
    t.perf += 1000
    t.wall -= 3_600_000
    expect(now()).toBe(2000)
    t.perf += 1000
    t.wall += MAX_GAP_MS + 10_000_000
    expect(now()).toBe(3000)
  })

  it('never goes backwards', () => {
    const { t, now } = clocks()
    let last = now()
    for (const [dp, dw] of [[10, 10], [5, 9000], [0, -50000], [250, 250]]) {
      t.perf += dp
      t.wall += dw
      const v = now()
      expect(v).toBeGreaterThanOrEqual(last)
      last = v
    }
  })
})
