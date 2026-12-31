// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useComeBack } from './useComeBack'

afterEach(() => { cleanup(); vi.useRealTimers() })
it('runs when you come back after a while, and when the day turns while it is open', () => {
  vi.useFakeTimers()
  let at = new Date('2027-03-01T21:00:00')
  const back = vi.fn()
  const { result } = renderHook(() => { useComeBack(() => at, back); return at.getDate() })
  const look = () => act(() => { window.dispatchEvent(new Event('focus')) })
  at = new Date('2027-03-01T21:10:00'); look()
  expect(back).not.toHaveBeenCalled()
  at = new Date('2027-03-01T21:40:00'); look(); look()
  expect(back).toHaveBeenCalledTimes(1)
  at = new Date('2027-03-02T00:01:00')
  act(() => { vi.advanceTimersByTime(60_000) })
  expect(back).toHaveBeenCalledTimes(2)
  expect(result.current).toBe(2)
})
