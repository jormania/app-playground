import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { hours, plural } from '../../shared/words'
import { useSwipePager } from '../../shared/useSwipePager'
import { lightBy, useLights } from '../app/lights'
import { useDiary } from '../app/state'
import { AddVisit } from '../components/AddVisit'
import { Evening } from '../components/Evening'
import { Month } from '../components/Month'
import { addMonths, longDay, monthName } from '../lib/days'
import { coming, type Coming } from '../lib/coming'
import { byDay, ENOUGH, timeOfAll } from '../lib/view'
import styles from '../styles'

export const asMonth = (id: string): string | null => (/^\d{4}-(0[1-9]|1[0-2])$/.test(id) ? id : null)
/** The calendar, a month at a time, and with it each evening, the latest first: beside it where there is room, under it on a phone. */
export function Diary({ month, turn, open }: { month: string; turn: (month: string) => void; open: (id: string) => void }) {
  const { seen, items, today } = useDiary()
  const lights = useLights()
  const [chosen, setChosen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const days = useMemo(() => byDay(seen), [seen])
  const soon = useMemo(() => { const m = new Map<string, Coming[]>(); for (const c of coming(items, today)) if (!days.has(c.day)) m.set(c.day, [...(m.get(c.day) ?? []), c]); return m }, [items, today, days])
  const day = chosen?.startsWith(month) ? chosen : null
  const here = useMemo(() => [...days].filter(([d]) => d.startsWith(month)).reverse(), [days, month])
  const all = here.flatMap(([, s]) => s)
  const first = seen[0]?.day.slice(0, 7) ?? today.slice(0, 7)
  const end = [today, ...soon.keys()].sort().at(-1)!
  const [before, after] = [month > first ? addMonths(month, -1) : null, month < end.slice(0, 7) ? addMonths(month, 1) : null]
  const [films, eps] = [all.filter((s) => s.t.kind === 'film').length, all.filter((s) => s.t.kind === 'series').length]
  const { secs, known } = timeOfAll(all)
  const lit = (day ? days.get(day) : all.slice(0, 1))?.[0]?.t
  useEffect(() => { lightBy(lit) }, [lit, lights])
  const swipe = useSwipePager({ onPrev: before ? () => turn(before) : null, onNext: after ? () => turn(after) : null, disabled: adding })
  const choose = (d: string) => { setChosen(d === day ? null : d); if (!d.startsWith(month)) turn(d.slice(0, 7)) }
  const shown = here.filter(([d]) => !day || d === day)
  const next = [...soon].filter(([d]) => (day ? d === day : d.startsWith(month))).sort(([a], [b]) => a.localeCompare(b))
  // From a day with nothing, the nearest one before it that has something.
  const near = day && !shown.length ? [...days.keys()].filter((d) => d < day).at(-1) : undefined
  return (
    <>
      <div className={styles.head}><h1 className={styles.title}>Diary</h1><button type="button" className={styles.small} onClick={() => setAdding(true)}><Plus size={16} aria-hidden /> Add one</button></div>
      <div className={styles.diary}>
        <div className={styles.calendar}>
          <div className={styles.monthHead}>
            <h2 aria-live="polite">{monthName(month)}</h2>
            <nav aria-label="Months">
              {month !== today.slice(0, 7) && <button type="button" className={styles.small} onClick={() => { setChosen(null); turn(today.slice(0, 7)) }}>Today</button>}
              <button type="button" className={styles.icon} aria-label="The month before" title="The month before" disabled={!before} onClick={() => swipe.go('prev')}><ChevronLeft size={22} aria-hidden /></button>
              <button type="button" className={styles.icon} aria-label="The next month" title="The next month" disabled={!after} onClick={() => swipe.go('next')}><ChevronRight size={22} aria-hidden /></button>
            </nav>
          </div>
          <p className={styles.quiet}>{all.length ? `${[films && plural(films, 'film'), eps && plural(eps, 'episode')].filter(Boolean).join(' and ')}, on ${plural(here.length, 'day')}${known >= all.length * ENOUGH ? `. About ${hours(Math.round(secs / 3600) * 3600)}` : ''}.` : month > today.slice(0, 7) ? 'Still to come.' : 'Nothing in the diary for this month.'}</p>
          <div ref={swipe.ref as React.RefObject<HTMLDivElement>} style={{ touchAction: 'pan-y', ...swipe.style }} {...swipe.bind}>
            <Month month={month} days={days} soon={soon} chosen={day} choose={choose} today={today} last={end} />
          </div>
          <p className={styles.legend} aria-hidden="true">{films > 0 && <span><i data-kind="film" /> film</span>}{eps > 0 && <span><i data-kind="series" /> series</span>}{[...soon.keys()].some((d) => d.startsWith(month)) && <span><i data-kind="soon" /> comes out</span>}</p>
        </div>
        <div className={styles.evenings}>
          {day && <p className={styles.quiet} data-over="">Only {longDay(day)}. <button type="button" className={styles.link} onClick={() => setChosen(null)}>Show the whole month</button></p>}
          {next.map(([d, of]) => <section key={`next ${d}`} className={styles.evening}><h3>{longDay(d)}</h3><ul>{of.map((c) => <li key={c.t.id}><button type="button" className={styles.soon} onClick={() => open(c.t.id)}><b>{c.t.title}</b> {c.ep} comes out</button></li>)}</ul></section>)}
          {shown.map(([d, of]) => <Evening key={d} day={d} of={of} today={today} open={open} />)}
          {day && !shown.length && !next.length && <p className={styles.quiet} data-over="">Nothing on this day. <button type="button" className={styles.link} onClick={() => setAdding(true)}>Add something</button>{near && <> or see <button type="button" className={styles.link} onClick={() => choose(near)}>{longDay(near)}</button>, the last one before it</>}.</p>}
        </div>
      </div>
      {adding && <AddVisit day={day && day <= today ? day : undefined} close={() => setAdding(false)} open={open} />}
    </>
  )
}
