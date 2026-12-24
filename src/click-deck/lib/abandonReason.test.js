import { describe, it, expect } from 'vitest'
import { abandonReasonOf, judgedTags, abandonChange, withReason, secondChances } from './abandonReason'
import { computeTagAffinity, computeStudioAffinity, judgedGames } from './randomWeighting'

const tags = ['Point & Click', 'Sci-Fi', 'Cozy', 'Puzzle-Heavy', 'Hand-Drawn']
const dropped = (abandonReason, over = {}) => ({ id: 'x', status: 'Abandoned', rating: 2, developer: 'Dev', tags, abandonReason, abandonedAt: '2026-01-10', ...over })

describe('what a reason speaks against', () => {
  it('is every tag without one, and only what it is about with one', () => {
    expect(judgedTags(dropped(null))).toEqual(tags)
    expect(judgedTags(dropped('Too hard'))).toEqual(['Puzzle-Heavy'])
    expect(judgedTags(dropped('Story lost me'))).toEqual(['Sci-Fi', 'Cozy'])
    expect(judgedTags(dropped('Wrong moment'))).toEqual([])
  })

  it('counts only while the game is abandoned, and only when the app knows it', () => {
    expect(abandonReasonOf(dropped('Too hard', { status: 'Completed' }))).toBeNull()
    expect(judgedTags(dropped('Typed into Notion'))).toEqual(tags)
  })

  it('reaches the taste scores: a hard game no longer drags down hand-drawn ones', () => {
    const liked = [5, 5, 4].map(rating => ({ status: 'Completed', rating, tags: ['Hand-Drawn'], developer: 'Other' }))
    const { affinity } = computeTagAffinity([...liked, dropped('Too hard')])
    expect(affinity['Hand-Drawn'].count).toBe(3)
    expect(affinity['Puzzle-Heavy'].count).toBe(1)
    expect(computeStudioAffinity([...liked, dropped('Too hard')]).affinity.Dev.count).toBe(1)
  })

  it('leaves a game dropped at the wrong moment unjudged, rating and all', () => {
    expect(judgedGames([dropped('Wrong moment'), dropped('Too slow')])).toHaveLength(1)
  })
})

describe('the date', () => {
  const now = new Date(2026, 11, 24, 0, 30)
  it('is set on giving up, and goes with the reason on coming back', () => {
    expect(abandonChange('Playing', 'Abandoned', now)).toEqual({ abandonedAt: '2026-12-24' })
    expect(abandonChange('Abandoned', 'Playing', now)).toEqual({ abandonReason: null, abandonedAt: null })
    expect(abandonChange('Abandoned', 'Abandoned', now)).toBeNull()
    expect(abandonChange('Backlog', 'Playing', now)).toBeNull()
  })

  it('is filled in with the first reason, and never moved by a later one', () => {
    expect(withReason({ abandonedAt: null }, 'Too slow', now).abandonedAt).toBe('2026-12-24')
    expect(withReason({ abandonedAt: '2026-01-10' }, 'Too hard', now).abandonedAt).toBe('2026-01-10')
  })
})

describe('second chances', () => {
  it('come six months after a wrong moment, oldest first, and for no other reason', () => {
    const now = new Date(2026, 11, 24)
    const g = (id, reason, abandonedAt, over) => dropped(reason, { id, abandonedAt, ...over })
    expect(secondChances([
      g('exact', 'Wrong moment', '2026-06-24'),
      g('soon', 'Wrong moment', '2026-06-25'),
      g('old', 'Wrong moment', '2025-02-01'),
      g('hard', 'Too hard', '2025-02-01'),
      g('undated', 'Wrong moment', null),
      g('back', 'Wrong moment', '2025-02-01', { status: 'Playing' }),
      g('ignored', 'Wrong moment', '2025-02-01', { releaseStatus: 'Ignored' })
    ], now).map(x => x.id)).toEqual(['old', 'exact'])
  })
})

it('a story that lost you says nothing against its world', () => {
  expect(judgedTags({ status: 'Abandoned', abandonReason: 'Story lost me', tags: ['Worldbuilding', 'Melancholy'] })).toEqual(['Melancholy'])
})
