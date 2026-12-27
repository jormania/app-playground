// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { startOnOpen } from './playback'
import { keepPlace } from './place'
import { SpotifyUnavailable } from '../spotify/client'

type Dev = { id?: string; name: string; type: string; active: boolean; restricted: boolean }
function client(opts: { np?: object | null; failsUntilDevice?: boolean; devices?: Dev[][] } = {}) {
  const calls: string[] = []
  let lists = opts.devices ?? []
  return {
    calls,
    spotify: {
      connected: true,
      hasScope: () => false,
      nowPlaying: async () => opts.np ?? null,
      devices: async () => { const l = lists[0] ?? []; lists = lists.slice(1); return l },
      play: vi.fn(async (uris: string[], from: number, pos: number, device?: string) => {
        if (opts.failsUntilDevice && !device) throw new SpotifyUnavailable('no-device', 'Open Spotify')
        calls.push(`play ${uris.join()} @${from}:${pos}${device ? ` on ${device}` : ''}`)
      }),
      resume: vi.fn(async () => { calls.push('resume') }),
      pause: async () => {},
    } as never,
  }
}
const now = (trackId: string, isPlaying: boolean, progressMs: number) => ({ trackId, trackName: '', isPlaying, progressMs, durationMs: 300_000 })
const noWait = async () => {}

describe('Spotify’s icon starts the work as Spotify opens', () => {
  beforeEach(() => localStorage.clear())

  it('plays the work from the top in place of whatever is on', async () => {
    const c = client({ np: now('other', true, 1000) })
    await startOnOpen(c.spotify, ['a', 'b'], undefined, noWait)
    expect(c.calls).toEqual(['play spotify:track:a,spotify:track:b @0:0'])
  })

  it('carries on from where it was left on this device', async () => {
    keepPlace(['a', 'b'], { index: 1, progressMs: 90_000, at: Date.now() })
    const c = client()
    await startOnOpen(c.spotify, ['a', 'b'], undefined, noWait)
    expect(c.calls).toEqual(['play spotify:track:a,spotify:track:b @1:90000'])
  })

  it('leaves it alone when it is already playing', async () => {
    const c = client({ np: now('b', true, 5000) })
    await startOnOpen(c.spotify, ['a', 'b'], undefined, noWait)
    expect(c.calls).toEqual([])
  })

  it('starts it again at the very place it is paused, by its track, never a bare resume', async () => {
    const c = client({ np: now('b', false, 42_000) })
    await startOnOpen(c.spotify, ['a', 'b'], undefined, noWait)
    expect(c.calls).toEqual(['play spotify:track:a,spotify:track:b @1:42000'])
  })

  it('with Spotify closed, plays on the phone once it shows', async () => {
    const phone = { id: 'p1', name: 'S24', type: 'Smartphone', active: false, restricted: false }
    const c = client({ failsUntilDevice: true, devices: [[], [phone]] })
    await startOnOpen(c.spotify, ['a'], undefined, noWait)
    expect(c.calls).toEqual(['play spotify:track:a @0:0 on p1'])
  })

  it('never guesses between several devices, and does nothing when not connected', async () => {
    const two = [{ id: 'p1', name: 'S24', type: 'Smartphone', active: false, restricted: false }, { id: 'p2', name: 'Pixel', type: 'Smartphone', active: false, restricted: false }]
    const c = client({ failsUntilDevice: true, devices: [two, two, two] })
    await startOnOpen(c.spotify, ['a'], undefined, noWait)
    expect(c.calls).toEqual([])
    const off = client()
    ;(off.spotify as { connected: boolean }).connected = false
    await startOnOpen(off.spotify, ['a'], undefined, noWait)
    expect(off.calls).toEqual([])
  })
})
