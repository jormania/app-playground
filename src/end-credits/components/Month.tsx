import type { CSSProperties } from 'react'
import { longDay, weeksOf } from '../lib/days'
import { inEvenings, runOf, type Seen } from '../lib/view'
import { list } from '../../shared/words'
import { colourOf } from '../app/lights'
import { Poster } from './Poster'
import styles from '../styles'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const eveningWords = (of: Seen[]) => list(inEvenings(of).map(({ t, of: o }) => [t.title, runOf(o.map((s) => s.v))].filter(Boolean).join(' ')))
/** A month as a calendar: on each day the posters of what you watched, and on a small screen a light for each. */
export function Month({ month, days, chosen, choose, today }: { month: string; days: Map<string, Seen[]>; chosen: string | null; choose: (day: string | null) => void; today: string }) {
  return (
    <div className={styles.month} role="group" aria-label="Days of the month">
      <div className={styles.week} aria-hidden="true">{DAYS.map((d) => <span key={d}>{d}</span>)}</div>
      {weeksOf(month).map((w, i) => (
        <div key={i} className={styles.week}>
          {w.map((day, k) => {
            if (!day) return <span key={k} />
            const of = days.get(day) ?? []
            const what = inEvenings(of)
            return (
              <button key={day} type="button" className={styles.day} data-today={day === today || undefined} data-lit={of.length > 0 || undefined} disabled={!of.length} aria-pressed={chosen === day} aria-label={`${longDay(day)}${of.length ? `: ${eveningWords(of)}` : ', nothing'}`} title={of.length ? eveningWords(of) : undefined} onClick={() => choose(chosen === day ? null : day)}>
                <b>{Number(day.slice(8))}</b>
                <span className={styles.dayPosters}>{what.slice(0, 3).map(({ t }) => <Poster key={t.id} title={t} shared />)}</span>
                <span className={styles.dayLights}>{what.slice(0, 4).map(({ t }) => <i key={t.id} style={{ background: colourOf(t) } as CSSProperties} />)}</span>
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
