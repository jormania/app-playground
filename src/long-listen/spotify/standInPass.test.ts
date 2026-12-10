import { describe, it, expect, vi } from 'vitest'
import { Repo, memoryStore } from '../store/repo'
import type { Comparison, Programme, ProposedRecording } from '../domain/types'
import type { SpotifyClient } from './client'
import { MATCHER_VERSION } from './match'
import { standInPass } from './standInPass'

const mer: ProposedRecording = { composer: 'Claude Debussy', work: 'La mer', conductor: 'Pierre Boulez', orchestra: 'Cleveland Orchestra', soloists: [] }
const nuages: ProposedRecording = { composer: 'Claude Debussy', work: 'Nocturnes', conductor: 'Someone Unfound', orchestra: 'Nowhere Orchestra', soloists: [] }
const programme = {
  id: 'p1', weekKey: '2026-W49', sections: [{ id: 's', role: 'start', heading: 'H', items: [
    { id: 'i1', workId: 'w1', recordingId: 'r1', proposed: mer, why: '', whyThisRecording: '', listenFor: [] },
    { id: 'i2', workId: 'w2', recordingId: 'r2', proposed: nuages, why: '', whyThisRecording: '', listenFor: [] },
  ] }], comparisonIds: [],
} as unknown as Programme
const confirmed = { albumId: 'a', albumName: 'A', albumUri: 'u', artistNames: [], trackIds: ['t'], trackUris: [], confidence: 'strong' as const, matchedAt: 'x' }

async function seeded() {
  const repo = new Repo(memoryStore())
  await repo.programmes.put(programme)
  await repo.recordings.put({ id: 'r1', workId: 'w1', soloistIds: [], character: [], verification: 'verified', checkedWith: MATCHER_VERSION, spotify: confirmed })
  await repo.recordings.put({ id: 'r2', workId: 'w2', soloistIds: [], character: [], verification: 'not-found', checkedWith: MATCHER_VERSION })
  return repo
}

const candidateTrack = { id: 'n1', name: 'Nocturnes, L. 91: I. Nuages', artists: [{ name: 'Claude Debussy' }, { name: 'Jean Martinon' }], album: { id: 'mart', name: 'Debussy: Nocturnes', release_date: '1973' } }
const spotifyWith = (tracks: unknown[]) => ({ connected: true, searchTracks: vi.fn(async () => tracks) }) as unknown as SpotifyClient

/** A chooser that stores a stand-in as the journey would, its recording found or not on Spotify. */
function chooser(repo: Repo, standInFound: boolean) {
  let n = 0
  return {
    calls: [] as { itemId: string; replace?: boolean }[],
    async compare(programmeId: string, itemId: string, opts: { replace?: boolean }) {
      this.calls.push({ itemId, replace: opts.replace })
      const rid = `rs${++n}`
      await repo.recordings.put({ id: rid, workId: 'w2', soloistIds: [], character: [], verification: standInFound ? 'verified' : 'not-found', checkedWith: MATCHER_VERSION, ...(standInFound ? { spotify: confirmed } : {}) })
      const cmp: Comparison = {
        id: `cmp:${programmeId}:${itemId}`, workId: 'w2', framing: '', whyBoth: '', origin: 'on-request', standIn: true, createdAt: 'x',
        ...(opts.replace ? { standInTries: n } : {}),
        perspectives: [{ recordingId: 'r2', proposed: nuages, character: '' }, { recordingId: rid, proposed: { ...nuages, conductor: 'Jean Martinon' }, character: '' }],
      }
      await repo.comparisons.put(cmp)
      return cmp
    },
  }
}

describe('every work playable from the start (December 2026)', () => {
  it('chooses a stand-in at once for each work Spotify lacks, and none for one it has', async () => {
    const repo = await seeded()
    const c = chooser(repo, true)
    expect(await standInPass(repo, spotifyWith([candidateTrack]), c, 'p1')).toBe(1)
    expect(c.calls).toEqual([{ itemId: 'i2', replace: false }])
    // Opened again: nothing more to do.
    expect(await standInPass(repo, spotifyWith([candidateTrack]), c, 'p1')).toBe(0)
  })

  it('replaces a stand-in Spotify couldn’t match either, and stops at ten in all (two ranked lists of five)', async () => {
    const repo = await seeded()
    const c = chooser(repo, false)
    await standInPass(repo, spotifyWith([candidateTrack]), c, 'p1')
    await standInPass(repo, spotifyWith([candidateTrack]), c, 'p1')
    expect(c.calls.map((x) => x.replace)).toEqual([false, ...Array(9).fill(true)])
  })

  it('never hands the curator what Spotify has (Developer Policy III.14)', async () => {
    const repo = await seeded()
    const seen: unknown[] = []
    const c = chooser(repo, true)
    const watching = { ...c, compare: (pid: string, iid: string, opts: Record<string, unknown>) => { seen.push(opts); return c.compare.call(c, pid, iid, opts) } }
    await standInPass(repo, spotifyWith([candidateTrack]), watching, 'p1')
    expect(seen).toEqual([{ mustBeOnSpotify: true, replace: false }])
  })

  it('notes a work Spotify has nothing of, and doesn’t search for it again', async () => {
    const repo = await seeded()
    const c = chooser(repo, true)
    const spotify = spotifyWith([])
    expect(await standInPass(repo, spotify, c, 'p1')).toBe(0)
    const searches = (spotify.searchTracks as ReturnType<typeof vi.fn>).mock.calls.length
    expect(await standInPass(repo, spotify, c, 'p1')).toBe(0)
    expect((spotify.searchTracks as ReturnType<typeof vi.fn>).mock.calls.length).toBe(searches)
    expect(c.calls).toEqual([])
  })

  it('does nothing without Spotify connected', async () => {
    const repo = await seeded()
    const c = chooser(repo, true)
    expect(await standInPass(repo, { connected: false } as unknown as SpotifyClient, c, 'p1')).toBe(0)
  })
})
