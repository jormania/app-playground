import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useDialog } from '../../shared/useDialog'
import s from '../styles/editorial.module.css'

/**
 * An album's cover that opens at full size (26 December 2026, the owner's ask): Spotify's icon beside it opens the
 * work, so the cover no longer does. Shown whole and unaltered, on the dark of the room (Spotify's artwork rules:
 * no crop, nothing over it). A tap anywhere, Escape or Back closes it.
 */
export function CoverZoom({ imageUrl, alt, className, children }: {
  imageUrl: string
  alt: string
  className?: string
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={`${s.coverZoom} ${className ?? ''}`} onClick={() => setOpen(true)} aria-label={`See the cover larger${alt ? `: ${alt}` : ''}`}>
        {children}
      </button>
      {open && createPortal(<Lightbox imageUrl={imageUrl} alt={alt} onClose={() => setOpen(false)} />, document.body)}
    </>
  )
}

function Lightbox({ imageUrl, alt, onClose }: { imageUrl: string; alt: string; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useDialog(ref, onClose, { keysOn: 'window' })
  return (
    <div ref={ref} className={s.coverLightbox} role="dialog" aria-modal="true" aria-label={alt || 'The album’s cover'} onClick={onClose}>
      <img src={imageUrl} alt={alt} className={s.coverLightboxImage} />
      <button type="button" className={s.coverLightboxClose} onClick={onClose} aria-label="Close"><X size={20} strokeWidth={1.6} /></button>
    </div>
  )
}
