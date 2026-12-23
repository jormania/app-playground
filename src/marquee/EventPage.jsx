import { useEffect, useRef } from 'react'
import { useDialog } from '../shared/useDialog'
import { useSwipePager } from '../shared/useSwipePager'
import { Label, Pager, Place } from '../city/Pager.jsx'
import { EventHead } from '../city/Cover.jsx'
import { BackIcon, HideIcon, OutIcon, KIND_ICON } from '../city/icons.jsx'
import { entryHref, hrefTo } from '../city/handoff.js'
import { words } from '../city/words.js'
import { titleOf } from './title.js'
import { Facts } from './Facts.jsx'
import { CHANGE_LABEL } from './changes.js'
import { formatDay, formatRun, formatSeatsLeft, seatsAreScarce } from './format.js'
import { mapUrlFor, whereOf } from './wanderlist.js'

const t = words('en')

/** One night of the run, to keep: a bulb, lit while there are tickets. */
function Night({ showing, kept, change, onKeep }) {
  const out = showing.ticketState === 'sold-out'
  const left = showing.ticketState === 'open' ? formatSeatsLeft(showing.seatsLeft, { short: true }) : null
  return (
    <button
      type="button"
      className={`date ct-chip ${out ? 'date--soldout' : showing.ticketState === 'open' ? 'date--open' : ''} ${kept ? 'date--saved' : ''} ${change ? `date--changed-${change}` : ''}`}
      disabled={out}
      onClick={onKeep}
      title={out
        ? 'Sold out — nothing left to keep'
        : showing.listingSoldOut
          ? `${formatSeatsLeft(showing.seatsLeft) ?? 'Seats'} in the venue's ticketing, but its programme page lists this night as sold out. Worth a try; don't count on it.`
          : left ? `${formatSeatsLeft(showing.seatsLeft)} for this showing`
            : kept ? 'Already in Wanderlist' : change ? CHANGE_LABEL[change] : 'Keep this date'}
    >
      <i aria-hidden="true" />
      <span>
        {kept ? '✓ ' : ''}{formatDay(showing.date, { time: showing.time })}{showing.time ? ` ${showing.time}` : ''}
        {left && <span className={`date__seats ${seatsAreScarce(showing.seatsLeft, showing.seatsTotal) ? 'date__seats--scarce' : ''}`}>{' · '}{left}</span>}
        {/* The venue's own page calls this night gone while its ticketing still answers with seats (§9.82). */}
        {showing.listingSoldOut && <span className="date__contested" title="The venue lists this night as sold out.">{' · '}venue says sold out</span>}
      </span>
    </button>
  )
}

/**
 * A run's own page, in the order all three city apps use: its picture, kind, name and state, when, where,
 * the other apps, then the venue's words, with what you can do at the foot of the screen. A tap on a night
 * keeps that night. Over the programme rather than in place of it, so Back returns to where you were, or
 * beside it where there is room (`wide`); a swipe or the arrows go on to the next.
 */
