import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { ChevronLeft, ChevronRight, CalendarDays, Clapperboard, Clock, Film, Globe, ListVideo, MapPin, Shapes, Sparkles, Users } from 'lucide-react'
import { Levels } from '../../collection/Levels'
import { dayWords, hours, list, plural } from '../../shared/words'
import { lightBy, useLights } from '../app/lights'
import { useDiary } from '../app/state'
import { Columns } from '../components/Columns'
import { Figures, FirstFew, Halves, Panel, PosterCard } from '../components/bits'
import { eveningWords } from '../components/Month'
import { SPANS } from './Diary'
import { daysIn, longDay, monthName } from '../lib/days'
import type { Filter, Seen } from '../lib/view'
import { ALL, byHour, byMonth, byWeekday, countriesOf, genresOf, lookedUp, only, peopleOf, reviewOf, yearsOf, type Count, type Of } from '../lib/year'
import styles from '../styles'

const two = (n: number) => String(n).padStart(2, '0')
const KINDS: { id: Of; name: string }[] = [{ id: 'everything', name: 'Everything' }, { id: 'film', name: 'Films' }, { id: 'series', name: 'Series' }]
/** One year, or all of them, looked back on: the numbers, every evening as a light, when, what kind, by whom, then the films and the series. */
export function Year({ year: asked, turn, months, open, browse }: { year: string; turn: (y: string) => void; months: () => void; open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { seen, items, today } = useDiary()
  const years = useMemo(() => yearsOf(seen), [seen])
  // In the first weeks of January the year to look back on is the one that has ended.
  const usual = today.slice(5) < '02-01' && years.includes(String(Number(today.slice(0, 4)) - 1)) ? String(Number(today.slice(0, 4)) - 1) : years[0]
  const year = years.includes(asked) || (asked === ALL && years.length > 1) ? asked : usual
  const ever = year === ALL
  const go = (y: string) => { setDay(null); turn(y) }
  // The latest first.
  const [after, before] = year ? [years[years.indexOf(year) - 1], years[years.indexOf(year) + 1]] : []
  const r = useMemo(() => (year ? reviewOf(seen, items, year, today) : null), [seen, items, year, today])
  const [day, setDay] = useState<string | null>(null)
  const [of, setOf] = useState<Of>('everything')
  const lights = useLights()
  const top = r?.films.at(-1)?.t ?? r?.series[0]?.t
  useEffect(() => { lightBy(top) }, [top, lights])
  const head = <><div className={styles.head}><h1 className={styles.title}>Diary</h1></div><Halves of={SPANS} at="year" turn={months} label="How much at once" /></>
  if (!r || !year) return <>{head}<p className={styles.empty}>Once there’s something in your diary, you can look back on the year here.</p></>
  const dropped = items.filter((i) => i.state === 'dropped' && (ever || (i.last ?? i.t.left?.at ?? '').startsWith(year)))
  const most = Math.max(...[...r.days.values()].map((d) => d.length))
  const picked = day && (ever || day.startsWith(year)) ? r.days.get(day) : undefined
  const films = [...r.films].reverse()
  const some = only(r.seen, of)
  const both = r.films.length > 0 && r.episodes > 0
  const near = `${Number(r.to.slice(0, 4)) + 1}-06-01`
  const on = (s: Seen) => { const w = dayWords(s.day, near); return ever ? w : w.replace(` ${year}`, '') }
  return (
    <>
      {head}
      <div className={styles.monthHead}>
        <h2 aria-live="polite">{ever ? 'All the years' : year}</h2>
        {years.length > 1 && <nav aria-label="Years">
          <button type="button" className={styles.small} onClick={() => go(ever ? usual! : ALL)}>{ever ? `Only ${usual}` : 'All of them'}</button>
          {!ever && <><button type="button" className={styles.icon} aria-label="The year before" title="The year before" disabled={!before} onClick={() => before && go(before)}><ChevronLeft size={22} aria-hidden /></button>
            <button type="button" className={styles.icon} aria-label="The next year" title="The next year" disabled={!after} onClick={() => after && go(after)}><ChevronRight size={22} aria-hidden /></button></>}
        </nav>}
      </div>
      {!r.whole && <p className={styles.quiet}>{ever ? `Since ${longDay(r.from)} ${r.from.slice(0, 4)}, when your diary begins.` : r.from > `${year}-01-01` ? `Your diary begins on ${longDay(r.from)}, so this is only part of the year.` : 'The year so far.'}</p>}
      <Figures of={r.figures} />
      {!ever && <Panel title="Every evening" icon={CalendarDays}>
        <div className={styles.yearDays} role="group" aria-label={`Every day of ${year}`}>
          {Array.from({ length: 12 }, (_, m) => `${year}-${two(m + 1)}`).map((m) => (
            <div key={m}>
              <a href={`#/diary/${m}`} aria-label={`${monthName(m)} in the diary`}>{monthName(m, 'short').slice(0, 3)}</a>
              {Array.from({ length: daysIn(m) }, (_, d) => `${m}-${two(d + 1)}`).map((d) => {
                const what = r.days.get(d)
                return what ? <button key={d} type="button" data-on={day === d || undefined} style={{ '--part': (0.4 + 0.6 * (what.length / most)).toFixed(2) } as CSSProperties} aria-label={`${longDay(d)}: ${eveningWords(what)}`} title={`${longDay(d)}\n${eveningWords(what)}`} onClick={() => setDay(day === d ? null : d)} /> : <i key={d} data-out={d < r.from || d > r.to || undefined} />
              })}
            </div>
          ))}
        </div>
        <p className={styles.quiet} role="status">{picked ? <><b>{longDay(day!)}.</b> {eveningWords(picked)}.</> : 'A light is a day you watched something, brighter the more you watched. Press one to see what.'}</p>
      </Panel>}
      {r.says.length > 0 && <Panel title="What stands out" icon={Sparkles}><ul className={styles.says}>{r.says.map((s) => <li key={s}>{s}</li>)}</ul></Panel>}
      {r.first && r.last && r.first !== r.last && (
        <Panel title="The first and the last" icon={Clapperboard}>
          <ul className={styles.posters}>{[r.first, r.last].map((s) => <li key={s.v.id}><PosterCard title={s.t} open={open} under={<>{s.t.kind === 'series' && <>{eveningWords([s]).slice(s.t.title.length + 1)}, </>}{on(s)}</>} /></li>)}</ul>
        </Panel>
      )}
      {r.seen.length >= 10 && <section className={styles.ways}>
        {both && <Halves of={KINDS} at={of} turn={setOf} label="What to count" />}
        <When seen={some} year={year} from={r.from} to={r.to} />
        <Kinds seen={some} browse={browse} />
      </section>}
      {films.length > 0 && <Panel title="Films" icon={Film} count={films.length}><FirstFew of={films} first={18} what="films">{(few) => <ul className={styles.posters}>{few.map((s) => <li key={s.v.id}><PosterCard title={s.t} open={open} under={<>{on(s)}{s.v.where && <>, {s.v.where}</>}</>} /></li>)}</ul>}</FirstFew></Panel>}
      {r.series.length > 0 && (
        <Panel title="Series" icon={ListVideo} count={r.series.length}>
          {r.ended.length > 0 && <p className={styles.quiet}>You came to the end of {r.ended.length === 1 ? 'one' : r.ended.length}: {list(r.ended.map((i) => i.t.title))}.</p>}
          <FirstFew of={r.series} first={12} what="series">{(few) => <Levels wide most={r.series[0].n} of={few.map((s) => ({ id: s.t.id, name: s.t.title, n: s.n, aloud: plural(s.n, 'episode'), note: s.secs ? hours(Math.round(s.secs / 3600) * 3600 || s.secs) : undefined }))} go={open} />}</FirstFew>
        </Panel>
      )}
      {r.places.length > 0 && <Panel title="Out of the house" icon={MapPin}><Levels wide of={r.places.map((p) => ({ id: p.where, name: p.where, n: p.n, aloud: plural(p.n, 'time') }))} go={(where) => browse({ where })} /></Panel>}
      {dropped.length > 0 && <Panel title="Dropped" count={dropped.length}><ul className={styles.posters}>{dropped.map((i) => <li key={i.t.id}><PosterCard title={i.t} open={open} part={i.part} /></li>)}</ul></Panel>}
    </>
  )
}
const said = (c: Count) => (c.n ? `${plural(c.n, 'viewing')}${c.secs ? `, about ${hours(Math.round(c.secs / 3600) * 3600 || c.secs)}` : ''}.` : 'Nothing.')
/** By month, by day of the week, by hour. */
function When({ seen, year, from, to }: { seen: Seen[]; year: string; from: string; to: string }) {
  const cols = (of: (Count & { name: string; long: string })[]) => of.map((c) => ({ ...c, says: said(c) }))
  const [months, week, hour] = useMemo(() => [cols(byMonth(seen, year, from, to)), cols(byWeekday(seen)), cols(byHour(seen))], [seen, year, from, to])
  const timed = hour.reduce((n, c) => n + c.n, 0)
  return (
    <Panel title="When you watch" icon={Clock}>
      <div className={styles.charts}>
        <Columns title={/^\d{4}$/.test(months[0]?.name ?? '') ? 'By year' : 'By month'} of={months} tight={months.length > 14} />
        <Columns title="By day of the week" of={week} />
        {timed >= 10 && <Columns title="By hour" of={hour} tight quiet={timed < seen.length ? `For the ${timed} whose time is known.` : undefined} />}
      </div>
    </Panel>
  )
}
/** What kind, from where, and who you kept meeting. Counted in titles, so that one long series doesn't outweigh every film. */
function Kinds({ seen, browse }: { seen: Seen[]; browse: (f: Partial<Filter>) => void }) {
  const { settings, showing } = useDiary()
  const [genres, countries, people, known] = useMemo(() => [genresOf(seen), countriesOf(seen), peopleOf(seen), lookedUp(seen)], [seen])
  if (known < 0.5) return showing === 'mine' && !settings.lookUp ? <p className={styles.quiet}>Genres, countries and people aren’t here because looking titles up is off. <a href="#/settings">Settings</a></p> : null
  const lines = (of: { id: string; n: number; titles: string[] }[]) => of.map((g) => ({ id: g.id, name: g.id, n: g.n, aloud: plural(g.n, 'title') }))
  const met = (of: { id: string; n: number; titles: string[] }[]) => of.map((p) => ({ id: p.id, name: p.id, n: p.n, aloud: plural(p.n, 'title'), under: list(p.titles.slice(0, 3)) + (p.titles.length > 3 ? ' and more' : '') }))
  const go = (query: string) => browse({ query })
  return (
    <>
      {genres.length > 0 && <Panel title="What kind" icon={Shapes}><FirstFew of={lines(genres)} first={8} what="genres">{(few) => <Levels wide most={genres[0].n} of={few} go={(genre) => browse({ genre })} />}</FirstFew></Panel>}
      {countries.length > 1 && <Panel title="Where it was made" icon={Globe}><FirstFew of={lines(countries)} first={8} what="countries">{(few) => <Levels wide most={countries[0].n} of={few} go={go} />}</FirstFew></Panel>}
      {people.by.length + people.cast.length > 0 && <Panel title="Who you kept meeting" icon={Users}>
        {people.by.length > 0 && <><h3>Directing</h3><FirstFew of={met(people.by)} first={6} what="directors">{(few) => <Levels wide most={people.by[0].n} of={few} go={go} />}</FirstFew></>}
        {people.cast.length > 0 && <><h3>On screen</h3><FirstFew of={met(people.cast)} first={8} what="actors">{(few) => <Levels wide most={people.cast[0].n} of={few} go={go} />}</FirstFew></>}
      </Panel>}
    </>
  )
}
