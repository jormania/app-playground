import { describe, expect, it } from 'vitest'
import { guessesInWords } from './guessesInWords'

describe('the guess distribution in words', () => {
  it('names the usual count and the quickest', () => {
    expect(guessesInWords({ 1: 0, 2: 1, 3: 4, 4: 9, 5: 3, 6: 0 })).toBe('Most often solved in four. Quickest: two.')
    expect(guessesInWords({ 3: 6, 4: 2 })).toBe('Most often solved in three.')
  })
  it('claims no habit from a tie or from a handful of games', () => {
    expect(guessesInWords({ 3: 4, 4: 4 })).toBe('Quickest: three.')
    expect(guessesInWords({ 4: 4 })).toBeNull()
    expect(guessesInWords({})).toBeNull()
  })
})
