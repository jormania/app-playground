import { useMemo, useState } from 'react'
import { computeAhead, computeBeen, computeOverview, moneyForMonth, perOuting } from './stats.js'
import { formatTime } from './dates.js'
import { BackIcon } from './icons.jsx'
import { categoryGlyph } from './categoryIcons.js'
import { hrefTo } from '../city/handoff.js'

// Stats as a page (2026-12-30), opened from ⋯ like the map, laid out the way an event's page is: Back at the top,
// then parts in the order they are read, each under its own heading. On a phone it covers the list and Back
// returns to it; from 1080 px it is the right half beside the list, like an open item.
//
//   This week       what you are going to and have planned, what ends before you get to it, and what the other
//                   two apps hold for the same seven days (their ledgers), each leading there
//   Your list       its shape in four figures, then by kind, where and tags: the busiest first, the rest folded
//   Where you've been   how often, by month and kind, and the places you go back to
//   What you paid   folded shut, since the app is about going and not spending: this month, by month, one
//                   outing on average, and what is already paid for ahead
//
// Every row leads somewhere: an item opens, a kind, place or tag filters the list, a figure opens its tab.
// Nothing here is a number without a way to what it counts.

const lei = (n) => `${Math.round(n).toLocaleString('en-GB')} lei`
// "December", or "January 2027" outside the current year: "Dec 26" read as a day.
const monthOf = (key, today = '') => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-GB', String(y) === today.slice(0, 4) ? { month: 'long' } : { month: 'long', year: 'numeric' }) }
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
function dayWord(key, today) {
  if (key === today) return 'Today'
  const [y, m, d] = key.split('-').map(Number)
  const at = new Date(y, m - 1, d)
  const [ty, tm, td] = today.split('-').map(Number)
  if (Math.round((at - new Date(ty, tm - 1, td)) / 86400000) === 1) return 'Tomorrow'
  return `${WEEKDAY[at.getDay()]} ${d}`
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

/** A part of the page: a heading, and a line under it that says what it holds, when it needs saying. */
function Part({ id, title, lead, children }) {
  return (
    <section className="sp-part" aria-labelledby={`sp-${id}`}>
      <h2 className="ct-day sp-head" id={`sp-${id}`}>{title}</h2>
      {lead && <p className="wl-lead">{lead}</p>}
      {children}
    </section>
  )
}

/** Things you can open: when on the left, the name, and what state it is in. */
function Items({ rows, onOpen }) {
  return (
    <ul className="sp-items">
      {rows.map(r => (
        <li key={r.entry.id}>
          <button type="button" onClick={() => onOpen(r.entry)}>
            <span className="sp-items__when">{r.when}</span>
            <span className="sp-items__name ct-name" title={r.entry.name || undefined}>{r.entry.name || 'Untitled'}</span>
            {r.state && <span className={`sp-items__state${r.tone ? ` sp-items__state--${r.tone}` : ''}`}>{r.state}</span>}
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Four figures side by side, each opening what it counts. */
function Figures({ items }) {
  return (
    <ul className="sp-figures">
      {items.map(f => (
        <li key={f.label}>
          {f.onClick
            ? <button type="button" onClick={f.onClick}><b>{f.value}</b><span>{f.label}</span></button>
            : <div><b>{f.value}</b><span>{f.label}</span></div>}
        </li>
      ))}
    </ul>
  )
}

/**
 * Ranked rows with a bar: a name, how much of the busiest it is, and the figure. `limit` shows the first few and
 * folds the rest under one line. `figure(row)` is what is written; `of` is what the bar measures.
 */
function Bars({ label, rows, of = 'count', figure = (r) => r.count, sub, onPick, glyph, limit = Infinity, noun }) {
  const [all, setAll] = useState(false)
  if (!rows.length) return null
  const max = Math.max(...rows.map(r => r[of]), 1)
  const shown = all ? rows : rows.slice(0, limit)
  return (
    <div className="sp-bars">
      {label && <h3 className="ct-label">{label}</h3>}
      <ul>
        {shown.map(r => {
          const name = <>{glyph && categoryGlyph(r.name)}<span className="sp-bars__name" title={r.name}>{r.name}</span></>
          return (
            <li key={r.key ?? r.name}>
              {onPick ? <button type="button" onClick={() => onPick(r.name)}>{name}</button> : <span className="sp-bars__label">{name}</span>}
              <i aria-hidden="true"><b style={{ width: `${(r[of] / max) * 100}%` }} /></i>
              <span className="sp-bars__fig">{figure(r)}</span>
              {sub && <small>{sub(r)}</small>}
            </li>
          )
        })}
      </ul>
      {rows.length > limit && (
        <button type="button" className="sp-more" aria-expanded={all} onClick={() => setAll(v => !v)}>
          {all ? 'Fewer' : `All ${rows.length} ${noun}`}<span aria-hidden="true">{all ? ' ▴' : ' ▾'}</span>
        </button>
      )}
    </div>
  )
}

export default function StatsPage({ entries, today, radar = [], marquee = [], onBack, onOpen, onChip, onTab, onReview }) {
  const o = useMemo(() => computeOverview(entries, today, { radar, marquee }), [entries, today, radar, marquee])
  const b = useMemo(() => computeBeen(entries, today), [entries, today])
  const now = useMemo(() => ({ key: today.slice(0, 7), ...moneyForMonth(entries, today.slice(0, 7), today) }), [entries, today])
  const ahead = useMemo(() => computeAhead(entries, today), [entries, today])
  const outing = useMemo(() => perOuting(entries), [entries])

  const going = o.week.filter(e => e.going).length
  const weekLead = [
    going && `${going} going`,
    o.week.length - going && `${o.week.length - going} planned`,
    o.closing.length && `${o.closing.length} ending`,
  ].filter(Boolean).join(' · ')
  const elsewhere = o.elsewhere.marquee.count > 0 || o.elsewhere.radar.count > 0
  const paidAny = b.spent > 0 || ahead.months.length > 0 || ahead.undated > 0
  const moneyNote = [now.spent > 0 && `${lei(now.spent)} in ${monthOf(now.key, today)}`, b.spent > 0 && `${lei(b.spent)} in all`].filter(Boolean).join(' · ')

  return (
    <article className="stats-page ct-over__in">
      <div className="ct-over__bar">
        <button className="ct-over__btn" onClick={onBack}><BackIcon /> Back</button>
      </div>
      <h1 className="ct-title sp-title" tabIndex={-1}>Stats</h1>

      <Part id="week" title="This week" lead={weekLead || 'Nothing planned or ending in the next seven days.'}>
        {o.week.length > 0 && (
          <Items onOpen={onOpen} rows={o.week.map(e => ({
            entry: e,
            when: dayWord(e.plannedDate, today),
            state: [e.going ? 'going' : 'planned', e.plannedTime && formatTime(e.plannedTime)].filter(Boolean).join(' · '),
            tone: e.going ? 'going' : null,
          }))} />
        )}
        {o.closing.length > 0 && (
          <>
            <h3 className="ct-label">ending, and not planned yet</h3>
            <Items onOpen={onOpen} rows={o.closing.map(e => ({ entry: e, when: dayWord(e.dateExpiring, today), state: 'last day', tone: 'late' }))} />
          </>
        )}
        {o.late > 0 && (
          <p className="wl-note">
            {o.late === 1 ? '1 open thing is past its date.' : `${o.late} open things are past their date.`}{' '}
            <button type="button" className="linklike" onClick={() => onTab('todo')}>See the backlog</button>
          </p>
        )}
        {elsewhere && (
          <>
            <h3 className="ct-label">in the other two, not kept yet</h3>
            <p className="sp-also">
              {o.elsewhere.marquee.count > 0 && (
                <a className="ct-to ct-to--marquee" href={hrefTo('marquee', {})}><i aria-hidden="true" /><span>Marquee: {plural(o.elsewhere.marquee.count, 'show', 'shows')}</span></a>
              )}
              {o.elsewhere.radar.count > 0 && (
                <a className="ct-to ct-to--radar" href={hrefTo('radar', {})}><i aria-hidden="true" /><span>Radar-B: {plural(o.elsewhere.radar.count, 'event', 'events')}{o.elsewhere.radar.good ? `, ${o.elsewhere.radar.good} recommended` : ''}</span></a>
              )}
            </p>
          </>
        )}
      </Part>

      <Part id="list" title="Your list" lead={o.list.open ? null : 'Nothing open on your list yet.'}>
        {o.list.open > 0 && (
          <>
            <Figures items={[
              { value: o.list.open, label: 'open', onClick: () => onTab('todo') },
              { value: o.list.going, label: 'going', onClick: () => onTab('going') },
              { value: o.list.ideas, label: 'ideas', onClick: () => onTab('ideas') },
              { value: o.list.tickets, label: 'with tickets' },
            ]} />
            <Bars label="by kind" rows={o.kinds} glyph limit={4} noun="kinds" onPick={(name) => onChip('category', name)} />
            <Bars label="where" rows={o.places} limit={5} noun="places" onPick={(name) => onChip('place', name)} />
            <Bars label="tags" rows={o.tags} limit={4} noun="tags" onPick={(name) => onChip('tags', name)} />
          </>
        )}
      </Part>

      {b.count > 0 && (
        <Part id="been" title="Where you’ve been" lead={plural(b.count, 'thing attended', 'things attended')}>
          <Bars label="by month" rows={b.months.map(m => ({ ...m, name: monthOf(m.key, today) }))} figure={(r) => r.count || '–'} />
          <Bars label="by kind" rows={b.kinds.filter(k => k.count > 0)} glyph limit={4} noun="kinds" onPick={(name) => onChip('category', name, 'attended')} />
          {b.places.length > 0 && <Bars label="more than once" rows={b.places} onPick={(name) => onChip('place', name, 'attended')} />}
        </Part>
      )}

      {(paidAny || b.unnoted > 0) && (
        <section className="sp-part sp-part--money" aria-label="What you paid">
          <details className="ct-fold sp-fold">
            <summary><span className="sp-fold__title">What you paid</span>{moneyNote && <span className="sp-fold__note">{moneyNote}</span>}</summary>
            {(now.spent > 0 || now.booked > 0) && (
              <p className="wl-note">
                {monthOf(now.key, today)}: {[now.spent > 0 && `${lei(now.spent)} spent`, now.booked > 0 && `${lei(now.booked)} booked for the rest of it`].filter(Boolean).join(', ')}.
              </p>
            )}
            {b.months.some(m => m.spent > 0) && (
              <Bars label="by month" rows={b.months.map(m => ({ ...m, name: monthOf(m.key, today) }))} of="spent" figure={(r) => (r.spent ? lei(r.spent) : '–')} />
            )}
            {outing.length > 0 && (
              <Bars label="one outing, on average" rows={outing} of="average" glyph figure={(r) => lei(r.average)} sub={(r) => plural(r.count, 'time', 'times')} />
            )}
            {ahead.months.length > 0 && (
              <Bars label="already paid for, ahead" rows={ahead.months.map(m => ({ ...m, name: monthOf(m.key, today) }))} of="spent" figure={(r) => lei(r.spent)} sub={(r) => plural(r.count, 'thing', 'things')} />
            )}
            <p className="wl-note">
              {[
                ahead.undated > 0 && `${plural(ahead.undated, 'thing', 'things')} paid for ${ahead.undated === 1 ? 'has' : 'have'} no day yet.`,
                b.missed.count > 0 && `${lei(b.missed.lei)} went on ${plural(b.missed.count, 'thing', 'things')} you skipped.`,
                'Paid is what you spent in all, whoever it was for; free outings count at 0.',
              ].filter(Boolean).join(' ')}
            </p>
            {b.unnoted > 0 && (
              <p className="wl-note">
                {b.unnoted === 1 ? '1 thing you went to has no amount yet.' : `${b.unnoted} things you went to have no amount yet.`}{' '}
                <button type="button" className="linklike" onClick={onReview}>Go through {b.unnoted === 1 ? 'it' : 'them'}</button>
              </p>
            )}
          </details>
        </section>
      )}
    </article>
  )
}
