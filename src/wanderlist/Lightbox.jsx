import { useEffect, useRef } from 'react'
import { CloseIcon } from './icons.jsx'
import { useBackToClose } from '../shared/useBackToClose'

// Full-size view for an item's photo — deliberately minimal, unlike the shared Modal (no
// title bar): just the picture, as taken, over a scrim. Ported from Journal of Delights'
// Lightbox. Its one control, Close, takes focus on open and keeps it (Tab has nowhere
// else to go in a modal dialog); focus returns to the thumbnail that opened it.
export default function Lightbox({ src, alt, onClose }) {
  // Mounted only while open: the phone's Back closes it rather than leaving the app.
  useBackToClose(true, onClose)
  const closeRef = useRef(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    const prev = document.activeElement
    closeRef.current?.focus()
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); onCloseRef.current() }
      else if (e.key === 'Tab') { e.preventDefault(); closeRef.current?.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); if (prev?.isConnected) prev.focus?.() }
  }, [])

  return (
    <div className="lightbox-scrim" onClick={onClose} role="dialog" aria-modal="true" aria-label={alt || 'Photo'}>
      <button ref={closeRef} className="icon-btn lightbox-close" onClick={onClose} aria-label="Close">
        <CloseIcon />
      </button>
      <img className="lightbox-img" src={src} alt={alt || ''} onClick={e => e.stopPropagation()} />
    </div>
  )
}
