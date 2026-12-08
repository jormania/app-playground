import { useId } from 'react'

// A labelled switch row for the card's back: the whole row is the target, the
// state is a visible track (not a changing word), and `note` says what the
// switch is actually doing right now. `tone` tints the note: 'warn' when the
// browser is refusing what the switch asks for.
export default function Switch({ label, checked, onChange, note, tone, disabled = false, children }) {
  const id = useId()
  return (
    <div className={`tg-set${disabled ? ' is-disabled' : ''}${tone === 'warn' ? ' is-warn' : ''}`}>
      <button
        type="button"
        role="switch"
        aria-checked={!!checked}
        aria-describedby={note ? `${id}-note` : undefined}
        className="tg-switch-row"
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span className="tg-set-label">{label}</span>
        <span className="tg-switch" aria-hidden="true"><span className="tg-switch-knob" /></span>
      </button>
      {note && <p id={`${id}-note`} className={`tg-set-note${tone === 'warn' ? ' is-warn' : ''}`}>{note}</p>}
      {children}
    </div>
  )
}
