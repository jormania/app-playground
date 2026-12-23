import { describe, it, expect } from 'vitest'
import { inferTagsFromSteamData, inferMatureTag, KEYWORD_TAGS, PARENTS, MAX_TAGS } from './tagInference'
import * as server from '../../../api/_lib/clickdeckTagInference.js'
import { ALL_TAGS, PARENT_TAGS, TAG_MAX } from './tags'

// This is the client-side twin of api/_lib/clickdeckTagInference.js — see
// that file's test for the full false-positive rationale; this just
// confirms the two copies actually agree on behavior.
describe('tagInference (client-side twin)', () => {
  it('passes through genres that match a real Click Deck tag, drops the rest', () => {
    const genres = [{ description: 'Adventure' }, { description: 'RPG' }, { description: 'Action' }]
    expect(inferTagsFromSteamData(genres, [])).toEqual(['RPG'])
  })

  it('matches curated tags from description text', () => {
    const tags = inferTagsFromSteamData([], ['A noir detective mystery.'])
    expect(tags).toEqual(expect.arrayContaining(['Noir', 'Detective', 'Mystery']))
  })

  it('strips HTML before matching', () => {
    const tags = inferTagsFromSteamData([], ['<p>A <b>gothic</b> tale.</p>'])
    expect(tags).toContain('Gothic')
  })

  it('is the same table as the server copy, and only writes tags from the list', () => {
    expect(server.KEYWORD_TAGS).toEqual(KEYWORD_TAGS)
    expect(server.PARENTS).toEqual(PARENTS)
    expect(PARENTS).toEqual(PARENT_TAGS)
    expect([MAX_TAGS, server.MAX_TAGS]).toEqual([TAG_MAX, TAG_MAX])
    expect(KEYWORD_TAGS.map(([, tag]) => tag).filter(t => !ALL_TAGS.includes(t))).toEqual([])
  })

  it('brings the broad tag with a narrow one, even at the cap', () => {
    expect(inferTagsFromSteamData([], ['A cyberpunk satire.']).sort()).toEqual(['Comedy', 'Cyberpunk', 'Satire', 'Sci-Fi'])
    const all = inferTagsFromSteamData([], [KEYWORD_TAGS.map(([phrases]) => phrases[0]).join('. ')])
    expect(all).toHaveLength(TAG_MAX)
    for (const t of all) if (PARENTS[t]) expect(all).toContain(PARENTS[t])
  })

  it('caps at the tag limit', () => {
    const text = ['noir detective mystery thriller horror supernatural cyberpunk dystopian fantasy gothic']
    expect(inferTagsFromSteamData([], text).length).toBeLessThanOrEqual(TAG_MAX)
  })

  it('returns empty rather than inventing tags when nothing matches', () => {
    expect(inferTagsFromSteamData([], ['A quiet walk.'])).toEqual([])
  })

  it('flags Mature from required_age, not text', () => {
    expect(inferMatureTag({ required_age: 18 })).toBe('Mature')
    expect(inferMatureTag({ required_age: 0 })).toBeNull()
  })
})
