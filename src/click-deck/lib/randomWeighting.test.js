import { describe, it, expect } from 'vitest'
import { computeWeights, pickWeightedGame, judgedGames, computeTagAffinity, computeStudioAffinity } from './randomWeighting'

const games = [
  { id: 'a', createdTime: '2024-01-03T00:00:00.000Z', price: 20 }, // newest, mid price
  { id: 'b', createdTime: '2024-01-01T00:00:00.000Z', price: 30 }, // oldest, most expensive
  { id: 'c', createdTime: '2024-01-02T00:00:00.000Z', price: 10 }  // middle, cheapest
]

describe('computeWeights', () => {
  it('gives every game equal weight in uniform mode', () => {
    expect(computeWeights(games, 'uniform')).toEqual([1, 1, 1])
  })

  it('weights the oldest createdTime highest in "oldest" mode', () => {
    // b is oldest (rank 0 -> weight 3), c is middle (rank 1 -> weight 2), a is newest (rank 2 -> weight 1)
    expect(computeWeights(games, 'oldest')).toEqual([1, 3, 2])
  })

  it('weights the cheapest price highest in "cheapest" mode', () => {
    // c is cheapest (weight 3), a is mid (weight 2), b is priciest (weight 1)
    expect(computeWeights(games, 'cheapest')).toEqual([2, 1, 3])
  })

  it('treats a missing price as the most expensive (least favored) in "cheapest" mode', () => {
    const withUnpriced = [...games, { id: 'd', createdTime: '2024-01-04T00:00:00.000Z', price: null }]
    const weights = computeWeights(withUnpriced, 'cheapest')
    expect(weights[3]).toBe(1) // 'd' ranks last
  })
})

describe('computeWeights (acclaimed mode)', () => {
  const reviewGames = [
    { id: 'a', reviewCheckedAt: '2026-07-24', steamReviewPercent: 60, steamReviewCount: 100 }, // mixed
    { id: 'b', reviewCheckedAt: '2026-07-24', steamReviewPercent: 94, steamReviewCount: 50000 }, // acclaimed, huge sample
    { id: 'c' } // never checked
  ]

  it('weights the highest confidence-adjusted score highest, and a never-checked game least', () => {
    const weights = computeWeights(reviewGames, 'acclaimed')
    // b (best score) ranks first (weight 3), a ranks middle (weight 2), c (no data) ranks last (weight 1).
    expect(weights).toEqual([2, 3, 1])
  })

  it('a tiny-sample 100% game does not outrank a huge-sample slightly-lower-% one (the motivating case)', () => {
    const games = [
      { id: 'tiny', reviewCheckedAt: '2026-07-24', steamReviewPercent: 100, steamReviewCount: 4 },
      { id: 'huge', reviewCheckedAt: '2026-07-24', steamReviewPercent: 94, steamReviewCount: 50000 }
    ]
    const weights = computeWeights(games, 'acclaimed')
    expect(weights[1]).toBeGreaterThan(weights[0]) // 'huge' outranks 'tiny'
  })

  it('falls back to array-order weighting (not a meaningful ranking) when nothing has review data yet', () => {
    // Every candidate ties at the same "no data" fallback score, so the
    // stable sort just preserves original array order — an arbitrary
    // positional bias, not real signal. RandomGameModal's badge is what
    // actually communicates this state to the user; this test just locks
    // in that computeWeights itself doesn't crash or throw when nothing
    // has review data.
    const noData = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    expect(computeWeights(noData, 'acclaimed')).toEqual([3, 2, 1])
  })
})

