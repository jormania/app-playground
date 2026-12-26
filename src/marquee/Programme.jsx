import { Card, Yes } from '../city/Card.jsx'
import { DayHead } from '../city/DayHead.jsx'
import { Fold, KeptFold } from '../city/Fold.jsx'
import { words } from '../city/words.js'
import { entryHref, hrefTo } from '../city/handoff.js'
import { Notice } from '../city/Notice.jsx'
import PosterGrid from './PosterGrid.jsx'
import { Cover } from '../city/Cover.jsx'
import { Facts } from './Facts.jsx'
import { TRIAGE, domIdFor, primaryChangeKind, domIdForDay } from './programme.js'
import { facetById } from './facets.js'
import { formatDay, formatPrice, formatRun, formatNight, formatSeatsLeft, seatsAreScarce } from './format.js'
import { titleOf } from './title.js'
import { CHANGE_CHIP_LABEL } from './changes.js'

/** When a run is on, under a day's heading: the heading has said the day, so only the hours. Which nights they are has a line of its own (Nights). */
function whenUnder(production, day) {
  const here = day ? production.showings.filter((s) => s.date === day) : []
  if (!here.length) return formatRun(production)
  const times = here.map((s) => s.time).filter(Boolean)
  return times.join(', ') || null
}

/** The nights of a run on one line: struck through when there are no tickets left, in Wanderlist's colour
 *  once kept. To choose one, open it: its page has them as buttons. */
const MOST_NIGHTS = 3
function Nights({ production }) {
  const dates = [...new Set(production.showings.map((s) => s.date))]
  if (dates.length < 2) return null
  return (
    <p className="nights" title={`${dates.length} dates`}>
      {dates.slice(0, MOST_NIGHTS).map((d) => {
        const that = production.showings.filter((s) => s.date === d)
        const out = that.every((s) => s.ticketState === 'sold-out')
        return <span key={d} className={`night${out ? ' night--out' : ''}${production.savedDates?.has(d) ? ' night--kept' : ''}`}>{formatNight(d)}</span>
      })}
      {dates.length > MOST_NIGHTS && <span className="night">+{dates.length - MOST_NIGHTS}</span>}
    </p>
  )
}

/** One production: a title at a venue, on the card the three city apps share (src/city/Card.jsx).
 *
 *  The card is the production and not the showing because that is the unit you decide about — "do I want
 *  to see this" comes long before "which night". A film listed six times is one card with six dates. */
function ProductionRow({ production, day = null, triage, changedKeys = new Map(), onOpen, onKeep, onIgnore, onWatch, watching = false, swipeEnabled = true, compact = false, kindOf, openId }) {
  const ignored = triage[production.id] === TRIAGE.IGNORED
  const soldOut = production.allSoldOut
  const changeKind = primaryChangeKind(production, changedKeys)
  const here = production.showings.find((s) => s.date === day && s.ticketState !== 'sold-out')
    ?? production.showings.find((s) => s.ticketState !== 'sold-out') ?? production.showings[0]
  const keep = () => onKeep(here, production)
  const kind = kindOf?.(production) ?? null
  const { name, second } = titleOf(production, kind)
  const scarce = !soldOut && seatsAreScarce(production.seatsLeft, production.seatsTotal)
  return (
    <Card
      id={domIdFor(production.id)}
      className={`prod ${production.saved ? 'prod--saved' : ''} ${ignored ? 'prod--ignored' : ''} ${changeKind ? `prod--changed-${changeKind}` : ''}`}
      title={name} second={second} current={openId === production.id} onOpen={() => onOpen?.(production)} compact={compact} swipe={swipeEnabled}
      cover={<Cover src={production.image} kind={kind} />}
      when={whenUnder(production, day)}
      price={formatPrice(production.price)}
      where={<>{production.venue}{production.hall && <span className="hall"> · {production.hall}</span>}</>}
      facts={<Facts production={production} changedKeys={changedKeys} price={false} />}
      extra={<Nights production={production} />}
      lead={compactWhen(production, day)}
      brief={<>
        {changeKind && <span className={`chip--changed-${changeKind}`}>{CHANGE_CHIP_LABEL[changeKind]} · </span>}
        {soldOut && changeKind !== 'sold-out' && 'sold out · '}
        {scarce && <span className="chip--scarce">{formatSeatsLeft(production.seatsLeft, { short: true })} · </span>}
        {production.venue}
      </>}
      // Nothing left to buy leaves nothing to keep, but it is where you most want to act: Watch says "tell
      // me if this comes back" (§9.63), and stays on the production past the night that sold out.
      yes={soldOut
        ? <Yes kind="watch" on={watching} onClick={() => onWatch?.(production)} label={watching ? `Watching ${name}` : `Watch ${name}`} />
        : production.saved
          ? <Yes kind="kept" href={entryHref(production.savedId) ?? hrefTo('wanderlist', { day: here.date })} label={`${name} is in Wanderlist`} />
          : <Yes kind="keep" onClick={keep} label={`Keep ${name}`} />}
      right={{ label: '✓ Keep', run: keep }}
      left={{ label: `${ignored ? 'Bring back' : 'Hide'} ✕`, run: () => onIgnore(production) }}
    />
  )
}

function compactWhen(production, day) {
  const first = production.showings.find((s) => s.date === day) ?? production.showings[0]
  const more = new Set(production.showings.map((s) => s.date).filter((d) => d > first.date)).size
  return day ? [first.time ?? '·', more ? `+${more}` : null] : [formatNight(first.date), first.time]
}

