import { useState, useMemo } from 'react'
import { yearGrid, todayKey, byDate, formatHuman } from './dates.js'
import { BackIcon } from './icons.jsx'
import { useRovingDays } from './useRovingDays.js'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// A calm year-at-a-glance heatmap: one small cell per day, lit when a delight was
// written. Descriptive density, never a streak score. Scrolls horizontally on
// narrow screens. Lit days open the entry; empty past days start one; future days are
// inert. Every day is a labelled button behind one Tab stop: Up/Down step a day,
// Left/Right a week (the columns are weeks), crossing into the next or previous year.
export default function YearView({ entries, onOpenEntry, onNewOn }) {
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const weeks = useMemo(() => yearGrid(year), [year])
  const today = todayKey()
  const isCurrent = year === now.getFullYear()
  const index = useMemo(() => byDate(entries), [entries])
  const days = useMemo(() => weeks.flat().filter(c => c.inYear).map(c => c.key), [weeks])
  const roving = useRovingDays({
    keys: days,
    preferred: [today, ...days.filter(k => index.has(k)).reverse()],
    columns: 7,
    vertical: true,
    onLeave: (dir) => setYear(y => y + dir),
  })

  // Month labels: place one at the first week whose leading in-year day changes month.
  const labels = []
  let lastMonth = -1
  weeks.forEach((week, wi) => {
    const firstInYear = week.find(c => c.inYear)
    if (firstInYear && firstInYear.month !== lastMonth) {
      lastMonth = firstInYear.month
      labels.push({ wi, text: MONTHS[firstInYear.month] })
    }
  })

  function clickCell(cell) {
    const entry = index.get(cell.key)
    if (entry) onOpenEntry(entry)
    else if (cell.key <= today) onNewOn(cell.key)
  }

  return (
    <div className="year">
      <div className="cal-head">
        <h2>{year}</h2>
        <div className="cal-nav">
          <button className="cal-today-btn" disabled={isCurrent} onClick={() => setYear(now.getFullYear())}>Today</button>
          <button className="icon-btn" aria-label="Previous year" onClick={() => setYear(y => y - 1)}><BackIcon /></button>
          <button className="icon-btn" aria-label="Next year" style={{ transform: 'scaleX(-1)' }} onClick={() => setYear(y => y + 1)}><BackIcon /></button>
        </div>
      </div>

      <div className="year-scroll">
        <div className="year-inner">
          <div className="year-months" style={{ gridTemplateColumns: `repeat(${weeks.length}, 12px)` }}>
            {labels.map(l => <span key={l.wi} className="year-month" style={{ gridColumnStart: l.wi + 1 }}>{l.text}</span>)}
          </div>
          {/* Cells flow column-by-column (Mon→Sun down each week) — DOM order is
              already week-major, matching grid-auto-flow: column. */}
          <div className="year-grid" role="group" aria-label={`${year}, one square a day`} onKeyDown={roving.onKeyDown}>
            {weeks.flat().map(cell => {
              if (!cell.inYear) return <div key={cell.key} className="year-cell empty" aria-hidden="true" />
              const entry = index.get(cell.key)
              const future = cell.key > today
              const cls = ['year-cell', entry ? 'lit' : '', cell.key === today ? 'today' : '', future ? 'future' : ''].filter(Boolean).join(' ')
              return (
                <button
                  key={cell.key}
                  type="button"
                  className={cls}
                  data-day={cell.key}
                  tabIndex={roving.tabIndex(cell.key)}
                  aria-label={`${formatHuman(cell.key)} — ${entry ? (entry.title || 'untitled') : future ? 'not yet' : 'no delight'}`}
                  aria-current={cell.key === today ? 'date' : undefined}
                  aria-disabled={future && !entry ? 'true' : undefined}
                  onClick={() => clickCell(cell)}
                  onFocus={() => roving.setActive(cell.key)}
                  title={entry ? `${cell.key} — ${entry.title || 'untitled'}` : cell.key}
                />
              )
            })}
          </div>
        </div>
      </div>
      <p className="year-legend">A lit square is a day you wrote. Tap one to read it.</p>
    </div>
  )
}
