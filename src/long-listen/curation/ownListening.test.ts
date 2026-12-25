import { describe, expect, it } from 'vitest'
import { ownListening } from './ownListening'
import type { Feedback, ListeningEvent } from '../domain/types'

const ev = (id: string, source: ListeningEvent['source'], kind: ListeningEvent['kind'], recordingId: string): ListeningEvent => ({ id, at: `2026-12-0${id.length}T20:00:00Z`, kind, recordingId, workId: `w-${recordingId}`, source })
const fb = (id: string, recordingId: string, extra: Partial<Feedback> = {}): Feedback => ({ id, at: '2026-12-09T21:00:00Z', target: { type: 'recording', id: recordingId }, ...extra })
const recordings = [{ id: 'r1', workId: 'w-r1' }, { id: 'r2', workId: 'w-r2' }, { id: 'r3', workId: 'w-r3' }]

describe('the listening the curator is told of (Developer Policy III.14)', () => {
  it('keeps the listener’s own marks and leaves out what Spotify or its player saw', () => {
    const events = [ev('a', 'manual', 'heard', 'r1'), ev('bb', 'spotify-recent', 'heard', 'r2'), ev('ccc', 'app', 'heard', 'r3'), ev('dddd', 'manual', 'skipped', 'r3')]
    expect(ownListening(events, [], recordings).map((e) => [e.recordingId, e.kind])).toEqual([['r1', 'heard'], ['r3', 'skipped']])
  })

  it('reads a reaction to a recording as its hearing, once, dated when it was given', () => {
    const events = [ev('a', 'manual', 'heard', 'r1'), ev('bb', 'spotify-recent', 'heard', 'r2')]
    const feedback = [fb('f1', 'r1', { reaction: 'loved' }), fb('f2', 'r2', { reaction: 'liked', programmeId: 'p1' }), fb('f3', 'r2', { reaction: 'loved' }), fb('f4', 'r3', { note: 'a note, no reaction' })]
    const own = ownListening(events, feedback, recordings)
    expect(own.filter((e) => e.recordingId === 'r1')).toHaveLength(1)
    expect(own.filter((e) => e.recordingId === 'r2')).toEqual([{ id: 'said:f2', at: '2026-12-09T21:00:00Z', kind: 'heard', recordingId: 'r2', workId: 'w-r2', programmeId: 'p1', source: 'manual' }])
    expect(own.some((e) => e.recordingId === 'r3')).toBe(false)
  })

  it('reads a reaction to the work itself as its hearing too, by the recording there was to play', () => {
    const said = (id: string, extra: Partial<Feedback>): Feedback => ({ id, at: '2026-12-09T21:00:00Z', target: { type: 'work', id: 'w-r2' }, programmeId: 'p1', ...extra })
    const played = new Map([['p1:w-r2', 'r2']])
    expect(ownListening([ev('bb', 'spotify-recent', 'heard', 'r2')], [said('f1', { reaction: 'loved' }), said('f2', { reaction: 'loved' })], recordings, played)).toEqual([expect.objectContaining({ id: 'said:f1', kind: 'heard', recordingId: 'r2', workId: 'w-r2' })])
    // Marked heard already: that hearing, not a second.
    expect(ownListening([ev('a', 'manual', 'heard', 'r2')], [said('f1', { reaction: 'loved' })], recordings, played)).toHaveLength(1)
    // Knowing a work, or a reason for passing it over, is no hearing.
    expect(ownListening([], [said('f1', { known: true }), said('f2', { skip: 'too-long' })], recordings, played)).toEqual([])
  })

  it('never reads a word on a work passed over as having heard it', () => {
    const skipped = ev('a', 'manual', 'skipped', 'r2')
    const why: Feedback = { id: 'f1', at: '2026-12-09T21:00:00Z', target: { type: 'work', id: 'w-r2' }, reaction: 'not-for-me' }
    expect(ownListening([skipped], [why], recordings)).toEqual([skipped])
  })
})

describe('screenListening', () => {
  it('reads a reaction never marked as its hearing, keeps every event, and leaves a skip a skip', async () => {
    const { screenListening } = await import('./ownListening')
    const { listeningState } = await import('../domain/listening')
    const recs = [{ id: 'r1', workId: 'w1' }, { id: 'r2', workId: 'w2' }, { id: 'r3', workId: 'w3' }]
    const events: ListeningEvent[] = [
      { id: 'e2', at: '2026-12-01T10:00:00Z', kind: 'skipped', recordingId: 'r2', workId: 'w2', source: 'manual' },
      { id: 'e3', at: '2026-12-01T10:00:00Z', kind: 'heard', recordingId: 'r3', workId: 'w3', source: 'spotify-recent' },
    ]
    const fb = (id: string, rid: string, reaction: Feedback['reaction']): Feedback => ({ id, at: '2026-12-02T10:00:00Z', target: { type: 'recording', id: rid }, reaction })
    const out = screenListening(events, [fb('f1', 'r1', 'loved'), fb('f2', 'r2', 'not-for-me')], recs, [], new Map())
    expect(listeningState(out, 'r1')).toBe('heard')
    expect(listeningState(out, 'r2')).toBe('skipped')
    expect(out.filter((e) => e.source === 'spotify-recent')).toHaveLength(1)
  })
})
