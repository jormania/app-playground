import { describe, it, expect } from 'vitest'
import laws from './laws.json'
import { EMBLEMS, emblemSprite } from './emblems'
import { FAMILIES } from './families'

describe('the emblems', () => {
  it('has one for every law, and no two alike', () => {
    expect(Object.keys(EMBLEMS).map(Number)).toEqual(laws.map((l) => l.id))
    expect(new Set(Object.values(EMBLEMS).map((e) => e.d)).size).toBe(laws.length)
  })

  it('is the same set the static list of laws draws from', async () => {
    await expect(emblemSprite()).toMatchFileSnapshot('../../../public/law-of-the-day-emblems.svg')
  })
})

describe('the families', () => {
  it('has a text for every family a law belongs to, and none to spare', () => {
    expect(Object.keys(FAMILIES).sort()).toEqual([...new Set(laws.map((l) => l.family))].sort())
  })
})
