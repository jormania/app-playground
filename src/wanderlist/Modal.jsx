import { useEffect, useRef } from 'react'
import { CloseIcon } from './icons.jsx'
import { useBackToClose } from '../shared/useBackToClose'

// Accessible modal shell shared by Settings. Handles the scrim, Esc-to-close, a focus
// trap, focus restore on close, and the dialog ARIA — so each modal only supplies its
// title and body. (Ported from Journal of Delights.)
const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

export default function Modal({ title, onClose, children, wide }) {
  const ref = useRef(null)
  // Mounted only while open: the phone's Back closes it rather than leaving the app.
  useBackToClose(true, onClose)
  // Read through a ref so the focus effect below runs once per opening. It depended on
  // `onClose`, which every caller passes as a fresh arrow — so any parent re-render (a
  // background refresh, a sync finishing) re-ran it, yanking focus back to the first
  // control mid-form and "restoring" it to wherever it was a moment ago.
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const prev = document.activeElement
    const el = ref.current
    const focusables = () => Array.from(el.querySelectorAll(FOCUSABLE)).filter(n => !n.disabled && n.offsetParent !== null)
    focusables()[0]?.focus()

    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); onCloseRef.current() }
      else if (e.key === 'Tab') {
        const f = focusables()
        if (!f.length) return
        const i = f.indexOf(document.activeElement)
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus() }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus() }
      }
    }
    el.addEventListener('keydown', onKey)
    // Give focus back to whatever opened the dialog — if it's still on the page. A menu
    // item that opened it has gone with its menu; focus then stays where React leaves it
    // rather than being sent to a detached node (which drops it on <body>).
    return () => { el.removeEventListener('keydown', onKey); if (prev?.isConnected) prev.focus?.() }
  }, [])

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
