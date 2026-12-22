import { CHANGE, CHANGE_CHIP_LABEL, CHANGE_LABEL } from './changes.js'
import { formatDay, formatPrice, formatSeatsLeft, formatSeatsOf, seatsAreScarce } from './format.js'
import { primaryChangeKind } from './programme.js'
import { wanderlistLabel } from './findings.js'

/**
 * The small facts of a run, in words, the same on a card and on its page.
 *
 * A seat count takes the place of "tickets", and stands beside "tickets on sale", since the pair is
 * what tells a night that came back with one seat from one that came back whole (§9.68, §9.72). On a
 * run of several nights it speaks only when its tightest night is nearly gone, and names that night
 * (§9.74). Neither on sale nor sold out is said too: silence looked like nobody had checked.
 */
export function Facts({ production, changedKeys = new Map(), kept = true, price: withPrice = true }) {
  const soldOut = production.allSoldOut
  const price = withPrice ? formatPrice(production.price) : null
  const scarce = seatsAreScarce(production.seatsLeft, production.seatsTotal)
  const many = production.showings.length > 1
  const seats = many
    ? (scarce ? `${formatSeatsLeft(production.seatsLeft, { short: true })} ${formatDay(production.seatsDate).replace(/^To/, 'to')}` : null)
    : formatSeatsLeft(production.seatsLeft)
  const change = primaryChangeKind(production, changedKeys)
  const wl = kept ? wanderlistLabel(production) : null
  return (
    <>
      {change && <span className={`chip chip--changed-${change}`} title={CHANGE_LABEL[change]}>{CHANGE_CHIP_LABEL[change]}</span>}
      {soldOut && <span className="chip chip--soldout">sold out</span>}
      {!soldOut && production.anyOpen && seats && (
        <span
          className={`chip ${scarce ? 'chip--scarce' : 'chip--seats'}`}
          title={many
            ? `The tightest night of ${production.openCount} still on sale — ${formatSeatsOf(production.seatsLeft, production.seatsTotal)}`
            : formatSeatsOf(production.seatsLeft, production.seatsTotal)}
        >{seats}</span>
      )}
      {!soldOut && production.anyOpen && !seats && change !== CHANGE.TICKETS_OPENED && <span className="chip chip--tickets">tickets</span>}
      {!soldOut && !production.anyOpen && (
        <span className="chip chip--quiet" title="The venue lists no tickets for this — it may not be on sale yet">no tickets listed</span>
      )}
      {price && <span className="chip">{price}</span>}
      {wl && <span className={`chip ${wl.tone === 'saved' ? 'chip--saved ct-kept' : 'chip--quiet'}`}>{wl.text}</span>}
    </>
  )
}
