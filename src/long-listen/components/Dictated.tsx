import { useEffect, type ReactNode } from 'react'
import { Mic, Square } from 'lucide-react'
import { addToNote, useDictation } from './dictation'
import s from '../styles/editorial.module.css'

/**
 * A text box that can also be spoken into (December 2026): the notes, the wishes, the questions and the
 * directions are all short prose typed on a phone, and speaking them is quicker. One microphone, the same
 * everywhere — at the box's top right, inside its border, so it never stands apart from the box it fills
 * — and only where the browser can hear. What is said is added after what is there, each sentence as it
 * settles, and is then ordinary text to read and change.
 *
 * Stops by itself when the box is disabled (a request on its way, a note being kept) or leaves the page:
 * nothing said afterwards is added to a box that has moved on.
 */
export function Dictated({ value, onChange, max, disabled = false, label, children }: {
  value: string
  onChange: (next: string) => void
  max?: number
  disabled?: boolean
  /** What is being spoken, for the button's name: "Speak your question". */
  label?: string
  /** The input or textarea itself. */
  children: ReactNode
}) {
  const dictation = useDictation((t) => {
    const next = addToNote(value, t)
    onChange(max ? next.slice(0, max) : next)
  })
  const { stop, listening } = dictation
  useEffect(() => { if (disabled && listening) stop() }, [disabled, listening, stop])
  return (
    <div className={`${s.dictated} ${dictation.supported ? s.dictatedOn : ''}`} data-listening={listening || undefined}>
      <div className={s.dictatedField}>
        {children}
        {dictation.supported && (
          <button
            type="button"
            className={s.dictateButton}
            aria-pressed={listening}
            aria-label={listening ? 'Stop speaking' : label ?? 'Speak it instead of typing'}
            title={listening ? 'Stop: what you said stays in the box' : 'Speak it instead of typing'}
            onClick={dictation.toggle}
            disabled={disabled}
          >
            {listening ? <Square size={14} strokeWidth={2} aria-hidden="true" /> : <Mic size={18} strokeWidth={1.8} aria-hidden="true" />}
          </button>
        )}
        <span className={s.visuallyHidden} role="status">{listening ? 'Listening' : ''}</span>
      </div>
      {dictation.problem && <p className={`${s.note} ${s.dictateProblem}`} role="status">{dictation.problem}</p>}
    </div>
  )
}
