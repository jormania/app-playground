// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { silentWav, SILENCE_SEC, useMediaSession } from './mediaSession'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root
const played = vi.fn()
const paused = vi.fn()

beforeEach(() => {
  played.mockClear()
  paused.mockClear()
  vi.stubGlobal('Audio', class {
    paused = true
    play() { this.paused = false; played(); return Promise.resolve() }
    pause() { this.paused = true; paused() }
  })
  Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: { setActionHandler: vi.fn() } })
  root = createRoot(document.createElement('div'))
})
afterEach(() => {
  act(() => root.unmount())
  delete navigator.mediaSession
  vi.unstubAllGlobals()
})

const App = (props) => { useMediaSession({ active: true, title: 't', status: 'running', ...props }); return null }
const show = (props) => act(() => root.render(createElement(App, props)))

it('is a whole WAV, silent, and long enough for Chrome to count (5 s)', () => {
  const b = silentWav()
  const v = new DataView(b.buffer)
  expect(String.fromCharCode(...b.slice(0, 4), ...b.slice(8, 16), ...b.slice(36, 40))).toBe('RIFFWAVEfmt data')
  expect(v.getUint32(4, true)).toBe(b.length - 8)
  expect(v.getUint32(40, true)).toBe(b.length - 44)
  expect((b.length - 44) / v.getUint32(28, true)).toBe(SILENCE_SEC)
  expect(SILENCE_SEC).toBeGreaterThanOrEqual(5)
  expect(b.slice(44).every((x) => x === 128)).toBe(true)
})

it('takes the audio only for an app that asks', () => {
  show({})
  expect(played).not.toHaveBeenCalled()
})

it('holds through new callbacks, and lets go at the end', () => {
  show({ holdAudio: true, actions: { stop: () => 1 } })
  show({ holdAudio: true, actions: { stop: () => 2 } })
  expect(played).toHaveBeenCalledTimes(1)
  expect(paused).not.toHaveBeenCalled()
  show({ holdAudio: true, active: false })
  expect(paused).toHaveBeenCalledTimes(1)
  expect(navigator.mediaSession.playbackState).toBe('none')
})