export default function EventPage({ production, venue, category, kindOf, changedKeys = new Map(), hidden, watching, radar, savedId, onKeep, onHide, onWatch, onClose, prev, next, position, count, onGo, paging = true, wide = false }) {
  const page = useRef(null)
  const heading = useRef(null)
  useDialog(page, onClose, { initialFocus: heading, trap: !wide })
  const { ref: moves, dx, style, bind, go } = useSwipePager({
    onPrev: prev ? () => onGo(prev) : null, onNext: next ? () => onGo(next) : null, disabled: !paging,
  })
  // The next one is read from its top.
  const shown = useRef(production.id)
  useEffect(() => {
    if (shown.current === production.id) return
    shown.current = production.id
    if (page.current) page.current.scrollTop = 0
    heading.current?.focus({ preventScroll: true })
  }, [production.id])
  const saved = production.savedDates ?? new Set()
  const Kind = KIND_ICON[category]
  const { name, second, age } = titleOf(production, category)
  const called = (p) => p && titleOf(p, kindOf?.(p)).name
  const open = production.showings.find((s) => s.ticketState !== 'sold-out') ?? production.showings[0]
  const where = whereOf(production, venue)
  const map = mapUrlFor(where)
  const entry = production.saved ? entryHref(savedId) ?? hrefTo('wanderlist', { day: [...saved][0] }) : null
  return (
    <div className="ct-over" role="dialog" aria-modal={!wide} aria-labelledby="mq-event" ref={page}>
      <div className={`ct-over__in${dx ? ' ct-over__in--moving' : ''}`} ref={moves} {...bind} style={style}>
        <div className="ct-over__bar">
          <button type="button" className="ct-over__btn" onClick={onClose}><BackIcon /> {t('back')}</button>
          <Place position={position} count={count} />
          <button type="button" className="ct-over__btn" onClick={() => onHide(production)}><HideIcon /> {hidden ? 'Bring back' : t('hide')}</button>
        </div>
        <EventHead src={production.image}>
          {category && <p className="ct-kicker">{Kind && <Kind />} {t(category)}</p>}
          <h1 className="ct-title" id="mq-event" ref={heading} tabIndex={-1}>{name}</h1>
          {second && <p className="ct-second">{second}</p>}
          <p className="ct-facts"><Facts production={production} changedKeys={changedKeys} kept={false} all /></p>
        </EventHead>

        <section className="ct-over__part">
          <h2 className="ct-label">When</h2>
          <p className="ct-body">{formatRun(production)}</p>
          {production.showings.length > 1 && (
            <ul className="prod__dates">
              {production.showings.map((s) => (
                <li key={s.key}><Night showing={s} kept={saved.has(s.date)} change={changedKeys.get(s.key)} onKeep={() => onKeep(s, production)} /></li>
              ))}
            </ul>
          )}
        </section>
        <section className="ct-over__part">
          <h2 className="ct-label">Where</h2>
          <p className="ct-place">{production.venue}{production.hall ? ` · ${production.hall}` : ''}</p>
          {where?.address && <p className="ct-where">{where.address}</p>}
          {map && <a className="ct-link" href={map} target="_blank" rel="noopener noreferrer">Open in Maps</a>}
        </section>
        {age && (
          <section className="ct-over__part">
            <h2 className="ct-label">Age</h2>
            <p className="ct-body">{age === 'all' ? 'For everyone' : age}</p>
          </section>
        )}
        {radar && (
          <section className="ct-over__part">
            <h2 className="ct-label">On Radar-B</h2>
            <a className="ct-to ct-to--radar" href={hrefTo('radar', { event: radar.id })}><i aria-hidden="true" /><span>{radar.good ? 'recommended' : 'mentioned'}</span></a>
          </section>
        )}
        {/* The watch outlives the sell-out that began it: a show that came back needs a way to call it off. */}
        {watching && !production.allSoldOut && <button type="button" className="ct-chip" aria-pressed="true" onClick={() => onWatch(production)}>✓ Watching — tap to stop</button>}
        {production.description && <div className="ct-body event__about">{String(production.description).split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>}
      </div>
      <Pager prev={called(prev)} next={called(next)} go={go}>
        {production.link && <a className="ct-btn" href={production.link} target="_blank" rel="noopener noreferrer" aria-label="Venue’s page"><Label full="Venue’s page" short="Page" /> <OutIcon /></a>}
        {production.allSoldOut
          ? <button type="button" className="ct-btn ct-btn--main" aria-pressed={watching} onClick={() => onWatch(production)}>{watching ? '✓ Watching' : 'Watch for tickets'}</button>
          : entry
            ? <a className="ct-btn ct-btn--main" href={entry} aria-label={t('openKept')}><Label full={t('openKept')} short={t('openShort')} /></a>
            : <button type="button" className="ct-btn ct-btn--main" onClick={() => onKeep(open, production)} aria-label={t('keepTitle')}><Label full={t('keepTitle')} short={t('keepShort')} /></button>}
      </Pager>
    </div>
  )
}
