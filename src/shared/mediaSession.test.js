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

const ACTIONS = ['play', 'pause', 'stop', 'nexttrack', 'previoustrack']
const handlerFor = (name) => {
  const calls = navigator.mediaSession.setActionHandler.mock.calls.filter(([n]) => n === name)
  return calls.length ? calls[calls.length - 1][1] : undefined
}

it('sets each action to the handler given, and to null when left out', () => {
  const play = () => 1
  const stop = () => 2
  show({ actions: { play, stop } })
  expect(handlerFor('play')).toBe(play)
  expect(handlerFor('stop')).toBe(stop)
  for (const name of ['pause', 'nexttrack', 'previoustrack']) expect(handlerFor(name)).toBeNull()
})

it('resets all five actions to null when active flips false', () => {
  show({ actions: Object.fromEntries(ACTIONS.map((n) => [n, () => n])) })
  navigator.mediaSession.setActionHandler.mockClear()
  show({ active: false })
  const calls = navigator.mediaSession.setActionHandler.mock.calls
  expect(calls).toHaveLength(5)
  expect(calls.map(([n]) => n).sort()).toEqual([...ACTIONS].sort())
  expect(calls.every(([, fn]) => fn === null)).toBe(true)
})

it('resets all five actions to null on unmount', () => {
  show({ actions: Object.fromEntries(ACTIONS.map((n) => [n, () => n])) })
  navigator.mediaSession.setActionHandler.mockClear()
  act(() => root.render(null))
  const calls = navigator.mediaSession.setActionHandler.mock.calls
  expect(calls).toHaveLength(5)
  expect(calls.every(([, fn]) => fn === null)).toBe(true)
  root = createRoot(document.createElement('div'))
})

it('maps status to playbackState: running, paused, anything else', () => {
  show({ status: 'running' })
  expect(navigator.mediaSession.playbackState).toBe('playing')
  show({ status: 'paused' })
  expect(navigator.mediaSession.playbackState).toBe('paused')
  show({ status: 'idle' })
  expect(navigator.mediaSession.playbackState).toBe('none')
})

it('publishes the metadata when MediaMetadata exists, and skips it when not', () => {
  vi.stubGlobal('MediaMetadata', class { constructor(init) { Object.assign(this, init) } })
  show({ title: 'Box', artist: 'Tempo', album: 'Calm' })
  expect(navigator.mediaSession.metadata).toMatchObject({ title: 'Box', artist: 'Tempo', album: 'Calm' })
  vi.unstubAllGlobals()
  vi.stubGlobal('Audio', class { play() { return Promise.resolve() } pause() {} })
  expect(() => show({ title: 'Other' })).not.toThrow()
})

it('does nothing, and does not throw, without navigator.mediaSession', () => {
  delete navigator.mediaSession
  expect(() => show({ actions: { play: () => 1 } })).not.toThrow()
})

it('swallows a play() the browser refuses', () => {
  vi.stubGlobal('Audio', class {
    paused = true
    play() { return Promise.reject(new Error('NotAllowedError')) }
    pause() {}
  })
  expect(() => show({ holdAudio: true })).not.toThrow()
})

it('creates the shared audio once and loops it', async () => {
  const made = vi.fn()
  const instances = []
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
  vi.stubGlobal('Audio', class {
    paused = true
    constructor() { made(); instances.push(this) }
    play() { this.paused = false; return Promise.resolve() }
    pause() { this.paused = true }
  })
  vi.resetModules()
  const fresh = await import('./mediaSession')
  const Probe = () => { fresh.useMediaSession({ active: true, status: 'running', holdAudio: true }); return null }
  act(() => root.render(createElement(Probe)))
  act(() => root.render(null))
  root = createRoot(document.createElement('div'))
  act(() => root.render(createElement(Probe)))
  expect(made).toHaveBeenCalledTimes(1)
  expect(instances[0].loop).toBe(true)
  vi.restoreAllMocks()
})
