// Dictation: speak a delight into the Entry field. The microphone is the shared one
// (src/shared/Dictated); here is what the journal decides for itself: whether it is offered,
// in which language, and how a phrase joins the text.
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

/** Add a dictated phrase to the end of the text, with one space or line between. */
export function appendPhrase(text, phrase) {
  const p = String(phrase || '').trim()
  if (!p) return text
  const t = String(text || '')
  if (!t.trim()) return p
  return /\s$/.test(t) ? t + p : `${t} ${p}`
}
