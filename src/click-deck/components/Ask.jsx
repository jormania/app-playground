import { useRef } from 'react'
import { useDialog } from '../../shared/useDialog'

// "Are you sure?" as a Click Deck panel (src/shared/useConfirm asks; this draws it).
// Back, Escape and a tap outside all mean no.
export function Ask({ question }) {
  return question ? <Panel {...question} /> : null
}

function Panel({ title, message, yes, no = 'CANCEL', danger, answer }) {
  const ref = useRef(null)
  useDialog(ref, () => answer(false))
  return (
    <div className="cd-modal-overlay" style={{ zIndex: 1100 }} onClick={(e) => { if (e.target === e.currentTarget) answer(false) }}>
      <div ref={ref} className="cd-panel cd-ask" role="alertdialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        <p>{message}</p>
        <div className="cd-modal-actions">
          <button type="button" onClick={() => answer(false)}>{no}</button>
          <button type="button" className={danger ? 'cd-ask-danger' : 'primary'} onClick={() => answer(true)}>{yes}</button>
        </div>
      </div>
    </div>
  )
}
