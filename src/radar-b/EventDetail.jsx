import { useEffect, useRef, useState } from 'react'
import { Button } from '../ds'
import { formatWhen, stalenessDays, relativeDays, spanOf, parseDay, dayMonth, formatTime, daysLeft, CLOSING_SOON_DAYS, hasStarted } from './dates.js'
import { signalsFor, signalLabel, freshness } from './signals.js'
import { mapUrlFor, appUrlFor } from './wanderlist.js'
import { fold } from './dedupe.js'
import { BackIcon, NextIcon, ExternalIcon, HideIcon, CalendarIcon, CheckIcon } from './icons.jsx'
import { useT } from './i18n.js'
import { splitPlace } from '../shared/findings.js'
import { Hero } from './Hero.jsx'
import { useSwipePager } from '../shared/useSwipePager'
import { canExport, icsHref, icsFilename } from './ics.js'
import { showsFieldProvenance, fieldProvenance, conflictCount, hasConflict, originLabel, valueLabel } from './provenance.js'

/** Whether a category has a word in the current language (`t` echoes the key back
 *  for one it doesn't know). */
function hasCategoryWord(t, category) {
  return t(`cat.${category}`) !== `cat.${category}`
}

/** Which store a mention came through, said in words rather than in a code. */
const kindLabel = (kind, t) => t(`kind.${kind}`)

/**
 * The detail view answers, in this order: what is this · when · where · why might
 * I care · how much · how do I go · where did this come from · can I save it.
 * That order is the spec (RADAR_B.md §7) and the reason the layout looks like a
 * record rather than a web page.
 *
 * A row is only drawn when it says something. "Preț necunoscut", "ora
 * neconfirmată" on a three-day festival, an `altundeva` area code, "Încă nedecis"
 * next to "fără dată planificată" — each of those filled a line to report the
 * absence of a fact, and together they were most of what the screen said. Absence
 * is legible on its own: a cost row that isn't there IS "we don't know".
 */
/** Which of the Wanderlist chips are worth drawing for this event.
 *
 *  A chip earns its place by saying something the screen has not already said.
 *  The planned date is normally the event's own date — that's what planning it
 *  means — so repeating it under a WHEN row that already reads `azi, 21:00` adds
 *  a second identical timestamp. Likewise a one-night event expires the night it
 *  happens. Both are shown only when they DIFFER from the event's own dates,
 *  which is exactly when they carry news: a run you plan to catch on a specific
 *  later day, or a deadline that falls before the thing itself. */
export function wlChips(event) {
  const span = spanOf(event)
  const eventDay = span ? isoDay(span.from) : null
  const lastDay = span ? isoDay(span.to) : null
  const samePlanned = event.plannedDate
    && event.plannedDate === eventDay
    // Both sides as a local wall clock: `plannedTime` is now read that way too
    // (notion.js `splitStart`), and comparing it to a raw string slice would make
    // two identical times look different whenever Notion answers in UTC.
    && (!event.plannedTime || !event.hasTime || event.plannedTime === formatTime(event.start))
  return {
    going: Boolean(event.going),
    plannedDate: event.plannedDate && !samePlanned ? event.plannedDate : null,
    hasTickets: Boolean(event.hasTickets),
    dateExpiring: event.dateExpiring && event.dateExpiring !== lastDay ? event.dateExpiring : null,
  }
}

