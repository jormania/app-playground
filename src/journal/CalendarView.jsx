import { useMemo, useState } from 'react'
import { monthGrid, monthLabel, stepMonth, todayKey, formatHuman, byDate } from './dates.js'
import { BackIcon } from './icons.jsx'
import { useRovingDays } from './useRovingDays.js'

// Weeks start on Monday throughout the app.
const WEEK_START = 1
const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

// Alternate read view: a month grid. Days with an entry are highlighted with a
// gold dot and open that entry; empty past days open a fresh editor for that date
// (the "open today's entry, creating it if absent" rule, generalised to any day).
// Future days are inert: a delight is something already noticed, and the editor
// would refuse the date anyway.
//
// Each day is a button with a full label ("Tuesday, 23 June 2026 — the espresso foam"),
// reached with one Tab stop and moved through with the arrow keys (useRovingDays).
export default function CalendarView({ entries, onOpenEntry, onNewOn }) {
  const now = new Date()
  const [view, setView] = useState({ year: now.getFullYear(), month: now.getMonth() })
  const grid = monthGrid(view.year, view.month, WEEK_START)
  const today = todayKey()
  const isCurrent = view.year === now.getFullYear() && view.month === now.getMonth()
  const index = useMemo(() => byDate(entries), [entries])
  const inMonth = grid.flat().filter(c => c.inMonth).map(c => c.key)
  const roving = useRovingDays({
    keys: inMonth,
    preferred: [today, ...inMonth.filter(k => index.has(k))],
    columns: 7,
    onLeave: (dir) => setView(v => stepMonth(v, dir)),
  })

  function clickCell(cell) {
    const entry = index.get(cell.key)
    if (entry) onOpenEntry(entry)
    else if (cell.key <= today) onNewOn(cell.key)
  }

  return (
    <div className="calendar">
      <div className="cal-head">
        <h2>{monthLabel(view.year, view.month)}</h2>
        <div className="cal-nav">
          <button className="cal-today-btn" disabled={isCurrent} onClick={() => setView({ year: now.getFullYear(), month: now.getMonth() })}>Today</button>
          <button className="icon-btn" aria-label="Previous month" onClick={() => setView(v => stepMonth(v, -1))}><BackIcon /></button>
          <button className="icon-btn" aria-label="Next month" style={{ transform: 'scaleX(-1)' }} onClick={() => setView(v => stepMonth(v, 1))}><BackIcon /></button>
        </div>
      </div>
      <div className="cal-grid" role="group" aria-label={monthLabel(view.year, view.month)} onKeyDown={roving.onKeyDown}>
        {DOW.map((d, i) => <div key={i} className="cal-dow" aria-hidden="true">{d}</div>)}
        {grid.flat().map(cell => {
          if (!cell.inMonth) return <div key={cell.key} className="cal-cell out" aria-hidden="true"><span>{cell.day}</span></div>
          const entry = index.get(cell.key)
          const future = cell.key > today
          const cls = ['cal-cell', 'in', cell.key === today ? 'today' : '', entry ? 'has-entry' : '', future ? 'future' : ''].filter(Boolean).join(' ')
          const label = `${formatHuman(cell.key)} — ${entry ? (entry.title || 'untitled') : future ? 'not yet' : 'no delight; write one'}`
          return (
            <button
              key={cell.key}
              type="button"
              className={cls}
              data-day={cell.key}
              tabIndex={roving.tabIndex(cell.key)}
              aria-label={label}
              aria-current={cell.key === today ? 'date' : undefined}
              aria-disabled={future && !entry ? 'true' : undefined}
              onClick={() => clickCell(cell)}
              onFocus={() => roving.setActive(cell.key)}
              title={entry ? entry.title : future ? '' : 'Add a delight'}
            >
              <span aria-hidden="true">{cell.day}</span>
              {entry && <span className="dot" aria-hidden="true" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
