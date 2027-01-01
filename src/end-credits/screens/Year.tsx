import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { CalendarDays, Film, ListVideo, MapPin, Sparkles } from 'lucide-react'
import { Levels } from '../../collection/Levels'
import { dayWords, plural } from '../../shared/words'
import { lightBy, useLights } from '../app/lights'
import { useDiary } from '../app/state'
import { Figures, FirstFew, Halves, Panel, PosterCard } from '../components/bits'
import { eveningWords } from '../components/Month'
import { daysIn, longDay, monthName } from '../lib/days'
import type { Filter } from '../lib/view'
import { reviewOf, yearsOf } from '../lib/year'
import styles from '../styles'

const two = (n: number) => String(n).padStart(2, '0')
/** One year, looked back on: the numbers, every evening as a light, what stands out, the films, the series. */
export function Year({ year: asked, turn, open, browse }: { year: string; turn: (y: string) => void; open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { seen, items, today } = useDiary()
  const years = useMemo(() => yearsOf(seen), [seen])
  // In the first weeks of January the year to look back on is the one that has ended.
  const usual = today.slice(5) < '02-01' && years.includes(String(Number(today.slice(0, 4)) - 1)) ? String(Number(today.slice(0, 4)) - 1) : years[0]
  const year = years.includes(asked) ? asked : usual
  const r = useMemo(() => (year ? reviewOf(seen, items, year, today) : null), [seen, items, year, today])
  const [day, setDay] = useState<string | null>(null)
  const lights = useLights()
  const top = r?.films.at(-1)?.t ?? r?.series[0]?.t
  useEffect(() => { lightBy(top) }, [top, lights])
  if (!r || !year) return <><h1 className={styles.title}>Year</h1><p className={styles.empty}>Once there’s something in your diary, you can look back on the year here.</p></>
  const dropped = items.filter((i) => i.state === 'dropped' && (i.last ?? i.t.left?.at ?? '').startsWith(year))
  const most = Math.max(...[...r.days.values()].map((d) => d.length))
  const picked = day?.startsWith(year) ? r.days.get(day) : undefined
  const films = [...r.films].reverse()
  return (
    <>
      <h1 className={styles.title}>{year}</h1>
      {years.length > 1 && <Halves of={years.map((y) => ({ id: y, name: y }))} at={year} turn={(y) => { setDay(null); turn(y) }} label="Which year" />}
      {!r.whole && <p className={styles.quiet}>{r.from > `${year}-01-01` ? `Your diary begins on ${longDay(r.from)}, so this is only part of the year.` : 'The year so far.'}</p>}
      <Figures of={r.figures} />
      <Panel title="Every evening" icon={CalendarDays}>
        <div className={styles.yearDays} role="group" aria-label={`Every day of ${year}`}>
          {Array.from({ length: 12 }, (_, m) => `${year}-${two(m + 1)}`).map((m) => (
            <div key={m}>
              <a href={`#/diary/${m}`} aria-label={`${monthName(m)} in the diary`}>{monthName(m, 'short').slice(0, 3)}</a>
              {Array.from({ length: daysIn(m) }, (_, d) => `${m}-${two(d + 1)}`).map((d) => {
                const of = r.days.get(d)
                return of ? <button key={d} type="button" data-on={day === d || undefined} style={{ '--part': (0.4 + 0.6 * (of.length / most)).toFixed(2) } as CSSProperties} aria-label={`${longDay(d)}: ${eveningWords(of)}`} title={`${longDay(d)}\n${eveningWords(of)}`} onClick={() => setDay(day === d ? null : d)} /> : <i key={d} data-out={d < r.from || d > r.to || undefined} />
              })}
            </div>
          ))}
        </div>
        <p className={styles.quiet} role="status">{picked ? <><b>{longDay(day!)}.</b> {eveningWords(picked)}.</> : 'A light is a day you watched something, brighter the more you watched. Press one to see what.'}</p>
      </Panel>
      {r.says.length > 0 && <Panel title="What stands out" icon={Sparkles}><ul className={styles.says}>{r.says.map((s) => <li key={s}>{s}</li>)}</ul></Panel>}
      {films.length > 0 && <Panel title="Films" icon={Film} count={films.length}><FirstFew of={films} first={18} what="films">{(some) => <ul className={styles.posters}>{some.map((s) => <li key={s.v.id}><PosterCard title={s.t} open={open} under={<>{dayWords(s.day, `${Number(year) + 1}-06-01`).replace(` ${year}`, '')}{s.v.where && <>, {s.v.where}</>}</>} /></li>)}</ul>}</FirstFew></Panel>}
      {r.series.length > 0 && (
        <Panel title="Series" icon={ListVideo} count={r.series.length}>
          {r.ended.length > 0 && <p className={styles.quiet}>You came to the end of {r.ended.length === 1 ? 'one' : r.ended.length}: {r.ended.map((i) => i.t.title).join(', ')}.</p>}
          <FirstFew of={r.series} first={12} what="series">{(some) => <Levels wide most={r.series[0].n} of={some.map((s) => ({ id: s.t.id, name: s.t.title, n: s.n, aloud: plural(s.n, 'episode') }))} go={open} />}</FirstFew>
        </Panel>
      )}
      {r.places.length > 0 && <Panel title="Out of the house" icon={MapPin}><Levels wide of={r.places.map((p) => ({ id: p.where, name: p.where, n: p.n, aloud: plural(p.n, 'time') }))} go={(where) => browse({ where })} /></Panel>}
      {dropped.length > 0 && <Panel title="Dropped" count={dropped.length}><ul className={styles.posters}>{dropped.map((i) => <li key={i.t.id}><PosterCard title={i.t} open={open} part={i.part} /></li>)}</ul></Panel>}
    </>
  )
}
