import type { PracticeEntry, SeriesDef } from '../domain/types'
import { cx } from '../../ds/lib/cx'
import { LINE, daysOf, linePath, linePoint, yearWeeks } from '../lib/rhythm'
import c from './rhythm.module.css'

const none = { has: () => false }

/**
 * A series as one slow breath: a thin wave from its first day to its last, drawn
 * in as far as you've practised, with a small bead where you are. A day skipped
 * or passed over stays faint.
 */
export function BreathLine({ def, done, skipped = none, className }: {
  def: Pick<SeriesDef, 'length'>
  done: { has(day: number): boolean; size: number }
  skipped?: { has(day: number): boolean }
  className?: string
}) {
  const { days, here } = daysOf(def.length, done, skipped)
  const bead = linePoint(here, def.length)
  return (
    <svg viewBox={`0 0 ${LINE.width} ${LINE.height}`} className={cx(c.line, className)} role="progressbar"
      aria-valuemin={0} aria-valuemax={def.length} aria-valuenow={done.size} aria-label={`${done.size} of ${def.length} done`}>
      <path d={linePath(0, def.length, def.length)} className={c.ahead} />
      {days.map((d, i) => d === 'done' && <path key={i} d={linePath(i, i + 1, def.length)} className={c.drawn} />)}
      {here < def.length && <circle r="4" className={c.bead} style={{ transform: `translate(${bead.x}px, ${bead.y}px)` }} />}
    </svg>
  )
}

const STEP = 10
const RADIUS = [1, 2.4, 3.3, 4.2]

/** A year of practice: a column a week, a dot a day, larger the longer you practised. */
export function YearDots({ history, today }: { history: PracticeEntry[]; today: string }) {
  const weeks = yearWeeks(history, today)
  const from = weeks[0][0].date
  const inYear = history.filter((h) => h.date >= from && h.date <= today)
  const days = weeks.flat().filter((d) => d.minutes > 0).length
  // A month is named over the first week that starts in it, unless the one before is too close to read.
  const months: { x: number; name: string }[] = []
  weeks.forEach((w, i) => {
    const m = w[0].date.slice(5, 7)
    if (i > 0 && weeks[i - 1][0].date.slice(5, 7) === m) return
    if (i > 0 && Number(w[0].date.slice(8)) > 7) return
    if (i > weeks.length - 3) return
    if (months.length && i * STEP - months[months.length - 1].x < 3 * STEP) months.pop()
    months.push({ x: i * STEP, name: new Date(`${w[0].date}T12:00:00`).toLocaleDateString(undefined, { month: 'narrow' }) })
  })
  const label = `${inYear.length} ${inYear.length === 1 ? 'practice' : 'practices'} on ${days} ${days === 1 ? 'day' : 'days'} in the past year`
  return (
    <figure className={c.year}>
      <svg viewBox={`0 0 ${weeks.length * STEP} ${7 * STEP + 24}`} role="img" aria-label={label}>
        {weeks.map((w, x) => w.map((d, y) => (d.future ? null : (
          <circle key={d.date} cx={x * STEP + STEP / 2} cy={y * STEP + STEP / 2} r={RADIUS[d.depth]} data-depth={d.depth} />
        ))))}
        {months.map((m) => <text key={m.x} x={m.x + 1} y={7 * STEP + 20}>{m.name}</text>)}
      </svg>
      <figcaption>{label}. A larger dot is a longer day.</figcaption>
    </figure>
  )
}
