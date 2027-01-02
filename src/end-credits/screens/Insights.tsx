import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { CalendarDays, Clapperboard, Clock, Film, Globe, ListVideo, MapPin, Megaphone, Shapes, Sparkles, Users } from 'lucide-react'
import { Levels } from '../../collection/Levels'
import { FilterBar } from '../../shared/FilterBar'
import { dayWords, hours, list, plural } from '../../shared/words'
import { lightBy, useLights } from '../app/lights'
import { keepFor, recall } from '../app/nav'
import { useDiary } from '../app/state'
import { Columns } from '../components/Columns'
import { Figures, FirstFew, Halves, Panel, PosterCard } from '../components/bits'
import { eveningWords } from '../components/Month'
import { daysIn, longDay, monthName } from '../lib/days'
import type { Filter, Seen } from '../lib/view'
import { ALL, byHour, byMonth, byWeekday, countriesOf, genresOf, lookedUp, only, peopleOf, reviewOf, yearsOf, type Count, type Of } from '../lib/year'
import styles from '../styles'

const two = (n: number) => String(n).padStart(2, '0')
const KINDS: { id: Of; name: string }[] = [{ id: 'everything', name: 'All' }, { id: 'film', name: 'Movies' }, { id: 'series', name: 'Series' }]
const PARTS = [{ id: 'summary', name: 'Summary' }, { id: 'when', name: 'When' }, { id: 'who', name: 'Genres and cast' }, { id: 'titles', name: 'Titles' }] as const
/** One year, or all of them: the numbers and what stands out, when you watch, what kind and by whom, and the titles. */
export function Insights({ year: asked, turn, open, browse }: { year: string; turn: (y: string) => void; open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { seen, items, today } = useDiary()
  const years = useMemo(() => yearsOf(seen), [seen])
  // In the first weeks of January the year to look back on is the one that has ended.
  const usual = today.slice(5) < '02-01' && years.includes(String(Number(today.slice(0, 4)) - 1)) ? String(Number(today.slice(0, 4)) - 1) : years[0]
  const year = years.includes(asked) || (asked === ALL && years.length > 1) ? asked : usual
  const ever = year === ALL
  const go = (y: string) => { setDay(null); turn(y) }
  const r = useMemo(() => (year ? reviewOf(seen, items, year, today) : null), [seen, items, year, today])
  const [day, setDay] = useState<string | null>(null)
  const [of, setOf] = useState<Of>('everything')
  const [asPart, setPart] = useState<unknown>(() => recall('insights'))
  const lights = useLights()
  const top = r?.films.at(-1)?.t ?? r?.series[0]?.t
  useEffect(() => { lightBy(top) }, [top, lights])
  const title = <h1 className={styles.title}>Insights</h1>
  if (!r || !year) return <>{title}<p className={styles.empty}>Once there’s something in your diary, you’ll see here what you watch most, and when.</p></>
  const most = Math.max(...[...r.days.values()].map((d) => d.length))
  const picked = day && (ever || day.startsWith(year)) ? r.days.get(day) : undefined
  const films = [...r.films].reverse()
  const enough = r.seen.length >= 10
  const parts = PARTS.filter((p) => enough || (p.id !== 'when' && p.id !== 'who'))
  const part = parts.find((p) => p.id === asPart)?.id ?? 'summary'
  const some = only(r.seen, of)
  const both = r.films.length > 0 && r.episodes > 0
  const near = `${Number(r.to.slice(0, 4)) + 1}-06-01`
  const on = (s: Seen) => { const w = dayWords(s.day, near); return ever ? w : w.replace(` ${year}`, '') }
  return (
    <>
      {title}
      <Halves of={parts} at={part} turn={(p) => { setPart(p); keepFor('insights', p) }} label="Section" />
      <FilterBar className={styles.years}
        quick={{ label: 'Year', value: year, options: [...years.map((y) => ({ value: y, label: y })), ...(years.length > 1 ? [{ value: ALL, label: 'All years' }] : [])], set: go }} narrowed={false}
        sort={both && (part === 'when' || part === 'who') ? { label: 'Show', value: of, options: KINDS.map((k) => ({ value: k.id, label: k.name })), set: (v) => setOf(v as Of) } : undefined} />
      {part === 'summary' && <>
        {!r.whole && <p className={styles.quiet}>{ever ? `Since ${longDay(r.from)} ${r.from.slice(0, 4)}, when your diary begins.` : r.from > `${year}-01-01` ? `From ${longDay(r.from)}, when your diary begins.` : 'The year so far.'}</p>}
        <Figures of={r.figures} />
        {r.says.length > 0 && <Panel title="Highlights" icon={Sparkles}><ul className={styles.says}>{r.says.map((s) => <li key={s}>{s}</li>)}</ul></Panel>}
        {r.first && r.last && r.first !== r.last && (
          <Panel title={ever ? 'First and latest' : 'First and last of the year'} icon={Clapperboard}>
            <ul className={styles.posters}>{[r.first, r.last].map((s) => <li key={s.v.id}><PosterCard title={s.t} open={open} under={<>{s.t.kind === 'series' && <>{eveningWords([s]).slice(s.t.title.length + 1)}, </>}{on(s)}</>} /></li>)}</ul>
          </Panel>
        )}
      </>}
      {part === 'when' && <>
      {!ever && <Panel title="Day by day" icon={CalendarDays}>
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
        <p className={styles.quiet} role="status">{picked ? <><b>{longDay(day!)}.</b> {eveningWords(picked)}.</> : 'Each light is a day you watched something. Brighter means more. Tap one to see what it was.'}</p>
      </Panel>}
        <When seen={some} year={year} from={r.from} to={r.to} />
        {r.places.length > 0 && <Panel title="Away from home" icon={MapPin}><Levels wide of={r.places.map((p) => ({ id: p.where, name: p.where, n: p.n, aloud: plural(p.n, 'time') }))} go={(where) => browse({ where, wide: true })} /></Panel>}
      </>}
      {part === 'who' && <Kinds seen={some} browse={browse} />}
      {part === 'titles' && <>
      {films.length > 0 && <Panel title="Movies" icon={Film} count={films.length}><FirstFew of={films} first={18} what="movies">{(few) => <ul className={styles.posters}>{few.map((s) => <li key={s.v.id}><PosterCard title={s.t} open={open} under={<>{on(s)}{s.v.where && <>, {s.v.where}</>}</>} /></li>)}</ul>}</FirstFew></Panel>}
      {r.series.length > 0 && (
        <Panel title="Series" icon={ListVideo} count={r.series.length}>
          {r.ended.length > 0 && <p className={styles.quiet}>Finished: {list(r.ended.map((i) => i.t.title))}.</p>}
          <FirstFew of={r.series} first={12} what="series">{(few) => <Levels wide most={r.series[0].n} of={few.map((s) => ({ id: s.t.id, name: s.t.title, n: s.n, aloud: plural(s.n, 'episode'), note: s.secs ? hours(Math.round(s.secs / 3600) * 3600 || s.secs) : undefined }))} go={open} />}</FirstFew>
        </Panel>
      )}
      </>}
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
  if (known < 0.5) return !settings.lookUp && showing === 'mine' ? <p className={styles.quiet}>Genres, countries and people need Look up details, which is off. <a href="#/settings">Settings</a></p> : <p className={styles.quiet}>Most of these titles haven’t been looked up yet. It happens by itself while the app is open.</p>
  const lines = (of: { id: string; n: number; titles: string[] }[]) => of.map((g) => ({ id: g.id, name: g.id, n: g.n, aloud: plural(g.n, 'title') }))
  const met = (of: { id: string; n: number; titles: string[] }[]) => of.map((p) => ({ id: p.id, name: p.id, n: p.n, aloud: plural(p.n, 'title'), under: list(p.titles.slice(0, 3)) + (p.titles.length > 3 ? ' and more' : '') }))
  const go = (query: string) => browse({ query })
  return (
    <>
      {genres.length > 0 && <Panel title="Genres" icon={Shapes}><FirstFew of={lines(genres)} first={8} what="genres">{(few) => <Levels wide most={genres[0].n} of={few} go={(genre) => browse({ genre })} />}</FirstFew></Panel>}
      {countries.length > 1 && <Panel title="Countries" icon={Globe}><FirstFew of={lines(countries)} first={8} what="countries">{(few) => <Levels wide most={countries[0].n} of={few} go={go} />}</FirstFew></Panel>}
      {people.by.length > 0 && <Panel title="Directors" icon={Megaphone}><FirstFew of={met(people.by)} first={6} what="directors">{(few) => <Levels wide most={people.by[0].n} of={few} go={go} />}</FirstFew></Panel>}
      {people.cast.length > 0 && <Panel title="Cast" icon={Users}><FirstFew of={met(people.cast)} first={8} what="actors">{(few) => <Levels wide most={people.cast[0].n} of={few} go={go} />}</FirstFew></Panel>}
    </>
  )
}
