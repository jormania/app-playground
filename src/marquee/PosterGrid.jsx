import { Cover } from '../city/Cover.jsx'
import { titleOf } from './title.js'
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
function PosterTile({ production, triage, changedKeys = new Map(), onOpen, onIgnore, kindOf, openId }) {
  const kind = kindOf?.(production) ?? null
  const { name, second } = titleOf(production, kind)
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
        aria-label={ignored ? `Bring back ${name}` : `Hide ${name}`}
        onClick={() => onIgnore(production)}
      >
        ×
      </button>

      <button
        type="button"
        className="poster-tile__frame"
        onClick={() => onOpen?.(production)}
        aria-label={name}
        aria-current={openId === production.id ? 'true' : undefined}
      >
        <Cover src={production.image} kind={kind} className="poster-tile__poster" />
        {/* A box-office sold-out treatment — a diagonal band across the
            corner, not another chip lost among the others. */}
        {soldOut && <span className="poster-tile__soldout">Sold out</span>}
        {/* Only what is nearly gone is marked: tickets on sale is the ordinary state (§9.111). On a run the
            number is its tightest night's (§9.74). */}
        {!soldOut && production.anyOpen && seatsAreScarce(production.seatsLeft, production.seatsTotal) && (
          <span className="poster-tile__tickets" title={formatSeatsOf(production.seatsLeft, production.seatsTotal)}>
            {formatSeatsLeft(production.seatsLeft, { short: true })}
          </span>
        )}
        {kept && <span className="poster-tile__kept" title={keptLabel} aria-label={keptLabel}>✓</span>}
        {changeKind && (
          <span className={`poster-tile__badge chip--changed-${changeKind}`}>{CHANGE_LABEL[changeKind]}</span>
        )}
      </button>

      <div className="poster-tile__info">
        <p className="poster-tile__title">{name}</p>
        {second && <p className="poster-tile__meta">{second}</p>}
        <p className="poster-tile__meta">{production.venue}</p>
        <p className="poster-tile__run">{formatRun(production)}</p>
      </div>
    </li>
  )
}

/** One day's productions as a wall of covers. The day's heading is Programme.jsx's, the same over
 *  every way of showing it. */
export default function PosterGrid({ productions, triage, changedKeys = new Map(), onOpen, onIgnore, kindOf, openId }) {
  return (
    <ul className="poster-grid">
      {productions.map((production) => (
        <PosterTile key={production.id} production={production} triage={triage} changedKeys={changedKeys} onOpen={onOpen} onIgnore={onIgnore} kindOf={kindOf} openId={openId} />
      ))}
    </ul>
  )
}
