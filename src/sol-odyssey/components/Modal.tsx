import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}

/** A small, token-styled pop-up. Closes on backdrop click, the × button, or Escape; focus goes in,
 *  Tab stays in, and focus returns to whatever opened it.
 *
 *  Not the shared `useDialog`: that one also gives the dialog a history entry, and takes it back
 *  with `history.go(-1)` after closing. Several dialogs here close and then change the hash route
 *  in one click ("Clear", "Yes, harvest"), so the late step back would undo the navigation. */
export function Modal({ open, ...props }: ModalProps) {
  return open ? <Dialog {...props} /> : null
}

const FOCUSABLE = 'button, [href], input, select, textarea'

function Dialog({ onClose, title, children }: Omit<ModalProps, 'open'>) {
  const ref = useRef<HTMLDivElement>(null)
  // Read through a ref so the focus effect runs once per opening, not on every parent render.
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const inside = () =>
      Array.from(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
        (n) => !(n as HTMLButtonElement).disabled,
      )
    inside()[0]?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close.current()
      if (e.key !== 'Tab') return
      const all = inside()
      const at = all.indexOf(document.activeElement as HTMLElement)
      if (e.shiftKey ? at <= 0 : at === -1 || at === all.length - 1) {
        e.preventDefault()
        all[e.shiftKey ? all.length - 1 : 0]?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (opener?.isConnected) opener.focus()
    }
  }, [])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0"
        style={{ background: 'var(--color-scrim)' }}
        onClick={onClose}
        aria-hidden
      />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="so-dialog">
        <div className="mb-2 flex items-start justify-between gap-3">
          <h3>{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="so-icon -mr-2">
            <X size={18} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
