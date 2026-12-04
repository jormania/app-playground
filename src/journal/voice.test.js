import { describe, it, expect, vi } from 'vitest'
import { startDictation, appendPhrase, speechSupported, dictationError } from './voice.js'

class FakeRecognition {
  static last = null
  constructor() { FakeRecognition.last = this; this.started = false }
  start() { this.started = true }
  stop() { this.onend?.() }
  // helpers
  say(results, resultIndex = 0) { this.onresult({ resultIndex, results: results.map(([t, isFinal]) => Object.assign([{ transcript: t }], { isFinal })) }) }
}

describe('dictation', () => {
  it('is only offered where the browser has it', () => {
    expect(speechSupported({})).toBe(false)
    expect(speechSupported({ webkitSpeechRecognition: FakeRecognition })).toBe(true)
  })

  it('hands over finished phrases only, and shows what is still being heard', () => {
    const finals = [], interims = []
    const onEnd = vi.fn()
    const s = startDictation({ lang: 'ro-RO', onFinal: t => finals.push(t), onInterim: t => interims.push(t), onEnd, Recognition: FakeRecognition })
    const rec = FakeRecognition.last
    expect(rec.started && rec.continuous && rec.interimResults).toBe(true)
    expect(rec.lang).toBe('ro-RO')
    rec.say([['the swifts', false]])
    rec.say([['the swifts came back', true], [' over the', false]])
    expect(finals).toEqual(['the swifts came back'])
    expect(interims).toEqual(['the swifts', 'over the'])
    s.stop()
    expect(onEnd).toHaveBeenCalledTimes(1)
    expect(interims.at(-1)).toBe('')
  })

  it('says why it stopped, in words, and ignores a quiet pause', () => {
    const onError = vi.fn()
    startDictation({ onError, Recognition: FakeRecognition })
    FakeRecognition.last.onerror({ error: 'no-speech' })
    expect(onError).not.toHaveBeenCalled()
    FakeRecognition.last.onerror({ error: 'not-allowed' })
    expect(onError).toHaveBeenCalledWith(dictationError('not-allowed'))
    expect(dictationError('not-allowed')).toMatch(/microphone is blocked/)
  })

  it('reports plainly when there is no speech recognition at all', () => {
    const onError = vi.fn(), onEnd = vi.fn()
    startDictation({ onError, onEnd, Recognition: null })
    expect(onError).toHaveBeenCalled()
    expect(onEnd).toHaveBeenCalled()
  })

  it('adds a phrase to the end of the text without touching what is there', () => {
    expect(appendPhrase('', ' the swifts ')).toBe('the swifts')
    expect(appendPhrase('Dusk.', 'The swifts')).toBe('Dusk. The swifts')
    expect(appendPhrase('Dusk.\n\n', 'The swifts')).toBe('Dusk.\n\nThe swifts')
    expect(appendPhrase('Dusk.', '   ')).toBe('Dusk.')
  })
})
