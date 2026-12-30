import { isClosed } from '../shared/findings.js'
import { useState, useMemo, useRef, useEffect } from 'react'
import { todayKey, monthGrid, stepMonth, monthLabel, keyToDate, formatHuman, formatTime, entriesOnDay } from './dates.js'
import { BackIcon, ExternalIcon, TicketIcon } from './icons.jsx'
import { PlaceLine } from './MetaChips.jsx'
import { DayHead } from '../city/DayHead.jsx'
import TicketsModal from './TicketsModal.jsx'
import { moneyForMonth } from './stats.js'
import { openTickets, safeHref } from './links.js'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const n = (count, one, many = `${one}`) => `${count} ${count === 1 ? one : many}`

// What a day box says to a screen reader — everything its markers show, in words, so no
// state is carried by colour or shape alone: "Friday, 4 December 2026, today — 2 planned
// (1 going), 1 expiring, tickets on file". Selection is aria-pressed, not text.
export function dayLabel(key, m, { today = false } = {}) {
  const parts = []
  if (m?.planned) parts.push(`${n(m.planned, 'planned')}${m.going ? ` (${m.going === m.planned ? (m.planned === 1 ? 'going' : 'all going') : `${m.going} going`})` : ''}`)
  if (m?.expiring) parts.push(`${n(m.expiring, 'expiring')}`)
  if (m?.tickets) parts.push('tickets on file')
  const head = `${formatHuman(key)}${today ? ', today' : ''}`
  return parts.length ? `${head} — ${parts.join(', ')}` : head
}

