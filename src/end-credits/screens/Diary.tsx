import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { hours, plural } from '../../shared/words'
import { useSwipePager } from '../../shared/useSwipePager'
import { lightBy, useLights } from '../app/lights'
import { useDiary } from '../app/state'
import { AddVisit } from '../components/AddVisit'
import { Halves } from '../components/bits'
import { Evening } from '../components/Evening'
import { Month } from '../components/Month'
import { addMonths, longDay, monthName } from '../lib/days'
import { coming, type Coming } from '../lib/coming'
import { byDay, ENOUGH, timeOfAll } from '../lib/view'
import styles from '../styles'

/** The diary a month at a time, or a whole year looked back on (Year.tsx). */
export const SPANS = [{ id: 'month', name: 'Months' }, { id: 'year', name: 'Years' }] as const
export const asMonth = (id: string): string | null => (/^\d{4}-(0[1-9]|1[0-2])$/.test(id) ? id : null)
const ALL = 'all'
/**
 * The calendar, a month at a time, and with it the day you are on, and only that one: today, until you press another, and in
 * another month the first that has something. The whole month is there to be asked for, from its first day to its last.
 */
export function Diary({ month, turn, years, open }: { month: string; turn: (month: string) => void; years: () => void; open: (id: string) => void }) {
  const { seen, items, today } = useDiary()
  const lights = useLights()
  const [chosen, setChosen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const days = useMemo(() => byDay(seen), [seen])
  const soon = useMemo(() => { const m = new Map<string, Coming[]>(); for (const c of coming(items, today)) m.set(c.day, [...(m.get(c.day) ?? []), c]); return m }, [items, today])
  const here = useMemo(() => [...days].filter(([d]) => d.startsWith(month)), [days, month])
  const some = useMemo(() => [...new Set([...here.map(([d]) => d), ...[...soon.keys()].filter((d) => d.startsWith(month))])].sort(), [here, soon, month])
  const whole = chosen === ALL && some.length > 0
  const day = chosen?.startsWith(month) ? chosen : today.startsWith(month) ? today : some[0] ?? null
  const all = here.flatMap(([, s]) => s)
  const first = seen[0]?.day.slice(0, 7) ?? today.slice(0, 7)
  const end = [today, ...soon.keys()].sort().at(-1)!
  const [before, after] = [month > first ? addMonths(month, -1) : null, month < end.slice(0, 7) ? addMonths(month, 1) : null]
  const [films, eps] = [all.filter((s) => s.t.kind === 'film').length, all.filter((s) => s.t.kind === 'series').length]
  const { secs, known } = timeOfAll(all)
  const lit = ((!whole && day && days.get(day)) || all.slice(-1))[0]?.t
  useEffect(() => { lightBy(lit) }, [lit, lights])
  const swipe = useSwipePager({ onPrev: before ? () => turn(before) : null, onNext: after ? () => turn(after) : null, disabled: adding })
  const choose = (d: string) => { setChosen(d); if (!d.startsWith(month)) turn(d.slice(0, 7)) }
  const shown = whole ? some : day && some.includes(day) ? [day] : []
  // From a day with nothing, the nearest one before it that has something.
  const near = day && !shown.length ? [...days.keys()].filter((d) => d < day).at(-1) : undefined
  return (
    <>
      <div className={styles.head}><h1 className={styles.title}>Diary</h1><button type="button" className={styles.small} onClick={() => setAdding(true)}><Plus size={16} aria-hidden /> Add one</button></div>
      <Halves of={SPANS} at="month" turn={years} label="How much at once" />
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
            <Month month={month} days={days} soon={soon} chosen={whole ? null : day} choose={choose} today={today} last={end} />
          </div>
          <p className={styles.legend} aria-hidden="true">{films > 0 && <span><i data-kind="film" /> film</span>}{eps > 0 && <span><i data-kind="series" /> series</span>}{[...soon.keys()].some((d) => d.startsWith(month)) && <span><i data-kind="soon" /> comes out</span>}</p>
        </div>
        <div className={styles.evenings}>
          {shown.map((d) => <Evening key={d} day={d} of={days.get(d) ?? []} soon={soon.get(d)} today={today} open={open} />)}
          {day && !shown.length && <Evening day={day} of={[]} today={today} open={open}><p className={styles.quiet}>{day > today ? 'Still to come.' : <>Nothing in your diary. <button type="button" className={styles.link} onClick={() => setAdding(true)}>Add something</button>{near && <>, or see <button type="button" className={styles.link} onClick={() => choose(near)}>{longDay(near)}</button>, the last one before it</>}.</>}</p></Evening>}
          {(whole || some.some((d) => d !== day)) && <button type="button" className={styles.link} onClick={() => setChosen(whole ? null : ALL)}>{whole ? 'Show one day' : 'Show the whole month'}</button>}
        </div>
      </div>
      {adding && <AddVisit day={!whole && day && day <= today ? day : undefined} close={() => setAdding(false)} open={open} />}
    </>
  )
}
