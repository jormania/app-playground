import { useEffect, useMemo, useRef, type CSSProperties, type KeyboardEvent } from 'react'
import { addDays, addMonths, daysIn, gridOf, longDay } from '../lib/days'
import type { Coming } from '../lib/coming'
import { inEvenings, runOf, type Seen } from '../lib/view'
import { list } from '../../shared/words'
import { colourOf } from '../app/lights'
import styles from '../styles'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MOST = 3
export const eveningWords = (of: Seen[]) => list(inEvenings(of).map(({ t, of: o }) => [t.title, runOf(o.map((s) => s.v))].filter(Boolean).join(' ')))
/**
 * A month in little, after Wanderlist's: today is the one filled day and its week a band, the chosen one is ringed, and a day
 * carries a mark for each title, told apart by shape. A film stands like a poster, a series is a dot, what is still to come an open ring.
 * One day is in the Tab order; the arrows, Home and End, Page Up and Page Down walk from it.
 */
export function Month({ month, days, soon, chosen, choose, today, last }: { month: string; days: Map<string, Seen[]>; soon: Map<string, Coming[]>; chosen: string | null; /** The day, and the month it is in. */ choose: (day: string) => void; today: string; /** The last day that can be chosen. */ last: string }) {
  const weeks = useMemo(() => gridOf(month), [month])
  const grid = useRef<HTMLDivElement>(null)
  const focus = useRef<string | null>(null)
  useEffect(() => { if (!focus.current) return; const el = grid.current?.querySelector<HTMLElement>(`[data-day="${focus.current}"]`); focus.current = null; el?.focus() })
  const tab = chosen?.startsWith(month) ? chosen : today.startsWith(month) ? today : `${month}-01`
  const walk = (e: KeyboardEvent) => {
    const from = (e.target as HTMLElement).dataset?.day
    if (!from) return
    const dow = (new Date(`${from}T12:00:00`).getDay() + 6) % 7
    const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -dow, End: 6 - dow } as Record<string, number>)[e.key]
    const other = e.key === 'PageUp' ? -1 : e.key === 'PageDown' ? 1 : 0
    if (step === undefined && !other) return
    e.preventDefault()
    const m = other ? addMonths(from.slice(0, 7), other) : ''
    const to = other ? `${m}-${String(Math.min(Number(from.slice(8)), daysIn(m))).padStart(2, '0')}` : addDays(from, step)
    if (to > last) return
    focus.current = to
    choose(to)
  }
  return (
    <div className={styles.month} role="group" aria-label="Days of the month">
      <div className={styles.dow} aria-hidden="true">{DAYS.map((d) => <span key={d}>{d}</span>)}</div>
      <div ref={grid} className={styles.grid} onKeyDown={walk}>
        {weeks.flatMap((w) => w.map((day) => {
          const inside = day.startsWith(month)
          const what = inside ? inEvenings(days.get(day) ?? []) : []
          const next = inside ? soon.get(day) ?? [] : []
          const words = [what.length && eveningWords(days.get(day)!), next.length && `${list(next.map((c) => `${c.t.title} ${c.ep}`))} ${next.length === 1 ? 'comes' : 'come'} out`].filter(Boolean).join('. ')
          const marks = [...what.filter((x) => x.t.kind === 'film'), ...what.filter((x) => x.t.kind === 'series')].slice(0, MOST)
          return (
            <button key={day} type="button" data-day={day} className={styles.day} data-out={!inside || undefined} data-week={w.includes(today) || undefined} data-today={day === today || undefined} data-lit={marks.length > 0 || undefined} disabled={day > last}
              aria-pressed={chosen === day} aria-current={day === today ? 'date' : undefined} tabIndex={day === tab ? 0 : -1} aria-label={`${longDay(day)}${day === today ? ', today' : ''}: ${words || 'nothing'}`} title={words || undefined} onClick={() => choose(day)}>
              <b>{Number(day.slice(8))}</b>
              <span aria-hidden="true">{marks.map(({ t }) => <i key={t.id} data-kind={t.kind} style={{ background: colourOf(t) } as CSSProperties} />)}{!marks.length && next.length > 0 && <i data-kind="soon" />}</span>
            </button>
          )
        }))}
      </div>
    </div>
  )
}
