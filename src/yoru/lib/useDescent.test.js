// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { useDescent } from './useDescent'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

it('ends the night once, on time, with the screen off and no frames drawn', () => {
  vi.useFakeTimers()
  vi.stubGlobal('requestAnimationFrame', () => 0)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  const onDone = vi.fn()
  const startedAt = Date.now()
  const App = () => { useDescent({ startedAt, totalSec: 900, breath: 'exhale', running: true, onDone }); return null }
  const root = createRoot(document.createElement('div'))
  act(() => root.render(createElement(App)))
  act(() => { vi.advanceTimersByTime(899_000) })
  expect(onDone).not.toHaveBeenCalled()
  act(() => { vi.advanceTimersByTime(60_000) })
  expect(onDone).toHaveBeenCalledTimes(1)
  act(() => root.unmount())
})
