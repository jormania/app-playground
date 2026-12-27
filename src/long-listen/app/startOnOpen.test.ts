// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { startOnOpen } from './playback'
import { keepPlace } from './place'

function client(opts: { np?: object | null; fails?: boolean } = {}) {
  const calls: string[] = []
  return {
    calls,
    spotify: {
      connected: true,
      hasScope: () => false,
      nowPlaying: async () => opts.np ?? null,
      play: vi.fn(async (uris: string[], from: number, pos: number) => { calls.push(`play ${uris.join()} @${from}:${pos}`); if (opts.fails) throw new Error('no device') }),
      resume: vi.fn(async () => { calls.push('resume') }),
      pause: async () => {},
    } as never,
  }
}
const settle = () => new Promise((r) => setTimeout(r, 0))

describe('Spotify’s icon starts the work as Spotify opens', () => {
  beforeEach(() => localStorage.clear())

  it('plays the work from the top in place of whatever is on', async () => {
    const c = client()
    startOnOpen(c.spotify, ['a', 'b'])
    await settle()
    expect(c.calls).toEqual(['play spotify:track:a,spotify:track:b @0:0'])
  })

  it('carries on from where it was left on this device', async () => {
    keepPlace(['a', 'b'], { index: 1, progressMs: 90_000, at: Date.now() })
    const c = client()
    startOnOpen(c.spotify, ['a', 'b'])
    await settle()
    expect(c.calls).toEqual(['play spotify:track:a,spotify:track:b @1:90000'])
  })

  it('stays quiet when nothing can play yet, and does nothing when not connected', async () => {
    const c = client({ fails: true })
    expect(() => startOnOpen(c.spotify, ['a'])).not.toThrow()
    await settle()
    const off = client()
    ;(off.spotify as { connected: boolean }).connected = false
    startOnOpen(off.spotify, ['a'])
    await settle()
    expect(off.calls).toEqual([])
  })
})
