import { describe, it, expect } from 'vitest'
import { addToNote } from './dictation'
import { QUICK_PHRASES } from './FeedbackPanel'

describe('adding to a note (December 2026)', () => {
  it('starts a note with a capital, carries on with a comma, and after a full stop with a new sentence', () => {
    expect(addToNote('', 'the build-up')).toBe('The build-up')
    expect(addToNote('The horns', 'the build-up')).toBe('The horns, the build-up')
    expect(addToNote('The horns.', 'the build-up')).toBe('The horns. The build-up')
    expect(addToNote('The horns  ', 'too long')).toBe('The horns, too long')
    expect(addToNote('The horns,', 'the build-up')).toBe('The horns, the build-up')
    expect(addToNote('The horns:', 'the build-up')).toBe('The horns: the build-up')
  })

  it('offers words, never a score', () => {
    expect(QUICK_PHRASES.every((p) => !/\d/.test(p))).toBe(true)
  })
})
