import { useEffect, useRef, useState } from 'react'
import { useBackToClose } from '../shared/useBackToClose'

/**
 * An icon that opens a short menu under it: ⋯ and "Show as". Escape and Back close it, the arrows
 * move through it, Tab leaves it, and choosing something gives focus back to the icon before it
 * happens, so a dialog opened from here has somewhere to return focus to. (From Wanderlist.)
 *
 * `items`: `{ heading }`, `{ label, Icon, onClick }`, `{ label, Icon, href }`, or, for a choice,
 * `{ label, Icon, onClick, on }`.
 */
export function Menu({ label, icon, items, className = '' }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  const menu = useRef(null)
  useBackToClose(open, () => setOpen(false))

  useEffect(() => {
    if (!open) return undefined
    const all = () => [...(menu.current?.querySelectorAll('[role^="menuitem"]') ?? [])]
    ;(all().find((i) => i.getAttribute('aria-checked') === 'true') ?? all()[0])?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') { setOpen(false); trigger.current?.focus(); return }
      if (!menu.current?.contains(document.activeElement)) return
      if (e.key === 'Tab') { setOpen(false); return }
      const list = all()
      const i = list.indexOf(document.activeElement)
      const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 }[e.key]
      if (to === undefined || !list.length) return
      e.preventDefault()
      list[(to + list.length) % list.length].focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const choose = (action) => { setOpen(false); trigger.current?.focus(); action?.() }

  return (
    <div className={`ct-menu ${className}`}>
      <button ref={trigger} type="button" className="ct-icon" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label}>{icon}</button>
      {open && (
        <>
          <div className="ct-menu__scrim" onClick={() => setOpen(false)} />
          <div className="ct-menu__list" role="menu" aria-label={label} ref={menu}>
            {items.map(({ heading, label: text, Icon, href, onClick, on }) => (heading
              ? <div key={heading} className="ct-menu__head" role="presentation">{heading}</div>
              : href
                ? <a key={text} role="menuitem" href={href} target="_blank" rel="noopener" onClick={() => setOpen(false)}>{Icon && <Icon />}{text}</a>
                : <button key={text} type="button" role={on === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={on} onClick={() => choose(onClick)}>{Icon && <Icon />}{text}</button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
