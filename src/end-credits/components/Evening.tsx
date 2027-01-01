import { MapPin } from 'lucide-react'
import { dayWords } from '../../shared/words'
import { longDay, timeOf } from '../lib/days'
import { inEvenings, runOf, type Seen } from '../lib/view'
import { Poster } from './Poster'
import styles from '../styles'

/** One day, and what you watched on it: a film a line, and episodes that follow one another on one. */
export function Evening({ day, of, today, open }: { day: string; of: Seen[]; today: string; open: (id: string) => void }) {
  const near = dayWords(day, today)
  return (
    <section className={styles.evening}>
      <h3>{/^\d/.test(near) && !near.endsWith('ago') ? longDay(day) : <>{near[0].toUpperCase()}{near.slice(1)}<small>{longDay(day)}</small></>}</h3>
      <ul>
        {inEvenings(of).map(({ t, of: o }) => {
          const where = o.find((s) => s.v.where)?.v.where
          const last = timeOf(o.at(-1)!.v.at)
          const eps = runOf(o.map((s) => s.v))
          return (
            <li key={t.id}>
              <button type="button" className={styles.saw} onClick={() => open(t.id)} data-title={t.id}>
                <Poster title={t} />
                <span><b>{t.title}</b><span>{eps || ['Film', t.year].filter(Boolean).join(', ')}{o.length === 1 && o[0].v.name ? `, “${o[0].v.name}”` : ''}</span>
                  {(where || last || o.some((s) => s.v.about)) && <small>{where ? <><MapPin size={14} aria-hidden /> {where}</> : last ? (o.some((s) => s.v.about) ? `The last ended at ${last}, the rest around this day` : `Ended at ${last}`) : 'Around this day'}</small>}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
