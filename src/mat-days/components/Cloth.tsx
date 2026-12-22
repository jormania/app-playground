import type { PracticeEntry, SeriesDef } from '../domain/types'
import { cx } from '../../ds/lib/cx'
import { clothOf, matBands, yearCloth, type ClothDay } from '../lib/weave'
import c from './cloth.module.css'

const none = { has: () => false }

/**
 * A series as its own mat, unrolled a day at a time: a woven band for each day
 * practised, an undyed one for a day skipped or passed over, the roll at where
 * you are, and the floor still to cover. The roll gets thinner as it goes.
 */
export function Mat({ def, done, skipped = none, size = 'md' }: {
  def: SeriesDef
  done: { has(day: number): boolean; size: number }
  skipped?: { has(day: number): boolean }
  size?: 'sm' | 'md'
}) {
  const { dye, weave } = clothOf(def)
  const { bands, left } = matBands(def.length, done, skipped)
  return (
    <span className={cx(c.mat, c[size], c[`dye_${dye}`])} role="progressbar"
      aria-valuemin={0} aria-valuemax={def.length} aria-valuenow={done.size} aria-label={`${done.size} of ${def.length} done`}>
      {bands.length > 0 && (
        <span className={cx(c.cloth, c[`w_${weave}`])} style={{ flexGrow: bands.length }}>
          {bands.map((b, i) => <i key={i} data-band={b} />)}
        </span>
      )}
      {left > 0 && <span className={c.roll} style={{ width: `${10 + Math.round((left / def.length) * 14)}px` }} />}
      {left > 0 && <span className={c.floor} style={{ flexGrow: left }}>{Array.from({ length: left }, (_, i) => <i key={i} />)}</span>}
    </span>
  )
}

/** The mat still rolled up, seen from its end. */
export function MatRoll({ def, className }: { def: Pick<SeriesDef, 'id'>; className?: string }) {
  const { dye } = clothOf(def)
  return (
    <svg viewBox="0 0 48 48" className={cx(c.rollEnd, c[`dye_${dye}`], className)} aria-hidden="true">
      <ellipse cx="25" cy="43.5" rx="18" ry="2.5" className={c.rollShadow} />
      <circle cx="24" cy="24" r="18.5" className={c.rollFill} />
      <path d="M24 24c1.8-2.6 5.6-1 5.2 2.2-.5 4.3-6.6 5.4-9.4 2-3.9-4.7-.6-11.6 5.4-11.9 7.3-.3 11.7 7.5 8.9 14-2.9 6.9-11.9 8.9-17.8 4.3-7.3-5.6-6.5-17.2 1.1-22.3 4.1-2.7 9.2-3 13.5-1.1" className={c.rollLine} />
    </svg>
  )
}

const CELL = 10
/** Days are taller than they are wide, as a thread is. */
const TALL = 13

/** A year of practice woven together: a thread a week, dyed by the minutes of each day. */
export function YearCloth({ history, today }: { history: PracticeEntry[]; today: string }) {
  const weeks = yearCloth(history, today)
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
    if (months.length && i * CELL - months[months.length - 1].x < 3 * CELL) months.pop()
    months.push({ x: i * CELL, name: new Date(`${w[0].date}T12:00:00`).toLocaleDateString(undefined, { month: 'narrow' }) })
  })
  const label = `${inYear.length} ${inYear.length === 1 ? 'practice' : 'practices'} on ${days} ${days === 1 ? 'day' : 'days'} in the past year`
  return (
    <figure className={c.year}>
      <svg viewBox={`0 0 ${weeks.length * CELL} ${7 * TALL + 24}`} role="img" aria-label={label} className={c.dye_sage}>
        {weeks.map((w, x) => w.map((d: ClothDay, y) => (d.future ? null : (
          <rect key={d.date} x={x * CELL} y={y * TALL} width={CELL} height={TALL} data-depth={d.depth} />
        ))))}
        {/* The warp, over everything, so the days read as one cloth. */}
        {weeks.map((_, x) => <line key={x} x1={x * CELL} x2={x * CELL} y1="0" y2={7 * TALL} />)}
        {months.map((m) => <text key={m.x} x={m.x + 1} y={7 * TALL + 19}>{m.name}</text>)}
      </svg>
      <figcaption>{label}. The deeper the dye, the longer the day.</figcaption>
    </figure>
  )
}
