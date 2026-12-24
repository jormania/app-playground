import { describe, it, expect } from 'vitest'
import { normalizeLengthTitle, findBestLengthMatch } from './lengthMatch'

describe('normalizeLengthTitle', () => {
  it('strips remaster/edition/anniversary suffixes so classics match their re-releases', () => {
    expect(normalizeLengthTitle('Grim Fandango Remastered')).toBe(normalizeLengthTitle('Grim Fandango'))
    expect(normalizeLengthTitle('Day of the Tentacle Remastered')).toBe(normalizeLengthTitle('Day of the Tentacle'))
    expect(normalizeLengthTitle('Disco Elysium - The Final Cut')).toBe(normalizeLengthTitle('Disco Elysium'))
  })

  it('normalizes leading "The" and ampersands', () => {
    expect(normalizeLengthTitle('The Secret of Monkey Island')).toBe(normalizeLengthTitle('Secret of Monkey Island'))
    expect(normalizeLengthTitle('Sam & Max Hit the Road')).toBe(normalizeLengthTitle('Sam and Max Hit the Road'))
  })

  it('converts Roman numerals to Arabic so a sequel matches regardless of which convention a listing uses', () => {
    expect(normalizeLengthTitle('Gabriel Knight 2: The Beast Within')).toBe(normalizeLengthTitle('Gabriel Knight II: The Beast Within'))
    expect(normalizeLengthTitle('Space Quest 6: Roger Wilco in the Spinal Frontier')).toBe(normalizeLengthTitle('Space Quest VI: Roger Wilco in The Spinal Frontier'))
  })

  it('does not misfire on ordinary words made of non-Roman-numeral letters', () => {
    // "iron" and "vice" would corrupt if the boundary check were loose.
    expect(normalizeLengthTitle('Iron Man')).toBe('ironman')
    expect(normalizeLengthTitle('Vice City')).toBe('vicecity')
  })
})

describe('findBestLengthMatch', () => {
  it('reports confident: true for a normalized exact match', () => {
    const items = [{ id: 4123, name: 'Grim Fandango', hours: 11.5 }]
    const { match, confident } = findBestLengthMatch(items, 'Grim Fandango')
    expect(match.id).toBe(4123)
    expect(confident).toBe(true)
  })

  it('reports confident: true for a legitimate edition-suffix re-release', () => {
    const items = [
      { id: 1, name: 'Something Else Entirely', hours: 5 },
      { id: 4123, name: 'Grim Fandango Remastered', hours: 11.5 }
    ]
    const { match, confident } = findBestLengthMatch(items, 'Grim Fandango')
    expect(match.id).toBe(4123)
    expect(confident).toBe(true)
  })

  it('reports confident: false when a short title only coincidentally overlaps a much longer name', () => {
    const items = [{ id: 1, name: 'Norcopolis Chronicles: Deluxe Edition', hours: 8 }]
    const { match, confident } = findBestLengthMatch(items, 'Norco')
    expect(match.id).toBe(1)
    expect(confident).toBe(false)
  })

  it('picks the exact match over an earlier coincidental substring hit, regardless of result order', () => {
    const items = [
      { id: 1, name: 'Digimon Survive', hours: 30 },
      { id: 6040, name: 'The Dig', hours: 7 }
    ]
    const { match, confident } = findBestLengthMatch(items, 'The Dig')
    expect(match.id).toBe(6040)
    expect(confident).toBe(true)
  })

  it('reports confident: false for an empty normalized title', () => {
    const items = [{ id: 1, name: 'Anything', hours: 1 }]
    const { match, confident } = findBestLengthMatch(items, '???')
    expect(match.id).toBe(1)
    expect(confident).toBe(false)
  })

  it('returns null match and confident: false for an empty result set', () => {
    expect(findBestLengthMatch([], 'Anything')).toEqual({ match: null, confident: false })
    expect(findBestLengthMatch(null, 'Anything')).toEqual({ match: null, confident: false })
  })

  it('confidently matches a Roman-numeral listing against an Arabic-numeral title — the real Gabriel Knight 2 failure this was built to fix', () => {
    const items = [{ id: 3782, name: 'Gabriel Knight II: The Beast Within', hours: 16.1 }]
    const { match, confident } = findBestLengthMatch(items, 'Gabriel Knight 2: The Beast Within')
    expect(match.id).toBe(3782)
    expect(confident).toBe(true)
  })
})
