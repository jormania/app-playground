import { useEffect, useRef, useState } from 'react'
import { formatHuman, formatTime, expiryLabel, daysUntil, isPlannedPast } from './dates.js'
import { BackIcon, ExternalIcon, MapIcon, CheckCircleIcon, HourglassIcon, CalendarIcon, CalendarPlusIcon, TicketIcon, ShareIcon } from './icons.jsx'
import { categoryGlyph } from './categoryIcons.js'
import { splitSource, paragraphs, splitPlace } from './sections.js'
import Lightbox from './Lightbox.jsx'
import { shareNative } from './share.js'
import { googleCalendarUrl } from './calendar.js'
import { safeHref, mapsLink } from './links.js'
import { useSwipePager } from '../shared/useSwipePager'
import { Pager } from '../city/Pager.jsx'
import { sameEvent } from '../city/ledger.js'
import { hrefTo } from '../city/handoff.js'

// Single-item detail view. Header grammar: Back + Edit sit together on the left as one
// secondary-button pair; the one decision that changes the item's state — Mark attended —
// hugs the right. Below, in reading order: the title, its dates, the photo, the body as
// paragraphs, then a labelled panel — Source (Radar-B's footer, lifted out of the body),
// Tags (cost, category, tags), Where (venue over address, opens Maps) and Tickets — and
// one links row (Open link / Add to Calendar / Open in Maps / Share…). Share opens the OS
// sheet (WhatsApp, Email, and everything else the device offers), text-only.
//
// Previous/Next walk the order the item was opened from (App.jsx's viewOrder): a swipe
// on the page, the arrow keys, or the pager at the foot. Shared gesture:
// src/shared/useSwipePager.
export default function EntryView({ entry, onBack, onEdit, onPlan, onChip, onToggleAttended, saving, today, prev, next, position, count, onGo, paging = true, others = 0, radar = [], marquee = [] }) {
  const n = entry.dateExpiring ? daysUntil(entry.dateExpiring, today) : null
  const urgency = n == null ? '' : n < 0 ? 'expired' : n <= 3 ? 'soon' : n <= 14 ? 'near' : 'far'
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [shareStatus, setShareStatus] = useState(null) // null | 'copied' | 'error'
  const { body, source } = splitSource(entry.description)
  const paras = paragraphs(body)
  // Found or kept by one of the sister apps: said with that app's own mark (src/city).
  const from = /radar-b/i.test(source?.via ?? '') ? 'radar' : /marquee/i.test(source?.via ?? '') ? 'marquee' : null
  const place = splitPlace(entry.place)
  const same = { title: entry.name, venue: place?.name || entry.place, dates: [entry.plannedDate, entry.dateExpiring].filter(Boolean) }
  const inMarquee = entry.attended ? null : sameEvent(marquee, same)
  const onRadar = entry.attended ? null : sameEvent(radar, same)
  // The category is the kicker above the title (and filters from there); Tags holds the tags.
  const tagChips = (entry.tags || []).map(t => ({ scope: 'tags', value: t }))
  // Same rule as Facts (MetaChips.jsx): no price on a thing tagged free.
  const showCost = entry.cost != null && entry.cost !== '' && !(entry.tags || []).includes('free')
  // Moving to another item lands on its title, so a keyboard or screen-reader user
  // starts reading the new one at the top (not on a pager button at the far end).
  const titleRef = useRef(null)
  const shownId = useRef(entry.id)
  useEffect(() => {
    if (shownId.current === entry.id) return
    shownId.current = entry.id
    setLightboxOpen(false)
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
    <article className={`entry-view${prev || next ? ' has-pager' : ''}${dx ? ' is-paging' : ''}`} ref={pageRef} {...bind} style={pageStyle}>
      <div className="detail-head">
        <div className="detail-nav">
          {/* One row with Mark attended on a phone: Back drops to its arrow there (the
              label stays for screen readers), see .detail-head in wanderlist.css. */}
          <button className="btn btn-back" onClick={onBack} aria-label="Back"><BackIcon /> <span className="lbl-full">Back</span></button>
          <button className="btn" onClick={() => onEdit(entry)} title="Edit this item">Edit</button>
          {/* The swipe-left Plan sheet, reachable from here too: setting a date was the
              most common reason to open the full editor. Not once it's attended. */}
          {onPlan && !entry.attended && (
            <button className="btn" onClick={() => onPlan(entry)} title="Set when you'll go"><CalendarIcon /> Plan</button>
          )}
        </div>
        {entry.attended
          ? <button className="btn done" onClick={() => onToggleAttended(entry)} disabled={saving} title="Tap to mark as not attended"><CheckCircleIcon /> Attended</button>
          : <button className="btn primary" onClick={() => onToggleAttended(entry)} disabled={saving}><CheckCircleIcon /> Mark attended</button>}
      </div>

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
        {entry.attended && <span className="attended-pill"><CheckCircleIcon /> attended</span>}
        {/* Once attended, the deadline no longer matters (same rule as the list and the
            sort) — so no urgency-coloured "expired N days ago" on a thing already done. */}
        {!entry.attended && entry.dateExpiring && (
          <span className={`expiry-pill ${urgency}`}><HourglassIcon /> {expiryLabel(entry.dateExpiring, today)} · {formatHuman(entry.dateExpiring)}</span>
        )}
        {entry.plannedDate && (
          <span className={`when-pill${isPlannedPast(entry, today) ? ' slipped' : ''}${entry.going ? ' going' : ''}`}>
            <CalendarIcon /> {isPlannedPast(entry, today) ? 'was planned' : entry.going ? 'going' : 'planned'} · {formatHuman(entry.plannedDate)}
            {entry.plannedTime ? ` · ${formatTime(entry.plannedTime)}` : ''}
          </span>
        )}
        {entry.pending && <span className="pending-pill" title="Saved on this device — will sync to Notion when you’re online">unsynced</span>}
      </div>

      {entry.photo && (
        <div className="entry-photo" data-no-swipe>
          <button type="button" className="photo-thumb" onClick={() => setLightboxOpen(true)} title="View full size">
            <img src={entry.photo.url} alt="" />
          </button>
        </div>
      )}
      {lightboxOpen && entry.photo && <Lightbox src={entry.photo.url} alt={entry.name} onClose={() => setLightboxOpen(false)} />}

      {paras.length > 0 && (
        <div className="ev-body ct-body">{paras.map((p, i) => <p key={i}>{p}</p>)}</div>
      )}

      {/* The rest as sections, each under its own small label (the same grammar as The
          Long Listen and Radar-B's detail), each only when it has something to say.
          Source is lifted out of the Description (sections.js). */}
      {source && (
        <section className="ev-section" aria-labelledby="ev-h-source">
          <h2 className="ct-label" id="ev-h-source">Source</h2>
          <p className="ev-source">{from && <span className={`from from--${from}`} aria-hidden="true" />}<b>{source.via}</b> — {source.detail}</p>
        </section>
      )}
      {showCost && (
        <section className="ev-section" aria-labelledby="ev-h-cost">
          <h2 className="ct-label" id="ev-h-cost">Cost</h2>
          <p className="ct-body">{entry.cost} lei</p>
        </section>
      )}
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

      {/* Fixed to the bottom of the screen, outside the article: the article moves
          with a swipe (a transformed parent would carry a fixed child with it). */}
      <Pager prev={prev && (prev.name || 'Untitled')} next={next && (next.name || 'Untitled')} position={position} count={count} go={go} />
    </>
  )
}
