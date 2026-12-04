import { useRef } from 'react'
import { CloseIcon } from './icons.jsx'
import { useDialog } from '../shared/useDialog'

// Full-size view for an item's photo — deliberately minimal, unlike the shared Modal (no
// title bar): just the picture, as taken, over a scrim. Ported from Journal of Delights'
// Lightbox. Its one control, Close, takes focus on open and keeps it (Tab has nowhere
// else to go in a modal dialog); focus returns to the thumbnail that opened it. Back,
// Escape and the focus handling: src/shared/useDialog.
export default function Lightbox({ src, alt, onClose }) {
  const scrimRef = useRef(null)
  const closeRef = useRef(null)
  useDialog(scrimRef, onClose, { keysOn: 'window', initialFocus: closeRef })

  return (
    <div ref={scrimRef} className="lightbox-scrim" onClick={onClose} role="dialog" aria-modal="true" aria-label={alt || 'Photo'}>
      <button ref={closeRef} className="icon-btn lightbox-close" onClick={onClose} aria-label="Close">
        <CloseIcon />
      </button>
      <img className="lightbox-img" src={src} alt={alt || ''} onClick={e => e.stopPropagation()} />
    </div>
  )
}
