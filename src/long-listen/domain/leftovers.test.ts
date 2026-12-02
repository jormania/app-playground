import { describe, it, expect } from 'vitest'
import type { ListeningEvent, Programme } from './types'
import { stillWaiting } from './leftovers'

const prog = (id: string, weekKey: string, works: string[]) => ({
  id, weekKey, createdAt: `${weekKey}T`, comparisonIds: [],
  sections: [{ id: 's', role: 'start', heading: 'H', items: works.map((w) => ({ id: `${id}-${w}`, recordingId: `${id}-r-${w}`, workId: w, proposed: { composer: 'C', work: w, soloists: [] } })) }],
}) as unknown as Programme
const ev = (rid: string, kind: ListeningEvent['kind']): ListeningEvent => ({ id: `e-${rid}`, at: '2026-11-01T20:00:00Z', kind, recordingId: rid, workId: 'x', source: 'manual' })

describe('works still waiting (December 2026)', () => {
  it('lists earlier weeks’ works never begun, newest first, once each, and not this week’s', () => {
    const ps = [prog('a', '2026-W45', ['w1', 'w2', 'w3']), prog('b', '2026-W46', ['w4', 'w2']), prog('c', '2026-W49', ['w5'])]
    const out = stillWaiting(ps, [ev('a-r-w1', 'heard'), ev('a-r-w3', 'skipped')], [], new Set(), '2026-W49')
    expect(out.map((x) => x.workId)).toEqual(['w4', 'w2'])
  })

  it('leaves out a work brought back on this week’s programme', () => {
    const ps = [prog('a', '2026-W45', ['w1', 'w2']), prog('c', '2026-W49', ['w2'])]
    expect(stillWaiting(ps, [], [], new Set(), '2026-W49').map((x) => x.workId)).toEqual(['w1'])
  })

  it('counts a work begun in any programme as met, and leaves out a programme set aside', () => {
    const ps = [prog('a', '2026-W45', ['w1', 'w2']), prog('b', '2026-W46', ['w1', 'w6'])]
    expect(stillWaiting(ps, [ev('b-r-w1', 'listening')], [], new Set(['b']), '2026-W49').map((x) => x.workId)).toEqual(['w2'])
  })
})
