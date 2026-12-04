// @vitest-environment happy-dom
import { describe, expect, test, vi, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useFullscreenOnTap } from './useFullscreenOnTap'

function phone() {
  const request = vi.fn(() => Promise.resolve())
  const exit = vi.fn(() => Promise.resolve())
  let inFull = false
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => true })
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => (inFull ? document.documentElement : null) })
  document.documentElement.requestFullscreen = request as unknown as typeof document.documentElement.requestFullscreen
  document.exitFullscreen = exit as unknown as typeof document.exitFullscreen
  window.matchMedia = ((q: string) => ({ matches: q === '(pointer: coarse)' })) as unknown as typeof window.matchMedia
  return { request, exit, setFull: (v: boolean) => { inFull = v } }
}

afterEach(() => { vi.restoreAllMocks() })

describe('useFullscreenOnTap', () => {
  test('on: a tap asks for full screen; off: taps are left alone and full screen is left', () => {
    const p = phone()
    const { rerender, unmount } = renderHook(({ on }) => useFullscreenOnTap(on), { initialProps: { on: true } })
    document.body.click()
    expect(p.request).toHaveBeenCalledTimes(1)

    p.setFull(true)
    rerender({ on: false })
    expect(p.exit).toHaveBeenCalledTimes(1)

    p.setFull(false)
    document.body.click()
    expect(p.request).toHaveBeenCalledTimes(1)
    unmount()
  })
})
