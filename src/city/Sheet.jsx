import { useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useDialog } from '../shared/useDialog'
import { CloseIcon } from './icons.jsx'
import { words } from './words.js'

/** A panel that rises from the foot of a phone, or sits in the middle of a wide screen: what the three
 *  apps filter with and keep with. Its buttons stay at its foot while the rest scrolls.
 *  Mounted only while it is open. Back, Escape and a tap outside close it. */
export function Sheet({ title, onClose, foot, children, lang, as: Body = 'div', ...rest }) {
  const t = words(lang)
  const ref = useRef(null)
  const id = useId()
  useDialog(ref, onClose)
  return createPortal(
    <div className="ct-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="ct-sheet" role="dialog" aria-modal="true" aria-labelledby={id} ref={ref}>
        <div className="ct-sheet__head">
          <h2 className="ct-section" id={id}>{title}</h2>
          <button type="button" className="ct-icon" onClick={onClose} aria-label={t('close')}><CloseIcon /></button>
        </div>
        <Body className="ct-sheet__form" {...rest}>
          <div className="ct-sheet__body">{children}</div>
          {foot && <div className="ct-sheet__foot">{foot}</div>}
        </Body>
      </div>
    </div>,
    document.body,
  )
}

/** One question in the filter sheet: its name, then the answers. `value` is a list (`many`) or one. */
export function SheetGroup({ label, options, value, onChange, many = false, note }) {
  const on = (v) => (many ? value.includes(v) : value === v)
  return (
    <section className="ct-group">
      <h3 className="ct-label">{label}</h3>
      <div className="ct-group__row" role="group" aria-label={label}>
        {options.map(({ value: v, label: text, count, Icon, title }) => (
          <button key={String(v)} type="button" className="ct-chip" aria-pressed={on(v)} title={title}
            onClick={() => onChange(many ? (on(v) ? value.filter((x) => x !== v) : [...value, v]) : v)}>
            {Icon && <Icon />}{text}{count != null && <span className="ct-count" aria-hidden="true">{count}</span>}
          </button>
        ))}
      </div>
      {note && <p className="ct-group__note">{note}</p>}
    </section>
  )
}

/** The filter sheet's foot: how much is left, take it all off, done. */
export function FilterFoot({ count, active, onClear, onDone, lang }) {
  const t = words(lang)
  return (
    <>
      <p className="ct-sheet__count" role="status">{count}</p>
      {/* It goes out as it is pressed, and focus left on it would fall out of the sheet, Escape with it. */}
      <button type="button" className="ct-btn" onClick={(e) => { e.currentTarget.nextElementSibling?.focus(); onClear() }} disabled={!active}>{t('clear')}</button>
      <button type="button" className="ct-btn ct-btn--main" onClick={onDone}>{t('done')}</button>
    </>
  )
}

/** What is narrowing the list, said over it in one line, with the way out. */
export function FilterLine({ parts, onClear, lang }) {
  if (!parts.length) return null
  return (
    <div className="ct-narrow">
      <span>{parts.join(' · ')}</span>
      <button type="button" className="ct-chip" onClick={onClear}>{words(lang)('clear')}</button>
    </div>
  )
}
