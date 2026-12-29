import { useMemo } from 'react'
import { BookMarked, LayoutGrid, List, Search, X } from 'lucide-react'
import { plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { howMany, needsALook } from '../lib/care'
import { BookCard, standing } from '../components/BookCard'
import { Cover } from '../components/Cover'
import { Bookcase } from '../components/Shelf'
import { GENRES, PERIODS, TYPES, type Status } from '../domain'
import { kindOf, periodFor, whenOf, whenWords } from '../lib/kinds'
import { find, isFiltered, NO_FILTER, pagesOf, SORTS, STATUS_NAME, statusOf, twiceOver, type Filter, type Sort } from '../lib/shelf'
import styles from '../styles/ui.module.css'

export type Layout = 'covers' | 'spines' | 'lines'
const LAYOUTS = [{ id: 'covers', name: 'Covers', icon: LayoutGrid }, { id: 'spines', name: 'Spines', icon: BookMarked }, { id: 'lines', name: 'List', icon: List }] as const
const ONLY: Record<Exclude<Filter['only'], ''>, string> = { marked: 'With notes', loved: 'Loved', next: 'Read next', unsorted: 'Not sorted', undated: 'No sure date', twice: 'There twice' }

export function Books({ filter, setFilter, layout, setLayout, open }: { filter: Filter; setFilter: (f: Filter) => void; layout: Layout; setLayout: (l: Layout) => void; open: (id: string) => void }) {
  const { lib, showing } = useLibrary()
  const books = useMemo(() => find(lib, filter), [lib, filter])
  // Only where the Kobo is read: what you called fine isn't known on another device.
  const care = useMemo(() => (lib.reading ? howMany(needsALook(lib, showing === 'mine')) : 0), [lib, showing])
  const set = (p: Partial<Filter>) => setFilter({ ...filter, ...p })
  const here = lib.books.filter((b) => !b.gone)
  const shelves = [...new Set(here.flatMap((b) => b.shelves))].sort()
  const left = lib.books.length - here.length
  const twice = twiceOver(lib.books).size
  const used = <T extends string>(all: readonly T[], of: (b: (typeof here)[number]) => T[]) => { const s = new Set(here.flatMap(of)); return all.filter((x) => s.has(x)) }
  const only = (Object.keys(ONLY) as (keyof typeof ONLY)[]).filter((o) => filter.only === o || (o === 'twice' ? twice > 0 : find(lib, { ...NO_FILTER, only: o }).length > 0))
  return (
    <>
      <h1 className={styles.title}>Books</h1>
      <div className={styles.finder}>
        <label className={styles.search}><Search size={18} aria-hidden /><input type="search" value={filter.query} onChange={(e) => set({ query: e.target.value })} placeholder="Title, author, series, tag" aria-label="Find a book" /></label>
        <div className={styles.layouts} role="group" aria-label="Show as">{LAYOUTS.map(({ id, name, icon: Icon }) => <button key={id} type="button" className={styles.icon} aria-pressed={layout === id} aria-label={name} title={name} onClick={() => setLayout(id)}><Icon size={19} aria-hidden /></button>)}</div>
      </div>
      <div className={styles.states} role="group" aria-label="Status">
        {([['', 'All'], ['reading', STATUS_NAME.reading], ['unread', STATUS_NAME.unread], ['finished', STATUS_NAME.finished], ['dropped', STATUS_NAME.dropped]] as [Status | '', string][]).filter(([s]) => s !== 'dropped' || filter.status === s || here.some((b) => statusOf(b) === s)).map(([s, name]) => (
          <button key={s} type="button" aria-pressed={filter.status === s && !filter.left} onClick={() => set({ status: s, left: false })}>{name}</button>
        ))}
        {left > 0 && <button type="button" aria-pressed={filter.left} onClick={() => set({ left: !filter.left, status: '' })}>Left the Kobo</button>}
      </div>
      <div className={styles.selects}>
        <Pick label="Type" value={filter.type} all={used(TYPES, (b) => { const t = kindOf(b).type; return t ? [t] : [] })} on={(type) => set({ type })} />
        <Pick label="Genre" value={filter.genre} all={used(GENRES, (b) => kindOf(b).genres)} on={(genre) => set({ genre })} />
        <Pick label="Written" value={filter.period} all={used(PERIODS.map((p) => p.name), (b) => { const p = periodFor(b); return p ? [p] : [] })} on={(period) => set({ period })} />
        {shelves.length > 0 && <Pick label="Collection" value={filter.shelf} all={shelves} on={(shelf) => set({ shelf })} />}
        {only.length > 0 && <Pick label="Only" value={filter.only} all={only} names={ONLY} on={(o) => set({ only: o })} />}
        <label className={styles.pick} data-sort><span>Sort by</span><select value={filter.sort} onChange={(e) => set({ sort: e.target.value as Sort })}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      </div>
      <p className={styles.found} role="status">{plural(books.length, 'book')}{isFiltered(filter) && <button type="button" className={styles.link} onClick={() => setFilter({ ...NO_FILTER, sort: filter.sort })}><X size={15} aria-hidden /> Show all</button>}{lib.reading && !isFiltered(filter) && <>{care > 0 && <a href="#/care">{care} {care === 1 ? 'needs' : 'need'} a look</a>}<a href="#/calibre">What’s in Calibre</a></>}</p>
      {!books.length && <p className={styles.empty}>{lib.books.length ? 'No book fits all of that.' : 'No books yet. Read the Kobo first.'}</p>}
      {layout === 'covers' && <div className={styles.covers}>{books.map((b) => <BookCard key={b.id} book={b} open={open} />)}</div>}
      {layout === 'spines' && books.length > 0 && <Bookcase books={books} open={open} />}
      {layout === 'lines' && books.length > 0 && (
        <ul className={styles.lines}>
          {books.map((b) => { const [k, p] = [kindOf(b), pagesOf(b)]; return (
            <li key={b.id}><button type="button" data-book={b.id} onClick={() => open(b.id)}>
              <Cover book={b} /><span className={styles.lineMain}><b>{b.title}</b><span>{b.author}{b.series && `${b.author ? ' · ' : ''}${b.series}${b.seriesNo ? ` ${b.seriesNo}` : ''}`}</span></span>
              <span className={styles.lineKind}>{[k.type, ...k.genres.slice(0, 2)].filter(Boolean).join(', ')}</span><span className={styles.lineWhen}>{whenWords(whenOf(b))}</span><span className={styles.linePages}>{p ? `${p} p.` : ''}</span><span className={styles.lineState} data-mine={b.mine.verdict ? '' : undefined}>{standing(b)}</span>
            </button></li>
          ) })}
        </ul>
      )}
    </>
  )
}
function Pick<T extends string>({ label, value, all, names, on }: { label: string; value: T | ''; all: readonly T[]; names?: Record<string, string>; on: (v: T | '') => void }) {
  return <label className={styles.pick} data-on={value ? '' : undefined}><span>{label}</span><select value={value} onChange={(e) => on(e.target.value as T | '')}><option value="">Any</option>{(value && !all.includes(value) ? [value, ...all] : all).map((x) => <option key={x} value={x}>{names?.[x] ?? x}</option>)}</select></label>
}
