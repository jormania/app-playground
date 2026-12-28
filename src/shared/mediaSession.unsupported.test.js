// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useMediaSession } from './mediaSession'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root
let setActionHandler

beforeEach(() => {
  // Like an older browser: it throws a TypeError for the `stop` action.
  setActionHandler = vi.fn((action) => {
    if (action === 'stop') throw new TypeError("The provided value 'stop' is not a valid enum value")
  })
  Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: { setActionHandler } })
  root = createRoot(document.createElement('div'))
})
afterEach(() => {
  act(() => root.unmount())
  delete navigator.mediaSession
})

const App = (props) => { useMediaSession({ active: true, title: 't', status: 'running', ...props }); return null }

it('still sets the other four actions when the browser rejects `stop`', () => {
  const fns = { play: () => 1, pause: () => 2, stop: () => 3, nexttrack: () => 4, previoustrack: () => 5 }
  expect(() => act(() => root.render(createElement(App, { actions: fns })))).not.toThrow()
  for (const name of ['play', 'pause', 'nexttrack', 'previoustrack']) {
    expect(setActionHandler).toHaveBeenCalledWith(name, fns[name])
  }
})

it('still clears the other four on cleanup, and reports the status', () => {
  act(() => root.render(createElement(App, { actions: { play: () => 1 } })))
  setActionHandler.mockClear()
  expect(() => act(() => root.render(createElement(App, { active: false })))).not.toThrow()
  for (const name of ['play', 'pause', 'nexttrack', 'previoustrack']) {
    expect(setActionHandler).toHaveBeenCalledWith(name, null)
  }
})

it('keeps the playback state working after the rejection', () => {
  act(() => root.render(createElement(App, { status: 'paused' })))
  expect(navigator.mediaSession.playbackState).toBe('paused')
})
