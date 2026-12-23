import { useEffect, useRef, useState } from 'react'
import { isClosed } from '../shared/findings.js'
import { formatHuman, formatTime, expiryLabel, daysUntil, hasStarted, isPlannedPast } from './dates.js'
import { BackIcon, CheckIcon, ExternalIcon, MapIcon, CheckCircleIcon, HourglassIcon, CalendarIcon, CalendarPlusIcon, TicketIcon, ShareIcon } from './icons.jsx'
import { categoryGlyph } from './categoryIcons.js'
import { splitSource, paragraphs, splitPlace } from './sections.js'
import Lightbox from './Lightbox.jsx'
import { haptic } from './haptics.js'
import { paidWords } from './Paid.jsx'
import { isFree } from './stats.js'
import { shareNative } from './share.js'
import { googleCalendarUrl } from './calendar.js'
import { safeHref, mapsLink } from './links.js'
import { useSwipePager } from '../shared/useSwipePager'
import { Label, Pager, Place } from '../city/Pager.jsx'
import { EventHead } from '../city/Cover.jsx'
import { sameEvent } from '../city/ledger.js'
import { hrefTo } from '../city/handoff.js'

// Single-item detail view, in the order all three city apps use: Back and Edit at the top; the
// picture, kind, name and dates; where, cost and paid, tickets, the same show in the other two; the body; then
// what only this app has (source, tags, the links row). At the foot of the screen, under the
// thumb, three things that fit the moment: the date, whether you are going (from the hour it starts: whether you
// went), and Skip. Once closed, which of the two it was. Share opens the OS sheet (WhatsApp, Email, and everything else the device
// offers), text-only.
//
// Previous/Next walk the order the item was opened from (App.jsx's viewOrder): a swipe
// on the page, the arrow keys, or the arrows at the foot. Shared gesture:
// src/shared/useSwipePager.
/** On or off, and it looks it: solid with a tick is on, an outline is off, and it never hints at what to press next.
 *  Its name stays the same, so what is said aloud is "Going, pressed". Tapping it again takes it back. */
function Toggle({ on, onClick, disabled, children }) {
  return (
    <button type="button" className={`ct-btn${on ? ' ct-btn--on' : ''}`} aria-pressed={Boolean(on)} onClick={() => { haptic(); onClick() }} disabled={disabled}>
      {on && <CheckIcon />} {children}
    </button>
  )
}

