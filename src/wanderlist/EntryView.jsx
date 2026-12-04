import { useState } from 'react'
import { formatHuman, formatTime, expiryLabel, daysUntil, isPlannedPast } from './dates.js'
import { BackIcon, ExternalIcon, MapIcon, CheckCircleIcon, HourglassIcon, CalendarIcon, CalendarPlusIcon, TicketIcon, ShareIcon, PlaceIcon, TagIcon, CoinIcon, RadarIcon } from './icons.jsx'
import { categoryGlyph } from './categoryIcons.js'
import { splitSource, paragraphs, splitPlace } from './sections.js'
import Lightbox from './Lightbox.jsx'
import { shareNative } from './share.js'
import { googleCalendarUrl } from './calendar.js'
import { safeHref, mapsLink } from './links.js'

// Single-item detail view. Header grammar: Back + Edit sit together on the left as one
// secondary-button pair; the one decision that changes the item's state — Mark attended —
// hugs the right. Below, in reading order: the title, its dates, the photo, the body as
// paragraphs, then a labelled panel — Source (Radar-B's footer, lifted out of the body),
// Tags (cost, category, tags), Where (venue over address, opens Maps) and Tickets — and
// one links row (Open link / Add to Calendar / Open in Maps / Share…). Share opens the OS
// sheet (WhatsApp, Email, and everything else the device offers), text-only.
export default function EntryView({ entry, onBack, onEdit, onPlan, onChip, onToggleAttended, saving, today }) {
  const n = entry.dateExpiring ? daysUntil(entry.dateExpiring, today) : null
  const urgency = n == null ? '' : n < 0 ? 'expired' : n <= 3 ? 'soon' : n <= 14 ? 'near' : 'far'
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [shareStatus, setShareStatus] = useState(null) // null | 'copied' | 'error'
  const { body, source } = splitSource(entry.description)
  const paras = paragraphs(body)
  const place = splitPlace(entry.place)
  const chips = [
    ...(entry.category ? [{ scope: 'category', kind: 'category', value: entry.category }] : []),
    ...(entry.tags || []).map(t => ({ scope: 'tags', kind: 'tag', value: t })),
  ]
  // Same rule as MetaChips: no price on a thing tagged free.
  const showCost = entry.cost != null && entry.cost !== '' && !(entry.tags || []).includes('free')

  async function handleShare() {
    const r = await shareNative(entry)
    if (r.copied) setShareStatus('copied')
    else if (!r.ok) setShareStatus('error')
    else return
    window.setTimeout(() => setShareStatus(null), 3000)
  }

  return (
    <article className="entry-view">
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

      <h1>{entry.name || 'Untitled'}</h1>

      {/* When, right under the title: the deadline and the plan are what you act on. */}
      <div className="ev-badges">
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
        <div className="entry-photo">
          <button type="button" className="photo-thumb" onClick={() => setLightboxOpen(true)} title="View full size">
            <img src={entry.photo.url} alt="" />
          </button>
        </div>
      )}
      {lightboxOpen && entry.photo && <Lightbox src={entry.photo.url} alt={entry.name} onClose={() => setLightboxOpen(false)} />}

      {paras.length > 0 && (
        <div className="ev-body">{paras.map((p, i) => <p key={i}>{p}</p>)}</div>
      )}

      {/* The rest as labelled sections, one per kind of fact, each only when it has
          something to say. Source is lifted out of the Description (sections.js). */}
      {(source || chips.length > 0 || showCost || place || entry.tickets?.length > 0) && (
        <dl className="ev-facts">
          {source && (
            <div className="ev-fact">
              <dt><RadarIcon /> Source</dt>
              <dd className="ev-source"><b>{source.via}</b> — {source.detail}</dd>
            </div>
          )}
          {(chips.length > 0 || showCost) && (
            <div className="ev-fact">
              <dt><TagIcon /> Tags</dt>
              <dd className="meta-row">
                {showCost && <span className="chip cost" title="Cost"><CoinIcon />{entry.cost} lei</span>}
                {chips.map(c => (
                  onChip
                    ? <button key={`${c.kind}-${c.value}`} type="button" className={`chip ${c.kind}`} onClick={() => onChip(c.scope, c.value)} title={`Filter by ${c.value}`}>
                        {c.kind === 'category' && categoryGlyph(c.value)}{c.value}
                      </button>
                    : <span key={`${c.kind}-${c.value}`} className={`chip ${c.kind}`}>{c.kind === 'category' && categoryGlyph(c.value)}{c.value}</span>
                ))}
              </dd>
            </div>
          )}
          {place && (
            <div className="ev-fact">
              <dt><PlaceIcon /> Where</dt>
              <dd className="ev-place">
                <a href={mapsLink(entry.place, entry.placeUrl)} target="_blank" rel="noopener" title="Open in Maps">
                  {place.name && <span className="ev-place-name">{place.name}</span>}
                  {place.address && <span className="ev-place-address">{place.address}</span>}
                </a>
                {onChip && (
                  <button type="button" className="linklike ev-place-more" onClick={() => onChip('place', entry.place)}>Everything here</button>
                )}
              </dd>
            </div>
          )}
          {entry.tickets?.length > 0 && (
            <div className="ev-fact">
              <dt><TicketIcon /> Tickets</dt>
              <dd>
                <ul className="ticket-list plain">
                  {entry.tickets.map((t, i) => (
                    <li key={i} className="ticket-row">
                      <TicketIcon />
                      <a href={t.url} target="_blank" rel="noopener">{t.name}</a>
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
        </dl>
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
  )
}
