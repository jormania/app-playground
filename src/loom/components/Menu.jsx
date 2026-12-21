import { useEffect, useId, useRef, useState } from 'react'
import styles from './Menu.module.css'

// A labelled button that opens a small menu of labelled items. Opens on click,
// focuses its first item, closes on Escape (returning focus to the button), on a
// tap outside, or after an item is chosen. ↑/↓ move between items.
// `items`: [{ key, label, hint?, checked?, onSelect, badge? }]. An item with
// `checked` (true/false) is a toggle and keeps the menu open. `{ key, heading }`
// is a caption grouping the items after it; `{ key, label, href }` is a link.
export default function Menu({ label, icon, items, align = 'end', badge, buttonClassName }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const wrap = useRef(null)
  const button = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const list = () => [...(wrap.current?.querySelectorAll('[role^="menuitem"]') || [])]
    list()[0]?.focus()
    const onKey = e => {
      if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); button.current?.focus() }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const items = list()
        const i = items.indexOf(document.activeElement)
        const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length
        items[next]?.focus()
      }
    }
    const onDown = e => { if (!wrap.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  // A check column only where the menu has toggles, so plain menus aren't indented.
  const checks = items.some(item => typeof item.checked === 'boolean')

  return (
    <div className={styles.wrap} ref={wrap}>
      <button
        ref={button}
        type="button"
        className={buttonClassName || styles.button}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(o => !o)}
      >
        {icon}
        <span className={styles.label}>{label}</span>
        {badge ? <span className={styles.badge}>{badge}</span> : null}
      </button>
      {open && (
        <div id={id} role="menu" aria-label={label} className={`${styles.menu} ${align === 'start' ? styles.start : ''}`}>
          {items.map(item => {
            if (item.heading) return <div key={item.key} role="presentation" className={styles.heading}>{item.heading}</div>
            if (item.href) {
              return (
                <a key={item.key} role="menuitem" className={styles.item} href={item.href} target={item.target} rel={item.target ? 'noopener' : undefined} onClick={() => setOpen(false)}>
                  {checks && <span className={styles.check} aria-hidden="true" />}
                  <span className={styles.itemText}>
                    <span>{item.label}</span>
                    {item.hint && <span className={styles.hint}>{item.hint}</span>}
                  </span>
                </a>
              )
            }
            const toggle = typeof item.checked === 'boolean'
            return (
              <button
                key={item.key}
                type="button"
                role={toggle ? 'menuitemcheckbox' : 'menuitem'}
                aria-checked={toggle ? item.checked : undefined}
                className={styles.item}
                onClick={() => { item.onSelect(); if (!toggle) setOpen(false) }}
              >
                {checks && <span className={styles.check} aria-hidden="true">{toggle && item.checked ? '✓' : ''}</span>}
                <span className={styles.itemText}>
                  <span>{item.label}</span>
                  {item.hint && <span className={styles.hint}>{item.hint}</span>}
                </span>
                {item.badge ? <span className={styles.itemBadge}>{item.badge}</span> : null}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
