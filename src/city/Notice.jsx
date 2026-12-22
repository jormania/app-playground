import { useCallback, useState } from 'react'
import { useSwipeAction } from '../shared/useSwipeAction'
import { readJson, writeJson } from '../shared/storage'
import { CloseIcon } from './icons.jsx'
import { words } from './words.js'

/**
 * Which notices have been put away, until the data is read again: `stamp` is when that was, and a new
 * one brings back whatever is still true. Remembered on the device, so a reload doesn't bring them back.
 */
export function useNotices(app, stamp) {
  const key = `city:away:${app}`
  const [away, setAway] = useState(() => readJson(key, null))
  const ids = away?.stamp === stamp ? away.ids : []
  const putAway = useCallback((id) => setAway((was) => {
    const next = { stamp, ids: [...(was?.stamp === stamp ? was.ids : []), id] }
    writeJson(key, next)
    return next
  }), [key, stamp])
  return { shows: (id) => !ids.includes(id), putAway }
}

/** Something to know, never in the way: two lines, the rest at a tap, and gone with a swipe to either
 *  side or its ✕. `tone`: 'care' for what went wrong, nothing for a plain remark. */
export function Notice({ tone, onAway, children, lang, action, className = '', ...rest }) {
  const t = words(lang)
  const [whole, setWhole] = useState(false)
  const { dx, bind } = useSwipeAction({ disabled: !onAway, onSwipeLeft: onAway, onSwipeRight: onAway })
  return (
    <div className={`ct-notice${tone ? ` ct-notice--${tone}` : ''} ${className}`} {...rest}
      style={{ touchAction: 'pan-y', ...(dx ? { transform: `translateX(${dx}px)`, opacity: Math.max(0.2, 1 - Math.abs(dx) / 260) } : {}) }}
      onPointerDown={(e) => { if (!e.target.closest('a, button')) bind.onPointerDown(e) }}
      onPointerMove={bind.onPointerMove} onPointerUp={bind.onPointerUp} onPointerCancel={bind.onPointerCancel}>
      <div className={`ct-notice__text${whole ? ' ct-notice__text--whole' : ''}`} onClick={(e) => { if (!e.target.closest('a, button')) setWhole((w) => !w) }}>{children}</div>
      {action}
      {onAway && <button type="button" className="ct-notice__away" onClick={onAway} aria-label={t('away')} title={t('away')}><CloseIcon /></button>}
    </div>
  )
}
