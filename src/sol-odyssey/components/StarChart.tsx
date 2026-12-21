import { chartDays, dayLabel, type ChartDay } from '../lib/chart'
import { isoAddDays } from '../lib/charter'
import type { CheckinRecord } from '../lib/checkins'
import { legFor } from '../content/voyage'
import { Star } from './Star'

const TOP = 20
const SPAN = 60 // of the row's height, so a star never leaves its own target

/** One week of the chart: seven days, joined. A solid line between two days kept; dashed across
 *  anything else that has passed; a faint one ahead. */
export function ChartWeek({ days, week, onOpen }: { days: ChartDay[]; week: number; onOpen?: (day: number) => void }) {
  const { course } = legFor(week)
  const y = (i: number) => TOP + course[i]! * SPAN
  return (
    <div className="so-chart-week">
      <svg viewBox="0 0 700 100" preserveAspectRatio="none" aria-hidden>
        {days.slice(1).map((d, i) => {
          const from = days[i]!
          const kind = from.state === 'done' && d.state === 'done' ? 'kept' : d.reached ? 'crossed' : 'ahead'
          return <line key={d.day} x1={50 + i * 100} x2={150 + i * 100} y1={y(i)} y2={y(i + 1)} className={kind} />
        })}
      </svg>
      {days.map((d, i) => {
        const mark = (
          <span className="so-mark" data-state={d.state} data-today={d.isToday || undefined} style={{ top: `${y(i)}%` }}>
            {d.state === 'done' && <Star size={22} />}
            {d.record?.sentToBuddy && <Star size={7} className="so-mark-twin" />}
          </span>
        )
        const label = dayLabel(d)
        return onOpen && d.reached ? (
          <button key={d.day} type="button" className="so-day" title={label} aria-label={`${label}. Open`} onClick={() => onOpen(d.day)}>
            {mark}
          </button>
        ) : (
          <span key={d.day} className="so-day" title={label} role="img" aria-label={label}>
            {mark}
          </span>
        )
      })}
    </div>
  )
}

/** The forty-two days as six constellations, one to a week. */
export function StarChart({
  startISO,
  records,
  todayIndex,
  onOpen,
}: {
  startISO: string
  records: CheckinRecord[]
  todayIndex: number
  onOpen?: (day: number) => void
}) {
  const days = chartDays(startISO, records, todayIndex)
  const names = Array.from({ length: 7 }, (_, i) =>
    new Date(`${isoAddDays(startISO, i)}T12:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' }),
  )
  const nowWeek = todayIndex >= 1 && todayIndex <= 42 ? Math.ceil(todayIndex / 7) : 0
  return (
    <div className="so-chart">
      <div className="so-chart-names" aria-hidden>
        {names.map((n, i) => (
          <span key={i}>{n}</span>
        ))}
      </div>
      {Array.from({ length: 6 }, (_, w) => (
        <div key={w} className="so-chart-row" data-now={w + 1 === nowWeek || undefined}>
          <span className="so-chart-n" title={`Week ${w + 1} · ${legFor(w + 1).name}`}>
            {w + 1}
          </span>
          <ChartWeek days={days.slice(w * 7, w * 7 + 7)} week={w + 1} onOpen={onOpen} />
        </div>
      ))}
    </div>
  )
}

/** How to read it, with the marks themselves. */
export function ChartKey() {
  return (
    <ul className="so-key">
      <li><span className="so-mark" data-state="done"><Star size={14} /></span>Kept</li>
      <li><span className="so-mark" data-state="open" />Open water</li>
      <li><span className="so-mark" data-state="today" />Today</li>
      <li><Star size={8} className="so-key-twin" />Buddy told</li>
    </ul>
  )
}
