import { formatWhen, formatTime, daysLeft, CLOSING_SOON_DAYS, hasStarted, dayKey, dayMonth, isRunningNow, parseDay, spanOf } from './dates.js'
import { signalsFor, signalLabel, recommenders, freshness } from './signals.js'
import { areaLabel } from './EventDetail.jsx'
import { areaName } from './areas.js'
import { appUrlFor } from './wanderlist.js'
import { useT } from './i18n.js'
import { Card, Yes } from '../city/Card.jsx'
import { Cover } from '../city/Cover.jsx'

/** The timing facts that change a decision — a run in its last week, an event already started, a date
 *  that is only approximate — as words on the line you read anyway, not as more badges. */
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

/** When, under a day's own heading: the hour alone, since the heading has said the day. Null where there
 *  is no hour to give. */
export function whenUnder(day, event, now, t) {
  const span = spanOf(event)
  if (!day || !span || span.openEnded || span.to > span.from || dayKey(span.from) !== day) return formatWhen(event, now, t)
  return event.hasTime && event.start ? formatTime(event.start) : null
}
/** The same for the compact row's narrow column: "19:30", "25 dec" over "19:30", or "→ 4 ian". */
function shortWhen(day, event, now, t) {
  const span = spanOf(event)
  if (!span) return null
  const short = (d) => d.toLocaleDateString(t('__lang__') === 'ro' ? 'ro-RO' : 'en-GB', { day: 'numeric', month: 'short' }).replace('.', '')
  const until = span.to > span.from && !span.openEnded ? `→${short(span.to)}` : null
  const time = event.hasTime && event.start ? formatTime(event.start) : null
  if (isRunningNow(event, now)) return [null, until]
  if (day && dayKey(span.from) === day) return [time, until]
  return [short(span.from), until ?? time]
}

/** One event in the stream, on the card the three city apps share (src/city/Card.jsx). */
export function EventCard({ event, now, day = null, onOpen, onSwipeHide, onSwipeSave, swipeEnabled = false, compact = false, openId = null }) {
  const t = useT()
  const signals = signalsFor(event)
  const recommended = signals.includes('recommended')
  // Who recommended it, when it is one source.
  const recs = recommenders(event)
  const area = areaLabel(event.area)
  const timing = cardTiming(event, now, t)
  const fresh = freshness(event, now)
  const soldOut = signals.includes('sold-out')
  const price = soldOut ? null : signals.includes('free') || event.cost === 0 ? t('signal.free') : typeof event.cost === 'number' ? t('card.lei', { n: event.cost }) : null
  const when = [whenUnder(day, event, now, t), ...timing].filter(Boolean).join(' · ')
  const keep = event.saved ? undefined : () => onSwipeSave?.(event)
  const cell = <i className="cell" title={t('signal.recommended')} aria-hidden="true" />
  // The price, "sold out" and how long a run lasts have places of their own.
  const others = signals.filter((s) => !['recommended', 'free', 'sold-out', 'long-run'].includes(s))
  const facts = [
    recommended && <span key="r" className="badge recommended">{cell}{recs.length === 1 ? t('card.recommendedBy', { name: recs[0] }) : t('signal.recommended')}</span>,
    event.saved && <span key="w" className="badge ct-kept">{t('card.inWanderlist')}</span>,
    // Another night of this, already been to (dedupe.js, markSeen).
    !event.saved && event.seenOn && <span key="s" className="badge seen">{t('card.seen', { date: dayMonth(parseDay(event.seenOn), t('__lang__')) })}</span>,
    soldOut && <span key="o" className="staleNote">{t('signal.sold-out')}</span>,
    ...others.map((s) => <span key={s} className={`badge ct-quiet ${s}`}>{signalLabel(s, t)}</span>),
    // Several independent mentions are themselves a sign of confidence.
    event.sources.length > 1 && <span key="n" className="sourceCount ct-quiet">{t('card.sources', { n: event.sources.length })}</span>,
    fresh.state === 'stale' && <span key="f" className="staleNote">{t('card.stale', { n: fresh.days })}</span>,
  ].filter(Boolean)
  return (
    <Card
      className={`card${recommended ? ' recommended' : ''}${event.confidence === 'uncertain' ? ' uncertain' : ''}`}
      title={event.name} current={openId === event.id} cover={<Cover src={event.image} kind={event.category} />} onOpen={() => onOpen(event)} compact={compact} swipe={swipeEnabled}
      when={when || null} price={price} about={event.summary}
      where={(event.venue || area) && <>{event.venue}{area && <span className="area">{event.venue && ' · '}{areaName(area, t)}</span>}</>}
      facts={facts.length > 0 && facts}
      lead={shortWhen(day, event, now, t)}
      brief={<>{recommended && cell}{[event.venue, soldOut && t('signal.sold-out'), ...timing].filter(Boolean).join(' · ')}</>}
      yes={event.saved
        ? <Yes kind="kept" href={appUrlFor(event) ?? '/wanderlist-react.html'} label={t('wl.open')} />
        : <Yes kind="keep" label={t('card.keep', { name: event.name })} onClick={keep} />}
      right={{ label: event.saved ? t('swipe.alreadySaved') : t('swipe.save'), run: keep }}
      left={{ label: t('swipe.hide'), run: () => onSwipeHide?.(event) }}
    />
  )
}
