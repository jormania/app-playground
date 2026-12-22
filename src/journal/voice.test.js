import { describe, it, expect } from 'vitest'
import { appendPhrase, speechSupported } from './voice.js'

class FakeRecognition {}

describe('dictation', () => {
  it('is only offered where the browser has it', () => {
    expect(speechSupported({})).toBe(false)
    expect(speechSupported({ webkitSpeechRecognition: FakeRecognition })).toBe(true)
  })

  it('adds a phrase to the end of the text without touching what is there', () => {
    expect(appendPhrase('', ' the swifts ')).toBe('the swifts')
    expect(appendPhrase('Dusk.', 'The swifts')).toBe('Dusk. The swifts')
    expect(appendPhrase('Dusk.\n\n', 'The swifts')).toBe('Dusk.\n\nThe swifts')
    expect(appendPhrase('Dusk.', '   ')).toBe('Dusk.')
  })
})