function isoDay(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Two place strings are "the same place" when one contains the other once
 *  folded — `Palatul Suțu` vs `Palatul Suțu, Bd. I.C. Brătianu 2, București`. */
/** Where the one prominent "go there" button should point, or null for no button.
 *
 *  Tickets always earn one — that's the action the whole screen is building to.
 *  A plain event link earns one only when it's a destination the provenance list
 *  doesn't already offer; when the event's link IS one of its sources (common,
 *  since a Radar row's `Link` is often the article it was found in), the button
 *  was just a second, larger copy of a link an inch above it. */
export function goUrlFor(event) {
  if (event.tickets) return event.tickets
  if (!event.link) return null
  const dup = (event.sources ?? []).some((s) => s.url === event.link)
  return dup ? null : event.link
}

/** `altundeva` is the Area vocabulary's "no neighbourhood applies" — a filter
 *  value, not a location. Printed under the address it reads as a place name and
 *  tells the reader nothing, so it's suppressed wherever Area is displayed. */
export function areaLabel(area) {
  return area && area !== 'altundeva' ? area : null
}

/** Provenance is who TOLD you about this — an article, a newsletter, a
 *  recommendation. Your own Wanderlist row is not a source; it's the outcome of
 *  having read one. Listing it under "de unde știm" put the word Wanderlist on
 *  screen a fourth time and pointed at a raw Notion page. */
export function provenanceSources(event) {
  return (event.sources ?? []).filter((s) => s.kind !== 'saved')
}

function sameplace(a, b) {
  const fa = fold(a)
  const fb = fold(b)
  if (!fa || !fb) return false
  return fa === fb || fa.includes(fb) || fb.includes(fa)
}

/** The closing line for a run in its last week — the moment "see it anytime"
 *  stops being true. Null otherwise: a run with months to go already reads
 *  "until 30 November", and that is all there is to say. */
export function closingNote(event, now, t) {
  const n = daysLeft(event, now)
  if (n === null || n >= CLOSING_SOON_DAYS) return null
  if (n === 0) return t('detail.closesToday')
  if (n === 1) return t('detail.closesTomorrow')
  return t('detail.closesIn', { n })
}

/** A small "sources differ" marker beside a row whose value other records
 *  contradict. It opens the field-level provenance below rather than putting
 *  the disagreement inline: the row shows the best-supported value, and the
 *  marker says there is more to know. */
function Differs({ onShow }) {
  const t = useT()
  return (
    <button type="button" className="differs" onClick={onShow}>
      {t('prov.differs')}
    </button>
  )
}

/**
 * The detail view, ordered by the questions it answers:
 *   1. what is this            — name (+ an uncertainty warning in words)
 *   2. when and where          — When (with closing date / started note / add to
 *                                calendar), Where (with Maps)
 *   3. why might I go          — summary and signals
 *   4. what does it cost       — Cost, only when known
 *   5. how do I go             — tickets / event page / save, BEFORE provenance:
 *                                the action shouldn't sit below the footnotes
 *   6. where did this come from — editorial sources, then (when the event was
 *                                assembled from several records) which record
 *                                each detail came from and where they disagree
 *
 * Official and editorial links stay apart: the actions row holds only the
 * event's own page or tickets; every article and recommendation is in the
 * source list, labelled as what it is.
 *
 * It is a modal dialog laid over the stream: it takes focus on open (its
 * heading, so a screen reader starts with the event's name), App marks the
 * stream behind it `inert`, Escape and Back close it (App), and focus returns
 * to the card that opened it.
 */
export function EventDetail({ event, now, onClose, onSave, onDismiss, saving, prev, next, position, count, onGo, paging = true, onCalendar }) {
  const t = useT()
  const headingRef = useRef(null)
  const provRef = useRef(null)
  const [provOpen, setProvOpen] = useState(false)
  const scrollRef = useRef(null)
  // Previous/Next: a swipe on the page, the arrow keys, or the pager at the foot.
  const { ref: pageRef, dx, style: pageStyle, bind, go } = useSwipePager({
    onPrev: prev && onGo ? () => onGo(prev) : null,
    onNext: next && onGo ? () => onGo(next) : null,
    disabled: !paging,
  })

  // Focus in on open, back out on close. The detail is mounted unkeyed, so a
  // different event opened in place gets the heading focused again.
  useEffect(() => {
    const opener = document.activeElement
    return () => {
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus()
    }
  }, [])
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
    headingRef.current?.focus({ preventScroll: true })
    setProvOpen(false)
  }, [event.id])

  const sigs = signalsFor(event)
  const fresh = freshness(event, now)
  const sources = provenanceSources(event)
  const findingsUrl = event.sources.find((s) => s.kind === 'saved')?.url ?? null
  // Into the Wanderlist APP. The Notion page is only the fallback for a row whose
  // id we can't build a deep link from.
  const wanderlistUrl = appUrlFor(event) ?? findingsUrl
  const mapUrl = mapUrlFor(event)
  const free = sigs.includes('free')
  const showAddress = Boolean(event.address) && !sameplace(event.venue, event.address)
  // With its own Address the Venue is a name; without one it may be a whole Place.
  const venueParts = (event.address ? null : splitPlace(event.venue)) ?? { name: event.venue ?? '', address: '' }
  const area = areaLabel(event.area)
  const goUrl = goUrlFor(event)
  const span = spanOf(event)
  // A date RANGE has no start time to be unsure about — a festival simply runs
  // for three days. The note belongs only to a single dated day with no hour.
  const timeUnknown = Boolean(span) && !event.hasTime && !span.openEnded && span.to.getTime() === span.from.getTime()
  const showCost = free || typeof event.cost === 'number'
  const chips = wlChips(event)
  const anyChip = chips.going || chips.plannedDate || chips.hasTickets || chips.dateExpiring
  const closing = closingNote(event, now, t)
  const started = hasStarted(event, now)
  const exportable = canExport(event)
  const fieldRows = showsFieldProvenance(event) ? fieldProvenance(event) : []
  const nConflicts = conflictCount(event)
  const headingId = `detail-name-${String(event.id ?? 'x').replace(/[^\w-]/g, '')}`

  function showProvenance() {
    setProvOpen(true)
    // After the <details> has opened, bring it into view and give it focus so a
    // keyboard or screen-reader user lands where the marker pointed.
    requestAnimationFrame(() => {
      provRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
      provRef.current?.querySelector('summary')?.focus()
    })
  }

  return (
    <div className="detail" role="dialog" aria-modal="true" aria-labelledby={headingId} ref={scrollRef}>
      <div className={`detailInner${dx ? ' isPaging' : ''}${prev || next ? ' hasPager' : ''}`} ref={pageRef} {...bind} style={pageStyle}>
        {/* Two destructive-looking glyphs side by side told you nothing about
            which was which. Both now carry a word: one navigates, one hides. */}
        <div className="detailBar">
          <button type="button" className="barBtn" onClick={onClose}>
            <BackIcon /> <span>{t('detail.back')}</span>
          </button>
          {/* Dismissal writes to the Radar row (`event.radarId`), not to Wanderlist —
              being saved doesn't mean "handled forever": a long-running exhibition
              you're not planning to revisit is exactly the case for hiding it from
              the browse view while it stays in Wanderlist untouched. The pool is
              already filtered to `radarId`-bearing events (App.jsx), so this is
              always actionable here. */}
          <button type="button" className="barBtn danger" onClick={() => onDismiss(event)}>
            <HideIcon /> <span>{t('detail.hide')}</span>
          </button>
        </div>

        <Hero src={event.image} />

        {/* ── 1. What ── The kind of thing, above its name: the same kicker as
            Wanderlist's item view and The Long Listen. Said only for the closed
            Findings vocabulary; anything else stays unsaid rather than raw. */}
        {event.category && hasCategoryWord(t, event.category) && (
          <p className="detailKicker ct-kicker">{t(`cat.${event.category}`)}</p>
        )}
        <h1 className="detailName ct-title" id={headingId} ref={headingRef} tabIndex={-1}>{event.name}</h1>

        {/* Uncertainty is stated in words rather than implied by a dimmed pixel. */}
        {event.confidence === 'uncertain' && (
          <p className="ct-note ct-note--care">{t('detail.uncertain')}</p>
        )}

        {/* ── 2. When and where ── */}
        <dl>
          <div className="detailRow">
            <dt className="ct-label">{t('detail.when')}</dt>
            <dd>
              {formatWhen(event, now, t)}
              {timeUnknown && <span className="faint"> · {t('detail.timeUnconfirmed')}</span>}
              {started && <span className="faint"> · {t('detail.started')}</span>}
              {hasConflict(event, 'when') && <> <Differs onShow={showProvenance} /></>}
              {closing && <div className="closing">{closing}</div>}
              {exportable && (
                <div>
                  {/* A real anchor carrying the file — no script in the tap (§19). */}
                  <a className="detailLink" href={icsHref(event, now)} download={icsFilename(event)} onClick={() => onCalendar?.()}>
                    <CalendarIcon /> {t('detail.addToCalendar')}
                  </a>
                </div>
              )}
            </dd>
          </div>
          {(event.venue || event.address) && (
            <div className="detailRow">
              <dt className="ct-label">{t('detail.where')}</dt>
              <dd>
                {/* Venue over address, as Wanderlist shows a Place. A Findings row
                    has one combined `Place` ("Club Control, Strada …"), split at its
                    first comma by the shared rule (src/shared/findings.js). */}
                <span className="detailVenue ct-place">{venueParts.name || venueParts.address}</span>
                {hasConflict(event, 'venue') && <> <Differs onShow={showProvenance} /></>}
                {venueParts.name && venueParts.address && <div className="muted">{venueParts.address}</div>}
                {/* A Radar row often carries the full address in BOTH `Venue` and
                    `Address`, and a Findings row has only one combined `Place`.
                    Rendering both verbatim printed the same line twice. */}
                {showAddress && <div className="muted">{event.address}</div>}
                {area && <div className="faint">{area}</div>}
                {mapUrl && <div><a className="detailLink" href={mapUrl} target="_blank" rel="noreferrer">{t('detail.openMaps')} <ExternalIcon /></a></div>}
              </dd>
            </div>
          )}
          {/* ── 4. Cost — no row at all when the price is unknown: a row reading
              "Preț necunoscut" is a line of screen spent saying nothing. ── */}
          {showCost && (
            <div className="detailRow">
              <dt className="ct-label">{t('detail.cost')}</dt>
              <dd>
                {free ? t('detail.free') : t('card.lei', { n: event.cost })}
                {hasConflict(event, 'cost') && <> <Differs onShow={showProvenance} /></>}
              </dd>
            </div>
          )}
          {event.organizer && (
            <div className="detailRow"><dt className="ct-label">{t('detail.who')}</dt><dd>{event.organizer}</dd></div>
          )}
        </dl>

        {/* ── 3. Why ── */}
        {event.summary && <p className="detailSummary">{event.summary}</p>}

        {sigs.length > 0 && (
          <div className="ct-facts">
            {sigs.map((s) => <span key={s} className={`badge ${s}`}>{signalLabel(s, t)}</span>)}
          </div>
        )}

        {/* What you already decided, so the basics don't require opening
            Wanderlist. Only the decisions actually MADE: "Încă nedecis" beside
            "fără dată planificată" was two chips agreeing that nothing had
            happened yet, which the absence of chips says by itself. */}
        {event.saved && anyChip && (
          <div className="wlState">
            {chips.going && <span className="wlChip on"><CheckIcon /> {t('wl.going')}</span>}
            {chips.plannedDate && (
              <span className="wlChip">
                <CalendarIcon /> {formatWhen({ start: event.plannedTime ? `${chips.plannedDate}T${event.plannedTime}` : chips.plannedDate, hasTime: Boolean(event.plannedTime) }, now, t)}
              </span>
            )}
            {chips.hasTickets && <span className="wlChip gold">{t('wl.hasTickets')}</span>}
            {/* Said the way every other date on this screen is said. A chip
                reading `expiră 2026-08-26` next to one reading `azi, 21:00` was
                the database's spelling sitting beside the human one. */}
            {chips.dateExpiring && (
              <span className="wlChip">{t('wl.expires', { date: dayMonth(parseDay(chips.dateExpiring), t('__lang__')) })}</span>
            )}
          </div>
        )}

        {/* ── 5. How to go. One row, every entry in it something you can actually
            press. ANCHORS, not `window.open`: Radar-B is launched from The Cabinet
            into an Android Custom Tab, where a scripted `window.open` is silently
            swallowed — which is exactly why both of these buttons did nothing on
            a phone while "Deschide în Maps", a plain link, always worked. A
            navigation the user initiated by tapping a link is never blocked. ── */}
        <div className="actions">
          {goUrl && (
            <a className="actionBtn outline" href={goUrl} target="_blank" rel="noopener noreferrer"
              aria-label={event.tickets ? t('detail.tickets') : t('detail.eventPage')}>
              {/* One row on a phone: a one-word label under 480px (radar-b.css,
                  .lblShort), the full one in aria-label and on wider screens. */}
              <span className="lblFull">{event.tickets ? t('detail.tickets') : t('detail.eventPage')}</span>
              <span className="lblShort">{event.tickets ? t('detail.tickets') : t('detail.eventPageShort')}</span>
            </a>
          )}
          {event.saved
            ? (wanderlistUrl && (
              // Same-origin and deliberately IN-TAB: Wanderlist is the next step
              // of one errand, and the back button returns here. A new tab would
              // strand the reader in a second copy of the site.
              <a className="actionBtn primary" href={wanderlistUrl} aria-label={t('wl.open')}>
                <span className="lblFull">{t('wl.open')}</span><span className="lblShort">{t('wl.openShort')}</span>
              </a>
            ))
            : (
              <Button onClick={() => onSave(event)} disabled={saving} aria-label={saving ? t('detail.saving') : t('detail.save')}>
                {saving ? t('detail.saving') : <><span className="lblFull">{t('detail.save')}</span><span className="lblShort">{t('detail.saveShort')}</span></>}
              </Button>
            )}
        </div>

        {/* ── 6. Provenance. The part no other app in the ecosystem can show. ──
            The named-recommenders sentence that used to sit above this said the
            same thing the list says, with each recommender already labelled
            `recomandare` on its own row. */}
        {sources.length > 0 && (
          <>
            <h2 className="sectionTitle">{t('detail.provenance')}</h2>
            <ul className="sources">
              {sources.map((s, i) => (
                <li key={`${s.name}-${i}`} className={`source ${s.kind}`}>
                  <span>
                    {s.url
                      ? <a href={s.url} target="_blank" rel="noreferrer">{s.name} <ExternalIcon /></a>
                      : s.name}
                    {parseDay(s.date) && <span className="faint"> · {dayMonth(parseDay(s.date), t('__lang__'))}</span>}
                  </span>
                  <span className="sourceKind">{kindLabel(s.kind, t)}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {/* Which record each detail came from — only when the event was put
            together from several, or they disagree. Folded by default: it is the
            footnote to the footnotes. */}
        {fieldRows.length > 0 && (
          <details className="fieldProv" ref={provRef} open={provOpen} onToggle={(e) => setProvOpen(e.currentTarget.open)}>
            <summary>
              {t('prov.toggle')}
              {nConflicts > 0 && <span className="fieldProvWarn"> · {t('prov.disagreeCount', { n: nConflicts })}</span>}
            </summary>
            <dl className="fieldProvList">
              {fieldRows.map((row) => (
                <div key={row.field} className="fieldProvRow">
                  <dt className="ct-label">{t(`prov.field.${row.field}`)}</dt>
                  <dd>
                    {row.origin && <span>{originLabel(row.origin, t)}</span>}
                    {row.conflict && (
                      <ul className="fieldProvConflicts">
                        {row.conflict.others.map((o, i) => (
                          <li key={i}>
                            {t('prov.otherValue', { value: valueLabel(row.field, o.value, t) })}
                            <span className="faint"> — {originLabel(o.origin, t)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="provenanceNote">{t('prov.note')}</p>
          </details>
        )}

        {/* Staleness is only worth stating when it's a warning. On a row checked
            this week it was a line of small print restating "everything normal".
            This is the EVENT's own verification date — not when the app last
            refreshed, which the masthead reports. */}
        {(fresh.state === 'stale' || fresh.state === 'unknown') && (
          <p className="provenanceNote">
            {fresh.state === 'unknown'
              ? t('detail.neverChecked')
              : `${t('detail.checkedAgo', { when: relativeDays(stalenessDays(event, now), t) })} ${t('detail.mayBeStale')}`}
          </p>
        )}
      </div>

      {/* Fixed to the bottom of the screen, outside .detailInner: that moves with a
          swipe, and a transformed parent would carry a fixed child with it. */}
      {(prev || next) && (
        <nav className="ct-pager" aria-label={t('detail.pager')}>
          {prev
            ? <button type="button" className="prev" onClick={() => go('prev')}>
                <span className="ct-pager__dir"><BackIcon /> {t('detail.prev')}</span>
                <span className="ct-pager__name">{prev.name}</span>
              </button>
            : <span />}
          {count > 1 && <span className="ct-pager__pos">{t('detail.position', { n: position, total: count })}</span>}
          {next
            ? <button type="button" className="next" onClick={() => go('next')}>
                <span className="ct-pager__dir">{t('detail.next')} <NextIcon /></span>
                <span className="ct-pager__name">{next.name}</span>
              </button>
            : <span />}
        </nav>
      )}
    </div>
  )
}
