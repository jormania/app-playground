import { useState } from 'react'
import { KIND_ICON } from './icons.jsx'

/**
 * How many times a picture is asked for before the slot gives up. Three, because cndb.ro and
 * modernism.ro answer an image request with a "One moment, please…" page, at HTTP 200, about half the
 * time and at random (MARQUEE.md §9.92). Three tries show about seven in eight; more is only another
 * request to a site already saying no.
 */
const MAX_ATTEMPTS = 3

/** The URL for a given try. The first is untouched, so a picture that loads stays cacheable; a retry
 *  has to differ or the browser serves the failure again without asking. */
export function pictureUrl(src, attempt) {
  if (!src || attempt <= 0) return src
  return `${src}${src.includes('?') ? '&' : '?'}ct-retry=${attempt}`
}

/** A ticket seller's own logo, put where a poster is missing. It says nothing about the event. */
const STOCK = [/\/postergeneral\.\w+(?:$|[?#])/i]
export const isStock = (src) => STOCK.some((re) => re.test(src ?? ''))

/** Which way round each picture turned out to be, so a page opened from a list already knows. */
const shapes = new Map()

function usePicture(src) {
  const [state, setState] = useState({ src, attempt: 0, shape: null })
  // Tries belong to one picture. React keeps the slot when a list is re-ordered, and without this one
  // event's failures would be handed to the next. Adjusted while rendering, so the wrong one is never painted.
  if (state.src !== src) setState({ src, attempt: 0, shape: null })
  const attempt = state.src === src ? state.attempt : 0
  const there = Boolean(src) && !isStock(src) && attempt < MAX_ATTEMPTS
  return {
    there,
    shape: (state.src === src ? state.shape : null) ?? shapes.get(src) ?? null,
    img: {
      src: pictureUrl(src, attempt), alt: '', 'aria-hidden': true, loading: 'lazy', draggable: false,
      onError: () => setState((s) => (s.src === src ? { ...s, attempt: s.attempt + 1 } : s)),
      onLoad: (e) => {
        const { naturalWidth: w, naturalHeight: h } = e.currentTarget
        if (!w || !h) return
        const shape = w / h > 1.2 ? 'wide' : 'tall'
        shapes.set(src, shape)
        setState((s) => (s.src === src && s.shape !== shape ? { ...s, shape } : s))
      },
    },
  }
}

/** An event's picture in a list, or a tile in the app's colour with the sign of its kind. The slot is
 *  always there, so every name starts from the same edge. `onOpen` makes the picture itself a button. */
export function Cover({ src, kind, className = 'ct-cover', onOpen, label }) {
  const { there, img } = usePicture(src)
  const Kind = KIND_ICON[kind] ?? KIND_ICON.event
  const cls = `${className}${there ? '' : ` ct-tile ${className}--tile`}`
  if (there && onOpen) return <button type="button" className={`${cls} ct-cover--button`} onClick={onOpen} aria-label={label} title={label}><img {...img} /></button>
  return <div className={cls} aria-hidden="true">{there ? <img {...img} /> : <Kind />}</div>
}

/** The top of an event's page: its picture, then the kind, the name and its state. A poster stands
 *  beside the words; a wide picture goes across, above them. No picture, no gap. `guess` is how it is
 *  laid out until the picture has said which it is. */
export function EventHead({ src, guess = 'tall', onOpen, label, children }) {
  const { there, shape, img } = usePicture(src)
  const way = shape ?? guess
  return (
    <div className={`ct-over__head${there ? ` ct-over__head--${way}` : ''}`}>
      {there && (onOpen
        ? <button type="button" className="ct-picture" onClick={onOpen} aria-label={label} title={label} data-no-swipe><img {...img} loading="eager" /></button>
        : <div className="ct-picture"><img {...img} loading="eager" /></div>)}
      <div className="ct-over__words">{children}</div>
    </div>
  )
}
