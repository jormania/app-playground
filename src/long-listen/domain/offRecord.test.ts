import { describe, expect, it } from 'vitest'
import { eventsOnRecord, feedbackOnRecord, offRecordOf } from './offRecord'
import type { Feedback, ListeningEvent, Programme } from './types'

const prog = (id: string, recordings: string[], offRecord = false) => ({
  id,
  sitting: offRecord ? { request: '', hours: 1 as const, offRecord: true } : undefined,
  sections: [{ items: recordings.map((r) => ({ recordingId: r })) }],
}) as unknown as Programme

const fb = (id: string, target: Feedback['target'], programmeId?: string): Feedback => ({ id, at: '2026-12-11T20:00:00Z', target, programmeId, reaction: 'loved' })
const ev = (id: string, recordingId: string, programmeId?: string): ListeningEvent => ({ id, at: '2026-12-11T20:00:00Z', kind: 'heard', recordingId, workId: 'w', programmeId, source: 'manual' })

describe('off the record', () => {
  const off = offRecordOf([prog('week', ['r1', 'shared']), prog('evening', ['r2', 'shared'], true)])

  it('knows the evenings and the recordings only they hold', () => {
    expect([...off.programmes]).toEqual(['evening'])
    expect([...off.recordings]).toEqual(['r2'])
  })

  it('keeps what was said of an evening off the record from the curator', () => {
    const all = [
      fb('a', { type: 'recording', id: 'r1' }, 'week'),
      fb('b', { type: 'recording', id: 'r2' }),
      fb('c', { type: 'work', id: 'w' }, 'evening'),
      fb('d', { type: 'programme', id: 'evening' }),
      fb('e', { type: 'recording', id: 'shared' }),
    ]
    expect(feedbackOnRecord(all, off).map((f) => f.id)).toEqual(['a', 'e'])
  })

  it('keeps its listening from the curator too', () => {
    expect(eventsOnRecord([ev('1', 'r1'), ev('2', 'r2'), ev('3', 'shared', 'evening'), ev('4', 'shared')], off).map((e) => e.id)).toEqual(['1', '4'])
  })

  it('changes nothing when no evening is off the record', () => {
    const none = offRecordOf([prog('week', ['r1'])])
    const all = [fb('a', { type: 'recording', id: 'r1' })]
    expect(feedbackOnRecord(all, none)).toBe(all)
  })
})
