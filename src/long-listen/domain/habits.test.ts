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

  it('counts an evening that runs past midnight as one listening day, the evening’s', () => {
    // Fridays 22:00 and, the same evening, 00:30 (Bucharest): eight Fridays, not eight Fridays and eight Saturdays.
    const fridays = ['2026-10-09', '2026-10-16', '2026-10-23', '2026-10-30', '2026-11-06', '2026-11-13', '2026-11-20', '2026-11-27']
    const events = fridays.flatMap((d, i) => {
      const late = new Date(Date.parse(`${d}T20:00:00Z`) + 2.5 * 3600_000).toISOString()
      return [ev(`f${i}`, `${d}T20:00:00Z`), ev(`f${i}`, late, 'heard')]
    })
    const h = listeningHabits(events, [], 'Europe/Bucharest')!
    expect(h.days).toBe(8)
    expect(h.usualDays).toEqual(['Friday'])
    expect(h.usualTime).toBe('evening')
  })
})
