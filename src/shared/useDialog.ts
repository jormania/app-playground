import { useEffect, useRef } from 'react'
import { useBackToClose } from './useBackToClose'

/**
 * The behaviour every in-page dialog shares (a modal, a photo lightbox), so each
 * one supplies only its markup:
 *
 * - **Back closes it** (`useBackToClose`): the dialog is mounted only while open.
 * - **Focus goes in and comes back.** The first focusable control takes focus on
 *   open (or `initialFocus`); on close it returns to whatever opened the dialog —
 *   if that is still on the page. A menu item that opened it has gone with its
 *   menu, and focusing a detached node would drop focus on `<body>`.
 * - **Tab stays inside, Escape closes.** Keys are heard on the dialog element, or on
 *   the window with `keysOn: 'window'` (a lightbox, where a tap on the picture can
 *   leave focus outside).
 *
 * `onClose` is read through a ref, so the focus effect runs once per opening. It
 * used to depend on `onClose`, which callers pass as a fresh arrow; any parent
 * re-render (a background refresh, a sync finishing) re-ran it, pulling focus back
 * to the first control mid-form. Promoted from Wanderlist's Modal and Lightbox.
 */

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

export interface DialogOptions {
  /** Where to listen for Tab and Escape. Default: the dialog element. */
  keysOn?: 'element' | 'window'
  /** The control to focus on open; default the first focusable one. */
  initialFocus?: React.RefObject<HTMLElement | null>
  /** Keep Tab inside. Default true; false for a page open beside its list, not over it. */
  trap?: boolean
}

export function useDialog(
  ref: React.RefObject<HTMLElement | null>,
  onClose: () => void,
  { keysOn = 'element', initialFocus, trap = true }: DialogOptions = {},
): void {
  useBackToClose(true, onClose)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const trapRef = useRef(trap)
  trapRef.current = trap

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const prev = document.activeElement as HTMLElement | null
    const focusables = () =>
      Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (n) => !(n as HTMLButtonElement).disabled && (n.offsetParent !== null || n === initialFocus?.current),
      )
    ;(initialFocus?.current ?? focusables()[0])?.focus()

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onCloseRef.current()
      } else if (e.key === 'Tab' && trapRef.current) {
        const f = focusables()
        if (!f.length) return
        const i = f.indexOf(document.activeElement as HTMLElement)
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus() }
        else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus() }
      }
    }
    const target: HTMLElement | Window = keysOn === 'window' ? window : el
    target.addEventListener('keydown', onKey as EventListener)
    return () => {
      target.removeEventListener('keydown', onKey as EventListener)
      if (prev?.isConnected) prev.focus?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening, see above
  }, [])
}
