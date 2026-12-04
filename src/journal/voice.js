// Dictation: speak a delight into the Entry field. A thin wrapper over the browser's
// Web Speech API (SpeechRecognition), so the editor gets plain callbacks and the tests
// can hand in a fake.
//
// Off unless switched on in Settings, because in Chrome (and Edge, Samsung Internet) the
// audio is sent to the browser maker's speech service to be turned into text: that is
// the browser's doing, not this app's, but it leaves the device all the same. Nothing is
// recorded or kept here, and only finished phrases are added to the text; what is still
// being heard is shown beside the field, never written into it.
//
// Only text is ever produced. The writer's words stay theirs: nothing is corrected,
// summarised or rewritten.

export function speechRecognitionClass(win = typeof window !== 'undefined' ? window : undefined) {
  return win ? win.SpeechRecognition || win.webkitSpeechRecognition || null : null
}
export const speechSupported = (win) => Boolean(speechRecognitionClass(win))

// Languages offered in Settings. '' follows the device.
export const DICTATION_LANGS = [
  { value: '', label: 'Device language' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'en-US', label: 'English (US)' },
  { value: 'ro-RO', label: 'Română' },
]

const MESSAGES = {
  'not-allowed': 'The microphone is blocked for this site. Allow it in the browser’s site settings to dictate.',
  'service-not-allowed': 'This browser won’t allow dictation here.',
  'audio-capture': 'No microphone was found.',
  network: 'Dictation needs a connection: the browser turns speech into text online.',
  'language-not-supported': 'This browser can’t dictate in that language. Pick another in Settings.',
}
export const dictationError = (code) => MESSAGES[code] || 'Dictation stopped. Try again.'

/** Add a dictated phrase to the end of the text, with one space or line between. */
export function appendPhrase(text, phrase) {
  const p = String(phrase || '').trim()
  if (!p) return text
  const t = String(text || '')
  if (!t.trim()) return p
  return /\s$/.test(t) ? t + p : `${t} ${p}`
}

/**
 * Start listening. Calls onFinal(text) for each finished phrase, onInterim(text) with what
 * is still being heard ('' when none), onEnd() once it stops for any reason, onError(message).
 * Returns { stop }. Continuous: it keeps listening across pauses until stopped; a browser
 * that ends the session on its own after a silence simply ends it (onEnd).
 */
export function startDictation({ lang = '', onFinal, onInterim, onEnd, onError, Recognition = speechRecognitionClass() } = {}) {
  if (!Recognition) { onError?.('Dictation isn’t available in this browser.'); onEnd?.(); return { stop() {} } }
  const rec = new Recognition()
  rec.continuous = true
  rec.interimResults = true
  rec.lang = lang || (typeof navigator !== 'undefined' ? navigator.language : '') || 'en-GB'
  let ended = false
  rec.onresult = (event) => {
    let interim = ''
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const r = event.results[i]
      if (r.isFinal) onFinal?.(r[0].transcript)
      else interim += r[0].transcript
    }
    onInterim?.(interim.trim())
  }
  rec.onerror = (event) => {
    if (event.error === 'no-speech' || event.error === 'aborted') return
    onError?.(dictationError(event.error))
  }
  rec.onend = () => {
    if (ended) return
    ended = true
    onInterim?.('')
    onEnd?.()
  }
  try { rec.start() } catch { onError?.(dictationError('')); rec.onend() }
  return { stop() { try { rec.stop() } catch { rec.onend() } } }
}
