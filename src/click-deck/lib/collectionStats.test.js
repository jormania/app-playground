import { describe, it, expect } from 'vitest'
import { backlogStats, steamStats, verdictStats, decadeStats, typeStats, moneyStats, finishedStats, statusStats, bestMatches, lengthStats } from './collectionStats'

let n = 0
const g = (over) => ({ id: String(++n), title: `G${n}`, status: 'Backlog', rating: null, tags: [], year: 2000, ...over })
const steam = (percent, count = 1000) => ({ reviewCheckedAt: '2026-12-01', steamReviewPercent: percent, steamReviewCount: count })

describe('collectionStats', () => {
  it('counts only the backlog as ahead, and says how many lengths are missing', () => {
    const b = backlogStats([g({ lengthHours: 3 }), g({ lengthHours: 30 }), g({ lengthHours: null }), g({ status: 'Completed', lengthHours: 9 })])
    expect([b.count, b.hours, b.unknown]).toEqual([3, 33, 1])
    expect(b.buckets.map(x => x.count)).toEqual([1, 0, 0, 1])
  })

  it('picks an evening by how sure the score is, not by the raw percentage', () => {
    const few = g({ lengthHours: 1, ...steam(100, 4) }), many = g({ lengthHours: 2, ...steam(95, 5000) })
    expect(backlogStats([few, many, g({ lengthHours: 8, ...steam(99) })]).evening).toEqual([many, few])
  })

  it('averages your ratings by Steam score, never from a single game', () => {
    const { bands } = steamStats([g({ rating: 5, ...steam(97) }), g({ rating: 4, ...steam(95) }), g({ rating: 2, ...steam(60) })])
    expect(bands.map(b => [b.count, b.rating])).toEqual([[2, 4.5], [0, null], [0, null], [1, null]])
  })

  it('measures a disagreement from what you give games Steam scores alike', () => {
    const same = [1, 2, 3, 4, 5, 6, 7, 8].map(() => g({ rating: 4, ...steam(92) }))
    const up = g({ rating: 5, ...steam(82) }), down = g({ rating: 1, ...steam(92) })
    const s = steamStats([...same, down, up, g({ rating: 3, ...steam(85) }), g({ rating: 3, ...steam(85) }), g({ rating: 1, ...steam(91, 10) }),
      g({ rating: 1, status: 'Abandoned', abandonReason: 'Wrong moment', ...steam(95) })])
    // Four stars at 92% is ×20 below Steam, and exactly your usual.
    expect([s.higher, s.lower]).toEqual([[up], [down]])
  })

  it('suggests what is most like the games you rate highly, following what you want now', () => {
    const judged = [5, 5, 5].map(rating => g({ status: 'Completed', rating, tags: ['Noir'] })).concat([1, 1, 1].map(rating => g({ status: 'Completed', rating, tags: ['Space'] })))
    const noir = g({ tags: ['Noir'] }), space = g({ tags: ['Space'] })
    expect(bestMatches([...judged, space, noir])).toEqual([noir, space])
    expect(bestMatches([...judged, space, noir], { Space: 'more', Noir: 'less' })).toEqual([space, noir])
    expect(bestMatches([noir, space])).toEqual([])
  })

  it('leaves out a match that its own page warns about, or that Steam thinks little of', () => {
    const judged = [5, 5, 5].map(rating => g({ status: 'Completed', rating, tags: ['Noir'] }))
    const dropped = g({ status: 'Abandoned', abandonReason: 'Too hard', tags: ['Puzzle-Heavy', 'Comedy'] })
    const poor = g({ tags: ['Noir'], ...steam(64) })
    const hard = g({ tags: ['Puzzle-Heavy', 'Comedy'] }), fine = g({ tags: ['Noir'] })
    expect(bestMatches([...judged, dropped, poor, hard, fine])).toEqual([fine])
  })

  it('sets what you finish against what you drop, by length', () => {
    expect(lengthStats([g({ status: 'Completed', rating: 4, lengthHours: 15 }), g({ status: 'Abandoned', rating: 2, lengthHours: 20 }), g({ lengthHours: 2 })]))
      .toEqual([{ name: 'Long', label: 'Long (12-25h)', finished: 1, dropped: 1, rating: 3 }])
  })

  it('counts stars as the Collection filter does, and why games were dropped', () => {
    const v = verdictStats([g({ rating: 5 }), g({ rating: 3, status: 'Abandoned', abandonReason: 'Too hard' }), g({ status: 'Abandoned' })])
    expect(v.stars.map(s => s.count)).toEqual([1, 0, 1, 0, 0])
    expect(v.average).toBe(4)
    expect(v.reasons).toEqual([{ reason: 'Too hard', count: 1 }])
  })

  it('groups decades in order, skipping games without a year', () => {
    expect(decadeStats([g({ year: 2011, rating: 4 }), g({ year: 1999, rating: 3 }), g({ year: 2019, rating: 5 }), g({ year: 0 })]))
      .toEqual([{ decade: 1990, count: 1, rated: 1, rating: null }, { decade: 2010, count: 2, rated: 2, rating: 4.5 }])
  })

  it('does not hold a reason against a type it is not about', () => {
    const tags = ['Point & Click', 'Puzzle-Heavy']
    const [type] = typeStats([g({ tags, rating: 4, status: 'Completed' }), g({ tags, rating: 5, status: 'Completed' }),
      g({ tags, rating: 1, status: 'Abandoned', abandonReason: 'Too hard' }), g({ tags })])
    expect(type).toEqual({ tag: 'Point & Click', rated: 2, rating: 4.5, waiting: 1 })
  })

  it('prices the backlog now and in full, taking a price without a full one as it is', () => {
    const m = moneyStats([g({ price: 5, initialPrice: 20, discountPercent: 75, playNext: true }), g({ price: 5, initialPrice: null }),
      g({ price: 0 }), g({ price: null }), g({ price: 50, status: 'Completed' })])
    expect(m).toMatchObject({ now: 10, full: 25, off: 60, onSale: 1, free: 1, unpriced: 1, playNext: 5, lastSync: null })
  })

  it('lists the latest finished first, with the last 30 days and 12 months', () => {
    const f = finishedStats([g({ status: 'Completed', completedAt: '2026-12-02' }), g({ status: 'Completed', completedAt: '2026-12-20' }),
      g({ status: 'Completed', completedAt: '2025-11-05' }), g({ status: 'Completed' })], new Date(2026, 11, 24))
    expect(f.latest.map(x => x.completedAt)).toEqual(['2026-12-20', '2026-12-02', '2025-11-05'])
    expect([f.month, f.year, f.undated]).toEqual([2, 2, 1])
  })

  it('has no share seen through before anything is settled', () => {
    expect(statusStats([g({})]).seenThrough).toBeNull()
  })
})
