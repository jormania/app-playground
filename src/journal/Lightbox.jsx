import { useRef } from 'react'
import { CloseIcon } from './icons.jsx'
import { useDialog } from '../shared/useDialog'

// Full-size view for a delight's photo — deliberately minimal, unlike the shared Modal
// (no title bar): just the picture, as taken, over a scrim. The listing thumbnail gets
// the sepia/grain treatment; this is always the plain original. Its one control, Close,
// takes focus on open and keeps it; focus returns to whatever opened it. Back, Escape
// and the focus handling: src/shared/useDialog (shared with Wanderlist's Lightbox).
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
