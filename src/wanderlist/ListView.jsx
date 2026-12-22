import { Fragment, useRef, useState } from 'react'
import { useSwipeAction } from '../shared/useSwipeAction'
import { expiryLabel, daysUntil, formatMedium, formatTime, isPastExpired, isPlannedPast } from './dates.js'
import { CheckIcon, CheckCircleIcon, ExternalIcon, HourglassIcon, CalendarIcon, TicketIcon } from './icons.jsx'
import { PlaceLine, Facts } from './MetaChips.jsx'
import Lightbox from './Lightbox.jsx'
import TicketsModal from './TicketsModal.jsx'
import { openTickets, safeHref } from './links.js'
import { haptic } from './haptics.js'

// Primary read view: the triaged, sorted backlog as cards. Expiring-soon items carry a
// warm pill and (via App's sort) float up; attended items dim and sink.
//
// Semantics: the row is a plain container, not a button. Its one primary action —
// open the item — is a real <button> on the name, whose ::after stretches over the whole
// card (wanderlist.css, .row-open), so a tap anywhere on the card still opens it. The
// tick, the Going/Tickets/Link words, the photo and the tags are separate controls
// layered above that overlay: each is reachable by Tab, works with Enter/Space, and
// never opens the item by accident. (It used to be a div role="button" wrapping those
// buttons and links — interactive content nested in a button, which screen readers
// flatten into one control.)
function ExpiryPill({ dateKey, today }) {
  const n = daysUntil(dateKey, today)
  if (n == null) return null
  const urgency = n < 0 ? 'expired' : n <= 3 ? 'soon' : n <= 14 ? 'near' : 'far'
  return <span className={`expiry-pill ${urgency}`}><HourglassIcon /> {expiryLabel(dateKey, today)}</span>
}

// One list row. With swipes on (Settings → Swipe on cards, default on) it slides over a
// reveal layer: right marks it attended — which drops it off the Backlog — and left opens
// the Plan sheet (Planned Date, time, Going). Same directions as Marquee and Radar-B
// (`src/shared/useSwipeAction`): right is the positive action.
function EntryRow({ e, today, onOpen, onChip, onToggleAttended, onToggleGoing, onPlan, swipeEnabled, compact, onPhoto, onTickets }) {
  const { dx, revealing, bind } = useSwipeAction({
    disabled: !swipeEnabled,
    onSwipeRight: () => { haptic(); onToggleAttended(e) },
    onSwipeLeft: () => { haptic(); onPlan?.(e) },
  })
  // The row's own click would follow the pointerup of a swipe and open the entry on top
  // of what the swipe just did — a drag that moved the row at all isn't a tap.
  const dragged = useRef(false)

  const tools = !compact && (safeHref(e.link) || e.tickets?.length > 0)

  const rowEl = (
    <div
      className={`entry-row${e.attended ? ' attended' : ''}${compact ? ' compact' : ''}`}
      {...(swipeEnabled ? {
        style: { touchAction: 'pan-y', transform: dx ? `translateX(${dx}px)` : undefined },
        // A drag starting on a rail button, link or chip is a tap on that control. The
        // card's own open-overlay (.row-open) is the card itself, so it swipes.
        onPointerDown: ev => {
          dragged.current = false
          const control = ev.target.closest('a, button, [data-noswipe]')
          if (!control || control.classList.contains('row-open')) bind.onPointerDown(ev)
        },
        onPointerMove: bind.onPointerMove,
        onPointerUp: ev => { if (dx !== 0) dragged.current = true; bind.onPointerUp(ev) },
        onPointerCancel: bind.onPointerCancel,
      } : {})}
    >
      <div className="row-main">
        <div className="row-badges ct-when">
          {e.attended && <span className="attended-pill"><CheckCircleIcon /> attended</span>}
          {!e.attended && e.dateExpiring && <ExpiryPill dateKey={e.dateExpiring} today={today} />}
          {e.plannedDate && (
            <span className={`when-pill${isPlannedPast(e, today) ? ' slipped' : ''}${e.going ? ' going' : ''}`}>
              <CalendarIcon /> {isPlannedPast(e, today) ? 'was planned' : e.going ? 'going' : 'planned'} {formatMedium(e.plannedDate, today)}
              {e.plannedTime ? `, ${formatTime(e.plannedTime)}` : ''}
            </span>
          )}
          {e.pending && <span className="pending-pill" title="Saved on this device — will sync to Notion when you’re online">unsynced</span>}
        </div>
        <button
          type="button"
          className="row-open"
          onClick={() => {
            // The click a browser fires after a swipe's pointerup isn't a tap.
            if (dragged.current) { dragged.current = false; return }
            onOpen(e)
          }}
        >
          <span className="row-name ct-name">{e.name || 'Untitled'}</span>
        </button>
        {/* Compact (Settings → List) keeps what you scan a backlog for — the name and its
            dates — and leaves the rest to the open item. */}
        {!compact && <PlaceLine place={e.place} placeUrl={e.placeUrl} onChip={onChip} />}
        {!compact && e.description && <div className="row-excerpt ct-about">{e.description}</div>}
        {!compact && <Facts category={e.category} tags={e.tags} cost={e.cost} onChip={onChip} />}
        {(tools || e.plannedDate) && (
          <div className="row-tools">
            {/* Going is the fast way to the editor's own checkbox, and only once there is a
                planned day to be going TO. */}
            {e.plannedDate && (
              <button
                type="button"
                className={`row-tool row-going${e.going ? ' on' : ''}`}
                title={e.going ? 'Going — tap to mark still deciding' : 'Still deciding — tap to mark going'}
                aria-label={e.going ? 'Mark as still deciding' : 'Mark as going'}
                aria-pressed={e.going}
                onClick={ev => { ev.stopPropagation(); haptic(); onToggleGoing(e) }}
              >
                {e.going ? <CheckIcon /> : <CalendarIcon />} {e.going ? 'Going' : 'Going?'}
              </button>
            )}
            {!compact && e.tickets?.length > 0 && (
              <button
                type="button"
                className="row-tool"
                title={`${e.tickets.length} ticket${e.tickets.length === 1 ? '' : 's'} on file — tap to open`}
                aria-label="Open tickets"
                onClick={ev => {
                  ev.stopPropagation()
                  haptic()
                  // Exactly one ticket has an obvious target — open it directly. More
                  // than one has no single "the" ticket, so list them instead of
                  // jumping straight to the full entry.
                  if (e.tickets.length > 1) onTickets(e)
                  else openTickets(e, onOpen)
                }}
              >
                <TicketIcon /> Tickets
              </button>
            )}
            {!compact && safeHref(e.link) && (
              <a className="row-tool" href={safeHref(e.link)} target="_blank" rel="noopener" title="Open link"
                 onClick={ev => { ev.stopPropagation(); haptic() }}><ExternalIcon /> Link</a>
            )}
          </div>
        )}
      </div>
      {/* Beside the card only what stays put: its photo, and the tick, there on or off. */}
      <div className="row-side">
        <button
          className={`row-check${e.attended ? ' on' : ''}`}
          title={e.attended ? 'Mark as not attended' : 'Mark attended'}
          aria-label={e.attended ? 'Mark as not attended' : 'Mark attended'}
          aria-pressed={e.attended}
          onClick={ev => { ev.stopPropagation(); haptic(); onToggleAttended(e) }}
        >
          <CheckIcon />
        </button>
        {!compact && e.photo && (
          <button
            type="button"
            className="photo-thumb photo-thumb-sm"
            title="Has a photo — tap to view"
            aria-label="Open photo"
            onClick={ev => { ev.stopPropagation(); haptic(); onPhoto(e.photo.url) }}
          ><img src={e.photo.url} alt="" loading="lazy" /></button>
        )}
      </div>
    </div>
  )

  if (!swipeEnabled) return rowEl

  return (
    <div className="row-swipe">
      <div className={`row-behind ct-behind${revealing ? ` row-behind--${revealing}` : ''}`} aria-hidden="true">
        <span className="row-behind-attended">{e.attended ? '↺ Not attended' : '✓ Attended'}</span>
        <span className="row-behind-plan">Plan <CalendarIcon /></span>
      </div>
      {rowEl}
    </div>
  )
}

