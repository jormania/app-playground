import { useEffect, type ReactNode } from 'react'
import { Mic, Square } from 'lucide-react'
import { addToNote, useDictation } from './dictation'
import styles from './dictated.module.css'

interface SpeakProps {
  value: string
  onChange: (next: string) => void
  /** The language spoken, as a tag: "ro-RO". The device's own by default. */
  lang?: string
  max?: number
  disabled?: boolean
  /** What is being spoken, for the button's name: "Speak your question". */
  label?: string
  /** What is still being heard, before it settles. */
  onHearing?: (text: string) => void
  /** How a phrase joins what is there. A comma or a new sentence by default. */
  join?: (text: string, phrase: string) => string
}

function useSpeech({ value, onChange, lang, max, disabled = false, onHearing, join = addToNote }: SpeakProps) {
  const dictation = useDictation((t) => {
    const next = join(value, t)
    onChange(max ? next.slice(0, max) : next)
  }, lang, onHearing)
  const { stop, listening } = dictation
  // A request on its way, a note being kept: nothing said afterwards is added to a box that has moved on.
  useEffect(() => { if (disabled && listening) stop() }, [disabled, listening, stop])
  return dictation
}

function Button({ speech, label, disabled, inBox = false }: { speech: ReturnType<typeof useDictation>; label?: string; disabled?: boolean; inBox?: boolean }) {
  const { listening, toggle } = speech
  return (
    <button
      type="button" className={`${styles.mic} ${inBox ? styles.inBox : ''}`} aria-pressed={listening} disabled={disabled} onClick={toggle}
      aria-label={listening ? 'Stop speaking' : label ?? 'Speak it instead of typing'}
      title={listening ? 'Stop: what you said stays in the box' : label ?? 'Speak it instead of typing'}
    >
      {listening ? <Square size={14} strokeWidth={2} aria-hidden="true" /> : <Mic size={18} strokeWidth={1.8} aria-hidden="true" />}
    </button>
  )
}

/** The microphone alone, for a row that already has its buttons. Nothing where the browser can't hear. */
export function SpeakButton(props: SpeakProps & { onProblem?: (problem: string | undefined) => void }) {
  const speech = useSpeech(props)
  const { onProblem } = props
  const { problem } = speech
  useEffect(() => { onProblem?.(problem) }, [problem, onProblem])
  return speech.supported ? <Button speech={speech} label={props.label} disabled={props.disabled} /> : null
}

/**
 * A text box that can also be spoken into: one microphone, the same everywhere, at the
 * box's top right and inside its border, so it never stands apart from the box it fills.
 * What is said is added after what is there, each sentence as it settles, and is then
 * ordinary text. Promoted from The Long Listen (December 2026).
 */
export function Dictated({ children, ...props }: SpeakProps & { children: ReactNode }) {
  const speech = useSpeech(props)
  return (
    <div className={`${styles.box} ${speech.supported ? styles.canHear : ''}`} data-listening={speech.listening || undefined}>
      <div className={styles.field}>
        {children}
        {speech.supported && <Button speech={speech} label={props.label} disabled={props.disabled} inBox />}
        <span className={styles.hidden} role="status">{speech.listening ? 'Listening' : ''}</span>
      </div>
      {speech.problem && <p className={styles.problem} role="status">{speech.problem}</p>}
    </div>
  )
}
