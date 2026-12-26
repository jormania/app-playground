import { useState } from 'react'
import { daysUntil, expiryLabel, formatMedium, formatTime, hasStarted, isPlannedPast } from './dates.js'
import { TicketIcon } from './icons.jsx'
import { categoryGlyph } from './categoryIcons.js'
import { splitPlace, splitSource } from './sections.js'
import { isClosed } from '../shared/findings.js'
import { priceWords } from './Paid.jsx'
import { byDay, isOver, isStillOn } from './byDay.js'
import Lightbox from './Lightbox.jsx'
import TicketsModal from './TicketsModal.jsx'
import { openTickets } from './links.js'
import { haptic } from './haptics.js'
import { Card, Yes } from '../city/Card.jsx'
import { Cover } from '../city/Cover.jsx'
import { sameEvent } from '../city/ledger.js'
import { DayHead } from '../city/DayHead.jsx'

const CITY = { 'Radar-B': 'radar', Marquee: 'marquee' }

/** When, in words: under a day's own heading the hour is enough, elsewhere the date goes with it. */
function When({ e, day, today }) {
  if (e.attended) return <span className="attended-pill">attended{e.plannedDate ? ` ${formatMedium(e.plannedDate, today)}` : ''}</span>
  if (e.skipped) return <span className="attended-pill">skipped{e.plannedDate ? ` ${formatMedium(e.plannedDate, today)}` : ''}</span>
  const late = isPlannedPast(e, today)
  const here = day && e.plannedDate === day
  const time = e.plannedTime ? formatTime(e.plannedTime) : null
  const n = daysUntil(e.dateExpiring, today)
  // An item's last day matters while it is still to come and isn't simply the evening it is planned for.
  const last = n != null && e.dateExpiring !== e.plannedDate ? expiryLabel(e.dateExpiring, today) : n === 0 && !here ? expiryLabel(e.dateExpiring, today) : null
  return (
    <>
      {e.plannedDate && (
        <span className={`when-pill${late ? ' slipped' : ''}${e.going ? ' going' : ''}`}>
          {late ? 'was planned' : e.going ? 'going' : 'planned'}{here ? '' : ` ${formatMedium(e.plannedDate, today)}`}{time ? ` ${time}` : ''}
        </span>
      )}
      {last && <span className={`expiry-pill ${n < 0 ? 'expired' : n <= 3 ? 'soon' : n <= 14 ? 'near' : 'far'}`}>{last}</span>}
      {e.pending && <span className="pending-pill" title="Saved on this device — will sync to Notion when you’re online">unsynced</span>}
    </>
  )
}

/** The compact row's narrow column. */
function lead(e, day, today) {
  const time = e.plannedTime ? formatTime(e.plannedTime) : null
  if (day) return e.plannedDate === day ? [time ?? (e.going ? 'going' : null), time && e.going ? 'going' : null] : [null, 'last day']
  const date = e.plannedDate ?? e.dateExpiring
  return date ? [formatMedium(date, today).replace(/ \d{4}$/, ''), time] : null
}

/**
 * One item, on the card the three city apps share (src/city/Card.jsx). Right gives the answer that fits the moment,
 * the same as on its page: going, until it starts, and attended from then on or without a day; the round ✓ is there
 * only for the second. Left opens the Plan sheet. Only something planned has a stop, at the left: open while you are
 * deciding, filled once you are going, and a tap on it changes that.
 */
