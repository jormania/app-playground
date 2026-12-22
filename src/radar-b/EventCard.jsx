import { formatWhen, daysLeft, CLOSING_SOON_DAYS, hasStarted, dayMonth, parseDay } from './dates.js'
import { cardBadges, signalLabel, recommenders, freshness } from './signals.js'
import { areaLabel } from './EventDetail.jsx'
import { useT } from './i18n.js'
import { useRef } from 'react'
import { useSwipeAction } from '../shared/useSwipeAction'

/** One event in the stream. Deliberately dense but quiet: when, name, where, two
 *  lines of why, and at most two badges. Everything else waits for the detail.
 *
 *  The first line carries the timing facts that change a decision — a run in its
 *  last week, an event that has already started, a date that is only
 *  approximate — as words on the line you already read, not as more badges. */
export function cardTiming(event, now, t) {
  const bits = []
  if (event.confidence === 'uncertain') bits.push(t('card.approx'))
  if (hasStarted(event, now)) bits.push(t('detail.started'))
  const n = daysLeft(event, now)
  if (n !== null && n < CLOSING_SOON_DAYS) {
    bits.push(n === 0 ? t('card.closesToday') : n === 1 ? t('card.closesTomorrow') : t('card.closesIn', { n }))
  }
  return bits
}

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
  const timing = cardTiming(event, now, t)
  // Who recommended it, when it is one source — "recomandat · Curatorial" says why
  // in the badge already there, rather than adding a line.
  const recs = recommenders(event)
  const recLabel = recs.length === 1 ? t('card.recommendedBy', { name: recs[0] }) : null
  const fresh = freshness(event, now)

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
      <div className="cardWhen ct-when">
        {formatWhen(event, now, t)}
        {timing.map((bit) => <span key={bit} className="cardWhenNote"> · {bit}</span>)}
      </div>
      <h3 className="cardName ct-name">{event.name}</h3>
      {(event.venue || area) && (
        <div className="cardWhere ct-where">
          {event.venue && <span>{event.venue}</span>}
          {area && <span className="area">{area}</span>}
        </div>
      )}
      {event.summary && <p className="cardSummary ct-about">{event.summary}</p>}
      <div className="cardFoot ct-facts">
        {event.saved && <span className="badge ct-kept">{t('card.inWanderlist')}</span>}
        {/* Another night of this, already been to (dedupe.js, markSeen): news
            about you, not about this night, so the quiet voice. */}
        {!event.saved && event.seenOn && <span className="badge seen">{t('card.seen', { date: dayMonth(parseDay(event.seenOn), t('__lang__')) })}</span>}
        {badges.map((s) => (
          <span key={s} className={`badge ${s}`}>{s === 'recommended' && recLabel ? recLabel : signalLabel(s, t)}</span>
        ))}
        {/* Multiple independent mentions is itself a signal of confidence — the
            brief's "increase confidence and usefulness rather than create noise". */}
        {sourceCount > 1 && <span className="sourceCount">{t('card.sources', { n: sourceCount })}</span>}
        {!free && typeof event.cost === 'number' && <span className="price">{t('card.lei', { n: event.cost })}</span>}
        {/* The row's own verification age — only when it is a warning. */}
        {fresh.state === 'stale' && <span className="staleNote">{t('card.stale', { n: fresh.days })}</span>}
      </div>
    </button>
  )

  if (!swipeEnabled) return card

  return (
    <div className="cardSwipe">
      <div className={`cardBehind ct-behind${revealing ? ` cardBehind--${revealing}` : ''}`} aria-hidden="true">
        <span className="cardBehindSave">{canSave ? t('swipe.save') : t('swipe.alreadySaved')}</span>
        <span className="cardBehindHide">{t('swipe.hide')}</span>
      </div>
      {card}
    </div>
  )
}
