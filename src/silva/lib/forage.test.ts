import { describe, it, expect } from 'vitest'
import { nearTo, nearness, splitByWords, startingPoints } from './forage'
import { thing } from '../components/testThings'
import type { SearchResult } from './search'

const v = (...xs: number[]) => new Float32Array(xs)

describe('nearTo', () => {
  const a = thing('a')
  const b = thing('b')
  const c = thing('c')
  const d = thing('d')
  const vectors = new Map([['a', v(1, 0)], ['b', v(0.9, 0.1)], ['c', v(0, 1)], ['d', v(0.7, 0.7)]])

  it('lists what is near in meaning, closest first, without the thing itself', () => {
    expect(nearTo(a, [a, b, c, d], vectors).map((r) => r.thing.id)).toEqual(['b', 'd'])
  })

  it('is empty for a thing with no vector yet', () => {
    expect(nearTo(thing('x'), [a, b], vectors)).toEqual([])
  })
})

describe('splitByWords', () => {
  it('keeps word matches apart from meaning-only ones, in order', () => {
    const r = (id: string, matchType: SearchResult['matchType']): SearchResult => ({ thing: thing(id), matchType, score: 1 })
    const { withWords, byMeaning } = splitByWords([r('1', 'both'), r('2', 'semantic'), r('3', 'lexical')])
    expect(withWords.map((x) => x.thing.id)).toEqual(['1', '3'])
    expect(byMeaning.map((x) => x.thing.id)).toEqual(['2'])
  })
})

describe('nearness', () => {
  it('says how near in three plain steps', () => {
    expect([nearness(0.7), nearness(0.5), nearness(0.36)]).toEqual(['Very close', 'Close', 'Further off'])
  })
})

describe('startingPoints', () => {
  const kept = ['a', 'b', 'c', 'd', 'e'].map((id) => thing(id))
  const vectors = new Map(['a', 'b', 'c', 'd'].map((id) => [id, v(1)]))

  it('picks kept things it can follow from, the same all day', () => {
    const first = startingPoints(kept, vectors, '2026-12-05')
    expect(first).toHaveLength(3)
    expect(first.every((t) => vectors.has(t.id))).toBe(true)
    expect(startingPoints(kept, vectors, '2026-12-05')).toEqual(first)
  })

  it('leaves out things not kept', () => {
    const nursery = thing('n', { state: 'Understory' })
    expect(startingPoints([nursery], new Map([['n', v(1)]]), '2026-12-05')).toEqual([])
  })
})