function EntryRow({ e, day, today, onOpen, onToggleAttended, onToggleGoing, onToggleSkipped, onPlan, swipeEnabled, compact, onPhoto, onTickets, line, others, openId, still }) {
  const canGo = isAhead(e, today)
  const stop = ['stop', canGo && 'planned', canGo && e.going && 'going', line].filter(Boolean).join(' ')
  const { body, source } = splitSource(e.description)
  const place = splitPlace(e.place)
  // Nobody has been to what hasn't begun.
  const ahead = canGo && !hasStarted(e, today)
  // It is over and nobody has said: both answers are on the row, so the round one isn't needed as well.
  const ask = !compact && isOver(e, today)
  const go = () => { haptic(); onToggleGoing(e) }
  const attend = () => { haptic(); onToggleAttended(e) }
  const from = CITY[source?.via]
  // Its own photo or picture, or the one Radar-B or Marquee has for the same event.
  const picture = e.photo?.url ?? sameEvent(others, { title: e.name, venue: place?.name || e.place, dates: [e.plannedDate, e.dateExpiring].filter(Boolean) })?.image
  const facts = [
    e.category && <span key="c" className="word kind">{categoryGlyph(e.category)}{e.category}</span>,
    ...(e.tags || []).filter((t) => t !== 'free').map((t) => <span key={t} className="ct-quiet">{t}</span>),
    source && <span key="s" className={from ? `ct-to ct-to--${from} ct-quiet` : 'ct-quiet'}>{from && <i aria-hidden="true" />}<span>{source.via}</span></span>,
  ].filter(Boolean)
  return (
    <div className={stop} data-last={still ? e.dateExpiring : undefined}>
      {canGo && (
        <button type="button" className="stop__go" aria-pressed={e.going} onClick={go}
          aria-label={`${e.going ? 'Mark as still deciding' : 'Mark as going'}: ${e.name || 'Untitled'}`} title={e.going ? 'Going — tap for still deciding' : 'Still deciding — tap for going'} />
      )}
      <Card
        className={`entry-row${isClosed(e) ? ' attended' : ''}`} title={e.name || 'Untitled'} current={openId === e.id} onOpen={() => onOpen(e)} compact={compact} swipe={swipeEnabled}
        when={(isClosed(e) || e.plannedDate || e.dateExpiring || e.pending) && <When e={e} day={day} today={today} />} price={priceWords(e)}
        about={body || null} where={place ? place.name || place.address : null} facts={facts.length > 0 && facts}
        extra={ask ? (
          <span className="did" role="group" aria-label={`Did you go? ${e.name || 'Untitled'}`}>
            <button type="button" className="still-plan" onClick={attend}>Attended</button>
            <button type="button" className="still-plan" onClick={() => { haptic(); onToggleSkipped(e) }}>Skipped</button>
          </span>
        ) : isStillOn(e, today) && <button type="button" className="still-plan" onClick={() => onPlan?.(e)}>Pick a new date</button>}
        lead={lead(e, day, today)} brief={[place?.name || place?.address, e.category].filter(Boolean).join(' · ')}
        // Tickets on file are what you look for at the door, so they open from here.
        more={e.tickets?.length > 0 && (
          <button type="button" className="ct-yes ct-yes--ticket" aria-label="Open tickets" title={`${e.tickets.length} ticket${e.tickets.length === 1 ? '' : 's'} on file`}
            // One ticket has an obvious target; more than one is a list to choose from.
            onClick={() => { haptic(); if (e.tickets.length > 1) onTickets(e); else openTickets(e, onOpen) }}><TicketIcon /></button>
        )}
        cover={<Cover src={picture} kind={e.category} label="Open photo" onOpen={e.photo && !e.photo.borrowed ? () => { haptic(); onPhoto(e.photo.url) } : undefined} />}
        yes={!ask && !ahead && <Yes kind="done" on={e.attended} onClick={attend} label={e.attended ? 'Mark as not attended' : 'Mark attended'} />}
        right={ahead ? { label: e.going ? '↺ Still deciding' : '✓ Going', run: go } : { label: e.attended ? '↺ Not attended' : '✓ Attended', run: attend }}
        left={{ label: e.attended ? 'Date' : 'Plan', run: () => { haptic(); onPlan?.(e) } }}
      />
    </div>
  )
}

const NONE = []
/** Still to come, and you have said when. */
const isAhead = (e, today) => Boolean(e.plannedDate) && !isClosed(e) && !isPlannedPast(e, today)

/** The dashed line between the stops of one day: where in it a row is. None outside the first and last stop. */
function lineAt(i, first, last) {
  if (first === last || i < first || i > last) return null
  return i === first ? 'line line--from' : i === last ? 'line line--to' : 'line'
}

/** The backlog, day by day (byDay.js) or in another order you chose; what is planned is a stop on the way. */
export default function ListView({ entries, sort, onOpen, onToggleAttended, onToggleGoing, onToggleSkipped, onPlan, swipeEnabled = false, compact = false, emptyMessage, today, counts = {}, context, others = NONE, openId = null }) {
  const [lightboxSrc, setLightboxSrc] = useState(null)
  const [ticketsFor, setTicketsFor] = useState(null)

  if (!entries.length) {
    return <div className="empty"><p>{emptyMessage || 'Nothing here yet. Add the first thing you mean to go and see.'}</p></div>
  }

  const groups = sort === 'day' ? byDay(entries, today) : [{ entries }]
  return (
    <div className="list">
      {groups.map((g) => {
        const first = g.entries.findIndex((e) => isAhead(e, today)), last = g.entries.findLastIndex((e) => isAhead(e, today))
        return (
        // Without a stop in it, a group is a plain list, with no room kept for one.
        <section key={g.day ?? g.title ?? 'all'} className={`day${first < 0 ? '' : ' day--stops'}`} data-day={g.day ?? (sort === 'day' ? '' : undefined)}>
          {g.day
            ? <DayHead title={g.title} date={g.day} counts={{ radar: counts.radar?.get(g.day), marquee: counts.marquee?.get(g.day) }} context={context} />
            : g.title && groups.length > 1 && <h2 className="ct-day">{g.title}<small>{g.entries.length}</small></h2>}
          {g.entries.map((e, i) => (
            <EntryRow key={e.id} e={e} day={g.day} today={today} line={g.day ? lineAt(i, first, last) : null}
              onOpen={onOpen} onToggleAttended={onToggleAttended} onToggleGoing={onToggleGoing} onToggleSkipped={onToggleSkipped} onPlan={onPlan}
              swipeEnabled={swipeEnabled} compact={compact} onPhoto={setLightboxSrc} onTickets={setTicketsFor} others={others} openId={openId} still={g.still} />
          ))}
        </section>
        )
      })}
      {lightboxSrc && <Lightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />}
      {ticketsFor && <TicketsModal entry={ticketsFor} onClose={() => setTicketsFor(null)} />}
    </div>
  )
}
