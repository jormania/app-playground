import { isClosed } from '../shared/findings.js'
import { priceWords } from './Paid.jsx'
import { useState, useMemo, useRef, useEffect } from 'react'
import { todayKey, monthGrid, stepMonth, monthLabel, keyToDate, formatHuman, formatTime, entriesOnDay, expiryLabel, daysUntil } from './dates.js'
import { BackIcon, ExternalIcon, HourglassIcon, CalendarIcon, CheckCircleIcon, TicketIcon } from './icons.jsx'
import { PlaceLine, Facts } from './MetaChips.jsx'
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

// Month calendar (M2). Each day box carries up to three markers — a Planned dot, an
// Expiring dot, and a Tickets dot (something with ticket files on it lands that day) — and
// selecting a day opens an agenda beneath the grid listing that day's entries (Planned-
// Date and Date-Expiring matches, labelled; Tickets is a per-entry chip in that agenda, not
// a day-matching role of its own).
export default function CalendarView({ entries, money = entries, today, startOn = null, onOpen, onChip }) {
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

  // The month's money, in a quiet clause beside its name (2026-12-30): the app is about going, not spending,
  // so nothing is said when nothing was paid. `money` is the whole list, whatever kinds are chosen.
  const monthKey = `${month.year}-${String(month.month + 1).padStart(2, '0')}`
  const { spent, booked } = useMemo(() => moneyForMonth(money, monthKey, today), [money, monthKey, today])
  const lei = (n) => `${Math.round(n).toLocaleString('en-GB')} lei`
  const moneyLine = [spent > 0 && `${lei(spent)} spent`, booked > 0 && `${lei(booked)} booked`].filter(Boolean).join(' · ')

  const onThisMonth = month.year === (keyToDate(today)?.getFullYear()) && month.month === (keyToDate(today)?.getMonth())

  return (
    <div className="calendar">
      <div className="cal-head">
        <h2 className="ct-day">{monthLabel(month.year, month.month)}{moneyLine && <small className="cal-money">{moneyLine}</small>}</h2>
        <div className="cal-nav">
          <button className="ct-chip" onClick={goToday} disabled={onThisMonth && selected === today}>Today</button>
          <button className="icon-btn" aria-label="Previous month" onClick={() => setMonth(m => stepMonth(m, -1))}><BackIcon /></button>
          <button className="icon-btn" aria-label="Next month" onClick={() => setMonth(m => stepMonth(m, 1))}><BackIcon style={{ transform: 'scaleX(-1)' }} /></button>
        </div>
      </div>

      <div className="cal-grid cal-dow-row">
        {WEEKDAYS.map(d => <div key={d} className="cal-dow">{d}</div>)}
      </div>
      <div className="cal-grid" ref={gridRef} onKeyDown={onGridKey}>
        {weeks.flat().map(cell => {
          const m = marks.get(cell.key)
          const planned = m?.planned > 0
          const going = m?.going > 0
          const expiring = m?.expiring > 0
          const hasTickets = m?.tickets > 0
          const cls = [
            'cal-cell',
            cell.inMonth ? 'in' : 'out',
            cell.key < today ? 'past' : '',
            cell.key === today ? 'today' : '',
            cell.key === selected ? 'selected' : '',
          ].join(' ')
          return (
            <button
              key={cell.key}
              type="button"
              data-day={cell.key}
              className={cls}
              onClick={() => pick(cell)}
              aria-label={dayLabel(cell.key, m, { today: cell.key === today })}
              aria-current={cell.key === today ? 'date' : undefined}
              aria-pressed={cell.key === selected}
              tabIndex={cell.key === tabDay ? 0 : -1}
            >
              <span className="cal-day">{cell.day}</span>
              {(planned || expiring || hasTickets) && (
                <span className="cal-dots">
                  {planned && <span className={`cal-dot planned${going ? ' going' : ''}`} title={going ? 'Something you’re going to' : 'Something planned, undecided'} />}
                  {expiring && <span className="cal-dot expires" title="Something expires" />}
                  {hasTickets && <span className="cal-dot tickets" title="Something with tickets on file" />}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="cal-legend">
        <span><span className="cal-dot planned" /> planned</span>
        <span><span className="cal-dot planned going" /> going</span>
        <span><span className="cal-dot expires" /> expires</span>
        <span><span className="cal-dot tickets" /> tickets</span>
      </div>

      <div className="cal-agenda">
        <div className="cal-agenda-head ct-day" aria-live="polite">{formatHuman(selected)}{selected === today ? ' · today' : ''}</div>
        {agenda.length === 0 ? (
          <p className="cal-agenda-empty">Nothing planned or expiring on this day.</p>
        ) : (
          agenda.map(({ entry, planned, expiring }) => {
            const n = expiring ? daysUntil(entry.dateExpiring, today) : null
            const urgency = n == null ? '' : n < 0 ? 'expired' : n <= 3 ? 'soon' : n <= 14 ? 'near' : 'far'
            return (
              // Same structure as a list row (ListView.jsx): the name is the card's one
              // open-button, stretched over the card; the link, tickets and chips are
              // their own controls above it.
              <div key={entry.id} className={`agenda-card${isClosed(entry) ? ' attended' : ''}`}>
                <div className="row-badges ct-when">
                  {entry.attended && <span className="attended-pill"><CheckCircleIcon /> attended</span>}
                  {entry.skipped && <span className="attended-pill">skipped</span>}
                  {planned && !isClosed(entry) && (
                    <span className={`planned-pill${entry.going ? ' going' : ''}`}>
                      <CalendarIcon /> {entry.going ? 'going' : 'planned'}{entry.plannedTime ? ` · ${formatTime(entry.plannedTime)}` : ''}
                    </span>
                  )}
                  {expiring && !isClosed(entry) && <span className={`expiry-pill ${urgency}`}><HourglassIcon /> {expiryLabel(entry.dateExpiring, today)}</span>}
                </div>
                <button type="button" className="agenda-open" onClick={() => onOpen(entry)}>
                  <span className="agenda-name ct-name">{entry.name || 'Untitled'}</span>
                </button>
                <PlaceLine place={entry.place} placeUrl={entry.placeUrl} onChip={onChip} />
                <Facts category={entry.category} tags={entry.tags} price={priceWords(entry)} onChip={onChip} />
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
            )
          })
        )}
      </div>
      {ticketsFor && <TicketsModal entry={ticketsFor} onClose={() => setTicketsFor(null)} />}
    </div>
  )
}
