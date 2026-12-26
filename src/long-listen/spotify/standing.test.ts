// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { playThrough, standingPlaylist, STANDING_KEY } from './standing'
import { SpotifyUnavailable } from './client'

type Call = { uris: string[]; from: number; context?: string }
function fake(opts: { scope?: boolean; writeFails?: (id?: string) => boolean; playFails?: (context?: string) => Error | null } = {}) {
  const plays: Call[] = []
  const writes: { id?: string; uris: string[] }[] = []
  let n = 0
  return {
    plays, writes,
    client: {
      hasScope: () => opts.scope !== false,
      writePlaylist: async (_n: string, _d: string, uris: string[], id?: string, onCreated?: (m: { id: string; url: string }) => unknown) => {
        writes.push({ id, uris })
        if (opts.writeFails?.(id)) throw new Error('nope')
        const made = id ? { id, url: `u/${id}` } : { id: `pl${++n}`, url: `u/pl${n}` }
        if (!id) await onCreated?.(made)
        return made
      },
      play: async (uris: string[], from: number, _p: number, _d?: string, context?: string) => {
        const e = opts.playFails?.(context)
        if (e) throw e
        plays.push({ uris, from, context })
      },
    } as never,
  }
}

describe('the standing playlist', () => {
  beforeEach(() => localStorage.clear())

  it('is made on the first Play and played from, at the movement asked', async () => {
    const f = fake()
    await playThrough(f.client, ['a', 'b', 'c'], 1, 0, undefined, true)
    expect(f.plays).toEqual([{ uris: ['a', 'b', 'c'], from: 1, context: 'spotify:playlist:pl1' }])
    expect(standingPlaylist()).toMatchObject({ id: 'pl1', uris: ['a', 'b', 'c'] })
  })

  it('is refilled for another work, never made twice, and left alone for the same one', async () => {
    const f = fake()
    await playThrough(f.client, ['a'], 0, 0, undefined, true)
    await playThrough(f.client, ['x', 'y'], 0, 0, undefined, true)
    await playThrough(f.client, ['x', 'y'], 1, 0, undefined, true)
    expect(f.writes).toEqual([{ id: undefined, uris: ['a'] }, { id: 'pl1', uris: ['x', 'y'] }])
    expect(f.plays.map((p) => p.context)).toEqual(['spotify:playlist:pl1', 'spotify:playlist:pl1', 'spotify:playlist:pl1'])
  })

  it('is made afresh, once, when the one held can no longer be filled', async () => {
    localStorage.setItem(STANDING_KEY, JSON.stringify({ id: 'gone', url: 'u', uris: [] }))
    const f = fake({ writeFails: (id) => id === 'gone' })
    await playThrough(f.client, ['a'], 0, 0, undefined, true)
    expect(f.plays[0].context).toBe('spotify:playlist:pl1')
  })

  it('plays the tracks as they are when off, without permission, or when the playlist fails', async () => {
    for (const [f, on] of [[fake(), false], [fake({ scope: false }), true], [fake({ writeFails: () => true }), true]] as const) {
      await playThrough(f.client, ['a'], 0, 0, undefined, on)
      expect(f.plays).toEqual([{ uris: ['a'], from: 0, context: undefined }])
      localStorage.clear()
    }
  })

  it('falls back to the tracks when Spotify won’t play the playlist, but says “no device” as it is', async () => {
    const f = fake({ playFails: (c) => (c ? new SpotifyUnavailable('failed', 'x') : null) })
    await playThrough(f.client, ['a'], 0, 0, undefined, true)
    expect(f.plays).toEqual([{ uris: ['a'], from: 0, context: undefined }])
    const g = fake({ playFails: () => new SpotifyUnavailable('no-device', 'Open Spotify') })
    await expect(playThrough(g.client, ['a'], 0, 0, undefined, true)).rejects.toThrow('Open Spotify')
  })
})
