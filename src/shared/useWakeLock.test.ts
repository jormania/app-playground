// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, cleanup, waitFor } from '@testing-library/react'
import { useWakeLock } from './useWakeLock'

class FakeSentinel extends EventTarget {
  release = vi.fn(() => Promise.resolve())
  /** What the OS does: drops the lock and tells us. */
  drop() {
    this.dispatchEvent(new Event('release'))
  }
}

let sentinels: FakeSentinel[]
let request: ReturnType<typeof vi.fn>

function installWakeLock(impl?: () => Promise<FakeSentinel>) {
  request = vi.fn(
    impl ??
      (() => {
        const s = new FakeSentinel()
        sentinels.push(s)
        return Promise.resolve(s)
      }),
  )
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
}

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  sentinels = []
  installWakeLock()
})

afterEach(() => {
  cleanup()
  delete (navigator as { wakeLock?: unknown }).wakeLock
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
})

describe('useWakeLock', () => {
  it('requests a screen lock while active', async () => {
    renderHook(() => useWakeLock(true))
    await waitFor(() => expect(sentinels).toHaveLength(1))
    expect(request).toHaveBeenCalledExactlyOnceWith('screen')
  })

  it('makes no request while inactive', () => {
    renderHook(() => useWakeLock(false))
    expect(request).not.toHaveBeenCalled()
  })

  it('does nothing, without throwing, when the Wake Lock API is missing', () => {
    delete (navigator as { wakeLock?: unknown }).wakeLock
    expect(() => renderHook(() => useWakeLock(true))).not.toThrow()
  })

  it('releases the lock on unmount', async () => {
    const { unmount } = renderHook(() => useWakeLock(true))
    await waitFor(() => expect(sentinels).toHaveLength(1))
    unmount()
    expect(sentinels[0].release).toHaveBeenCalledOnce()
  })

  it('releases the lock when active flips to false, and takes no new one', async () => {
    const { rerender } = renderHook(({ on }) => useWakeLock(on), { initialProps: { on: true } })
    await waitFor(() => expect(sentinels).toHaveLength(1))
    rerender({ on: false })
    expect(sentinels[0].release).toHaveBeenCalledOnce()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('re-takes the lock when the tab becomes visible after the OS dropped it', async () => {
    renderHook(() => useWakeLock(true))
    await waitFor(() => expect(sentinels).toHaveLength(1))
    sentinels[0].drop()
    setVisibility('visible')
    await waitFor(() => expect(sentinels).toHaveLength(2))
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('does not ask again on visibility while it still holds a lock', async () => {
    renderHook(() => useWakeLock(true))
    await waitFor(() => expect(sentinels).toHaveLength(1))
    setVisibility('visible')
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('does not re-acquire while the tab is hidden', async () => {
    renderHook(() => useWakeLock(true))
    await waitFor(() => expect(sentinels).toHaveLength(1))
    sentinels[0].drop()
    setVisibility('hidden')
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('releases a sentinel that arrives after unmount instead of keeping it', async () => {
    let resolve!: (s: FakeSentinel) => void
    installWakeLock(() => new Promise<FakeSentinel>(r => { resolve = r }))
    const { unmount } = renderHook(() => useWakeLock(true))
    unmount()
    const late = new FakeSentinel()
    resolve(late)
    await waitFor(() => expect(late.release).toHaveBeenCalledOnce())
  })

  it('removes its visibilitychange listener on unmount', async () => {
    const { unmount } = renderHook(() => useWakeLock(true))
    await waitFor(() => expect(sentinels).toHaveLength(1))
    unmount()
    sentinels[0].drop()
    setVisibility('visible')
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('degrades silently when the request is rejected', async () => {
    installWakeLock(() => Promise.reject(new Error('NotAllowedError')))
    expect(() => renderHook(() => useWakeLock(true))).not.toThrow()
    await waitFor(() => expect(request).toHaveBeenCalledOnce())
  })
})