export default function ListView({ entries, total, onOpen, onChip, onToggleAttended, onToggleGoing, onPlan, swipeEnabled = false, compact = false, emptyMessage, today, sort }) {
  const [lightboxSrc, setLightboxSrc] = useState(null)
  const [ticketsFor, setTicketsFor] = useState(null)

  if (!entries.length) {
    return (
      <div className="empty">
        <p>{emptyMessage || 'Nothing here yet. Add the first thing you mean to go and see.'}</p>
      </div>
    )
  }

  const shown = entries.length
  // "Curiosities threading through your city" over a bare count of "things" — the same
  // register as the masthead's "a city worth wandering", not a plain tally.
  const noun = shown === 1 ? 'curiosity' : 'curiosities'
  const prefix = (total != null && shown !== total) ? `${shown} of ${total}` : `${shown}`
  const countText = `${prefix} ${noun} threading through your city`

  return (
    <div className="list">
      <div className="list-count">{countText}</div>
      {entries.map((e, i) => {
        // The "past" tier: Expiring sort sinks unattended items whose deadline has passed;
        // Planned/Going sort sinks unattended items whose Planned Date has slipped by —
        // same bottom-tier idea, keyed off whichever date that sort orders by.
        const isPast = sort === 'expiring' ? isPastExpired : (sort === 'planned' || sort === 'going') ? isPlannedPast : null
        const sunk = Boolean(isPast && isPast(e, today))
        const divider = sunk && !(i > 0 && isPast(entries[i - 1], today))
        // Where this stop is on the route (wanderlist.css): the line starts and ends at a stop.
        const n = e.attended ? null : daysUntil(e.dateExpiring, today)
        const last = i === entries.length - 1
        const stop = ['stop', i === 0 && 'first', last && 'last', e.attended && 'done', e.going && !e.attended && 'going',
          sunk && 'past', !sunk && n != null && n >= 0 && n <= 3 && 'soon'].filter(Boolean).join(' ')
        return (
        <Fragment key={e.id}>
          {divider && <h2 className="past-divider ct-day">Past</h2>}
          <div className={stop}>
          <EntryRow
            e={e}
            today={today}
            onOpen={onOpen}
            onChip={onChip}
            onToggleAttended={onToggleAttended}
            onToggleGoing={onToggleGoing}
            onPlan={onPlan}
            swipeEnabled={swipeEnabled}
            compact={compact}
            onPhoto={setLightboxSrc}
            onTickets={setTicketsFor}
          />
          </div>
        </Fragment>
        )
      })}
      {lightboxSrc && <Lightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />}
      {ticketsFor && <TicketsModal entry={ticketsFor} onClose={() => setTicketsFor(null)} />}
    </div>
  )
}
