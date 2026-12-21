// @vitest-environment happy-dom
// The status line after the feedback pass (2026-12-21): one message at a time,
// a region that is always there for a screen reader, and Undo that runs once.
import { describe, it, expect, afterEach, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { Toasts, useToasts, type ToastControls } from './Toasts'

afterEach(() => { cleanup(); vi.useRealTimers() })

// The hook's controls, handed out through a ref-like holder so the test can
// drive it from outside the render.
const box: { current: ToastControls | null } = { current: null }
function Harness() {
  const c = useToasts()
  useEffect(() => { box.current = c })
  return <Toasts toasts={c.toasts} dismiss={c.dismiss} />
}
const controls = {
  notify: (...args: Parameters<ToastControls['notify']>) => box.current!.notify(...args),
}

describe('Toasts', () => {
  it('keeps the status region mounted while empty', () => {
    render(<Harness />)
    expect(screen.getByRole('status')).toBeTruthy()
  })

  it('shows one message at a time — the newest replaces the last', () => {
    render(<Harness />)
    act(() => controls.notify('Kept.'))
    act(() => controls.notify('Path removed.'))
    expect(screen.queryByText('Kept.')).toBeNull()
    expect(screen.getByText('Path removed.')).toBeTruthy()
  })

  it('a failure replaces the optimistic confirmation it contradicts', () => {
    render(<Harness />)
    act(() => controls.notify('Saved.'))
    act(() => controls.notify('That edit could not be saved', { tone: 'alarm' }))
    expect(screen.queryByText('Saved.')).toBeNull()
    expect(screen.getByText('That edit could not be saved')).toBeTruthy()
  })

  it('a confirmation never wipes out an alarm that is still showing', () => {
    render(<Harness />)
    act(() => controls.notify('That could not be kept', { tone: 'alarm' }))
    act(() => controls.notify('Kept — it is in the Forest now.'))
    expect(screen.getByText('That could not be kept')).toBeTruthy()
    expect(screen.getByText('Kept — it is in the Forest now.')).toBeTruthy()
  })

  it('Undo runs once and closes the message; an Undo outlasts a plain notice', () => {
    vi.useFakeTimers()
    const undo = vi.fn()
    render(<Harness />)
    act(() => controls.notify('Path removed.', { undo }))
    act(() => { vi.advanceTimersByTime(5000) })
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(undo).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Path removed.')).toBeNull()
  })

  it('a plain notice leaves after four seconds', () => {
    vi.useFakeTimers()
    render(<Harness />)
    act(() => controls.notify('Source saved.'))
    act(() => { vi.advanceTimersByTime(4100) })
    expect(screen.queryByText('Source saved.')).toBeNull()
  })
})
