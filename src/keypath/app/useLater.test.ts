// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useLater } from './useLater'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it('runs each call in its own time', () => {
  const { result } = renderHook(() => useLater())
  const a = vi.fn()
  const b = vi.fn()
  result.current(a, 100)
  result.current(b, 200)
  vi.advanceTimersByTime(150)
  expect(a).toHaveBeenCalledOnce()
  expect(b).not.toHaveBeenCalled()
  vi.advanceTimersByTime(100)
  expect(b).toHaveBeenCalledOnce()
})

it('drops what is still waiting when the screen closes', () => {
  const { result, unmount } = renderHook(() => useLater())
  const fn = vi.fn()
  result.current(fn, 100)
  unmount()
  vi.advanceTimersByTime(500)
  expect(fn).not.toHaveBeenCalled()
})
