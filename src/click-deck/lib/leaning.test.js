/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { readLeaning, saveLeaning, nextLeaning, leaningOdds, LESS_ODDS, MORE_ODDS } from './leaning'
import { computeWeights } from './randomWeighting'

describe('what you want now', () => {
  beforeEach(() => localStorage.clear())

  it('goes more, less, neither with each tap', () => {
    const more = nextLeaning({}, 'Surreal')
    expect(more).toEqual({ Surreal: 'more' })
    expect(nextLeaning(more, 'Surreal')).toEqual({ Surreal: 'less' })
    expect(nextLeaning({ Surreal: 'less', Horror: 'more' }, 'Surreal')).toEqual({ Horror: 'more' })
  })

  it('survives a reload, and a broken or foreign value', () => {
    saveLeaning({ Surreal: 'more' })
    expect(readLeaning()).toEqual({ Surreal: 'more' })
    for (const bad of ['{', 'null', '{"Surreal":"maybe"}']) {
      localStorage.setItem('cd_leaning', bad)
      expect(readLeaning()).toEqual({})
    }
  })

  it('lifts what you want even when it carries something you are tired of', () => {
    const leaning = { 'Puzzle-Heavy': 'less', Surreal: 'more' }
    expect(leaningOdds({ tags: ['Puzzle-Heavy', 'Surreal'] }, leaning)).toBe(MORE_ODDS)
    expect(leaningOdds({ tags: ['Puzzle-Heavy'] }, leaning)).toBe(LESS_ODDS)
    expect(leaningOdds({}, leaning)).toBe(1)
  })

  it('never buries a game: a favourite with old-school puzzles stays ahead of the average one', () => {
    const liked = [5, 5, 5].map(rating => ({ status: 'Completed', rating, tags: ['Space', 'SCUMM'], developer: 'LucasArts' }))
    const dig = { id: 'dig', tags: ['Space', 'SCUMM', 'Puzzle-Heavy'], developer: 'LucasArts' }
    const rest = Array.from({ length: 9 }, (_, i) => ({ id: String(i), tags: [`T${i}`], developer: 'X' }))
    const context = { judgedGames: [...liked, { status: 'Completed', rating: 2, tags: ['Other'] }] }
    const leaning = { SCUMM: 'less', 'Puzzle-Heavy': 'less' }
    const [before, ...others] = computeWeights([dig, ...rest], 'taste', context)
    const [after] = computeWeights([dig, ...rest], 'taste', { ...context, leaning })
    expect(after).toBe(before * LESS_ODDS)
    expect(after).toBeGreaterThan(Math.max(...others))
  })

  it('counts before there are enough ratings, and only when the pick goes by taste', () => {
    const games = [{ id: 'a', tags: ['Surreal'], price: 1 }, { id: 'b', tags: [], price: 2 }]
    const leaning = { Surreal: 'more' }
    expect(computeWeights(games, 'taste', { leaning })).toEqual([2, 1])
    expect(computeWeights(games, 'uniform', { leaning })).toEqual([1, 1])
  })
})
