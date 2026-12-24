import { describe, it, expect } from 'vitest'
import { expectationsFor } from './expectations'

const warningsFor = (game, games) => expectationsFor(game, games).filter(e => e.isWarning).map(e => e.text)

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
    expect(warningsFor(g('Loom', ['Worldbuilding', 'Melancholy', 'Music']), [syberia])).toEqual([])
  })

  it('stay quiet without the shared tag, or when the reason says nothing about it', () => {
    expect(warningsFor(g('a', ['RPG', 'Sci-Fi', 'Text Parser']), games)).toEqual([])
    expect(warningsFor(g('a', ['Text-Heavy']), [{ ...ebb, abandonReason: 'Wrong moment' }, { ...ebb, status: 'Completed' }])).toEqual([])
  })
})

describe('what to expect', () => {
  const g = (title, tags, over) => ({ id: title, title, status: 'Backlog', tags, ...over })
  const loved = (title, tags, rating = 5) => g(title, tags, { status: 'Completed', rating })
  const oxenfree = loved('Oxenfree', ['Mystery', 'Coming of Age', 'Horror'])
  const monkey = loved('Monkey Island', ['Comedy', 'Pirates', 'Puzzle-Heavy'])
  const hard = g('Foolish Mortals', ['Puzzle-Heavy', 'Hand-Drawn'], { status: 'Abandoned', abandonReason: 'Too hard' })
  const say = (game, games = [oxenfree, monkey, hard]) => expectationsFor(game, games).map(e => e.text)

  it('names the game you loved that it is most like', () => {
    expect(say(g('Night', ['Mystery', 'Coming of Age']))).toEqual([expect.stringMatching(/^(Mystery and Coming of Age|Coming of Age and Mystery), like Oxenfree, which you loved\.$/)])
  })

  it('adds what it shares with one you dropped', () => {
    expect(say(g('Return', ['Comedy', 'Pirates', 'Puzzle-Heavy']))[0]).toMatch(/like Monkey Island, which you loved\. Foolish Mortals, also Puzzle-Heavy, was too hard for you\.$/)
    const lost = g('Syberia', ['Mystery', 'Coming of Age'], { status: 'Abandoned', abandonReason: 'Story lost me' })
    expect(say(g('Night', ['Mystery', 'Coming of Age']), [oxenfree, lost])[0]).not.toMatch(/Syberia/)
  })

  it('says so when nothing you loved is close, and nothing before you loved any', () => {
    expect(say(g('Odd', ['FMV', 'Horror']))).toEqual(['Not much like anything you loved, so new ground for you.'])
    expect(say(g('Odd', ['FMV', 'Horror']), [loved('Meh', ['FMV', 'Horror'], 3)])).toEqual([])
  })

  it('stays while you play and goes once you complete or abandon it', () => {
    const at = (status) => say(g('Night', ['Mystery', 'Coming of Age'], { status }))
    expect(at('Playing')).toHaveLength(1)
    expect(at('Completed')).toEqual([])
    expect(at('Abandoned')).toEqual([])
    expect(say(g('Night', ['Mystery', 'Coming of Age'], { releaseStatus: 'Coming Soon' }))).toEqual([])
  })
})
