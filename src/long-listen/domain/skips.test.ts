import { describe, expect, it } from 'vitest'
import { skipReason } from './skips'
import type { Feedback, ListeningEvent, SkipReason } from './types'

const ev = (at: string, kind: ListeningEvent['kind']): ListeningEvent => ({ id: at, at, kind, recordingId: 'r', workId: 'w', source: 'manual' })
const why = (at: string, skip: SkipReason | 'none'): Feedback => ({ id: at, at, target: { type: 'work', id: 'w' }, skip })
const read = (events: ListeningEvent[], said: Feedback[]) => skipReason(events, said, ['r'], 'w')

describe('why a work was skipped', () => {
  it('is the last reason given, until it is taken back', () => {
    expect(read([ev('1', 'skipped')], [])).toBeUndefined()
    expect(read([ev('1', 'skipped')], [why('2', 'too-long'), why('3', 'not-tonight')])).toBe('not-tonight')
    expect(read([ev('1', 'skipped')], [why('2', 'too-long'), why('3', 'none')])).toBeUndefined()
  })

  it('belongs to its skip: gone once the work is heard, and not carried to a later skip', () => {
    expect(read([ev('1', 'skipped'), ev('3', 'heard')], [why('2', 'too-long')])).toBeUndefined()
    expect(read([ev('1', 'skipped'), ev('3', 'reset'), ev('4', 'skipped')], [why('2', 'too-long')])).toBeUndefined()
  })
})
