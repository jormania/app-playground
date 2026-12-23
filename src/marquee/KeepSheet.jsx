import { useMemo } from 'react'
import { KeepSheet as Sheet } from '../city/KeepSheet.jsx'
import { toDraft } from './wanderlist.js'
import { savedShowing, savedForProduction } from './findings.js'
import { formatDay } from './format.js'

/** Keep a showing: a draft of its Wanderlist row in the sheet Radar-B keeps with too
 *  (src/city/KeepSheet.jsx), with what Marquee knows about it being there already. */
export default function KeepSheet({ open, showing, ...rest }) {
  // Mounted per showing, so a draft never carries over from the one before.
  return open && showing ? <Draft key={showing.key ?? `${showing.title}:${showing.date}`} showing={showing} {...rest} /> : null
}

function Draft({ showing, production, venue, demo, findings, findingsUnavailable = false, plansOn, onSave, onClose }) {
  const draft = useMemo(() => toDraft(showing, { venue, production }), [showing, venue, production])
  // This exact night, or some other date of the same run: different answers, different warnings.
  const duplicate = savedShowing(findings, showing)
  const siblings = duplicate ? [] : savedForProduction(findings, production ?? { title: showing.title, venue: showing.venue, showings: [] })
  const context = [
    showing.venue, showing.hall,
    showing.date ? `${formatDay(showing.date, { time: showing.time })}${showing.time ? ` ${showing.time}` : ''}` : null,
    showing.ticketState === 'sold-out' ? 'listed as sold out' : null,
  ].filter(Boolean).join(' · ')
  return (
    <Sheet
      draft={draft} context={context} block={Boolean(duplicate)} onClose={onClose}
      plansOn={plansOn && ((day) => plansOn(day).filter((p) => p.name !== showing.title))}
      onKeep={(d) => onSave(d, showing, production)}
      warning={(
        <>
          {duplicate && (
            <p className="ct-note ct-note--care" role="alert">
              <strong>This night is already in Wanderlist</strong>
              {duplicate.going ? ', marked as going' : ''}{duplicate.attended ? ', already attended' : ''}{duplicate.skipped ? ', skipped' : ''}. Keeping it again writes a second row.
            </p>
          )}
          {siblings.length > 0 && <p className="ct-note">Another date of {showing.title} is already in Wanderlist. This is a different night, so it will be a separate row.</p>}
          {/* Whether the read FAILED, not whether it came back empty: an empty list is a fine answer. */}
          {findingsUnavailable && <p className="ct-note ct-note--care">Marquee couldn’t read Wanderlist, so it can’t tell whether this is already saved.</p>}
          {demo && <p className="ct-note">Demo mode: this won’t actually reach Notion.</p>}
        </>
      )}
    />
  )
}
