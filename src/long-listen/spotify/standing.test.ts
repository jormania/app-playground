// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { playThrough, standingPlaylist, STANDING_KEY } from './standing'
import { PlaylistGone, SpotifyUnavailable } from './client'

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
        if (opts.writeFails?.(id)) throw id ? new PlaylistGone('gone') : new Error('nope')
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

  it('is refilled for every Play, the same work too, and never made twice', async () => {
    const f = fake()
    await playThrough(f.client, ['a'], 0, 0, undefined, true)
    await playThrough(f.client, ['x', 'y'], 0, 0, undefined, true)
    await playThrough(f.client, ['x', 'y'], 1, 0, undefined, true)
    expect(f.writes).toEqual([{ id: undefined, uris: ['a'] }, { id: 'pl1', uris: ['x', 'y'] }, { id: 'pl1', uris: ['x', 'y'] }])
    expect(f.plays.map((p) => p.context)).toEqual(['spotify:playlist:pl1', 'spotify:playlist:pl1', 'spotify:playlist:pl1'])
  })

  it('is made afresh, once, when the one held can no longer be filled', async () => {
    localStorage.setItem(STANDING_KEY, JSON.stringify({ id: 'gone', url: 'u', uris: [] }))
    const f = fake({ writeFails: (id) => id === 'gone' })
    await playThrough(f.client, ['a'], 0, 0, undefined, true)
    expect(f.plays[0].context).toBe('spotify:playlist:pl1')
  })

  it('is never made twice: not for a hiccup, nor for two fills at once', async () => {
    localStorage.setItem(STANDING_KEY, JSON.stringify({ id: 'pl9', url: 'u', uris: [] }))
    const hiccup = fake()
    ;(hiccup.client as { writePlaylist: unknown }).writePlaylist = async () => { throw new SpotifyUnavailable('busy', 'slow down') }
    await playThrough(hiccup.client, ['a'], 0, 0, undefined, true)
    expect(standingPlaylist()?.id).toBe('pl9')
    localStorage.clear()
    const f = fake()
    await Promise.all([playThrough(f.client, ['a'], 0, 0, undefined, true), playThrough(f.client, ['b'], 0, 0, undefined, true)])
    expect(f.writes.filter((w) => w.id === undefined)).toHaveLength(1)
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

  it('tries the tracks when the playlist answers "not found" (not yet refreshed), and says Premium as it is', async () => {
    const f = fake({ playFails: (c) => (c ? new SpotifyUnavailable('no-device', 'x') : null) })
    await playThrough(f.client, ['a', 'b'], 1, 5000, undefined, true)
    expect(f.plays).toEqual([{ uris: ['a', 'b'], from: 1, context: undefined }])
    const g = fake({ playFails: (c) => (c ? new SpotifyUnavailable('premium', 'Premium') : null) })
    await expect(playThrough(g.client, ['a'], 0, 0, undefined, true)).rejects.toThrow('Premium')
    expect(g.plays).toEqual([])
  })

  it('is refilled when another device filled it since, so the work asked for plays', async () => {
    localStorage.setItem(STANDING_KEY, JSON.stringify({ id: 'pl9', url: 'u', uris: ['a', 'b'] }))
    const f = fake()
    await playThrough(f.client, ['a', 'b'], 0, 0, undefined, true)
    expect(f.writes).toEqual([{ id: 'pl9', uris: ['a', 'b'] }])
  })
})

describe('the standing playlist across devices, and the line about it', () => {
  beforeEach(() => localStorage.clear())

  it('is kept in the journey, and a device with none refills the one the backup carries', async () => {
    const { Repo, memoryStore } = await import('../store/repo')
    const { STANDING_MARK } = await import('./standing')
    const repo = new Repo(memoryStore())
    const f = fake()
    await playThrough(f.client, ['a'], 0, 0, undefined, true, repo)
    expect((await repo.marks.get(STANDING_MARK))?.value).toMatchObject({ id: 'pl1' })
    localStorage.clear()
    const g = fake()
    await playThrough(g.client, ['b'], 0, 0, undefined, true, repo)
    expect(g.writes).toEqual([{ id: 'pl1', uris: ['b'] }])
  })

  it('is new once made, and no longer once seen', async () => {
    const { standingIsNew, standingSeen } = await import('./standing')
    const f = fake()
    expect(standingIsNew()).toBe(false)
    await playThrough(f.client, ['a'], 0, 0, undefined, true)
    expect(standingIsNew()).toBe(true)
    standingSeen()
    await playThrough(f.client, ['b'], 0, 0, undefined, true)
    expect(standingIsNew()).toBe(false)
  })

  it('gives "open in Spotify" the filled playlist, or nothing when off or it can’t be made', async () => {
    const { standingUrlFor } = await import('./standing')
    expect(await standingUrlFor(fake().client, ['a'], true)).toBe('u/pl1')
    localStorage.clear()
    expect(await standingUrlFor(fake().client, ['a'], false)).toBeNull()
    expect(await standingUrlFor(fake({ writeFails: () => true }).client, ['a'], true)).toBeNull()
  })
})