/** A run that began earlier and is on this day too. Its row is under its first date, so here it is only
 *  named, on one line each, and only when asked: thirty films a day would bury what opens. */
function AlsoOn({ day, productions, ...row }) {
  if (!productions.length) return null
  return (
    <Fold className="also" label={`${productions.length} more this day, shown in full above`}>
      {productions.map((p) => <ProductionRow key={p.id} production={p} day={day} compact {...row} watching={Boolean(row.watchlist?.[p.id])} />)}
    </Fold>
  )
}

/** Venues that could not be read, or only in part (health.js `judge`: Teatrul Metropolis, 2026-12-16).
 *  Never silent, never mixed in with the programme: a venue whose parser broke must not look like a venue
 *  with nothing on (MARQUEE.md §6). One line however many there are (§9.111): six of them, with their
 *  reasons, filled the first screen of a phone. The Venues tab has each with its reason. */
const needsALook = (v) => (v.status !== 'ok' && v.status !== 'empty') || Boolean(v.health?.partial)
function Trouble({ venues, notices, onVenues }) {
  const names = venues.filter(needsALook).map((v) => v.venue)
  if (names.length === 0 || !(notices?.shows('venues') ?? true)) return null
  return (
    <section className="trouble ct-notices" aria-label="Venues that could not be read">
      <Notice tone="care" onAway={notices && (() => notices.putAway('venues'))}>
        <button type="button" className="trouble__go" onClick={onVenues} title={names.join(', ')}>
          <strong>{names.length === 1 ? names[0] : `${names.length} venues`}</strong> {names.length === 1 ? 'needs' : 'need'} a look <span aria-hidden="true">›</span>
        </button>
      </Notice>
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
  scan, days, triage, changedKeys = new Map(), onOpen, onKeep, onIgnore,
  search = '', stale = false, scanning = false, venueFilter = null,
  view = 'cards', swipeEnabled = true, watchlist = {}, onWatch, awaited = [], statusFilter = null,
  kindOf, openId, onVenues, plans = new Map(), radarByDay = new Map(), context, notices, isFolded = () => false,
}) {
  if (!scan) {
    return (
      <p className="empty">
        Nothing checked yet. Hit <strong>Check</strong> to read every active venue’s
        programme.
      </p>
    )
  }

  // One venue's list is short and one after another, not a calendar to browse (§9.58): no headings, and
  // each row says its own day. The days are still there for the week row to follow.
  const flat = Boolean(venueFilter)
  const row = { triage, changedKeys, onOpen, onKeep, onIgnore, onWatch, swipeEnabled, watchlist, kindOf, openId }
  const open = (list) => list.filter((p) => !isFolded(p))
  const kept = (list) => list.filter(isFolded)
  const rows = (list, day) => list.map((p) => <ProductionRow key={p.id} production={p} day={day} compact={view === 'compact'} {...row} watching={Boolean(watchlist[p.id])} />)

  const show = (list, day) => (list.length === 0 ? null : view === 'posters'
    ? <PosterGrid productions={list} triage={triage} changedKeys={changedKeys} onOpen={onOpen} onIgnore={onIgnore} kindOf={kindOf} openId={openId} />
    : rows(list, day))
  /** What is in Wanderlist already, saying when one of them is nearly sold out: the one to hurry about. */
  const keptFold = (list, day) => {
    const scarce = list.filter((p) => !p.allSoldOut && seatsAreScarce(p.seatsLeft, p.seatsTotal)).length
    return <KeptFold count={list.length} note={scarce ? `${scarce} nearly sold out` : null}>{show(list, day)}</KeptFold>
  }
  const all = days.flatMap((d) => d.productions)
  const keptAll = kept(all)

  return (
    <>
      {stale && !scanning && (notices?.shows('stale') ?? true) && (
        <Notice tone="care" onAway={notices && (() => notices.putAway('stale'))}>
          You’ve changed your venues since this check ran, so what’s below, problems included, is out of date. Press <strong>Check</strong> to refresh it.
        </Notice>
      )}
      <Trouble venues={scan.venues ?? []} notices={notices} onVenues={onVenues} />
      {keptAll.length > 0 && keptAll.length === all.length && <p className="ct-quiet">{words()('allKept')}</p>}
      <Awaited entries={awaited} onForget={(id) => onWatch?.({ id }, { forget: true })} />

      {days.length === 0 ? (
        // Not an empty programme when you are simply waiting on something: the list above is the answer.
        awaited.length > 0 ? null : <p className="empty">{emptyMessage(venueFilter, scan.venues ?? [], search, statusFilter)}</p>
      ) : flat && view === 'posters' ? show(open(all), null) : days.filter((d) => !flat || open(d.productions).length).map(({ date, productions, also = [] }) => (
        <section key={date} id={domIdForDay(date)} data-day={date} className={flat ? 'day day--flat' : 'day'}>
          {!flat && <DayHead title={formatDay(date)} date={date} plans={plans.get(date)} listed={new Set([...productions, ...(also ?? [])].filter((p) => p.savedAll).flatMap((p) => p.savedIds ?? []))} counts={{ radar: radarByDay.get(date) }} context={context} />}
          {show(open(productions), flat ? null : date)}
          {!flat && keptFold([...kept(productions), ...kept(also ?? [])], date)}
          {!flat && <AlsoOn day={date} productions={open(also)} {...row} />}
        </section>
      ))}
      {/* One venue's list has no days to put them under. */}
      {flat && keptFold(keptAll, null)}
    </>
  )
}
