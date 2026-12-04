import { useEffect, useRef, useState } from 'react'
import { startDictation, speechSupported } from './voice.js'
import { getDictationEnabled, getDictationLang } from './store.js'

// The editor's microphone button (voice.js). Shown only when dictation is switched on in
// Settings and the browser can do it. Finished phrases go to the end of the Entry through
// `onPhrase`; what is still being heard shows beside the button and is never written in.
export default function Dictate({ onPhrase, offline }) {
  const [on] = useState(() => getDictationEnabled() && speechSupported())
  const [listening, setListening] = useState(false)
  const [heard, setHeard] = useState('')
  const [error, setError] = useState('')
  const session = useRef(null)
  const phraseRef = useRef(onPhrase)
  phraseRef.current = onPhrase

  useEffect(() => () => session.current?.stop(), [])
  if (!on) return null

  function toggle() {
    if (listening) { session.current?.stop(); return }
    setError('')
    setListening(true)
    session.current = startDictation({
      lang: getDictationLang(),
      onFinal: (t) => phraseRef.current(t),
      onInterim: setHeard,
      onError: setError,
      onEnd: () => { setListening(false); session.current = null },
    })
  }

  return (
    <span className="dictate">
      <button
        type="button"
        className={`btn btn-sm dictate-btn${listening ? ' listening' : ''}`}
        aria-pressed={listening}
        onClick={toggle}
        disabled={offline && !listening}
        title={offline ? 'Dictation needs a connection' : listening ? 'Stop dictating' : 'Dictate into the entry — the browser’s speech service turns it into text'}
      >
        <span className="dictate-dot" aria-hidden="true" /> {listening ? 'Stop' : 'Dictate'}
      </button>
      <span className="dictate-heard" aria-live="polite">{error || (listening ? (heard ? `“${heard}…”` : 'listening…') : '')}</span>
    </span>
  )
}
