import { Poster } from './Poster.jsx'
import { TRIAGE, domIdFor, primaryChangeKind } from './programme.js'
import { CHANGE_LABEL } from './changes.js'
import { formatRun, formatSeatsLeft, formatSeatsOf, seatsAreScarce } from './format.js'

/** One production as a cover, not a row.
 *
 *  The list view (`ProductionCard` in Programme.jsx) is built to be read; this is
 *  built to be recognised — a theatre lobby's actual look, per marquee.css's own
 *  header ("a theatre lobby at dusk"), and the poster this app already fetches
 *  for every reader that has one (§9.12) spent on a 56×80 thumbnail. Same data,
 *  and a tap opens the same page a row does — a second layout over the same
 *  productions, not a second feature. */
function PosterTile({ production, triage, changedKeys = new Map(), onOpen, onIgnore }) {
  const ignored = triage[production.id] === TRIAGE.IGNORED
  const soldOut = production.allSoldOut
  const changeKind = primaryChangeKind(production, changedKeys)
  const savedDates = production.savedDates ?? new Set()

  // The same two signals the list card carries, and for the same reason: a
  // run you can still buy into is the whole point of checking (MARQUEE.md §7),
  // and one already in Wanderlist is one you don't need to decide about again.
  // The first pass at this view rendered only the sold-out band, so the poster
  // wall could tell you what you'd MISSED and nothing about what you could
  // still get — and silently hid kept runs under `hideKept` with no way to see
  // why. Kept as a compact tick + dot rather than the list's full chip row:
  // this layout's job is recognition, not the whole record.
  // Only a night of THIS run earns the tick; another showing (seen, or kept for
  // another date) is not "in Wanderlist" here either (findings.js).
  const kept = production.saved
  const keptLabel = production.savedAll || savedDates.size === (production.dateCount ?? production.showings.length)
    ? 'All dates in Wanderlist'
    : savedDates.size > 0
      ? `${savedDates.size} of ${production.dateCount ?? production.showings.length} dates in Wanderlist`
      : 'In Wanderlist'

  return (
    <li
      id={domIdFor(production.id)}
      className={`poster-tile ${ignored ? 'poster-tile--ignored' : ''} ${changeKind ? `poster-tile--changed-${changeKind}` : ''}`}
    >
      <button
        type="button"
        className="poster-tile__ignore"
        aria-label={ignored ? `Bring back ${production.title}` : `Hide ${production.title}`}
        onClick={() => onIgnore(production)}
      >
        ×
      </button>

      <button
        type="button"
        className="poster-tile__frame"
        onClick={() => onOpen?.(production)}
        aria-label={production.title}
      >
        <Poster src={production.image} className="poster-tile__poster" />
        {/* A box-office sold-out treatment — a diagonal band across the
            corner, not another chip lost among the others. */}
        {soldOut && <span className="poster-tile__soldout">Sold out</span>}
        {/* The tile's band says the same thing the list card's chip does, in
            the space it has: the count where the reader has one (§9.68, §9.72),
            the plain "Tickets" otherwise — and the warning colour only when
            that count is scarce against its own hall. */}
        {/* A tile has no date list to fall back on, so a multi-night run shows
            its tightest night's number only when that night is scarce (§9.74)
            — the same rule the card follows, for the same reason: a number
            that belongs to one night must not read as the run's. */}
        {!soldOut && production.anyOpen && (
          formatSeatsLeft(production.seatsLeft, { short: true })
            && (production.showings.length === 1 || seatsAreScarce(production.seatsLeft, production.seatsTotal))
            ? (
              <span
                className={`poster-tile__tickets ${seatsAreScarce(production.seatsLeft, production.seatsTotal) ? 'poster-tile__tickets--scarce' : ''}`}
                title={formatSeatsOf(production.seatsLeft, production.seatsTotal)}
              >
                {formatSeatsLeft(production.seatsLeft, { short: true })}
              </span>
            )
            : <span className="poster-tile__tickets" title="Tickets on sale">Tickets</span>
        )}
        {kept && <span className="poster-tile__kept" title={keptLabel} aria-label={keptLabel}>✓</span>}
        {changeKind && (
          <span className={`poster-tile__badge chip--changed-${changeKind}`}>{CHANGE_LABEL[changeKind]}</span>
        )}
      </button>

      <div className="poster-tile__info">
        <p className="poster-tile__title">{production.title}</p>
        <p className="poster-tile__meta">{production.venue}</p>
        <p className="poster-tile__run">{formatRun(production)}</p>
      </div>
    </li>
  )
}

/** One day's productions as a wall of covers. The day's heading is Programme.jsx's, the same over
 *  every way of showing it. */
export default function PosterGrid({ productions, triage, changedKeys = new Map(), onOpen, onIgnore }) {
  return (
    <ul className="poster-grid">
      {productions.map((production) => (
        <PosterTile key={production.id} production={production} triage={triage} changedKeys={changedKeys} onOpen={onOpen} onIgnore={onIgnore} />
      ))}
    </ul>
  )
}
