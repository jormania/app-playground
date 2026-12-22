import { BackIcon, NextIcon } from './icons.jsx'
import { words } from './words.js'

/** Previous and next at the foot of an event's page, in the place of the three names. Outside the part
 *  that moves with a swipe: a transformed parent would carry a fixed child along. */
export function Pager({ prev, next, position, count, go, lang }) {
  const t = words(lang)
  if (!prev && !next) return null
  return (
    <nav className="ct-pager" aria-label={t('others')}>
      {prev
        ? <button type="button" className="prev" onClick={() => go('prev')}><span className="ct-pager__dir"><BackIcon /> {t('prev')}</span><span className="ct-pager__name">{prev}</span></button>
        : <span />}
      {count > 1 && <span className="ct-pager__pos">{t('position', { n: position, total: count })}</span>}
      {next
        ? <button type="button" className="next" onClick={() => go('next')}><span className="ct-pager__dir">{t('next')} <NextIcon /></span><span className="ct-pager__name">{next}</span></button>
        : <span />}
    </nav>
  )
}
