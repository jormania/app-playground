import type { PracticeEntry } from '../domain/types'
import { thisWeek } from '../lib/practice'
import { weekRing } from '../lib/today'
import { weekDays } from '../lib/rhythm'
import c from './rhythm.module.css'

const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const dayName = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long' })

/** This week, Monday to Sunday: a dot a day, larger the longer you practised, and the minutes so far. */
export function WeekDots({ history, today, target, href, lit }: {
  history: PracticeEntry[]
  today: string
  target?: number
  href?: string
  /** A date just practised: its dot opens as you watch. */
  lit?: string
}) {
  const days = weekDays(history, today)
  const sessions = thisWeek(history, today).length
  const minutes = days.reduce((t, d) => t + d.minutes, 0)
  const { label } = weekRing(minutes, target)
  const Tag = href ? 'a' : 'div'
  return (
    <Tag {...(href ? { href } : { role: 'img' })} className={c.week}
      aria-label={`This week: ${sessions} ${sessions === 1 ? 'practice' : 'practices'}, ${label}`}>
      <span className={c.weekHead} aria-hidden="true">This week <span>{label}</span></span>
      <span className={c.weekRow} aria-hidden="true">
        {days.map((d, i) => (
          <span key={d.date} className={c.day} data-today={d.date === today || undefined} title={d.minutes ? `${dayName(d.date)}, ${d.minutes} min` : undefined}>
            <i data-depth={d.depth} data-lit={d.date === lit || undefined} />
            {DOW[i]}
          </span>
        ))}
      </span>
    </Tag>
  )
}
