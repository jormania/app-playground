import { useRef } from 'react'
import { CloseIcon } from './icons.jsx'
import { useDialog } from '../shared/useDialog'

// Accessible modal shell shared by Settings. The scrim and the dialog ARIA are here;
// Back/Escape-to-close, the focus trap and focus restore are src/shared/useDialog (the
// same hook Journal of Delights' Modal uses), so each modal only supplies its title and
// body. (Ported from Journal of Delights.)
export default function Modal({ title, onClose, children, wide }) {
  const ref = useRef(null)
  useDialog(ref, onClose)

  return (
    <div className="modal-scrim" onClick={onClose}>
      <div className={`modal${wide ? ' modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
        </div>
        {children}
      </div>
    </div>
  )
}
