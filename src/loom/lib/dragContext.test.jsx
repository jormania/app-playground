// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, act, cleanup } from '@testing-library/react'
import { useEffect } from 'react'
import { DragProvider, useDrag, HOLD_MS } from './dragContext.jsx'

afterEach(() => { cleanup(); vi.useRealTimers() })

const thread = { id: 't1', title: 'Spin' }
let api
const keep = d => { api = d }
function Probe() {
  const drag = useDrag()
  useEffect(() => { keep(drag) })
  useEffect(() => drag.register('day', {
    el: { getBoundingClientRect: () => ({ left: 0, right: 400, top: 0, bottom: 800 }) },
    meta: { kind: 'day' },
    indexAt: () => 2,
  }), [drag])
  return null
}
const fire = (type, x, y) => window.dispatchEvent(Object.assign(new Event(type), { clientX: x, clientY: y, pointerId: 1 }))
const touchDown = (x, y) => ({ clientX: x, clientY: y, pointerId: 1, pointerType: 'touch' })

describe('drag: accidental lifts and drops', () => {
  it('a touch lifts only after a still hold', () => {
    vi.useFakeTimers()
    render(<DragProvider onDrop={() => {}}><Probe /></DragProvider>)
    act(() => api.begin(thread, 'day', touchDown(300, 100)))
    expect(api.active).toBeNull()
    act(() => { vi.advanceTimersByTime(HOLD_MS + 10) })
    expect(api.active?.thread.id).toBe('t1')
  })

  it('a touch that moves first is a scroll: nothing lifts', () => {
    vi.useFakeTimers()
    render(<DragProvider onDrop={() => {}}><Probe /></DragProvider>)
    act(() => api.begin(thread, 'day', touchDown(300, 100)))
    act(() => fire('pointermove', 300, 140))
    act(() => { vi.advanceTimersByTime(HOLD_MS + 10) })
    expect(api.active).toBeNull()
  })

  it('letting go without travelling drops nothing; travelling drops', () => {
    const onDrop = vi.fn()
    render(<DragProvider onDrop={onDrop}><Probe /></DragProvider>)
    act(() => api.begin(thread, 'day', { clientX: 300, clientY: 100, pointerType: 'mouse' }))
    act(() => fire('pointermove', 302, 103))
    act(() => fire('pointerup', 302, 103))
    expect(onDrop).not.toHaveBeenCalled()
    act(() => api.begin(thread, 'day', { clientX: 300, clientY: 100, pointerType: 'mouse' }))
    act(() => fire('pointermove', 300, 160))
    act(() => fire('pointerup', 300, 160))
    expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ toIndex: 2 }))
  })
})
