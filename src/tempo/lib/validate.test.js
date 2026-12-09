import { describe, it, expect } from 'vitest'
import { usableSession, sanitizeCustomRows, SESSION_MAX_AGE_MS } from './validate'

const MODES = new Set(['rounds', 'custom'])
const NOW = 1_700_000_000_000
const good = {
  modeId: 'rounds',
  segments: [
    { id: 'a', label: 'Move', seconds: 20, kind: 'active' },
    { id: 'b', label: 'Rest', seconds: 10, kind: 'rest' },
  ],
  currentIndex: 1,
  secondsRemaining: 4,
  savedAt: NOW - 60_000,
}

describe('usableSession', () => {
  it('accepts a well-formed recent snapshot', () => {
    expect(usableSession(good, MODES, NOW)).toBe(good)
  })

  it('accepts a snapshot written before savedAt existed', () => {
    const { savedAt: _omit, ...old } = good
    expect(usableSession(old, MODES, NOW)).toBe(old)
  })

  it('drops a snapshot older than the cutoff', () => {
    expect(usableSession({ ...good, savedAt: NOW - SESSION_MAX_AGE_MS - 1 }, MODES, NOW)).toBeNull()
  })

  it.each([
    ['null', null],
    ['a string', 'x'],
    ['an unknown mode', { ...good, modeId: 'gone' }],
    ['no segments', { ...good, segments: [] }],
    ['a broken segment', { ...good, segments: [{ label: 'X' }] }],
    ['an index past the end', { ...good, currentIndex: 2 }],
    ['a missing remaining time', { ...good, secondsRemaining: undefined }],
    ['a non-numeric savedAt', { ...good, savedAt: 'yesterday' }],
  ])('drops %s', (_name, snap) => {
    expect(usableSession(snap, MODES, NOW)).toBeNull()
  })
})

describe('sanitizeCustomRows', () => {
  let n = 0
  const makeId = () => `new-${++n}`

  it('passes valid rows through, keeping a min unit', () => {
    const rows = [
      { id: 'a', label: 'Stretch', seconds: 60, kind: 'active' },
      { id: 'b', label: '', seconds: 1500, kind: 'rest', unit: 'min' },
    ]
    expect(sanitizeCustomRows(rows, makeId)).toEqual(rows)
  })

  it('repairs or drops what it cannot use', () => {
    const out = sanitizeCustomRows([null, 'x', { label: 3, seconds: -1, kind: 'warp', unit: 'hours' }], makeId)
    expect(out).toHaveLength(1)
    expect(out[0]).toEqual({ id: expect.stringMatching(/^new-/), label: '', seconds: 30, kind: 'active' })
  })

  it('returns an empty list for anything that is not a list', () => {
    expect(sanitizeCustomRows(null, makeId)).toEqual([])
    expect(sanitizeCustomRows({}, makeId)).toEqual([])
  })
})
