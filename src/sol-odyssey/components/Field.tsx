import { forwardRef, useId } from 'react'
import { cn } from '../lib/cn'

interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  required?: boolean
}

/** A labelled text input, fully token-styled. Inputs stay ≥16px so mobile Safari
 *  never auto-zooms on focus. */
export const Field = forwardRef<HTMLInputElement, FieldProps>(
  ({ label, hint, required, id, className, ...props }, ref) => {
    const autoId = useId()
    const inputId = id ?? autoId
    const hintId = hint ? `${inputId}-hint` : undefined
    return (
      <div className="so-field">
        <label htmlFor={inputId}>
          {label}
          {required && <span className="text-accent" aria-hidden> *</span>}
        </label>
        <input
          ref={ref}
          id={inputId}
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
Field.displayName = 'Field'
