import { useId } from 'react'

interface SwitchProps {
  checked: boolean
  onCheckedChange: (next: boolean) => void
  label: string
  description?: string
}

/** A token-styled on/off switch (role="switch"), keyboard- and screen-reader-accessible. */
export function Switch({ checked, onCheckedChange, label, description }: SwitchProps) {
  const id = useId()
  const descId = description ? `${id}-desc` : undefined
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col gap-0.5">
        <label htmlFor={id} className="font-medium leading-snug text-text-primary">
          {label}
        </label>
        {description && (
          <p id={descId} className="so-note">
            {description}
          </p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={descId}
        onClick={() => onCheckedChange(!checked)}
        className="so-switch"
      >
        <i aria-hidden />
      </button>
    </div>
  )
}
