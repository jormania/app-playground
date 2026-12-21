import { forwardRef, useId } from 'react'
import { cn } from '../lib/cn'

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  hint?: string
  required?: boolean
}

/** A labelled multi-line input for the charter's rich-text fields, token-styled. */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, hint, required, id, className, rows = 3, ...props }, ref) => {
    const autoId = useId()
    const inputId = id ?? autoId
    const hintId = hint ? `${inputId}-hint` : undefined
    return (
      <div className="so-field">
        <label htmlFor={inputId}>
          {label}
          {required && <span className="text-accent" aria-hidden> *</span>}
        </label>
        <textarea
          ref={ref}
          id={inputId}
          rows={rows}
          aria-required={required || undefined}
          aria-describedby={hintId}
          className={cn('so-input', className)}
          {...props}
        />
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
