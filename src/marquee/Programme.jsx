import { useSwipeAction } from '../shared/useSwipeAction'
import PosterGrid from './PosterGrid.jsx'
import { Poster } from './Poster.jsx'
import { TRIAGE, domIdFor, primaryChangeKind, domIdForDay } from './programme.js'
import { wanderlistLabel } from './findings.js'
import { CHANGE, CHANGE_LABEL, CHANGE_CHIP_LABEL } from './changes.js'
import { facetById } from './facets.js'
import { formatDay, formatRun, formatPrice, formatSeatsLeft, formatSeatsOf, seatsAreScarce } from './format.js'

/** One production: a title at a venue, with its dates nested.
 *
 *  The card is the production and not the showing because that is the unit you
 *  decide about — "do I want to see this" comes long before "which night". A film
 *  listed six times is one card with six dates, not six cards. */
function ProductionCard({ production, triage, changedKeys = new Map(), onKeep, onIgnore, onWatch, watching = false, swipeEnabled = true }) {
  const ignored = triage[production.id] === TRIAGE.IGNORED
  const soldOut = production.allSoldOut
  const price = formatPrice(production.price)
  // Shown whenever the reader counted (§9.72); how scarce it is decides how it
  // looks, not whether it appears at all.
  //
  // On a run with several nights the card says less, not more (§9.74): the
  // number belongs to ONE night — the tightest — and every night's own count is
  // already on its own button below, so repeating them added together said
  // nothing and hid the urgent one. Here the chip speaks only when that night
  // is genuinely nearly gone, and names it when it does.
  const seatsScarce = seatsAreScarce(production.seatsLeft, production.seatsTotal)
  const manyDates = production.showings.length > 1
  const seatsLabel = manyDates
    ? (seatsScarce ? `${formatSeatsLeft(production.seatsLeft, { short: true })} ${formatDay(production.seatsDate).replace(/^To/, 'to')}` : null)
    : formatSeatsLeft(production.seatsLeft)
  const savedDates = production.savedDates ?? new Set()
  const changeKind = primaryChangeKind(production, changedKeys)

  // What Wanderlist holds about this run (findings.js, `wanderlistLabel`): "in
  // Wanderlist" only for a night of THIS run, another showing named as such.
  const wl = wanderlistLabel(production)

  // Promoted out of Loom's ThreadRow (swipe right to weave, left to unravel)
  // via `src/shared/useSwipeAction` — same axis-lock and elastic-past-threshold
  // feel, both directions here mirroring the card's own two buttons: swipe
  // right opens Keep (the first showing, same as tapping the Keep button —
  // which date is genuinely ambiguous mid-swipe for a multi-date run, and the
  // sheet itself lets you change it), swipe left Ignores. `data-noswipe` marks
  // the same "taps, not drags" exemption Loom's `[data-loom-controls]` does —
  // a swipe starting on the title link or a date button must not fire either
  // action on the way to its own tap target.
  const { dx, revealing, bind } = useSwipeAction({
    disabled: !swipeEnabled,
    onSwipeLeft: () => onIgnore(production),
    onSwipeRight: () => onKeep(production.showings[0], production),
  })

  return (
    <article
      id={domIdFor(production.id)}
      className={`prod ${production.saved ? 'prod--saved' : ''} ${ignored ? 'prod--ignored' : ''} ${changeKind ? `prod--changed-${changeKind}` : ''}`}
    >
      <div
        className={`prod__behind ct-behind ${revealing ? `prod__behind--${revealing}` : ''}`}
        aria-hidden="true"
      >
        <span className="prod__behindKeep">✓ Keep</span>
        <span className="prod__behindIgnore">{ignored ? 'Un-ignore' : 'Ignore'} ✕</span>
      </div>

      <div
        className="prod__body"
        style={{
          // Only claimed while the gesture is actually on: `pan-y` tells the
          // browser this element handles horizontal movement itself, which is
          // exactly what someone turning the gesture off is asking it not to do.
          touchAction: swipeEnabled ? 'pan-y' : undefined,
          transform: dx ? `translateX(${dx}px)` : undefined,
        }}
        onPointerDown={(e) => { if (!e.target.closest('a, button, [data-noswipe]')) bind.onPointerDown(e) }}
        onPointerMove={bind.onPointerMove}
        onPointerUp={bind.onPointerUp}
        onPointerCancel={bind.onPointerCancel}
      >
        <Poster src={production.image} />

        <div className="prod__main">
          <p className="prod__run ct-when">{formatRun(production)}</p>
          <h3 className="prod__title ct-name">
            {production.link ? (
              <a href={production.link} target="_blank" rel="noreferrer noopener">{production.title}</a>
            ) : production.title}
          </h3>
          <p className="prod__meta ct-where">
            {production.venue}
            {production.hall ? ` · ${production.hall}` : ''}
          </p>

          <div className="prod__chips ct-facts">
            {changeKind && (
              <span className={`chip chip--changed-${changeKind}`} title={CHANGE_LABEL[changeKind]}>
                {CHANGE_CHIP_LABEL[changeKind]}
              </span>
            )}
            {soldOut && <span className="chip chip--soldout">sold out</span>}
            {/* Suppressed when changeKind is already 'tickets-opened': that chip
                says the same thing ("tickets on sale") about the same change,
                and showing both doubles up one fact rather than adding a second. */}
            {/* A count REPLACES the "tickets" chip and, unlike it, is NOT
                suppressed next to "tickets on sale" — the two together are the
                whole point (§9.68). "On sale" is what the venue's button says;
                "1 seat left" is what it means, and the pair is the only honest
                way to show a night that came back on sale with a single
                returned ticket. Since §9.72 the chip carries the number
                whatever it is, and only wears the warning colour when the
                number is small against its own hall — a 736-seat house is
                never scarce at 400 and always is at 40. */}
            {!soldOut && production.anyOpen && seatsLabel && (
              <span
                className={`chip ${seatsScarce ? 'chip--scarce' : 'chip--seats'}`}
                title={manyDates
                  ? `The tightest night of ${production.openCount} still on sale — ${formatSeatsOf(production.seatsLeft, production.seatsTotal)}`
                  : formatSeatsOf(production.seatsLeft, production.seatsTotal)}
              >
                {seatsLabel}
              </span>
            )}
            {!soldOut && production.anyOpen && !seatsLabel && changeKind !== CHANGE.TICKETS_OPENED && (
              <span className="chip chip--tickets">tickets</span>
            )}
            {/* Neither on sale nor sold out. Until now this state rendered
                NOTHING, so "the venue hasn't put tickets up" looked identical
                to "we haven't checked" — and it is the state a show sits in
                both before a release and while quietly going stale.
                Deliberately says only what was seen, never why: every venue
                words it differently ("Momentan nu sunt bilete disponibile",
                a missing button, an empty price list), and each adapter has
                already normalised its own wording into `ticketState`, so
                nothing here has to match anyone's phrasing. */}
            {!soldOut && !production.anyOpen && (
              <span className="chip chip--quiet" title="The venue lists no tickets for this — it may not be on sale yet">
                no tickets listed
              </span>
            )}
            {price && <span className="chip">{price}</span>}
            {wl && <span className={`chip ${wl.tone === 'saved' ? 'chip--saved ct-kept' : 'chip--quiet'}`}>{wl.text}</span>}
          </div>

          {production.showings.length > 1 && (
            <ul className="prod__dates">
              {production.showings.map((showing) => {
                const kind = changedKeys.get(showing.key)
                const left = showing.ticketState === 'open'
                  ? formatSeatsLeft(showing.seatsLeft, { short: true })
                  : null
                return (
                  <li key={showing.key}>
                    <button
                      type="button"
                      className={`date ct-chip ${showing.ticketState === 'sold-out' ? 'date--soldout' : showing.ticketState === 'open' ? 'date--open' : ''} ${savedDates.has(showing.date) ? 'date--saved' : ''} ${kind ? `date--changed-${kind}` : ''}`}
                      disabled={showing.ticketState === 'sold-out'}
                      onClick={() => onKeep(showing, production)}
                      title={showing.ticketState === 'sold-out'
                        ? 'Sold out — nothing left to keep'
                        : showing.listingSoldOut
                          ? `${formatSeatsLeft(showing.seatsLeft) ?? 'Seats'} in the venue's ticketing, but its programme page lists this night as sold out. Worth a try; don't count on it.`
                          : left
                          ? `${formatSeatsLeft(showing.seatsLeft)} for this showing`
                          : savedDates.has(showing.date)
                            ? 'Already in Wanderlist'
                            : kind ? CHANGE_LABEL[kind]
                              : 'Keep this date'}
                    >
                      <i aria-hidden="true" />
                      <span>
                      {savedDates.has(showing.date) ? '✓ ' : ''}
                      {formatDay(showing.date, { time: showing.time })}
                      {showing.time ? ` ${showing.time}` : ''}
                      {/* Per date, because a run's nights differ: the whole
                          reason the card's own count can be a sum is that
                          each night carries its own here. */}
                      {left && (
                        <span className={`date__seats ${seatsAreScarce(showing.seatsLeft, showing.seatsTotal) ? 'date__seats--scarce' : ''}`}>
                          {' · '}{left}
                        </span>
                      )}
                      {/* The venue's own programme page calls this night gone
                          while its ticketing still answers with seats (§9.82).
                          Both halves are shown because neither could be shown
                          to be wrong — the count is what makes it worth a
                          try, the mark is why it might not work. */}
                      {showing.listingSoldOut && (
                        <span className="date__contested" title="The venue lists this night as sold out.">
                          {' · '}venue says sold out
                        </span>
                      )}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="prod__actions" data-noswipe>
          {/* A run with nothing left to buy has nothing to Keep — but that
              left the one card state where you most want to act offering
              nothing at all, a disabled button and a shrug. It offers Watch
              instead (§9.63): tell me if this comes back. The watch is held on
              the PRODUCTION, so it outlives the night that sold out and
              catches a new date months later, which is the shape a return
              usually takes. */}
          {soldOut ? (
            <button
              type="button"
              className="action-keep ct-chip"
              aria-pressed={watching}
              title={watching
                ? 'Watching — you’ll see it here if this comes back'
                : 'Sold out. Watch it, and a new date or a return goes to the top of What changed'}
              onClick={() => onWatch?.(production)}
            >
              {watching ? '✓ Watching' : 'Watch'}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="action-keep ct-chip"
                onClick={() => onKeep(production.showings[0], production)}
              >
                Keep
              </button>
              {/* The watch outlives the sell-out that started it, so a show
                  that came back renders here, in the Keep branch — and used
                  to render no way to call the watch off: it is listed, so it
                  never appears in the "nothing listed yet" group either, and
                  the mark was stuck for good. */}
              {watching && (
                <button
                  type="button"
                  className="action-watch ct-chip"
                  aria-pressed="true"
                  title="Back on — you were watching this. Press to stop watching."
                  onClick={() => onWatch?.(production)}
                >
                  ✓ Watching
                </button>
              )}
            </>
          )}
          <button type="button" className="action-ignore ct-chip" onClick={() => onIgnore(production)}>
            {ignored ? 'Un-ignore' : 'Ignore'}
          </button>
        </div>
      </div>
    </article>
  )
}

/** Venues that could not be read. Never silent, never mixed in with the
 *  programme — a venue whose parser broke must not look like a venue with
 *  nothing on (MARQUEE.md §6). */
function Trouble({ venues, checkedAt }) {
  // A suspect partial read (health.js `judge`) is listed too, in the amber
  // warning voice rather than red: its shows ARE in the programme below, and
  // the row says why they may be fewer than they should be. Fewer than the
  // reader's floor used to discard the read and show red (Teatrul Metropolis,
  // 2026-12-16, three nights left before its winter break).
  const partial = (v) => (v.status === 'ok' || v.status === 'empty') && v.health?.partial
  const trouble = venues.filter((v) => (v.status !== 'ok' && v.status !== 'empty') || partial(v))
  if (trouble.length === 0) return null
  return (
    <section className="trouble" aria-label="Venues that could not be read">
      {trouble.map((v) => (
        <p key={v.venue} className={`trouble__row ct-note ct-note--care trouble__row--${partial(v) ? 'partial' : v.status}`}>
          <strong>{v.venue}</strong> — {partial(v) ? (v.health?.note ?? v.detail) : v.detail}
          {/* Dated, because this is a record of the last check rather than a
              live status. Without the date, a failure that has since been fixed
              reads as one that is still happening. */}
          {checkedAt && <span className="trouble__when"> (as of the check {checkedAt})</span>}
        </p>
      ))}
    </section>
  )
}

/** "Nothing upcoming" is a claim, and it is only true for a venue that answered.
 *  Filtering to a venue whose scan was throttled or broken must say THAT, not
 *  imply the venue has an empty programme. */
function emptyMessage(venueFilter, scanned, search, statusFilter = null) {
  // The status facet answers first: with one on, "nothing upcoming at any of
  // your venues" is simply false — there is plenty on, none of it sold out (or
  // kept, or changed). Saying the wrong one of those sends you looking for a
  // scan that failed instead of at the filter you pressed. Each facet carries
  // its own line, in facets.js, beside the rule that selects it.
  const facet = facetById(statusFilter)
  if (facet) return facet.empty
  // A search with no matches is its own answer — distinct from a venue filter
  // or the programme genuinely being empty, and worth naming as such rather
  // than the same generic "nothing upcoming" either of those already use.
  if (search) return `Nothing matches “${search}”.`
  if (!venueFilter) return 'Nothing upcoming at any of your venues right now.'
  const result = scanned.find((v) => v.venue === venueFilter)
  if (result && result.status !== 'ok' && result.status !== 'empty') {
    return `${venueFilter} could not be read on the last check, so there is nothing to show — not the same as nothing being on.`
  }
  return `Nothing upcoming at ${venueFilter}.`
}

/** The watched productions with nothing currently listed anywhere.
 *
 *  This is the half of a watchlist a programme filter can never show, and the
 *  reason Watching is not simply another chip: the night you missed has
 *  PASSED, so the production is in no scan, no snapshot and no day list — the
 *  waiting is the whole state. Rendered from the watchlist's own stored title
 *  and venue rather than from a production that isn't there. */
function Awaited({ entries, onForget }) {
  if (entries.length === 0) return null
  return (
    <section className="awaited" aria-label="Watching, nothing listed yet">
      <h2 className="awaited__head ct-day">
        Watching · nothing listed yet
        <span className="awaited__count">{entries.length}</span>
      </h2>
      <ul className="awaited__list">
        {entries.map((entry) => (
          <li key={entry.id} className="awaited__row">
            <div className="awaited__what">
              <strong>{entry.title}</strong>
              <span className="awaited__where">
                {entry.venue}
                {entry.missedDate ? ` · sold out for ${formatDay(entry.missedDate)}` : ''}
              </span>
            </div>
            <button type="button" className="ct-chip" onClick={() => onForget?.(entry.id)}>
              Stop watching
            </button>
          </li>
        ))}
      </ul>
      <p className="footnote">
        A new date, or tickets coming back, puts these at the top of What changed.
      </p>
    </section>
  )
}

export default function Programme({
  scan, days, triage, changedKeys = new Map(), onKeep, onIgnore,
  search = '', stale = false, scanning = false,
  venueFilter = null,
  viewMode = 'list', swipeEnabled = true,
  watchlist = {}, onWatch, awaited = [], statusFilter = null,
}) {
  if (!scan) {
    return (
      <p className="empty">
        Nothing checked yet. Hit <strong>Check venues</strong> to read every active venue’s
        programme.
      </p>
    )
  }

  const scanned = scan.venues ?? []

  return (
    <>
      {stale && !scanning && (
        <p className="ct-note ct-note--care">
          You’ve changed your venues since this check ran, so what’s below — including any
          problems reported — is out of date. Press <strong>Check venues</strong> to refresh it.
        </p>
      )}

      <Trouble venues={scanned} checkedAt={scan.scannedAt ? formatDay(scan.scannedAt.slice(0, 10), { relative: true }) : null} />

      {/* All three filter tiers (category, venue, hall) render up in App.jsx
          now, stuck directly together right under the week strip (§9.50) —
          they belong beside the navigation they narrow, not buried below a
          "stale" banner and a Trouble list that may not even be there. */}

      {/* One venue selected = one small, already-curated list, not a calendar
          to browse — day headings exist to orient you across a whole
          programme's worth of venues, and add nothing once you're already
          looking at just one. "Multidisciplinary" and "more than one hall"
          don't change this: category and hall are filters within this view,
          not reasons to split it into sections — everything for this venue,
          in one straight chronological line. `days` is already sorted
          date-then-showtime (byDate), so flattening it preserves that order
          exactly; nothing here re-sorts. */}
      <Awaited entries={awaited} onForget={(id) => onWatch?.({ id }, { forget: true })} />

      {days.length === 0 ? (
        // Not an empty programme when you are simply waiting on something:
        // the Awaited list above IS the answer in that case.
        awaited.length > 0 ? null : <p className="empty">{emptyMessage(venueFilter, scanned, search, statusFilter)}</p>
      ) : viewMode === 'posters' ? (
        <PosterGrid
          days={venueFilter ? [{ date: null, productions: days.flatMap((d) => d.productions) }] : days}
          flat={Boolean(venueFilter)}
          triage={triage}
          changedKeys={changedKeys}
          onKeep={onKeep}
          onIgnore={onIgnore}
        />
      ) : venueFilter ? (
        <section className="day">
          {days.flatMap((d) => d.productions).map((production) => (
            <ProductionCard
              key={production.id}
              production={production}
              triage={triage}
              changedKeys={changedKeys}
              onKeep={onKeep}
              onIgnore={onIgnore}
              onWatch={onWatch}
              watching={Boolean(watchlist[production.id])}
              swipeEnabled={swipeEnabled}
            />
          ))}
        </section>
      ) : (
        days.map((day) => (
          <section key={day.date} id={domIdForDay(day.date)} className="day">
            <h2 className="ct-day">{formatDay(day.date)}</h2>
            {day.productions.map((production) => (
              <ProductionCard
                key={production.id}
                production={production}
                triage={triage}
                changedKeys={changedKeys}
                onKeep={onKeep}
                onIgnore={onIgnore}
                onWatch={onWatch}
                watching={Boolean(watchlist[production.id])}
                swipeEnabled={swipeEnabled}
              />
            ))}
          </section>
        ))
      )}
    </>
  )
}
