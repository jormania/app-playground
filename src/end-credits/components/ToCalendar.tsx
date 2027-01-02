import { useMemo } from 'react'
import { CalendarArrowDown } from 'lucide-react'
import { foldText } from '../../shared/text'
import { plural } from '../../shared/words'
import { calendarHref, howMany, type Coming } from '../lib/coming'
import styles from '../styles'

/** Upcoming episodes for the calendar you already use: a plain link to a file, as a scripted one can be swallowed on Android. */
export function ToCalendar({ of, name = 'upcoming-episodes', inline }: { of: Coming[]; /** What the file is called. */ name?: string; /** In a sentence, and not as a button. */ inline?: boolean }) {
  const href = useMemo(() => calendarHref(of), [of])
  const n = howMany(of)
  if (!n) return null
  const words = n === 1 ? 'Add to calendar' : `Add ${plural(n, 'episode')} to calendar`
  return <a className={inline ? styles.link : styles.plain} href={href} download={`${foldText(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'upcoming-episodes'}.ics`}>{!inline && <CalendarArrowDown size={18} aria-hidden />}{inline ? words : <span>{words}</span>}</a>
}
