import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { LayoutGrid, List as ListIcon } from 'lucide-react'
import { ShowAs } from '../../collection/bits'
import { FilterBar } from '../../shared/FilterBar'
import { Finding, Found } from '../../shared/Found'
import { dayWords, plural } from '../../shared/words'
import { keepFor, recall } from '../app/nav'
import { useDiary } from '../app/state'
import { Poster } from '../components/Poster'
import { epWords } from '../lib/names'
import { foldText } from '../../shared/text'
import { find, genresIn, NO_FILTER, placesOf, standing, STATE_NAME, type Filter, type Item, type Sort, type State } from '../lib/view'
import styles from '../styles'

export type Layout = 'posters' | 'lines'
const WAYS = [{ id: 'posters', name: 'As posters', icon: LayoutGrid }, { id: 'lines', name: 'As a list', icon: ListIcon }] as const
const SORTS: Record<Sort, string> = { recent: 'Last watched', title: 'Title', most: 'Times watched', year: 'Year made' }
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
  return [...(d?.by ?? []), ...(d?.cast ?? []), ...(d?.countries ?? [])].find((x) => words.every((w) => foldText(x).includes(w))) ?? ''
}
/** Everything there is, to search and to filter. */
export function Titles({ filter, setFilter, layout, setLayout, open }: { filter: Filter; setFilter: (f: Filter) => void; layout: Layout; setLayout: (l: Layout) => void; open: (id: string) => void }) {
  const { items, lib, today } = useDiary()
  const asked = useDeferredValue(filter)
  const shown = useMemo(() => find(items, asked), [items, asked])
  const [many, setMany] = useState(() => { const n = recall('shown'); return typeof n === 'number' && n > STRETCH ? n : STRETCH })
  useEffect(() => { keepFor('shown', many) }, [many])
  const set = (p: Partial<Filter>) => { setFilter({ ...filter, ...p }); setMany(STRETCH) }
  const end = useRef<HTMLDivElement>(null)
  const more = shown.length > many
  useEffect(() => {
    if (!more || !end.current) return undefined
    if (typeof IntersectionObserver === 'undefined') { setMany(Infinity); return undefined }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setMany((n) => n + STRETCH) }, { rootMargin: '900px' })
    io.observe(end.current)
    return () => io.disconnect()
  }, [more, many])
  const has = new Set(items.map((i) => i.state))
  const when = (i: Item) => (i.last ? dayWords(i.last, today) : i.t.stremio?.library ? 'on your list at Stremio' : '')
  return (
    <>
      <h1 className={styles.title}>Titles</h1>
      <FilterBar
        className={styles.filters}
        search={{ value: filter.query, set: (query) => set({ query }), label: 'Search your films and series', placeholder: 'Title, person, country, your words' }}
        quick={{ label: 'What', value: filter.kind, options: [{ value: '', label: 'Everything' }, { value: 'film', label: 'Films' }, { value: 'series', label: 'Series' }], set: (v) => set({ kind: v as Filter['kind'] }) }}
        fields={[
          { key: 'state', label: 'How it stands', value: filter.state, set: (v) => set({ state: v as State | '' }), options: (Object.keys(STATE_NAME) as State[]).filter((s) => has.has(s)).map((value) => ({ value, label: STATE_NAME[value] })) },
          { key: 'where', label: 'Where', value: filter.where, set: (where) => set({ where }), options: placesOf(lib).map((value) => ({ value })) },
          { key: 'genre', label: 'Genre', value: filter.genre, set: (genre) => set({ genre }), options: genresIn(items).map((value) => ({ value })) },
          { key: 'filled', label: 'Episodes filled in', on: filter.only === 'filled', set: (on) => set({ only: on ? 'filled' : '' }) },
          { key: 'again', label: 'Watched more than once', on: filter.only === 'again', set: (on) => set({ only: on ? 'again' : '' }) },
          { key: 'stremio', label: 'In your library at Stremio', on: filter.only === 'stremio', set: (on) => set({ only: on ? 'stremio' : '' }) },
        ]}
        sort={{ label: 'Order', value: filter.sort, set: (sort) => set({ sort: sort as Sort }), options: Object.entries(SORTS).map(([value, label]) => ({ value, label })) }}
        found={plural(shown.length, 'title')} side={<ShowAs ways={WAYS} value={layout} set={setLayout} />} clear={() => { setFilter({ ...NO_FILTER, sort: filter.sort }); setMany(STRETCH) }}
      />
      <Finding query={asked.query}>
        {!shown.length ? <div className={styles.empty}><p>Nothing here matches.</p></div>
          : <ul className={layout === 'posters' ? styles.posters : styles.lines}>{shown.slice(0, many).map((i) => {
            const ep = alsoFound(i, asked.query)
            return (
              <li key={i.t.id}>
                <button type="button" className={layout === 'posters' ? styles.posterCard : styles.line} onClick={() => open(i.t.id)} data-title={i.t.id}>
                  <span className={styles.posterHold}><Poster title={i.t} />{i.part !== undefined && i.part > 0 && i.part < 1 && <span className={styles.sofar}><i style={{ width: `${Math.round(i.part * 100)}%` }} /></span>}</span>
                  <span className={styles.posterWords}><b><Found>{i.t.title}</Found></b><span>{[i.t.year, standing(i)].filter(Boolean).join(', ')}</span>{when(i) && <small>{when(i).replace(/^./, (c) => c.toUpperCase())}</small>}{ep && <small><Found>{ep}</Found></small>}</span>
                </button>
              </li>
            )
          })}</ul>}
      </Finding>
      <div ref={end} />
    </>
  )
}
