import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { LayoutGrid, List as ListIcon } from 'lucide-react'
import { ShowAs } from '../../collection/bits'
import { FilterBar } from '../../shared/FilterBar'
import { Finding, Found } from '../../shared/Found'
import { foldText } from '../../shared/text'
import { dayWords, plural } from '../../shared/words'
import { keepFor, recall } from '../app/nav'
import { useDiary } from '../app/state'
import { Halves } from '../components/bits'
import { OpenStremio } from '../components/OpenStremio'
import { Poster } from '../components/Poster'
import { Strip } from '../components/Seasons'
import { aheadOf } from '../lib/coming'
import { clockWords } from '../lib/days'
import { epWords } from '../lib/names'
import { everywhere, fitting, lastOn, listOf, onlyMarked, partOf, PARTS, partWay, goingWords, saying, type Part } from '../lib/shelf'
import { NO_FILTER, standing, timesOn, type Filter, type Item, type Sort } from '../lib/view'
import styles from '../styles'

export type Layout = 'posters' | 'lines'
const WAYS = [{ id: 'posters', name: 'As posters', icon: LayoutGrid }, { id: 'lines', name: 'As a list', icon: ListIcon }] as const
/** Stremio's own, in its words. */
const SORTS: Record<Sort, string> = { recent: 'Last watched', title: 'A–Z', back: 'Z–A', most: 'Most watched', watched: 'Watched', unwatched: 'Not watched', year: 'Year' }
const NONE: Record<Part, string> = { all: 'Your Stremio library is empty.', going: 'Nothing in progress.', watched: 'Nothing watched yet.', unwatched: 'You’ve watched everything in your library.', dropped: 'You haven’t dropped anything.' }
/** Drawn at first, and with each stretch of scrolling. */
const STRETCH = 60
/** The episode or the person a search found, where it isn't the title that says so. */
function alsoFound(i: Item, query: string): string {
  const words = foldText(query).split(/\s+/).filter((w) => w.length > 1)
  if (!words.length || words.every((w) => foldText(i.t.title).includes(w))) return ''
  const v = i.viewings.find((x) => x.name && words.some((w) => foldText(x.name).includes(w)))
  if (v) return `${epWords(v.season!, v.episode!)}, ${v.name}`
  // Or whoever is in it, or where it was made.
  const d = i.t.details
  return [...(d?.by ?? []), ...(d?.writers ?? []), ...(d?.cast ?? []), ...(d?.countries ?? [])].find((x) => words.every((w) => foldText(x).includes(w))) ?? ''
}
/** All there is, in the sections Stremio has and the one it hasn't, to search and to filter. */
export function Library({ part: named, turn, filter, setFilter, layout, setLayout, open }: { part: Part; turn: (p: Part) => void; filter: Filter; setFilter: (f: Filter) => void; layout: Layout; setLayout: (l: Layout) => void; open: (id: string) => void }) {
  const { items, today, settings } = useDiary()
  const stocked = useMemo(() => items.some((i) => i.t.stremio?.library), [items])
  const offered = (p: Part) => (p !== 'dropped' || !settings.hideDropped) && (p !== 'all' || stocked)
  const sections = PARTS.filter((p) => offered(p.id))
  const part: Part = offered(named) ? named : stocked ? 'all' : 'going'
  const asked = useDeferredValue(filter)
  const wide = everywhere(asked)
  const shown = useMemo(() => listOf(items, asked, part), [items, asked, part])
  // What is offered is what this section has an answer to. How many there are stands at All, Movies and Series.
  const { asks, filter: fit } = useMemo(() => fitting(items, filter, part), [items, filter, part])
  const kinds = useMemo(() => {
    const many = (kind: Filter['kind']) => listOf(items, { ...asked, kind }, part).length
    return { '': many(''), film: many('film'), series: many('series') }
  }, [items, asked, part])
  const [upTo, setUpTo] = useState(() => { const n = recall('shown'); return typeof n === 'number' && n > STRETCH ? n : STRETCH })
  useEffect(() => { keepFor('shown', upTo) }, [upTo])
  const set = (p: Partial<Filter>) => { setFilter({ ...filter, ...p }); setUpTo(STRETCH) }
  const end = useRef<HTMLDivElement>(null)
  const more = shown.length > upTo
  useEffect(() => {
    if (!more || !end.current) return undefined
    if (typeof IntersectionObserver === 'undefined') { setUpTo(Infinity); return undefined }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setUpTo((n) => n + STRETCH) }, { rootMargin: '900px' })
    io.observe(end.current)
    return () => io.disconnect()
  }, [more, upTo])
  const rows = part === 'going' && !wide
  const narrowed = wide || !!fit.genre || !!fit.where || !!fit.only
  const unwatched = part === 'unwatched' && !wide
  const sortName = (s: Sort) => (s === 'recent' && unwatched ? 'Last added' : SORTS[s])
  return (
    <>
      <h1 className={styles.title}>Library</h1>
      <FromStremio />
      {!wide && <Halves of={sections.map(({ id, name }) => ({ id, name }))} at={part} turn={(p) => { turn(p); setUpTo(STRETCH) }} label="Section" />}
      <FilterBar
        className={styles.filters}
        search={{ value: filter.query, set: (query) => set({ query }), label: 'Search your library', placeholder: 'Title, person, country, your words' }}
        quick={{ label: 'Movies or series', value: filter.kind, options: kinds[''] || filter.kind ? [{ value: '', label: 'All', count: kinds[''] }, { value: 'film', label: 'Movies', count: kinds.film }, { value: 'series', label: 'Series', count: kinds.series }] : [], set: (v) => set({ kind: v as Filter['kind'] }) }}
        fields={[
          { key: 'genre', label: 'Genre', value: fit.genre, set: (genre) => set({ genre }), options: asks.genres.map((value) => ({ value })) },
          { key: 'where', label: 'Where', value: fit.where, set: (where) => set({ where }), options: asks.places.map((value) => ({ value })) },
          ...(asks.again ? [{ key: 'again', label: 'Watched more than once', on: fit.only === 'again', set: (on: boolean) => set({ only: on ? 'again' : '' }) }] : []),
          ...(asks.filled ? [{ key: 'filled', label: 'With episodes filled in', on: fit.only === 'filled', set: (on: boolean) => set({ only: on ? 'filled' : '' }) }] : []),
        ]}
        sort={asks.sorts.length > 1 ? { label: 'Sort by', value: fit.sort, set: (sort) => set({ sort: sort as Sort }), options: asks.sorts.map((value) => ({ value, label: sortName(value) })) } : undefined}
        found={wide ? `${plural(shown.length, 'title')} in the whole library` : undefined} side={rows || !shown.length ? undefined : <ShowAs ways={WAYS} value={layout} set={setLayout} />} clear={() => { setFilter({ ...NO_FILTER, sort: filter.sort }); setUpTo(STRETCH) }}
      />
      <Finding query={asked.query}>
        {!shown.length ? <p className={styles.quiet}>{narrowed ? 'Nothing here matches.' : asked.kind && kinds[''] ? `No ${asked.kind === 'film' ? 'movies' : 'series'} here.` : NONE[part]}</p>
          : rows ? <ul className={styles.rows} data-two="">{shown.slice(0, upTo).map((i) => <Going key={i.t.id} i={i} by={fit.sort} open={open} />)}</ul>
            : <ul className={layout === 'posters' ? styles.posters : styles.lines}>{shown.slice(0, upTo).map((i) => {
              const ep = alsoFound(i, asked.query)
              // In a section its name says most of it already.
              const words = saying(i)
              const said = wide || !['Watched', 'Not watched', 'Dropped'].includes(words) ? words : ''
              const under = lineBy(i, fit.sort, today)
              // What you keep a finished series in the library for.
              const soon = part === 'all' && !wide && i.state !== 'dropped' ? aheadOf(i.t, today)[0] : undefined
              return (
                <li key={i.t.id} className={layout === 'posters' ? styles.withPlay : undefined}>
                  <button type="button" className={layout === 'posters' ? styles.posterCard : styles.line} onClick={() => open(i.t.id)} data-title={i.t.id}>
                    <span className={styles.posterHold}><Poster title={i.t} /></span>
                    <span className={styles.posterWords}><b><Found>{i.t.title}</Found></b>{said && <span>{said}</span>}{under && <small>{under}</small>}{soon && <small>Upcoming: {soon.ep}, {dayWords(soon.day, today, 'short')}</small>}{ep && <small><Found>{ep}</Found></small>}</span>
                  </button>
                  {layout === 'posters' && <i><OpenStremio item={i} on /></i>}
                </li>
              )
            })}</ul>}
      </Finding>
      <div ref={end} />
    </>
  )
}
const capital = (s: string) => s && s[0].toUpperCase() + s.slice(1)
/** When it was on, or came to the library if it never was. Marked by hand, nobody knows when you watched it. */
function whenOf(i: Item, today: string): string {
  const day = onlyMarked(i) ? undefined : lastOn(i)
  return partOf(i) === 'unwatched' ? (i.t.stremio?.added ? `Added ${dayWords(i.t.stremio.added, today, 'short')}` : '') : day ? capital(dayWords(day, today, 'short')) : ''
}
/** The last line says what the list is ordered by, so that the order can be seen to be right. */
const lineBy = (i: Item, sort: Sort, today: string): string => (sort === 'year' ? String(i.t.year ?? 'Year unknown') : sort === 'most' ? (timesOn(i) ? plural(timesOn(i), 'viewing') : '') : whenOf(i, today))
/** How fresh it is, in one line, and the way to ask again. */
function FromStremio() {
  const { showing, linked, online, today, stremio: s, readStremioNow, lookAtStremio } = useDiary()
  useEffect(() => lookAtStremio(), [lookAtStremio])
  if (showing !== 'mine' || !linked) return null
  if (!s.on) return <p className={`${styles.quiet} ${styles.asOf}`}>Stremio isn’t connected on this device. <a href="#/settings">Connect it</a></p>
  const again = <button type="button" className={styles.link} disabled={s.busy || !online} onClick={() => void readStremioNow()}>{s.error ? 'Try again' : 'Update'}</button>
  if (s.error && !s.busy) return <p className={`${styles.warn} ${styles.asOf}`}>{s.error} {again}</p>
  return <p className={`${styles.quiet} ${styles.asOf}`} role="status">{s.busy ? 'Checking Stremio…' : <>{s.at ? `Updated from Stremio ${clockWords(s.at, today)}.` : 'Stremio is connected.'} {again}</>}</p>
}
/** What you're in the middle of: where you are, when that was, and what becomes of it now. */
function Going({ i, by, open }: { i: Item; by: Sort; open: (id: string) => void }) {
  const { today, say, toast } = useDiary()
  const { t } = i
  const far = partWay(i) ?? (t.kind === 'film' ? i.stopped?.percent : undefined)
  const line = goingWords(i)
  const drop = () => { say(t.id, { says: 'dropped' }); toast({ message: `${t.title} is dropped`, actionLabel: 'Undo', onAction: () => say(t.id, { says: t.mine.says }) }) }
  return (
    <li className={`${styles.row} ${styles.going}`}>
      <button type="button" className={styles.rowMain} onClick={() => open(t.id)} data-title={t.id}>
        <Poster title={t} />
        <span><b>{t.title}</b><span>{line}</span>{i.seen > 0 && standing(i) !== line && <span>{standing(i)}</span>}<small>{lineBy(i, by, today)}</small>{far ? <span className={styles.far}><i style={{ width: `${far}%` }} /></span> : i.seasons.length > 0 && <Strip item={i} />}</span>
      </button>
      <div className={styles.rowActs}><OpenStremio item={i} on /><button type="button" className={styles.drop} aria-label={`Drop ${t.title}`} onClick={drop}>Drop</button></div>
    </li>
  )
}
