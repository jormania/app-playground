/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { applyFilters, activeFilters, NO_FILTERS, eraOf } from './collectionFilters'
import { similarGames, moreByDeveloper } from './similarGames'
import { readGamesCopy, saveGamesCopy } from './gamesCache'
import { gamesToHtml, gamesToJson } from './exportGames'

const ids = (games) => games.map(g => g.id)
const by = (games, key, value) => ids(applyFilters(games, { ...NO_FILTERS, [key]: value }))

describe('collection filters', () => {
  const steam = (id, desc, percent) => ({ id, steamReviewDesc: desc, steamReviewPercent: percent, steamReviewCount: 50, reviewCheckedAt: '2026-01-01' })

  it('opens without the unreleased games, and shows them when asked', () => {
    const games = [{ id: 'out' }, { id: 'soon', releaseStatus: 'Coming Soon' }]
    expect(ids(applyFilters(games, NO_FILTERS))).toEqual(['out'])
    expect(by(games, 'release', 'Coming Soon')).toEqual(['soon'])
    expect(by(games, 'release', 'Any')).toEqual(['out', 'soon'])
  })

  it('places a year in its decade', () => {
    const games = [1989, 1990, 1999, 2000, null].map((year, i) => ({ id: i, year }))
    expect(by(games, 'era', '90s')).toEqual([1, 2])
    expect(by(games, 'era', '00s')).toEqual([3])
    expect([1987, 2003, 2024].map(eraOf)).toEqual(['80s', '00s', '20s'])
  })

  it("goes by Steam's own words, and leaves out what was never checked", () => {
    const games = [steam('o', 'Overwhelmingly Positive', 96), steam('v', 'Very Positive', 80), steam('m', 'Mixed', 60), { id: 'never' }]
    expect(by(games, 'steam', 'Acclaimed')).toEqual(['v'])
    expect(by(games, 'steam', 'Overwhelming')).toEqual(['o'])
    expect(by(games, 'steam', 'Mixed')).toEqual(['m'])
  })

  it('finds entries outside the tag policy, but not an unreleased game, which has none by design', () => {
    const games = [3, 4, 8, 9].map(n => ({ id: n, tags: Array(n).fill('x') }))
    expect(by(games, 'tagCount', 'Under 4')).toEqual([3])
    expect(by(games, 'tagCount', 'Over 8')).toEqual([9])
    expect(applyFilters([{ id: 's', tags: [], releaseStatus: 'Coming Soon' }], { ...NO_FILTERS, release: 'Any', tagCount: 'Under 4' })).toEqual([])
  })

  it('counts a free game under $10 and never guesses a missing price', () => {
    const games = [{ id: 'free', price: 0 }, { id: 'nine', price: 9.99 }, { id: 'thirty', price: 30 }, { id: 'none' }]
    expect(by(games, 'price', '<$10')).toEqual(['free', 'nine'])
    expect(by(games, 'price', 'Free')).toEqual(['free'])
    expect(by(games, 'price', '$30+')).toEqual(['thirty'])
  })

  it('names only what was changed', () => {
    expect(activeFilters(NO_FILTERS)).toEqual([])
    expect(activeFilters({ ...NO_FILTERS, era: '90s' })).toEqual([{ key: 'era', text: 'ERA: 90s' }])
  })
})

describe('similar games', () => {
  const g = (id, tags, over) => ({ id, title: id, tags, developer: id, year: 2000, ...over })
  const common = Array.from({ length: 10 }, (_, i) => g(`c${i}`, ['Point & Click', 'Comedy']))
  const game = g('me', ['Point & Click', 'Comedy', 'Lovecraftian', 'Medieval'], { developer: 'Me' })

  it('puts a rare shared tag above common ones, and names it first', () => {
    const [first] = similarGames(game, [game, ...common, g('rare', ['Point & Click', 'Lovecraftian'])])
    expect(first.game.id).toBe('rare')
    expect(first.shared[0]).toBe('Lovecraftian')
  })

  it("leaves out itself, its developer's games, single matches and the unreleased or ignored", () => {
    const tags = game.tags
    const found = similarGames(game, [game, g('own', tags, { developer: 'Me' }), g('one', ['Comedy']),
      g('soon', tags, { releaseStatus: 'Coming Soon' }), g('no', tags, { releaseStatus: 'Ignored' }), g('yes', tags)])
    expect(found.map(m => m.game.id)).toEqual(['yes'])
  })

  it('lists the developer oldest first, and nothing for a game without one', () => {
    expect(ids(moreByDeveloper(game, [game, g('b', [], { developer: 'Me', year: 2010 }), g('a', [], { developer: 'Me', year: 1999 })]))).toEqual(['a', 'b'])
    expect(moreByDeveloper(g('x', [], { developer: '' }), [g('y', [], { developer: '' })])).toEqual([])
  })
})

describe('the copy on this device', () => {
  beforeEach(() => localStorage.clear())
  it('belongs to one database, and keeps when Notion was read', () => {
    const at = new Date('2026-12-01T10:00:00Z')
    saveGamesCopy([{ id: '1' }], at, 'one')
    expect(readGamesCopy('one')).toEqual({ games: [{ id: '1' }], at })
    expect(readGamesCopy('two')).toBeNull()
    expect(readGamesCopy(null)).toBeNull()
  })
  it('survives a damaged copy', () => {
    localStorage.setItem('cd_games_copy', '{nope')
    expect(readGamesCopy('one')).toBeNull()
  })
})

describe('exports', () => {
  const game = { id: '1', title: '<b>"A" & B</b>', status: 'Completed', price: 0, lengthHours: 6, completedAt: '2026-01-02', releaseStatus: 'Released', journalRich: [{ plain_text: 'x' }], steamReviewPercent: 90 }
  it('writes markup in a title as text', () => {
    const html = gamesToHtml([game], ['"<i>"'])
    expect(html).toContain('&lt;b&gt;&quot;A&quot; &amp; B&lt;/b&gt;')
    expect(html).not.toMatch(/<b>|<i>/)
    for (const cell of ['FREE', '6h', '2026-01-02']) expect(html).toContain(`<td>${cell}</td>`)
  })
  it('keeps the formatting, dates and reviews in the JSON', () => {
    expect(JSON.parse(gamesToJson([game]))[0]).toMatchObject({ journalRich: [{ plain_text: 'x' }], releaseStatus: 'Released', completedAt: '2026-01-02', lengthHours: 6, steamReviewPercent: 90 })
  })
})
