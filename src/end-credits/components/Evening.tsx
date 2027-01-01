import type { ReactNode } from 'react'
import { MapPin } from 'lucide-react'
import { dayWords } from '../../shared/words'
import type { Coming } from '../lib/coming'
import { longDay, timeOf } from '../lib/days'
import { inEvenings, runOf, type Seen } from '../lib/view'
import { Poster } from './Poster'
import styles from '../styles'

/** One day, and what you watched on it: a film a line, and episodes that follow one another on one. Then what comes out on it. */
export function Evening({ day, of, soon = [], today, open, children }: { day: string; of: Seen[]; soon?: Coming[]; today: string; children?: ReactNode; open: (id: string) => void }) {
  const near = dayWords(day, today)
  return (
    <section className={styles.evening}>
      <h3>{/^\d/.test(near) && !near.endsWith('ago') ? longDay(day) : <>{near[0].toUpperCase()}{near.slice(1)}<small>{longDay(day)}</small></>}</h3>
      <ul>
        {inEvenings(of).map(({ t, of: o }) => {
          const where = o.find((s) => s.v.where)?.v.where
          const at = timeOf(o.find((s) => timeOf(s.v.at))?.v.at ?? '')
          const app = o.filter((s) => s.v.by === 'app').map((s) => s.v)
          const when = at || (o.some((s) => s.v.about && s.v.by !== 'app') ? 'Date approximate' : '')
          const eps = runOf(o.map((s) => s.v))
          return (
            <li key={t.id}>
              <button type="button" className={styles.saw} onClick={() => open(t.id)} data-title={t.id}>
                <Poster title={t} />
                <span><b>{t.title}</b><span>{eps || ['Movie', t.year].filter(Boolean).join(', ')}{o.length === 1 && o[0].v.name ? `, “${o[0].v.name}”` : ''}</span>
                  {(where || when || app.length > 0) && <small>{where ? <><MapPin size={14} aria-hidden /> {where}</> : when}{app.length > 0 && `${where || when ? '. ' : ''}${runOf(app)} filled in`}</small>}</span>
              </button>
            </li>
          )
        })}
        {soon.map((c) => <li key={`${c.t.id} ${c.ep}`}><button type="button" className={styles.soon} onClick={() => open(c.t.id)}><b>{c.t.title}</b> {c.ep}, upcoming</button></li>)}
      </ul>
      {children}
    </section>
  )
}
