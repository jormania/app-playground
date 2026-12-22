import type { PracticeEntry } from '../domain/types'
import { cx } from '../../ds/lib/cx'
import { thisWeek } from '../lib/practice'
import { weekRing } from '../lib/today'
import { weekCloth } from '../lib/weave'
import c from './cloth.module.css'

const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const dayName = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long' })

/**
 * This week, Monday to Sunday, as one length of cloth: a day is dyed deeper the
 * longer you practised. The thread under it is your weekly goal.
 */
export function WeekCloth({ history, today, target, href, lit }: {
  history: PracticeEntry[]
  today: string
  target?: number
  href?: string
  /** A date whose band has just been woven in: it takes its colour as you watch. */
  lit?: string
}) {
  const days = weekCloth(history, today)
  const sessions = thisWeek(history, today).length
  const minutes = days.reduce((t, d) => t + d.minutes, 0)
  const { frac, label } = weekRing(minutes, target)
  const Tag = href ? 'a' : 'div'
  return (
    <Tag {...(href ? { href } : { role: 'img' })} className={c.week}
      aria-label={`This week: ${sessions} ${sessions === 1 ? 'practice' : 'practices'}, ${label}`}>
      <span className={c.weekHead} aria-hidden="true">
        <span>This week</span>
        <span><strong>{minutes}</strong>{target ? ` of ${target} min` : ' min'}</span>
      </span>
      <span className={cx(c.weekBand, c.dye_sage)} aria-hidden="true">
        {days.map((d) => (
          <i key={d.date} data-depth={d.depth} data-lit={d.date === lit || undefined} title={d.minutes ? `${dayName(d.date)}, ${d.minutes} min` : undefined} />
        ))}
      </span>
      {target ? <span className={c.goal} aria-hidden="true"><i style={{ width: `${frac * 100}%` }} /></span> : null}
      <span className={c.weekDays} aria-hidden="true">
        {days.map((d, i) => <span key={d.date} data-today={d.date === today || undefined}>{DOW[i]}</span>)}
      </span>
    </Tag>
  )
}
