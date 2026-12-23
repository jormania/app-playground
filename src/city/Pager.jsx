import { BackIcon, NextIcon } from './icons.jsx'
import { words } from './words.js'

/** Where you are in the list, at the top of an event's page. */
export function Place({ position, count, lang }) {
  return count > 1 && position ? <span className="ct-over__pos">{words(lang)('position', { n: position, total: count })}</span> : null
}

/** A label that has a short form for a phone. The whole one belongs in the control's `aria-label`. */
export function Label({ full, short }) {
  return <><span className="ct-full">{full}</span><span className="ct-short">{short}</span></>
}

/**
 * The foot of an event's page, in the place of the three names: what you can do about it (`children`,
 * the main one last), where the thumb is, with the previous and next event at either side. Outside the
 * part that moves with a swipe: a transformed parent would carry a fixed child along.
 */
export function Pager({ prev, next, go, lang, children }) {
  const t = words(lang)
  if (!prev && !next && !children) return null
  const step = (way, name, Icon) => name
    ? <button type="button" className={`ct-pager__step ${way}`} onClick={() => go(way)} aria-label={`${t(way)}: ${name}`} title={name}><Icon /></button>
    : <span />
  return (
    <div className="ct-pager">
      <nav className="ct-pager__nav" aria-label={t('others')}>
        {step('prev', prev, BackIcon)}
        {step('next', next, NextIcon)}
      </nav>
      <div className="ct-pager__acts">{children}</div>
    </div>
  )
}
