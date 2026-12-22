import { useState } from 'react'
import { SpeakButton } from '../shared/Dictated'
import { appendPhrase, speechSupported } from './voice.js'
import { getDictationEnabled, getDictationLang } from './store.js'

// The editor's microphone: the shared one, shown only when dictation is switched on in
// Settings and the browser can do it. Finished phrases go to the end of the entry; what is
// still being heard shows beside the button and is never written in.
export default function Dictate({ value, onChange, offline }) {
  const [on] = useState(() => getDictationEnabled() && speechSupported())
  const [heard, setHeard] = useState('')
  const [problem, setProblem] = useState()
  if (!on) return null
  return (
    <span className="dictate">
      <SpeakButton
        value={value} onChange={onChange} join={appendPhrase} lang={getDictationLang() || undefined}
        label="Dictate into the entry" disabled={offline} onHearing={setHeard} onProblem={setProblem}
      />
      <span className="dictate-heard" aria-live="polite">{problem || (offline ? 'Dictation needs a connection.' : heard && `“${heard}…”`)}</span>
    </span>
  )
}
