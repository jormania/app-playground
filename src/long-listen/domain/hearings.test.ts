import { describe, expect, it } from 'vitest'
import type { Feedback, ListeningEvent, Programme, Recording } from './types'
import { hearingsOf, type HearingsInput } from './hearings'

const TZ = 'Europe/Bucharest'
const MIN = 60_000
const rec = (id: string, minutes = 40, over: Partial<Recording> = {}): Recording => ({
  id, workId: `w-${id}`, soloistIds: [], character: [], verification: 'verified',
  spotify: { albumId: '', albumName: '', albumUri: '', artistNames: [], trackIds: [`${id}1`, `${id}2`], trackUris: [], confidence: 'strong', matchedAt: '', durationMs: minutes * MIN, trackDurationsMs: [minutes * MIN * 0.25, minutes * MIN * 0.75] }, ...over,
})
let n = 0
const ev = (kind: ListeningEvent['kind'], at: string, over: Partial<ListeningEvent> = {}): ListeningEvent => ({ id: `e${++n}`, kind, at, recordingId: 'a', workId: 'w-a', source: 'manual', ...over })
const read = (events: ListeningEvent[], over: Partial<HearingsInput> = {}) => hearingsOf({ events, feedback: [], recordings: [rec('a'), rec('b', 20)], programmes: [], comparisons: [], ...over }, TZ)

describe('hearings', () => {
  it('reads one evening with one work as one hearing, whoever saw it', () => {
    const out = read([
      ev('play-started', '2026-12-01T18:00:00Z', { source: 'app' }),
      ev('heard', '2026-12-01T21:00:00Z', { source: 'spotify-recent', playedAt: '2026-12-01T18:10:00Z', playedUntil: '2026-12-01T18:40:00Z', tracksPlayed: 2, tracksTotal: 2 }),
      ev('heard', '2026-12-01T18:45:00Z'),
    ])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ day: '2026-12-01', whole: true, ms: 40 * MIN })
  })
  it('counts two evenings as two, and the small hours as the evening before', () => {
    expect(read([ev('heard', '2026-12-01T18:00:00Z'), ev('heard', '2026-12-05T23:30:00Z')]).map((h) => h.day)).toEqual(['2026-12-01', '2026-12-05'])
  })
  it('says nothing of a tap on Play alone, and drops what "Not started" takes back', () => {
    expect(read([ev('play-started', '2026-12-01T18:00:00Z', { source: 'app' })])).toEqual([])
    expect(read([ev('heard', '2026-12-01T18:00:00Z'), ev('reset', '2026-12-02T18:00:00Z')])).toEqual([])
  })
  it('adds a work heard over two evenings up to its own length, never past it', () => {
    const out = read([
      ev('partial', '2026-12-01T20:00:00Z', { source: 'spotify-recent', playedAt: '2026-12-01T18:00:00Z', tracksPlayed: 1, tracksTotal: 2, tracksSeen: ['a1'] }),
      ev('partial', '2026-12-02T20:00:00Z', { source: 'spotify-recent', playedAt: '2026-12-02T18:00:00Z', tracksPlayed: 1, tracksTotal: 2, tracksSeen: ['a2'] }),
      ev('heard', '2026-12-03T09:00:00Z'),
    ])
    expect(out.reduce((k, h) => k + (h.ms ?? 0), 0)).toBe(40 * MIN)
    expect(out.map((h) => h.whole)).toEqual([false, true])
  })
  it('takes a word on a recording as its hearing, but not on one that was skipped', () => {
    const feedback: Feedback[] = [{ id: 'f', at: '2026-12-01T20:00:00Z', target: { type: 'recording', id: 'a' }, reaction: 'not-for-me' }]
    expect(read([], { feedback })).toHaveLength(1)
    expect(read([ev('skipped', '2026-12-01T19:00:00Z')], { feedback })).toEqual([])
  })
  it('reads the same tracks under two ids as one performance', () => {
    const twin = rec('c', 40)
    twin.spotify!.trackIds = ['a1', 'a2']
    expect(read([ev('heard', '2026-12-01T18:00:00Z'), ev('heard', '2026-12-01T18:05:00Z', { recordingId: 'c', workId: 'w-c' })], { recordings: [rec('a'), twin] })).toHaveLength(1)
  })
  it('gives no length to a work whose length nothing says, nor eight hours to one marked heard', () => {
    expect(read([ev('heard', '2026-12-01T18:00:00Z')], { recordings: [rec('a', 40, { spotify: undefined, verification: 'not-found' })] })[0].ms).toBeUndefined()
    expect(read([ev('heard', '2026-12-01T18:00:00Z')], { recordings: [rec('a', 504)] })[0].ms).toBeUndefined()
  })
  it('names the programme that held it by then', () => {
    const p = (id: string, createdAt: string) => ({ id, createdAt, weekKey: '2026-W49', comparisonIds: [], sections: [{ id: 's', role: '', heading: '', items: [{ id: 'i', workId: 'w-a', recordingId: 'a', proposed: { composer: 'C', work: 'A', soloists: [] } }] }] }) as unknown as Programme
    const programmes = [p('p1', '2026-11-01T00:00:00Z'), p('p2', '2026-12-10T00:00:00Z')]
    expect(read([ev('heard', '2026-12-01T18:00:00Z', { source: 'spotify-recent' })], { programmes })[0].programmeId).toBe('p1')
  })
})
