import { describe, it, expect } from 'vitest'
import { listeningState, latestFeedback, timesHeard } from './listening'
import type { Feedback, ListeningEvent } from './types'

const ev = (at: string, kind: ListeningEvent['kind'], source: ListeningEvent['source'] = 'manual'): ListeningEvent =>
  ({ id: at, at, kind, source, recordingId: 'r1', workId: 'w1' })

describe('listening state', () => {
  it('starts as not started and follows the listener’s own marks', () => {
    expect(listeningState([], 'r1')).toBe('not-started')
    expect(listeningState([ev('1', 'listening'), ev('2', 'heard')], 'r1')).toBe('heard')
    expect(listeningState([ev('1', 'heard'), ev('2', 'reset')], 'r1')).toBe('not-started')
    expect(listeningState([ev('1', 'skipped')], 'r1')).toBe('skipped')
  })

  it('lets Spotify move things forward but never undo the listener', () => {
    expect(listeningState([ev('1', 'partial', 'spotify-recent')], 'r1')).toBe('listening')
    expect(listeningState([ev('1', 'heard'), ev('2', 'partial', 'spotify-recent')], 'r1')).toBe('heard')
    expect(listeningState([ev('1', 'heard', 'spotify-recent'), ev('2', 'skipped')], 'r1')).toBe('skipped')
    expect(listeningState([ev('1', 'skipped'), ev('2', 'heard', 'spotify-recent')], 'r1')).toBe('heard')
  })

  it('opening a recording in Spotify counts as listening, not hearing', () => {
    expect(listeningState([ev('1', 'opened', 'app')], 'r1')).toBe('listening')
  })

  it('places a Spotify play at the time it was played, so a reset made after it holds', () => {
    const played: ListeningEvent = { id: 'p', at: '2026-10-09T09:00:00Z', kind: 'heard', recordingId: 'r1', workId: 'w', source: 'spotify-recent', playedAt: '2026-10-07T20:00:00Z', playedUntil: '2026-10-07T20:40:00Z' }
    const reset: ListeningEvent = { id: 'm', at: '2026-10-08T10:00:00Z', kind: 'reset', recordingId: 'r1', workId: 'w', source: 'manual' }
    // The play arrived on a sync after the reset, but happened before it.
    expect(listeningState([reset, played], 'r1')).toBe('not-started')
  })

  it('counts separate hearings for the curator, never for display', () => {
    expect(timesHeard([ev('1', 'heard'), ev('2', 'heard', 'spotify-recent')], 'r1')).toBe(2)
  })
})

describe('feedback', () => {
  it('keeps the latest reaction and every note', () => {
    const fb = (at: string, extra: Partial<Feedback>): Feedback => ({ id: at, at, target: { type: 'recording', id: 'r1' }, ...extra })
    expect(latestFeedback([
      fb('1', { reaction: 'interesting', note: 'Odd but compelling.' }),
      fb('2', { reaction: 'loved', more: 'yes', note: 'Second time it clicked.' }),
      { id: 'x', at: '3', target: { type: 'recording', id: 'other' }, reaction: 'not-for-me' },
    ], 'r1')).toEqual({ reaction: 'loved', more: 'yes', notes: ['Odd but compelling.', 'Second time it clicked.'] })
  })
})

describe('shownState', () => {
  it('reads a reaction, with no mark or after a start, as heard, and leaves a skip and a heard as they are', async () => {
    const { shownState } = await import('./listening')
    expect(shownState('not-started', 'loved')).toBe('heard')
    expect(shownState('not-started')).toBe('not-started')
    expect(shownState('listening', 'loved')).toBe('heard')
    expect(shownState('listening')).toBe('listening')
    expect(shownState('skipped', 'not-for-me')).toBe('skipped')
  })
})

describe('the same words, once', () => {
  it('keeps a note said twice, on the recording and on the work, as one', async () => {
    const { itemFeedback } = await import('./standIns')
    const fb = (id: string, target: Feedback['target'], note: string): Feedback => ({ id, at: `2026-12-0${id}T10:00:00Z`, target, note })
    const all = [fb('1', { type: 'recording', id: 'r' }, 'The build-up'), fb('2', { type: 'recording', id: 'r' }, 'the build-up.'), fb('3', { type: 'work', id: 'w' }, 'The build-up'), fb('4', { type: 'work', id: 'w' }, 'Another thing')]
    expect(itemFeedback(all, ['r'], 'w').notes).toEqual(['The build-up', 'Another thing'])
  })
})

describe('heard, then begun again and left halfway (27 December 2026, the owner’s scenario)', () => {
  // Heard through, a word given; weeks later played again from the app and paused partway, with Spotify's
  // history adding its own partial play. The work stays heard everywhere that reads its state.
  const events = [
    ev('2026-11-01T20:00:00Z', 'play-started', 'app'),
    ev('2026-11-01T20:40:00Z', 'heard', 'app'),
    ev('2026-12-20T21:00:00Z', 'play-started', 'app'),
    ev('2026-12-20T21:10:00Z', 'listening', 'app'),
    ev('2026-12-20T21:12:00Z', 'partial', 'spotify-recent'),
  ]
  it('is still heard, and was heard once', () => {
    expect(listeningState(events, 'r1')).toBe('heard')
    expect(timesHeard(events, 'r1')).toBe(1)
  })
  it('read with a stand-in that was the one replayed, it is still heard', () => {
    const replay = events.slice(2).map((e) => ({ ...e, recordingId: 'r2' }))
    expect(listeningState([...events.slice(0, 2), ...replay], ['r1', 'r2'])).toBe('heard')
  })
})
