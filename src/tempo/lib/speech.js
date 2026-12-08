// Spoken cues, through the browser's own speech synthesis — no audio files, no
// network on most phones (the system voices are on the device). Everything
// here no-ops where speechSynthesis is missing.
//
// The voice is chosen for English explicitly: the step names are English, and
// a phone set to Romanian (or anything else) would otherwise read "Rest" with
// its default voice's pronunciation.

const VOLUME = { soft: 0.55, normal: 0.85, loud: 1 }

let chosen = null

export function canSpeak() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function'
}

function chooseVoice() {
  if (!canSpeak()) return
  const voices = window.speechSynthesis.getVoices()
  const english = voices.filter((v) => /^en([-_]|$)/i.test(v.lang))
  chosen =
    english.find((v) => v.localService && v.default) ??
    english.find((v) => v.localService) ??
    english[0] ??
    null
}

if (canSpeak()) {
  chooseVoice()
  // Voices load asynchronously on Chrome/Android.
  window.speechSynthesis.addEventListener?.('voiceschanged', chooseVoice)
}

// Call inside a tap (Begin, Resume, a Preview): iOS only lets speech start
// from a user gesture, after which later utterances from timers are allowed.
export function unlockSpeech() {
  if (!canSpeak()) return
  try {
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    window.speechSynthesis.speak(u)
  } catch {
    /* best-effort */
  }
}

export function stopSpeech() {
  if (canSpeak()) window.speechSynthesis.cancel()
}

// Speak `text`, cutting off anything still being said (a stale "Rest, ten
// seconds" must never run into the next step).
export function say(text, volume = 'normal') {
  if (!canSpeak() || !text) return
  const synth = window.speechSynthesis
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  if (chosen) u.voice = chosen
  u.lang = chosen?.lang ?? 'en-GB'
  u.rate = 1.05
  u.volume = VOLUME[volume] ?? VOLUME.normal
  synth.speak(u)
}

// "20 seconds", "1 minute", "2 minutes 30 seconds" — how a length is said aloud.
export function spokenLength(seconds) {
  const t = Math.round(seconds)
  const m = Math.floor(t / 60)
  const s = t % 60
  const part = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
  if (m === 0) return part(s, 'second')
  return s === 0 ? part(m, 'minute') : `${part(m, 'minute')} ${part(s, 'second')}`
}
