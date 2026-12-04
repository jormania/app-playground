import { formatWhen } from './dates.js'
import { cardBadges, signalLabel } from './signals.js'
import { areaLabel } from './EventDetail.jsx'
import { useT } from './i18n.js'
import { useRef } from 'react'
import { useSwipeAction } from '../shared/useSwipeAction'

/** One event in the stream. Deliberately dense but quiet: when, name, where, two
 *  lines of why, and at most two badges. Everything else waits for the detail. */
/**
 * Swipe left hides the event (the detail view's own Hide, Undo toast included);
 * swipe right opens the Save-to-Wanderlist draft — never a silent save, see
 * SaveSheet.jsx. Same directions as Marquee's Keep/Ignore (`src/shared/
 * useSwipeAction`). An event already in Wanderlist has no right action: saving
 * it again would make a duplicate Findings row.
 */
export function EventCard({ event, now, onOpen, onSwipeHide, onSwipeSave, swipeEnabled = false }) {
  const t = useT()
  const canSave = !event.saved
  const { dx, revealing, bind } = useSwipeAction({
    disabled: !swipeEnabled,
    onSwipeLeft: () => onSwipeHide?.(event),
    onSwipeRight: canSave ? () => onSwipeSave?.(event) : undefined,
  })
  // The card is a <button>: a pointerup after a horizontal drag would also fire its
  // click and open the detail on top of whatever the swipe just did. A drag that
  // moved the card at all is a swipe, not a tap — swallow that one click.
  const dragged = useRef(false)
  const badges = cardBadges(event)
  const recommended = badges.includes('recommended')
  const sourceCount = event.sources.length
  const free = badges.includes('free') || event.cost === 0
  // `altundeva` is Area's "none of the above" — a filter value, not a place.
  const area = areaLabel(event.area)

  const card = (
    <button
      type="button"
      className={`card${recommended ? ' recommended' : ''}${event.confidence === 'uncertain' ? ' uncertain' : ''}`}
      onClick={() => {
        if (dragged.current) { dragged.current = false; return }
        onOpen(event)
      }}
      {...(swipeEnabled ? {
        style: {
          // `pan-y` only while the gesture is on — it tells the browser this element
          // handles horizontal movement itself.
          touchAction: 'pan-y',
          transform: dx ? `translateX(${dx}px)` : undefined,
        },
        onPointerDown: (e) => { dragged.current = false; bind.onPointerDown(e) },
        onPointerMove: bind.onPointerMove,
        onPointerUp: (e) => { if (dx !== 0) dragged.current = true; bind.onPointerUp(e) },
        onPointerCancel: bind.onPointerCancel,
      } : {})}
    >
      <div className="cardWhen">{formatWhen(event, now, t)}</div>
      <h3 className="cardName">{event.name}</h3>
      {(event.venue || area) && (
        <div className="cardWhere">
          {event.venue && <span>{event.venue}</span>}
          {area && <span className="area">{area}</span>}
        </div>
      )}
      {event.summary && <p className="cardSummary">{event.summary}</p>}
      <div className="cardFoot">
        {event.saved && <span className="badge saved">{t('card.inWanderlist')}</span>}
        {badges.map((s) => (
          <span key={s} className={`badge ${s}`}>{signalLabel(s, t)}</span>
        ))}
        {/* Multiple independent mentions is itself a signal of confidence — the
            brief's "increase confidence and usefulness rather than create noise". */}
        {sourceCount > 1 && <span className="sourceCount">{t('card.sources', { n: sourceCount })}</span>}
        {!free && typeof event.cost === 'number' && <span className="price">{t('card.lei', { n: event.cost })}</span>}
      </div>
    </button>
  )

  if (!swipeEnabled) return card

  return (
    <div className="cardSwipe">
      <div className={`cardBehind${revealing ? ` cardBehind--${revealing}` : ''}`} aria-hidden="true">
        <span className="cardBehindSave">{canSave ? t('swipe.save') : t('swipe.alreadySaved')}</span>
        <span className="cardBehindHide">{t('swipe.hide')}</span>
      </div>
      {card}
    </div>
  )
}
