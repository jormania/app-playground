import { describe, expect, it } from 'vitest'
import type { LogRecord } from '../log'
import { inviteDue, INVITE_STEP } from './TimeInvite'

const at = (d: string) => `${d}T15:00:00.000Z`
const finished = (stars: number, songId = 's1', d = '2026-11-20'): LogRecord =>
  ({ type: 'song_finished', songId, practice: 'right', stars, score: 1, hit: 3, total: 3, wrong: 0, at: at(d) }) as LogRecord
const answered = (d: string, accepted = false): LogRecord =>
  ({ type: 'suggestion', setting: 'onWrong', to: 'show', accepted, songId: 's1', step: INVITE_STEP, at: at(d) }) as LogRecord
const now = new Date('2026-11-29T12:00:00')

describe('the play-in-time invitation', () => {
  it('is due on a song with three stars from a finished run', () => {
    expect(inviteDue([finished(3)], 's1', now)).toBe(true)
  })
  it('isn’t due below three stars, or for another song’s three', () => {
    expect(inviteDue([finished(2)], 's1', now)).toBe(false)
    expect(inviteDue([finished(3, 's2')], 's1', now)).toBe(false)
  })
  it('waits a week after an answer, on any song', () => {
    expect(inviteDue([finished(3), answered('2026-11-25')], 's1', now)).toBe(false)
    expect(inviteDue([finished(3), answered('2026-11-22')], 's1', now)).toBe(true)
  })
  it('ignores the report’s own invitations', () => {
    const report = { type: 'suggestion', setting: 'onWrong', to: 'show', accepted: false, songId: 's1', at: at('2026-11-28') } as LogRecord
    expect(inviteDue([finished(3), report], 's1', now)).toBe(true)
  })
  it('waits two weeks after she went back to Wait for it herself', () => {
    const back = (d: string, songId?: string) => ({ type: 'setting_changed', key: 'onWrong', from: 'show', to: 'wait', ...(songId ? { songId } : {}), at: at(d) }) as LogRecord
    expect(inviteDue([finished(3), back('2026-11-20')], 's1', now)).toBe(false)
    expect(inviteDue([finished(3), back('2026-11-20', 's1')], 's1', now)).toBe(false)
    expect(inviteDue([finished(3), back('2026-11-14')], 's1', now)).toBe(true)
  })
})
