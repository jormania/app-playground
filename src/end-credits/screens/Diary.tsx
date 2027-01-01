import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { hours, plural } from '../../shared/words'
import { lightBy, useLights } from '../app/lights'
import { useDiary } from '../app/state'
import { AddVisit } from '../components/AddVisit'
import { Evening } from '../components/Evening'
import { Month } from '../components/Month'
import { addMonths, monthName } from '../lib/days'
import { byDay, ENOUGH, timeOfAll } from '../lib/view'
import styles from '../styles'

export const asMonth = (id: string): string | null => (/^\d{4}-(0[1-9]|1[0-2])$/.test(id) ? id : null)
/** The calendar, a month at a time, and under it each evening, the latest first. */
export function Diary({ month, turn, open }: { month: string; turn: (month: string) => void; open: (id: string) => void }) {
  const { seen, today } = useDiary()
  const lights = useLights()
  const [picked, setPicked] = useState<{ month: string; day: string } | null>(null)
  const [adding, setAdding] = useState(false)
  const chosen = picked?.month === month ? picked.day : null
  const days = useMemo(() => byDay(seen), [seen])
  const here = useMemo(() => [...days].filter(([d]) => d.startsWith(month)).reverse(), [days, month])
  const all = here.flatMap(([, s]) => s)
  const first = seen[0]?.day.slice(0, 7) ?? today.slice(0, 7)
  const [films, eps] = [all.filter((s) => s.t.kind === 'film').length, all.filter((s) => s.t.kind === 'series').length]
  const { secs, known } = timeOfAll(all)
  const lit = (chosen ? days.get(chosen) : all.slice(0, 1))?.[0]?.t
  useEffect(() => { lightBy(lit) }, [lit, lights])
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('[role="dialog"]') || (e.target as HTMLElement)?.closest?.('input, textarea, select')) return
      if (e.key === 'ArrowLeft' && month > first) turn(addMonths(month, -1))
      if (e.key === 'ArrowRight' && month < today.slice(0, 7)) turn(addMonths(month, 1))
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [month, first, today, turn])
  return (
    <>
      <div className={styles.head}><h1 className={styles.title}>Diary</h1><button type="button" className={styles.small} onClick={() => setAdding(true)}><Plus size={16} aria-hidden /> Add one</button></div>
      <div className={styles.monthHead}>
        <h2 aria-live="polite">{monthName(month)}</h2>
        <nav aria-label="Months">
          {month !== today.slice(0, 7) && <button type="button" className={styles.small} onClick={() => turn(today.slice(0, 7))}>This month</button>}
          <button type="button" className={styles.icon} aria-label="The month before" title="The month before" disabled={month <= first} onClick={() => turn(addMonths(month, -1))}><ChevronLeft size={22} aria-hidden /></button>
          <button type="button" className={styles.icon} aria-label="The next month" title="The next month" disabled={month >= today.slice(0, 7)} onClick={() => turn(addMonths(month, 1))}><ChevronRight size={22} aria-hidden /></button>
        </nav>
      </div>
      <p className={styles.quiet}>{all.length ? `${[films && plural(films, 'film'), eps && plural(eps, 'episode')].filter(Boolean).join(' and ')}, on ${plural(here.length, 'day')}${known >= all.length * ENOUGH ? `. About ${hours(Math.round(secs / 3600) * 3600)}` : ''}.` : 'Nothing in the diary for this month.'}</p>
      <Month month={month} days={days} chosen={chosen} choose={(d) => setPicked(d ? { month, day: d } : null)} today={today} />
      {chosen && <p className={styles.quiet} data-over="">Only this day. <button type="button" className={styles.link} onClick={() => setPicked(null)}>Show the whole month</button></p>}
      <div className={styles.evenings}>{here.filter(([d]) => !chosen || d === chosen).map(([d, of]) => <Evening key={d} day={d} of={of} today={today} open={open} />)}</div>
      {adding && <AddVisit day={chosen ?? undefined} close={() => setAdding(false)} open={open} />}
    </>
  )
}
