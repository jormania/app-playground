import { describe, it, expect } from 'vitest'
import { ALL_TAGS, TYPE_TAGS, PARENT_TAGS, TAG_MIN, TAG_MAX } from './tags'
import { PIVOT_TITLES } from './seed-data'

describe('tag vocabulary', () => {
  it('parents are tags themselves', () => {
    for (const [tag, parent] of Object.entries(PARENT_TAGS)) {
      expect(ALL_TAGS).toContain(tag)
      expect(ALL_TAGS).toContain(parent)
    }
  })

  // The demo games are the worked example of the policy in CLICK_DECK.md.
  it('the demo games follow the tag policy', () => {
    for (const { title, tags } of PIVOT_TITLES) {
      expect(tags.filter(t => !ALL_TAGS.includes(t)), title).toEqual([])
      expect(tags.length, title).toBeGreaterThanOrEqual(TAG_MIN)
      expect(tags.length, title).toBeLessThanOrEqual(TAG_MAX)
      expect(tags.some(t => TYPE_TAGS[t]), title).toBe(true)
      for (const t of tags) if (PARENT_TAGS[t]) expect(tags, title).toContain(PARENT_TAGS[t])
      expect(tags.includes('SCUMM') && tags.includes('SCUMM-like'), title).toBe(false)
    }
  })
})
