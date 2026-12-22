import { useId } from 'react'
import { Mic, Square } from 'lucide-react'
import { FormField } from '../../ds/components/FormField'
import { addToNote, useDictation } from '../../shared/dictation'
import n from './SpokenNote.module.css'

/**
 * The practice note, typed or spoken: the same microphone as The Long Listen's
 * notes (`shared/dictation`), inside the box at its top right. What you say is
 * added after what's there and is then ordinary text. Where the browser can't
 * hear, there is no microphone.
 */
export function SpokenNote({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const id = useId()
  const { supported, listening, toggle, problem } = useDictation((t) => onChange(addToNote(value, t)))
  return (
    <FormField label="Note (optional)" htmlFor={id}>
      <div className={n.box} data-listening={listening || undefined}>
        <textarea id={id} rows={3} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
          className={supported ? n.withMic : undefined} />
        {supported && (
          <button type="button" className={n.mic} aria-pressed={listening} onClick={toggle}
            aria-label={listening ? 'Stop speaking' : 'Speak your note'}
            title={listening ? 'Stop: what you said stays in the note' : 'Speak it instead of typing'}>
            {listening ? <Square size={14} strokeWidth={2} aria-hidden="true" /> : <Mic size={19} strokeWidth={1.8} aria-hidden="true" />}
          </button>
        )}
      </div>
      <p className={n.status} role="status">{problem ?? (listening ? 'Listening. Tap the square when you’re done.' : '')}</p>
    </FormField>
  )
}