// The month (redesigned 2026-12-30, with Stats; the same headings, rows and hairlines as the list and an
// item's page). Where you are is read first: today is the one filled day, its week a band across the
// grid, the days gone are faint, and the month's line under its name says what it holds. A day carries
// at most two marks, by shape: a filled stop for going, an open one for planned, a rose dash for a last
// day. Tickets and kinds are left to the day's rows, where they can be read.
//
// Under the grid is the chosen day, headed as a day is in the list (DayHead): with what Radar-B and
// Marquee have that day, each leading there. Its rows are the time, the name and the place. A day with
// nothing on it says so, and offers the next day that has something.
export default function CalendarView({ entries, money = entries, today, startOn = null, onOpen, onChip, elsewhere = {}, context }) {
  const initial = keyToDate(startOn || today) || new Date()
  const [month, setMonth] = useState({ year: initial.getFullYear(), month: initial.getMonth() })
  const [selected, setSelected] = useState(startOn || today)
  const [ticketsFor, setTicketsFor] = useState(null)

  // Marker lookup: which days carry a planned / an expiring / a tickets entry. The tickets
  // marker rides whichever date the entry itself lands on (planned, else expiring) — ticket
  // files don't have their own date field.
  //
  // Attended items are suppressed from today/future days — with the status filter set to
  // "All", a done thing's planned/expiring date no longer means anything going forward, so
  // it shouldn't still light up a dot on a day yet to come. A day already past keeps its
  // dot regardless — that's a quiet, honest record of what happened, not a forecast.
  const marks = useMemo(() => {
    const byDay = new Map()
    const at = key => {
      let m = byDay.get(key)
      if (!m) byDay.set(key, m = { planned: 0, going: 0, expiring: 0, tickets: 0 })
      return m
    }
    // What you skipped didn't happen, so it marks no day at all.
    const suppress = (entry, key) => Boolean(entry?.skipped) || (Boolean(entry?.attended) && key >= today)
    for (const e of entries || []) {
      const pd = e?.plannedDate, ed = e?.dateExpiring
      if (pd && !suppress(e, pd)) {
        at(pd).planned++
        if (e?.going) at(pd).going++
      }
      if (ed && !suppress(e, ed)) at(ed).expiring++
      if (e?.tickets?.length > 0) {
        if (pd && !suppress(e, pd)) at(pd).tickets++
        else if (ed && !suppress(e, ed)) at(ed).tickets++
      }
    }
    return byDay
  }, [entries, today])

  const weeks = useMemo(() => monthGrid(month.year, month.month, 1), [month])
  const agenda = useMemo(() => entriesOnDay(entries, selected), [entries, selected])
  // One day is in the Tab order (roving tabindex): the selected one if it's on screen,
  // else the 1st of the shown month — so the grid is always reachable after paging months.
  const tabDay = useMemo(() => {
    const flat = weeks.flat()
    return flat.some(c => c.key === selected) ? selected : flat.find(c => c.inMonth)?.key
  }, [weeks, selected])

  function pick(cell) {
    setSelected(cell.key)
    if (!cell.inMonth) {
      const d = keyToDate(cell.key)
      if (d) setMonth({ year: d.getFullYear(), month: d.getMonth() })
    }
  }

  // Arrow keys walk the days (±1 / ±7), Home/End the week, PageUp/PageDown the month —
  // the grid pattern's keys. Selection follows, the month turns when the day leaves it,
  // and focus is moved to the new day once it has rendered.
  const gridRef = useRef(null)
  const focusKey = useRef(null)
  useEffect(() => {
    if (!focusKey.current) return
    const el = gridRef.current?.querySelector(`[data-day="${focusKey.current}"]`)
    focusKey.current = null
    el?.focus()
  })
  function onGridKey(ev) {
    const from = keyToDate(ev.target?.dataset?.day)
    if (!from) return
    const dow = (from.getDay() + 6) % 7 // Monday = 0
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -dow, End: 6 - dow }[ev.key]
    let to
    if (step != null) to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + step)
    else if (ev.key === 'PageUp' || ev.key === 'PageDown') {
      const delta = ev.key === 'PageUp' ? -1 : 1
      const last = new Date(from.getFullYear(), from.getMonth() + delta + 1, 0).getDate()
      to = new Date(from.getFullYear(), from.getMonth() + delta, Math.min(from.getDate(), last))
    } else return
    ev.preventDefault()
    const key = todayKey(to)
    setSelected(key)
    setMonth({ year: to.getFullYear(), month: to.getMonth() })
    focusKey.current = key
  }
  function goToday() {
    const d = keyToDate(today) || new Date()
    setMonth({ year: d.getFullYear(), month: d.getMonth() })
    setSelected(today)
  }

  // The month's line: what it holds, then its money in a quiet clause (2026-12-30): the app is about going,
  // not spending, so nothing is said of money when nothing was paid. `money` is the whole list, whatever kinds.
  const monthKey = `${month.year}-${String(month.month + 1).padStart(2, '0')}`
  const { spent, booked } = useMemo(() => moneyForMonth(money, monthKey, today), [money, monthKey, today])
  const lei = (n) => `${Math.round(n).toLocaleString('en-GB')} lei`
  const moneyLine = [spent > 0 && `${lei(spent)} spent`, booked > 0 && `${lei(booked)} booked`].filter(Boolean).join(' · ')
  const held = useMemo(() => {
    const t = { going: 0, planned: 0, ending: 0 }
    for (const [key, m] of marks) {
      if (!key.startsWith(monthKey)) continue
      t.going += m.going; t.planned += m.planned - m.going; t.ending += m.expiring
    }
    return [t.going && `${t.going} going`, t.planned && `${t.planned} planned`, t.ending && `${t.ending} ending`].filter(Boolean)
  }, [marks, monthKey])

  const onThisMonth = month.year === (keyToDate(today)?.getFullYear()) && month.month === (keyToDate(today)?.getMonth())
  const thisWeek = weeks.findIndex(w => w.some(c => c.key === today))
  const shapes = { going: false, planned: false, ending: false }
  for (const [key, m] of marks) {
    if (!key.startsWith(monthKey)) continue
    if (m.going) shapes.going = true
    if (m.planned > m.going) shapes.planned = true
    if (m.expiring) shapes.ending = true
  }
  // The next day after the chosen one that has something on it, for a day that has nothing.
  const nextDay = useMemo(() => {
    if (agenda.length) return null
    const key = [...marks.keys()].filter(k => k > selected && k >= today).sort()[0]
    const first = key && entriesOnDay(entries, key)[0]?.entry
    return key && first ? { key, name: first.name || 'Untitled' } : null
  }, [agenda.length, marks, selected, today, entries])
  const short = (key) => { const d = keyToDate(key); return d ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : key }

  return (
    <div className="calendar">
      <div className="cal-head">
        <h2 className="ct-day cal-month">{monthLabel(month.year, month.month)}</h2>
        <div className="cal-nav">
          {!(onThisMonth && selected === today) && <button className="ct-chip" onClick={goToday}>Today</button>}
          <button className="icon-btn" aria-label="Previous month" onClick={() => setMonth(m => stepMonth(m, -1))}><BackIcon /></button>
          <button className="icon-btn" aria-label="Next month" onClick={() => setMonth(m => stepMonth(m, 1))}><BackIcon style={{ transform: 'scaleX(-1)' }} /></button>
        </div>
      </div>
      {(held.length > 0 || moneyLine) && (
        <p className="wl-lead cal-lead">
          {(held.length ? held : ['nothing planned']).map((h, i) => <span key={h}>{i > 0 && ' · '}{h}</span>)}
          {moneyLine && <span className="cal-money"> · {moneyLine}</span>}
        </p>
      )}

      <div className="cal-grid cal-dow-row" aria-hidden="true">
        {WEEKDAYS.map(d => <div key={d} className="cal-dow">{d}</div>)}
      </div>
      <div className="cal-grid" ref={gridRef} onKeyDown={onGridKey}>
        {weeks.flatMap((week, w) => week.map(cell => {
          const m = cell.inMonth ? marks.get(cell.key) : null
          const going = m?.going > 0
          const planned = m?.planned > (m?.going || 0)
          const ending = m?.expiring > 0
          const cls = [
            'cal-cell',
            cell.inMonth ? 'in' : 'out',
            cell.key < today ? 'past' : '',
            w === thisWeek ? 'week' : '',
            cell.key === today ? 'today' : '',
            cell.key === selected ? 'selected' : '',
          ].filter(Boolean).join(' ')
          return (
            <button
              key={cell.key}
              type="button"
              data-day={cell.key}
              className={cls}
              onClick={() => pick(cell)}
              aria-label={dayLabel(cell.key, marks.get(cell.key), { today: cell.key === today })}
              aria-current={cell.key === today ? 'date' : undefined}
              aria-pressed={cell.key === selected}
              tabIndex={cell.key === tabDay ? 0 : -1}
            >
              <span className="cal-day">{cell.day}</span>
              <span className="cal-marks" aria-hidden="true">
                {going && <i className="cal-mark going" />}
                {planned && !going && <i className="cal-mark planned" />}
                {ending && <i className="cal-mark ending" />}
              </span>
            </button>
          )
        }))}
      </div>

      {(shapes.going || shapes.planned || shapes.ending) && (
        <p className="cal-legend" aria-hidden="true">
          {shapes.going && <span><i className="cal-mark going" /> going</span>}
          {shapes.planned && <span><i className="cal-mark planned" /> planned</span>}
          {shapes.ending && <span><i className="cal-mark ending" /> last day</span>}
        </p>
      )}

      <section className="cal-agenda" aria-live="polite">
        <DayHead
          title={`${formatHuman(selected)}${selected === today ? ' · today' : ''}`}
          date={selected}
          counts={{ radar: elsewhere.radar?.get(selected), marquee: elsewhere.marquee?.get(selected) }}
          context={context}
        />
        {agenda.length === 0 ? (
          <div className="cal-empty">
            <p className="wl-note">Nothing on this day.</p>
            {nextDay && (
              <button type="button" className="cal-next" title={nextDay.name} onClick={() => pick({ key: nextDay.key, inMonth: nextDay.key.startsWith(monthKey) })}>
                <span className="cal-next__when">Next: {short(nextDay.key)}</span>
                <span className="cal-next__name">{nextDay.name}</span>
              </button>
            )}
          </div>
        ) : (
          <ul className="cal-rows">
            {agenda.map(({ entry, planned, expiring }) => {
              const closed = isClosed(entry)
              const when = planned ? (entry.plannedTime ? formatTime(entry.plannedTime) : 'any time') : 'last day'
              const state = entry.attended ? 'went' : entry.skipped ? 'skipped' : planned ? (entry.going ? 'going' : 'planned') : (expiring ? 'ends' : '')
              const tone = closed ? 'closed' : planned ? (entry.going ? 'going' : 'planned') : 'ending'
              return (
                // Same structure as a list row (ListView.jsx): the name is the card's one open-button,
                // stretched over the card; the link and tickets are their own controls above it.
                <li key={entry.id} className={`agenda-card agenda-card--${tone}`}>
                  <p className="agenda-when"><b>{when}</b><span>{state}</span></p>
                  <div className="agenda-body">
                    <button type="button" className="agenda-open" onClick={() => onOpen(entry)}>
                      <span className="agenda-name ct-name">{entry.name || 'Untitled'}</span>
                    </button>
                    <PlaceLine place={entry.place} placeUrl={entry.placeUrl} onChip={onChip} />
                    {(safeHref(entry.link) || entry.tickets?.length > 0) && (
                      <div className="row-tools">
                        {safeHref(entry.link) && (
                          <a className="row-tool" href={safeHref(entry.link)} target="_blank" rel="noopener" title="Open link" onClick={ev => ev.stopPropagation()}><ExternalIcon /> Link</a>
                        )}
                        {entry.tickets?.length > 0 && (
                          <button
                            type="button"
                            className="row-tool"
                            title={`${entry.tickets.length} ticket${entry.tickets.length === 1 ? '' : 's'} on file — tap to open`}
                            onClick={ev => {
                              ev.stopPropagation()
                              if (entry.tickets.length > 1) setTicketsFor(entry)
                              else openTickets(entry, onOpen)
                            }}
                          ><TicketIcon /> tickets</button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {ticketsFor && <TicketsModal entry={ticketsFor} onClose={() => setTicketsFor(null)} />}
    </div>
  )
}