describe('affinity', () => {
  it('pulls a small sample towards your usual rating, and a large one much less', () => {
    const rated = (n, rating, tag) => Array.from({ length: n }, () => ({ rating, tags: [tag] }))
    const { usual, affinity } = computeTagAffinity([...rated(1, 5, 'Once'), ...rated(10, 5, 'Often'), ...rated(11, 1, 'Never')])
    expect(usual).toBe(3)
    expect(affinity.Once).toEqual({ score: 3.5, mean: 5, count: 1 }) // (5 + 3×3) / 4
    expect(affinity.Often.score).toBeCloseTo(4.54, 2)
    expect(affinity.Never.score).toBeLessThan(1.5)
  })

  it('takes an unrated abandoned game as two stars, and its own rating when it has one', () => {
    const { affinity } = computeTagAffinity([
      { status: 'Abandoned', rating: null, tags: ['Slow'] }, { status: 'Abandoned', rating: 4, tags: ['Slow'] },
      { status: 'Backlog', rating: null, tags: ['Slow'] }
    ])
    expect(affinity.Slow).toEqual({ score: 3, mean: 3, count: 2 })
    expect(judgedGames([{ status: 'Backlog' }, { status: 'Abandoned' }])).toHaveLength(1)
  })

  it('leaves developer-less games out of the developers', () => {
    expect(Object.keys(computeStudioAffinity([{ rating: 4, developer: 'LucasArts' }, { rating: 5, developer: '' }]).affinity)).toEqual(['LucasArts'])
  })
})

describe('computeWeights (taste mode)', () => {
  const tasteCandidates = [
    { id: 'noir-game', tags: ['Noir'], developer: 'Unrated Studio' },
    { id: 'comedy-game', tags: ['Comedy'], developer: 'Unrated Studio' }
  ]

  it('falls back to uniform weights when fewer than 3 rated games exist (cold start)', () => {
    const judgedGames = [
      { rating: 5, tags: ['Noir'], developer: 'X' },
      { rating: 4, tags: ['Noir'], developer: 'X' }
    ]
    expect(computeWeights(tasteCandidates, 'taste', { judgedGames })).toEqual([1, 1])
  })

  it('favors a candidate whose tags match a highly-rated tag history', () => {
    const judgedGames = [
      { rating: 5, tags: ['Noir'], developer: 'A' },
      { rating: 5, tags: ['Noir'], developer: 'B' },
      { rating: 1, tags: ['Comedy'], developer: 'C' }
    ]
    const weights = computeWeights(tasteCandidates, 'taste', { judgedGames })
    const noirWeight = weights[tasteCandidates.findIndex(g => g.id === 'noir-game')]
    const comedyWeight = weights[tasteCandidates.findIndex(g => g.id === 'comedy-game')]
    expect(noirWeight).toBeGreaterThan(comedyWeight)
  })

  it('turns away from what you keep abandoning, with nothing rated at all', () => {
    const judgedGames = [
      ...['1', '2', '3', '4'].map(() => ({ status: 'Abandoned', tags: ['Comedy'], developer: 'Microids' })),
      { status: 'Completed', rating: 4, tags: ['Noir'], developer: 'X' }
    ]
    const [noir, comedy] = computeWeights(tasteCandidates, 'taste', { judgedGames })
    expect(noir).toBeGreaterThan(comedy)
  })

  it('gives equal scores equal weight, whatever their order', () => {
    const same = [{ tags: ['Noir'] }, { tags: ['Noir'] }, { tags: ['Comedy'] }]
    const judgedGames = [5, 5, 5].map(rating => ({ rating, tags: ['Noir'] })).concat({ rating: 1, tags: ['Comedy'] })
    expect(computeWeights(same, 'taste', { judgedGames })).toEqual([2, 2, 1])
  })

  it('treats a missing judgedGames context the same as cold-start (uniform)', () => {
    expect(computeWeights(tasteCandidates, 'taste')).toEqual([1, 1])
  })
})

describe('pickWeightedGame', () => {
  it('returns null for an empty pool', () => {
    expect(pickWeightedGame([], 'uniform')).toBeNull()
  })

  it('picks deterministically according to the injected random function', () => {
    // uniform weights [1,1,1], total 3. randomFn() * 3 = 0 -> first game.
    expect(pickWeightedGame(games, 'uniform', () => 0)).toBe(games[0])
    // randomFn() * 3 just under 3 -> last game.
    expect(pickWeightedGame(games, 'uniform', () => 0.999)).toBe(games[2])
  })

  it('biases selection toward the favored game across many draws', () => {
    let oldestPicks = 0
    const trials = 500
    for (let i = 0; i < trials; i++) {
      const picked = pickWeightedGame(games, 'oldest', Math.random)
      if (picked.id === 'b') oldestPicks++
    }
    // 'b' has weight 3 of a total of 6 (1+3+2) -> ~50% expected; assert it's
    // clearly favored over a uniform 1/3 baseline without being flaky.
    expect(oldestPicks / trials).toBeGreaterThan(0.35)
  })
})
