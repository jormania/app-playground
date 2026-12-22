import { forwardRef, useId } from 'react'
import { cn } from '../lib/cn'
import { Dictated } from '../../shared/Dictated'

interface TextareaProps extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> {
  label: string
  value: string
  /** The new text, typed or spoken. */
  onText: (next: string) => void
  hint?: string
  required?: boolean
}

/** A labelled multi-line input for the charter's rich-text fields, token-styled, with the shared microphone
 *  in its corner where the browser can hear. */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, hint, required, id, className, rows = 3, value, onText, ...props }, ref) => {
    const autoId = useId()
    const inputId = id ?? autoId
    const hintId = hint ? `${inputId}-hint` : undefined
    return (
      <div className="so-field">
        <label htmlFor={inputId}>
          {label}
          {required && <span className="text-accent" aria-hidden> *</span>}
        </label>
        <Dictated value={value} onChange={onText} disabled={props.disabled} label={`Speak: ${label}`}>
          <textarea
            ref={ref}
            id={inputId}
            rows={rows}
            value={value}
            onChange={(e) => onText(e.target.value)}
            aria-required={required || undefined}
            aria-describedby={hintId}
            className={cn('so-input', className)}
            {...props}
          />
        </Dictated>
        {hint && (
          <p id={hintId} className="so-note">
            {hint}
          </p>
        )}
      </div>
    )
  },
)
Textarea.displayName = 'Textarea'