export default function EntryView({ entry, onBack, onEdit, onPlan, onChip, onToggleAttended, onToggleGoing, onToggleSkipped, onPaid, saving, today, prev, next, position, count, onGo, paging = true, others = 0, radar = [], marquee = [] }) {
  const n = entry.dateExpiring ? daysUntil(entry.dateExpiring, today) : null
  const urgency = n == null ? '' : n < 0 ? 'expired' : n <= 3 ? 'soon' : n <= 14 ? 'near' : 'far'
  const closed = isClosed(entry)
  // Going needs a day still to come (PlanSheet's rule), so without one Plan is the way to it.
  const canGo = Boolean(onToggleGoing) && !closed && Boolean(entry.plannedDate) && !hasStarted(entry, today)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [shareStatus, setShareStatus] = useState(null) // null | 'copied' | 'error'
  const { body, source } = splitSource(entry.description)
  const paras = paragraphs(body)
  // Found or kept by one of the sister apps: said with that app's own mark (src/city).
  const from = /radar-b/i.test(source?.via ?? '') ? 'radar' : /marquee/i.test(source?.via ?? '') ? 'marquee' : null
  const place = splitPlace(entry.place)
  const same = { title: entry.name, venue: place?.name || entry.place, dates: [entry.plannedDate, entry.dateExpiring].filter(Boolean) }
  const inMarquee = closed ? null : sameEvent(marquee, same)
  const onRadar = closed ? null : sameEvent(radar, same)
  const picture = entry.photo?.url ?? inMarquee?.image ?? onRadar?.image
  // The category is the kicker above the title (and filters from there); Tags holds the tags.
  const tagChips = (entry.tags || []).map(t => ({ scope: 'tags', value: t }))
  // Same rule as Facts (MetaChips.jsx): no price on a thing tagged free.
  const showCost = entry.cost != null && entry.cost !== '' && !(entry.tags || []).includes('free')
  // What you paid needs no ticket on file, no listed price and no date. Only something free has nothing to ask;
  // a sum noted before it was marked free stays in sight, to be put right.
  const askPaid = Boolean(onPaid) && (!isFree(entry) || entry.paid > 0)
  // Moving to another item lands on its title, so a keyboard or screen-reader user
  // starts reading the new one at the top (not on a pager button at the far end).
  const titleRef = useRef(null)
  const shownId = useRef(entry.id)
  useEffect(() => {
    if (shownId.current === entry.id) return
    shownId.current = entry.id
    setLightboxOpen(false)
    const page = titleRef.current?.closest('.ct-over')
    if (page) page.scrollTop = 0
    titleRef.current?.focus({ preventScroll: true })
  }, [entry.id])
  const { ref: pageRef, dx, style: pageStyle, bind, go } = useSwipePager({
    onPrev: prev && onGo ? () => onGo(prev) : null,
    onNext: next && onGo ? () => onGo(next) : null,
    disabled: !paging || lightboxOpen,
  })

  async function handleShare() {
    const r = await shareNative(entry)
    if (r.copied) setShareStatus('copied')
    else if (!r.ok) setShareStatus('error')
    else return
    window.setTimeout(() => setShareStatus(null), 3000)
  }

  return (
    <>
    <article className={`entry-view ct-over__in${dx ? ' ct-over__in--moving' : ''}`} ref={pageRef} {...bind} style={pageStyle}>
      <div className="ct-over__bar">
        <button className="ct-over__btn" onClick={onBack}><BackIcon /> Back</button>
        <Place position={position} count={count} />
        <button className="ct-over__btn" onClick={() => onEdit(entry)} title="Edit this item">Edit</button>
      </div>

      <EventHead src={picture} label="View full size" onOpen={entry.photo ? () => setLightboxOpen(true) : undefined}>
        {/* The kicker, Long Listen's grammar: what kind of thing this is, above its name. */}
        {entry.category && (
          <p className="ev-kicker ct-kicker">
            {onChip
              ? <button type="button" onClick={() => onChip('category', entry.category)} title={`Filter by ${entry.category}`}>{categoryGlyph(entry.category)} {entry.category}</button>
              : <>{categoryGlyph(entry.category)} {entry.category}</>}
          </p>
        )}
        <h1 className="ct-title" ref={titleRef} tabIndex={-1}>{entry.name || 'Untitled'}</h1>

        {/* When, right under the title: the deadline and the plan are what you act on. */}
        <div className="ev-badges ct-when">
          {entry.attended && <span className="attended-pill"><CheckCircleIcon /> attended{entry.plannedDate ? ` · ${formatHuman(entry.plannedDate)}` : ''}</span>}
          {entry.skipped && <span className="attended-pill">skipped{entry.plannedDate ? ` · ${formatHuman(entry.plannedDate)}` : ''}</span>}
          {/* Once attended, the deadline no longer matters (same rule as the list and the
              sort) — so no urgency-coloured "expired N days ago" on a thing already done. */}
          {!closed && entry.dateExpiring && (
            <span className={`expiry-pill ${urgency}`}><HourglassIcon /> {expiryLabel(entry.dateExpiring, today)} · {formatHuman(entry.dateExpiring)}</span>
          )}
          {!closed && entry.plannedDate && (
            <span className={`when-pill${isPlannedPast(entry, today) ? ' slipped' : ''}${entry.going ? ' going' : ''}`}>
              <CalendarIcon /> {isPlannedPast(entry, today) ? 'was planned' : entry.going ? 'going' : 'planned'} · {formatHuman(entry.plannedDate)}
              {entry.plannedTime ? ` · ${formatTime(entry.plannedTime)}` : ''}
            </span>
          )}
          {entry.pending && <span className="pending-pill" title="Saved on this device — will sync to Notion when you’re online">unsynced</span>}
        </div>
      </EventHead>
      {lightboxOpen && entry.photo && <Lightbox src={entry.photo.url} alt={entry.name} onClose={() => setLightboxOpen(false)} />}

      {/* Each fact under its own small label, and only when there is something to say. Source is lifted out
          of the Description (sections.js). */}
      {place && (
        <section className="ev-section" aria-labelledby="ev-h-where">
          <h2 className="ct-label" id="ev-h-where">Where</h2>
          <div className="ev-place">
            <a href={mapsLink(entry.place, entry.placeUrl)} target="_blank" rel="noopener" title="Open in Maps">
              {place.name && <span className="ev-place-name ct-place">{place.name}</span>}
              {place.address && <span className="ev-place-address">{place.address}</span>}
            </a>
            {/* Only what is still to go to, and only when there is any. */}
            {onChip && others > 0 && (
              <button type="button" className="ev-place-more" onClick={() => onChip('place', entry.place)}>{others} more on your list here</button>
            )}
          </div>
        </section>
      )}
      {/* Two different things: what one ticket is listed at, and what you spent in all, whoever it was for. */}
      {(showCost || askPaid) && (
        <div className="ev-money">
          {showCost && (
            <section className="ev-section" aria-labelledby="ev-h-cost">
              <h2 className="ct-label" id="ev-h-cost">Cost</h2>
              <p className="ct-body">{entry.cost} lei</p>
            </section>
          )}
          {askPaid && (
            <section className="ev-section" aria-labelledby="ev-h-paid">
              <h2 className="ct-label" id="ev-h-paid">Paid</h2>
              <button type="button" className="ev-paid" onClick={() => onPaid(entry)} disabled={saving} aria-label={entry.paid != null ? `Paid ${paidWords(entry.paid)}. Change it` : undefined}>
                {entry.paid != null ? paidWords(entry.paid) : 'Add what you paid'}
              </button>
            </section>
          )}
        </div>
      )}
      {entry.tickets?.length > 0 && (
        <section className="ev-section" aria-labelledby="ev-h-tickets">
          <h2 className="ct-label" id="ev-h-tickets">Tickets</h2>
          <ul className="ticket-list plain">
            {entry.tickets.map((t, i) => (
              <li key={i} className="ticket-row">
                <TicketIcon />
                <a href={t.url} target="_blank" rel="noopener">{t.name}</a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* The same show in the other two, when they have it: its nights, and who recommended it. */}
      {(onRadar || inMarquee) && (
        <section className="ev-section" aria-labelledby="ev-h-also">
          <h2 className="ct-label" id="ev-h-also">Also in</h2>
          <p className="ev-also">
            {inMarquee && <a className="ct-to ct-to--marquee" href={hrefTo('marquee', { event: inMarquee.id })}><i aria-hidden="true" /><span>Marquee: {inMarquee.dates.length} date{inMarquee.dates.length === 1 ? '' : 's'}{inMarquee.soldOut ? ', sold out' : ''}</span></a>}
            {onRadar && <a className="ct-to ct-to--radar" href={hrefTo('radar', { event: onRadar.id })}><i aria-hidden="true" /><span>Radar-B{onRadar.good ? ': recommended' : ''}</span></a>}
          </p>
        </section>
      )}
      {paras.length > 0 && (
        <div className="ev-body ct-body">{paras.map((p, i) => <p key={i}>{p}</p>)}</div>
      )}

      {source && (
        <section className="ev-section" aria-labelledby="ev-h-source">
          <h2 className="ct-label" id="ev-h-source">Source</h2>
          <p className="ev-source">{from && <span className={`from from--${from}`} aria-hidden="true" />}<b>{source.via}</b> — {source.detail}</p>
        </section>
      )}
      {tagChips.length > 0 && (
        <section className="ev-section" aria-labelledby="ev-h-tags">
          <h2 className="ct-label" id="ev-h-tags">Tags</h2>
          <div className="ev-tags">
            {tagChips.map(c => (
              onChip
                ? <button key={c.value} type="button" className="ct-chip" onClick={() => onChip(c.scope, c.value)} title={`Filter by ${c.value}`}>{c.value}</button>
                : <span key={c.value} className="ct-chip">{c.value}</span>
            ))}
          </div>
        </section>
      )}

      <div className="ev-links">
        {/* Four across on a phone: each keeps its full name for screen readers and on wide
            screens, and shows a one-word label where the full one would wrap the row. */}
        {safeHref(entry.link) && <a className="btn btn-sm" href={safeHref(entry.link)} target="_blank" rel="noopener" aria-label="Open link"><ExternalIcon /> <span className="lbl-full">Open link</span><span className="lbl-short">Link</span></a>}
        {/* Add to Calendar — opens Google Calendar's create-event editor, prefilled. A
            planned date + time (and going) arrive as a timed block one tap from saved; a
            vaguer entry opens with the date left for you to set. See calendar.js. */}
        <a className="btn btn-sm" href={googleCalendarUrl(entry)} target="_blank" rel="noopener" aria-label="Add to Calendar"><CalendarPlusIcon /> <span className="lbl-full">Add to Calendar</span><span className="lbl-short">Calendar</span></a>
        {safeHref(entry.placeUrl) && <a className="btn btn-sm" href={safeHref(entry.placeUrl)} target="_blank" rel="noopener" aria-label="Open in Maps"><MapIcon /> <span className="lbl-full">Open in Maps</span><span className="lbl-short">Maps</span></a>}
        <button type="button" className="btn btn-sm" onClick={handleShare} aria-label="Share"><ShareIcon /> <span className="lbl-full">Share…</span><span className="lbl-short">Share</span></button>
      </div>
      {shareStatus === 'copied' && <span className="share-status">Copied to clipboard</span>}
      {shareStatus === 'error' && <span className="share-status err">Couldn’t share</span>}
    </article>

      {/* Outside the article: that moves with a swipe, and would carry this along. Plan is the
          swipe-left sheet, since setting a date was the most common reason to open the full editor. */}
      <Pager prev={prev && (prev.name || 'Untitled')} next={next && (next.name || 'Untitled')} go={go}>
        {/* Once you have been, it is the day you went; what you skipped comes back with Skipped itself. */}
        {onPlan && !entry.skipped && (
          <button type="button" className="ct-btn" onClick={() => onPlan(entry)} aria-label={entry.attended ? 'When you went' : entry.plannedDate ? 'Change the date' : 'Plan a date'}>
            <CalendarIcon /> {entry.plannedDate ? <Label full="Change date" short="Date" /> : entry.attended ? <Label full="Add the date" short="Date" /> : 'Plan'}
          </button>
        )}
        {canGo && <Toggle on={entry.going} onClick={() => onToggleGoing(entry)} disabled={saving}>Going</Toggle>}
        {!canGo && <Toggle on={entry.attended} onClick={() => onToggleAttended(entry)} disabled={saving}>Attended</Toggle>}
        {onToggleSkipped && <Toggle key="skip" on={entry.skipped} onClick={() => onToggleSkipped(entry)} disabled={saving}>{closed ? 'Skipped' : 'Skip'}</Toggle>}
      </Pager>
    </>
  )
}
