// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { neighbours, useSwipePager } from './useSwipePager'

// Without Web Animations the move is immediate; the animated path is checked in a
// real browser (it needs layout and frames).
const animate = Element.prototype.animate
let clock = 0
beforeEach(() => {
  ;(Element.prototype as { animate?: unknown }).animate = undefined
  clock = 0
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
})
afterEach(() => {
  cleanup()
  Element.prototype.animate = animate
  vi.restoreAllMocks()
})

describe('neighbours', () => {
  it('finds the items either side and the place among them', () => {
    expect(neighbours(['a', 'b', 'c'], 'b')).toEqual({ prevId: 'a', nextId: 'c', position: 2, count: 3 })
    expect(neighbours(['a', 'b', 'c'], 'a')).toEqual({ prevId: null, nextId: 'b', position: 1, count: 3 })
    expect(neighbours(['a', 'b', 'c'], 'c')).toEqual({ prevId: 'b', nextId: null, position: 3, count: 3 })
  })
  it('skips items that are gone, but never the open one', () => {
    const has = (id: string) => id !== 'b' && id !== 'c'
    expect(neighbours(['a', 'b', 'c', 'd'], 'c', has)).toEqual({ prevId: 'a', nextId: 'd', position: 2, count: 3 })
  })
  it('an item not in the order has no neighbours', () => {
    expect(neighbours(['a', 'b'], 'z')).toEqual({ prevId: null, nextId: null, position: 0, count: 2 })
    expect(neighbours([], 'z').position).toBe(0)
  })
})

function Harness({ onPrev, onNext, disabled }: { onPrev?: () => void; onNext?: () => void; disabled?: boolean }) {
  const { ref, dx, bind, go } = useSwipePager({ onPrev, onNext, disabled })
  return (
    <div data-testid="page" data-dx={dx} ref={ref as React.RefObject<HTMLDivElement>} {...bind}>
      <button type="button" onClick={() => go('next')}>next</button>
      <div data-testid="photo" data-no-swipe />
      <input data-testid="field" />
    </div>
  )
}

function swipe(el: Element, from: number, to: number, pointerType = 'touch') {
  fireEvent.pointerDown(el, { pointerId: 1, clientX: from, clientY: 100, pointerType, button: 0 })
  fireEvent.pointerMove(el, { pointerId: 1, clientX: to, clientY: 100 })
  fireEvent.pointerUp(el, { pointerId: 1, clientX: to, clientY: 100 })
}

describe('useSwipePager', () => {
  it('swipe left is next, swipe right is previous', () => {
    const onPrev = vi.fn()
    const onNext = vi.fn()
    render(<Harness onPrev={onPrev} onNext={onNext} />)
    swipe(screen.getByTestId('page'), 300, 150)
    expect(onNext).toHaveBeenCalledTimes(1)
    swipe(screen.getByTestId('page'), 100, 250)
    expect(onPrev).toHaveBeenCalledTimes(1)
  })

  it('a short slow drag springs back; a short fast flick still goes', () => {
    const onNext = vi.fn()
    render(<Harness onNext={onNext} />)
    const page = screen.getByTestId('page')
    fireEvent.pointerDown(page, { pointerId: 1, clientX: 300, clientY: 100, pointerType: 'touch', button: 0 })
    clock = 100
    fireEvent.pointerMove(page, { pointerId: 1, clientX: 280, clientY: 100 })
    clock = 200
    fireEvent.pointerMove(page, { pointerId: 1, clientX: 260, clientY: 100 })
    fireEvent.pointerUp(page, { pointerId: 1, clientX: 260, clientY: 100 })
    expect(onNext).not.toHaveBeenCalled()
    expect(page.dataset.dx).toBe('0')
    clock = 1000
    fireEvent.pointerDown(page, { pointerId: 2, clientX: 300, clientY: 100, pointerType: 'touch', button: 0 })
    clock = 1010
    fireEvent.pointerMove(page, { pointerId: 2, clientX: 285, clientY: 100 })
    clock = 1030
    fireEvent.pointerMove(page, { pointerId: 2, clientX: 260, clientY: 100 })
    fireEvent.pointerUp(page, { pointerId: 2, clientX: 260, clientY: 100 })
    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('the pager’s go() moves the same way', () => {
    const onNext = vi.fn()
    render(<Harness onNext={onNext} />)
    fireEvent.click(screen.getByRole('button', { name: 'next' }))
    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('a mouse drag is text selection, not a page turn', () => {
    const onNext = vi.fn()
    render(<Harness onNext={onNext} />)
    swipe(screen.getByTestId('page'), 300, 100, 'mouse')
    expect(onNext).not.toHaveBeenCalled()
  })

  it('a drag that starts inside [data-no-swipe] is left alone', () => {
    const onNext = vi.fn()
    render(<Harness onNext={onNext} />)
    fireEvent.pointerDown(screen.getByTestId('photo'), { pointerId: 1, clientX: 300, clientY: 100, pointerType: 'touch', button: 0 })
    fireEvent.pointerMove(screen.getByTestId('page'), { pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerUp(screen.getByTestId('page'), { pointerId: 1, clientX: 100, clientY: 100 })
    expect(onNext).not.toHaveBeenCalled()
  })

  it('toward a missing neighbour the page barely moves and nothing fires', () => {
    const onNext = vi.fn()
    render(<Harness onNext={onNext} />)
    const page = screen.getByTestId('page')
    fireEvent.pointerDown(page, { pointerId: 1, clientX: 100, clientY: 100, pointerType: 'touch', button: 0 })
    fireEvent.pointerMove(page, { pointerId: 1, clientX: 140, clientY: 100 })
    expect(Number(page.dataset.dx)).toBe(10)
    fireEvent.pointerUp(page, { pointerId: 1, clientX: 300, clientY: 100 })
    expect(onNext).not.toHaveBeenCalled()
  })

  it('arrow keys page too, but not while typing, with a modifier, or when disabled', () => {
    const onPrev = vi.fn()
    const onNext = vi.fn()
    const { rerender } = render(<Harness onPrev={onPrev} onNext={onNext} />)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(onNext).toHaveBeenCalledTimes(1)
    expect(onPrev).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(screen.getByTestId('field'), { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true })
    expect(onNext).toHaveBeenCalledTimes(1)
    rerender(<Harness onPrev={onPrev} onNext={onNext} disabled />)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(onNext).toHaveBeenCalledTimes(1)
  })
})
