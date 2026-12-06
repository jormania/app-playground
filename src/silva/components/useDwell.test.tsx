// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { isDwellVisible, useDwell, DWELL_MS } from './useDwell'

describe('isDwellVisible', () => {
  // [visible, plate, viewport] → counted?
  it.each([
    // A short plate on a phone (390×800): half of it is enough, less is not.
    [150, 300, 800, true],
    [149, 300, 800, false],
    // A plate exactly the viewport's height: half of it.
    [400, 800, 800, true],
    // A long passage, three screens tall on a phone: half the plate (1200px)
    // can never be on an 800px screen; 60% of the screen can.
    [480, 2400, 800, true],
    [479, 2400, 800, false],
    [800, 2400, 800, true],
    // The same long plate on a desktop (1000px viewport).
    [600, 2400, 1000, true],
    [500, 2400, 1000, false],
    // A tall-ish plate on a short landscape phone (360px viewport).
    [216, 900, 360, true],
    [200, 900, 360, false],
    // Nothing on screen, or nothing measured.
    [0, 300, 800, false],
    [100, 0, 800, false],
  ])('%ipx of a %ipx plate in a %ipx viewport → %s', (visible, plate, viewport, expected) => {
    expect(isDwellVisible(visible, plate, viewport)).toBe(expected)
  })
})

type Callback = (entries: Partial<IntersectionObserverEntry>[]) => void
let fire: Callback = () => {}

class FakeObserver {
  constructor(cb: Callback) { fire = cb }
  observe() {}
  disconnect() {}
}

function Plate({ onSeen }: { onSeen: () => void }) {
  const ref = useDwell({ onSeen })
  return <article ref={ref as React.Ref<HTMLElement>}>plate</article>
}

const entry = (visible: number, plate: number, viewport: number) => ({
  isIntersecting: visible > 0,
  intersectionRect: { height: visible } as DOMRectReadOnly,
  boundingClientRect: { height: plate } as DOMRectReadOnly,
  rootBounds: { height: viewport } as DOMRectReadOnly,
})

describe('useDwell', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('IntersectionObserver', FakeObserver)
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('records a long plate that fills most of the screen for the dwell', () => {
    const onSeen = vi.fn()
    render(<Plate onSeen={onSeen} />)
    act(() => fire([entry(700, 2400, 800)]))
    act(() => { vi.advanceTimersByTime(DWELL_MS) })
    expect(onSeen).toHaveBeenCalledTimes(1)
  })

  it('records nothing for a plate scrolled past before the beat is up', () => {
    const onSeen = vi.fn()
    render(<Plate onSeen={onSeen} />)
    act(() => fire([entry(700, 2400, 800)]))
    act(() => { vi.advanceTimersByTime(DWELL_MS - 200) })
    act(() => fire([entry(100, 2400, 800)]))
    act(() => { vi.advanceTimersByTime(1000) })
    expect(onSeen).not.toHaveBeenCalled()
  })

  it('records nothing for a sliver of a short plate', () => {
    const onSeen = vi.fn()
    render(<Plate onSeen={onSeen} />)
    act(() => fire([entry(80, 300, 800)]))
    act(() => { vi.advanceTimersByTime(DWELL_MS * 2) })
    expect(onSeen).not.toHaveBeenCalled()
  })

  it('fires at most once per mount', () => {
    const onSeen = vi.fn()
    render(<Plate onSeen={onSeen} />)
    act(() => fire([entry(300, 300, 800)]))
    act(() => { vi.advanceTimersByTime(DWELL_MS) })
    act(() => fire([entry(300, 300, 800)]))
    act(() => { vi.advanceTimersByTime(DWELL_MS) })
    expect(onSeen).toHaveBeenCalledTimes(1)
  })
})
