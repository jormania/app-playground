import { describe, it, expect } from 'vitest'
import { abandonReasonOf, judgedTags, abandonChange, withReason, secondChances, warningsFor } from './abandonReason'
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

describe('warnings before you start', () => {
  const g = (id, tags, over) => ({ id, title: id, status: 'Backlog', tags, ...over })
  const ebb = g('Esoteric Ebb', ['RPG', 'Text-Heavy'], { status: 'Abandoned', abandonReason: 'Too much text' })
  const robot = g('Machinarium', ['Puzzle-Heavy', 'Sci-Fi'], { status: 'Abandoned', abandonReason: 'Too hard' })
  const mortals = g('Foolish Mortals', ['Puzzle-Heavy', 'Comedy'], { status: 'Abandoned', abandonReason: 'Too hard' })
  const games = [ebb, robot, mortals]

  it('name the most similar dropped game that shares the tag, one line per reason', () => {
    expect(warningsFor(g('a', ['RPG', 'Text-Heavy']), games)).toEqual(['Text-Heavy, like Esoteric Ebb, which was too much text for you.'])
    expect(warningsFor(g('b', ['Puzzle-Heavy', 'Sci-Fi']), games)).toEqual(['Puzzle-Heavy, like Machinarium, which was too hard for you.'])
    expect(warningsFor(g('c', ['Puzzle-Heavy', 'Comedy', 'Text-Heavy']), games)).toHaveLength(2)
  })

  it('stay quiet when a game you loved is as close: Pentiment and a debate club are both long reads', () => {
    const debate = { ...ebb, tags: ['RPG', 'Text-Heavy', 'Politics', 'Philosophy'] }
    const pentiment = g('Pentiment', ['RPG', 'Text-Heavy', 'Mystery', 'Medieval'], { status: 'Completed', rating: 5 })
    expect(warningsFor(g('Roadwarden', ['RPG', 'Text-Heavy', 'Mystery', 'Medieval']), [debate, pentiment])).toEqual([])
    expect(warningsFor(g('level', ['RPG', 'Text-Heavy']), [debate, pentiment])).toEqual([])
    expect(warningsFor(g('Zero', ['RPG', 'Text-Heavy', 'Politics']), [debate, pentiment]))
      .toEqual(['Text-Heavy, like Esoteric Ebb, which was too much text for you. Closer to that than to Pentiment, which you loved.'])
    expect(warningsFor(g('level', ['RPG', 'Text-Heavy']), [debate, { ...pentiment, rating: 3 }])).toHaveLength(1)
    // The same game with the truer reason: it takes two themes in common, not one.
    const lost = { ...debate, abandonReason: 'Story lost me' }
    expect(warningsFor(g('Zero', ['Politics', 'Philosophy']), [lost, pentiment])).toEqual(['Politics and Philosophy, like Esoteric Ebb, whose story lost you.'])
    expect(warningsFor(g('x', ['Politics', 'RPG', 'Text-Heavy']), [lost])).toEqual([])
  })

  it('never hold a rich world against a game: Loom is not Syberia', () => {
    const syberia = g('Syberia', ['Worldbuilding', 'Melancholy', 'Steampunk'], { status: 'Abandoned', abandonReason: 'Story lost me' })
    expect(judgedTags(syberia)).toEqual(['Melancholy', 'Steampunk'])
    expect(warningsFor(g('Loom', ['Worldbuilding', 'Melancholy', 'Music']), [syberia])).toEqual([])
  })

  it('stay quiet without the shared tag, on a game already started, or when the reason says nothing about it', () => {
    expect(warningsFor(g('a', ['RPG', 'Sci-Fi', 'Text Parser']), games)).toEqual([])
    expect(warningsFor(g('a', ['Text-Heavy'], { status: 'Playing' }), games)).toEqual([])
    expect(warningsFor(g('a', ['Text-Heavy']), [{ ...ebb, abandonReason: 'Wrong moment' }, { ...ebb, status: 'Completed' }])).toEqual([])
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
