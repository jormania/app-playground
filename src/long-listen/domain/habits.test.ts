import { describe, it, expect } from 'vitest'
import type { ListeningEvent, Recording } from './types'
import { listeningHabits } from './habits'

const ev = (rid: string, at: string, kind: ListeningEvent['kind'] = 'play-started'): ListeningEvent => ({ id: `${rid}-${at}-${kind}`, at, kind, recordingId: rid, workId: 'w', source: 'app' })
const rec = (id: string, minutes: number): Recording => ({ id, workId: 'w', soloistIds: [], character: [], verification: 'verified', spotify: { albumId: 'a', albumName: 'A', albumUri: 'u', artistNames: [], trackIds: ['t'], trackUris: [], confidence: 'strong', matchedAt: 'x', durationMs: minutes * 60_000 } })

// Saturdays and Sundays of November 2026, at 20:00 in Bucharest (18:00 UTC).
const weekendEvenings = ['2026-11-07', '2026-11-08', '2026-11-14', '2026-11-15', '2026-11-21', '2026-11-22', '2026-11-28', '2026-11-29'].map((d) => `${d}T18:00:00Z`)

describe('how the listener listens (December 2026)', () => {
  it('says nothing until there are eight listening days', () => {
    expect(listeningHabits(weekendEvenings.slice(0, 7).map((at) => ev('r1', at)), [], 'Europe/Bucharest')).toBeUndefined()
  })

  it('reads the days, the time of day, and what is finished, short and long, in words', () => {
    const events = [
      ...weekendEvenings.map((at, i) => ev(`s${i}`, at)),
      ...weekendEvenings.slice(0, 6).map((at, i) => ev(`s${i}`, at, 'heard')),
      ...weekendEvenings.slice(0, 3).map((at, i) => ev(`l${i}`, at)),
      ev('l0', weekendEvenings[0], 'heard'),
    ]
    const recs = [...weekendEvenings.map((_, i) => rec(`s${i}`, 12)), ...[0, 1, 2].map((i) => rec(`l${i}`, 80))]
    const h = listeningHabits(events, recs, 'Europe/Bucharest')!
    expect(h.days).toBe(8)
    expect(h.usualTime).toBe('evening')
    expect(h.usualDays).toEqual(['Saturday', 'Sunday'])
    expect(h.shorter).toEqual({ begun: 8, finished: 6 })
    expect(h.longer).toEqual({ begun: 3, finished: 1 })
    expect(h.lines).toEqual([
      'Most listening begins in the evening.',
      'Listening days are mostly Saturday and Sunday.',
      'Works under forty minutes, once begun, are finished most times.',
      'Works of forty minutes or more, once begun, are finished seldom.',
    ])
    expect(h.lines.join(' ')).not.toMatch(/\d/)
  })

  it('leaves out what a hand set (a manual "heard") as a time of listening', () => {
    const manual = weekendEvenings.map((at, i): ListeningEvent => ({ ...ev(`m${i}`, at, 'heard'), source: 'manual' }))
    expect(listeningHabits(manual, [], 'Europe/Bucharest')).toBeUndefined()
  })
})
