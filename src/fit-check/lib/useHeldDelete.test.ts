// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { NOTICE_MS } from '../../shared/notice'
import { useHeldDelete } from './useHeldDelete'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

const start = () => {
  const { result } = renderHook(() => useHeldDelete())
  const one = { text: 'Garment deleted', restore: vi.fn(), commit: vi.fn() }
  act(() => result.current.holdDelete(one))
  return { result, one }
}

describe('useHeldDelete', () => {
  it('sends the delete once its Undo has gone, not before', () => {
    const { result, one } = start()
    act(() => { vi.advanceTimersByTime(NOTICE_MS.undo - 1) })
    expect(one.commit).not.toHaveBeenCalled()
    expect(result.current.notice?.text).toBe('Garment deleted')
    act(() => { vi.advanceTimersByTime(1) })
    expect(one.commit).toHaveBeenCalledOnce()
    expect(result.current.notice).toBeNull()
  })

  it('Undo puts it back, and nothing is ever sent', () => {
    const { result, one } = start()
    act(() => result.current.undoDelete())
    act(() => { vi.runAllTimers() })
    expect(one.restore).toHaveBeenCalledOnce()
    expect(one.commit).not.toHaveBeenCalled()
    expect(result.current.notice).toBeNull()
  })

  it('a second delete takes the line, and the first is still sent', () => {
    const { result, one } = start()
    const two = { text: 'Outfit log deleted', restore: vi.fn(), commit: vi.fn() }
    act(() => result.current.holdDelete(two))
    act(() => result.current.undoDelete())
    act(() => { vi.runAllTimers() })
    expect(one.commit).toHaveBeenCalledOnce()
    expect(two.commit).not.toHaveBeenCalled()
  })

  it('leaving the app sends what was held', () => {
    const { result, one } = start()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(one.commit).toHaveBeenCalledOnce()
    expect(result.current.notice).toBeNull()
  })
})
