import { describe, it, expect } from 'vitest'
import type { ListeningEvent, Programme } from './types'
import { ifThereIsTime, usualWorksReached } from './pace'

const prog = (id: string, weekKey: string, n: number, extra: Partial<Programme> = {}) => ({
  id, weekKey, comparisonIds: [], ...extra,
  sections: [{ id: 's', role: 'start', heading: 'H', items: Array.from({ length: n }, (_, i) => ({ id: `${id}-i${i}`, recordingId: `${id}-r${i}`, workId: `${id}-w${i}` })) }],
}) as unknown as Programme
const heard = (rid: string): ListeningEvent => ({ id: `e-${rid}`, at: '2026-11-01T20:00:00Z', kind: 'heard', recordingId: rid, workId: 'w', source: 'app' })

describe('if there’s time (December 2026)', () => {
  it('reads how many works a week usually reaches, from the weeks behind only', () => {
    const ps = [prog('a', '2026-W45', 9), prog('b', '2026-W46', 9), prog('c', '2026-W47', 9), prog('d', '2026-W48', 9)]
    const events = [
      ...[0, 1, 2, 3, 4].map((i) => heard(`a-r${i}`)),
      ...[0, 1, 2, 3, 4, 5].map((i) => heard(`b-r${i}`)),
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => heard(`c-r${i}`)),
      ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => heard(`d-r${i}`)),
    ]
    expect(usualWorksReached(ps, events, [], '2026-W48')).toBe(6)
    // Fewer than three weeks behind: not yet known.
    expect(usualWorksReached(ps, events, [], '2026-W47')).toBeUndefined()
    // A sitting isn't a week.
    expect(usualWorksReached([...ps.slice(0, 2), prog('s', '2026-W46', 3, { sitting: { request: 'x', hours: 1 } })], events, [], '2026-W49')).toBeUndefined()
    // A programme set aside in a week (nothing reached) doesn't pull the measure down.
    expect(usualWorksReached([...ps, prog('x1', '2026-W46', 9), prog('x2', '2026-W47', 9)], events, [], '2026-W49', new Set(['x1', 'x2']))).toBe(usualWorksReached(ps, events, [], '2026-W49'))
  })

  it('marks the last few, never more than three, never a sitting or more of the theme', () => {
    expect([...ifThereIsTime(prog('p', '2026-W49', 9), 6)]).toEqual(['p-i6', 'p-i7', 'p-i8'])
    expect([...ifThereIsTime(prog('p', '2026-W49', 10), 5)]).toEqual(['p-i7', 'p-i8', 'p-i9'])
    expect([...ifThereIsTime(prog('p', '2026-W49', 7), undefined)]).toEqual(['p-i6'])
    expect(ifThereIsTime(prog('p', '2026-W49', 6), 6).size).toBe(0)
    expect(ifThereIsTime(prog('p', '2026-W49', 9, { sitting: { request: 'x', hours: 2 } }), 3).size).toBe(0)
    expect(ifThereIsTime(prog('p', '2026-W49', 9, { extends: 'q' }), 3).size).toBe(0)
  })
})
