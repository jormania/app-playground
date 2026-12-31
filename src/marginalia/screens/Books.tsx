import { ShowAs } from '../../collection/bits'
import { useMemo } from 'react'
import { BookMarked, Folders, LayoutGrid, List } from 'lucide-react'
import { FilterBar } from '../../shared/FilterBar'
import { Finding, Found } from '../../shared/Found'
import { usePhone } from '../../shared/usePhone'
import { plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { Sticker } from '../../collection/Checks'
import { openIn, TROUBLE } from '../lib/checks'
import { FirstFew } from '../components/bits'
import { BookCard, standing } from '../components/BookCard'
import { Cover } from '../components/Cover'
import { Bookcase } from '../components/Shelf'
import { GENRES, PERIODS, TROUBLES, TYPES, type Book, type Status } from '../domain'
import { genreName } from '../lib/insights'
import { kindOf, periodFor, whenOf, whenWords } from '../lib/kinds'
import type { Wish } from '../lib/next'
import { everRead, find, foundIn, isFiltered, NO_FILTER, pagesOf, SORTS, STATUS_NAME, statusOf, type Filter, type Sort } from '../lib/shelf'
import styles from '../styles'

export type Layout = 'covers' | 'spines' | 'lines' | 'shelves'
const LAYOUTS = [{ id: 'covers', name: 'Covers', icon: LayoutGrid }, { id: 'spines', name: 'Spines', icon: BookMarked }, { id: 'lines', name: 'List', icon: List }, { id: 'shelves', name: 'By collection', icon: Folders }] as const
const ONLY: Record<Exclude<Filter['only'], ''>, string> = { marked: 'Books with notes', loved: 'Books you loved', next: 'Your pile', unsorted: 'Not sorted yet', undated: 'Date unknown' }
/** What another page leads to, and not a choice here: *Needs a look* has them. */
const LED = new Set<Filter['only']>(['unsorted', 'undated'])

/** By year, the shelf has its periods; in any other order it is one. */
const stretches = (books: Book[], sort: Sort): [string, Book[]][] => {
  if (sort !== 'year') return [['', books]]
  const by = new Map<string, Book[]>()
  for (const b of books) { const p = periodFor(b) ?? 'Date unknown'; by.set(p, [...(by.get(p) ?? []), b]) }
  return [...by]
}

/** By your own collections on the Kobo. A book in two of them stands in both, as it does there. */
export function byShelf(books: Book[], only = ''): { name: string; books: Book[] }[] {
  const by = new Map<string, Book[]>()
  for (const b of books) for (const s of b.shelves.length ? b.shelves : ['']) if (!only || s === only) by.set(s, [...(by.get(s) ?? []), b])
  return [...by].map(([name, of]) => ({ name, books: of })).sort((a, b) => Number(!a.name) - Number(!b.name) || a.name.localeCompare(b.name))
}

export function Books({ filter, setFilter, layout: chosen, setLayout, open, seek }: { filter: Filter; setFilter: (f: Filter) => void; layout: Layout; setLayout: (l: Layout) => void; open: (id: string) => void; seek: (w: Partial<Wish>) => void }) {
  const { lib, showing } = useLibrary()
  const books = useMemo(() => find(lib, filter, showing === 'mine'), [lib, filter, showing])
  const open_ = useMemo(() => openIn(lib.books, showing === 'mine'), [lib.books, showing])
  const looks = [...open_.values()].filter((t) => t.length).length
  const troubles = TROUBLES.filter((t) => filter.trouble === t || [...open_.values()].some((x) => x.includes(t)))
  const set = (p: Partial<Filter>) => setFilter({ ...filter, ...p })
  const here = lib.books.filter((b) => !b.gone)
  const shelves = [...new Set(here.flatMap((b) => b.shelves))].sort()
  const phone = usePhone()
  // What Next can be asked for as well: a kind of book, or a collection, with a few in it you haven't begun.
  const { type, genre, period, shelf } = filter
  const choose = (type || genre || period || shelf) && !filter.query && !filter.only && !filter.left && (!filter.status || filter.status === 'unread') && books.filter((b) => statusOf(b) === 'unread').length > 1 && { type, genre, period, shelf }
  const layout = chosen === 'shelves' && !shelves.length ? 'covers' : chosen
  const left = lib.books.length - here.length
  const used = <T extends string>(all: readonly T[], of: (b: (typeof here)[number]) => T[]) => { const s = new Set(here.flatMap(of)); return all.filter((x) => s.has(x)) }
  const only = (Object.keys(ONLY) as (keyof typeof ONLY)[]).filter((o) => filter.only === o || (!LED.has(o) && find(lib, { ...NO_FILTER, only: o }).length > 0))
  const where = (b: Book) => { const w = foundIn(b, filter.query); return w?.startsWith('Series: ') ? undefined : w }
  const states = ([['', 'All'], ['reading', STATUS_NAME.reading], ['unread', STATUS_NAME.unread], ['finished', STATUS_NAME.finished], ['dropped', STATUS_NAME.dropped]] as [Status | '', string][]).filter(([s]) => s !== 'dropped' || filter.status === s || here.some((b) => statusOf(b) === s)).map(([value, label]) => ({ value, label }))
  return (
    <>
      <h1 className={styles.title}>Books</h1>
      <FilterBar
        className={styles.filters}
        search={{ value: filter.query, set: (query) => set({ query }), label: 'Find a book', placeholder: 'Title, author, series, tag' }}
        quick={{ label: 'Status', value: filter.left ? 'left' : filter.status, set: (status) => set({ status: status as Status | '', left: false }), options: states }}
        fields={[
          pick('Form', filter.type, used(TYPES, (b) => { const t = kindOf(b).type; return t ? [t] : [] }), (type) => set({ type })),
          pick('Genre', filter.genre, used(GENRES, (b) => kindOf(b).genres), (genre) => set({ genre })),
          pick('Period', filter.period, used(PERIODS.map((p) => p.name), (b) => { const p = periodFor(b); return p ? [p] : [] }), (period) => set({ period })),
          pick('Collection', filter.shelf, shelves, (shelf) => set({ shelf })),
          ...(troubles.length ? [{ key: 'trouble', label: 'Needs a look', value: filter.trouble, options: [{ value: 'any', label: 'Anything' }, ...troubles.map((t) => ({ value: t, label: TROUBLE[t].wrong }))], set: (v: string) => set({ trouble: v as Filter['trouble'] }) }] : []),
          ...only.map((o) => ({ key: o, label: ONLY[o], on: filter.only === o, set: (on: boolean) => set({ only: on ? o : '' }) })),
          ...(left > 0 || filter.left ? [{ key: 'left', label: 'No longer on the Kobo', on: filter.left, set: (on: boolean) => set({ left: on, status: '' }) }] : []),
        ]}
        sort={{ label: 'Order', value: filter.sort, set: (sort) => set({ sort: sort as Sort }), options: Object.entries(SORTS).map(([value, label]) => ({ value, label })) }}
        side={<ShowAs ways={shelves.length ? LAYOUTS : LAYOUTS.filter((l) => l.id !== 'shelves')} value={layout} set={setLayout} />}
        found={plural(books.length, 'book')}
        tools={!isFiltered(filter) ? <>{looks > 0 && <a href="#/todo">{looks} {looks === 1 ? 'needs' : 'need'} a look</a>}{lib.reading && <a href="#/calibre">What’s in Calibre</a>}</> : filter.trouble ? <a href="#/todo">Put them right</a> : choose && <button type="button" onClick={() => seek(choose)}>Suggest one of these</button>}
        clear={() => setFilter({ ...NO_FILTER, sort: filter.sort })}
      />
      <Finding query={filter.query}>
      {!books.length && <p className={styles.empty}>{lib.books.length ? 'No books match. Try fewer filters.' : 'No books yet. Connect your Kobo and press Read the Kobo.'}</p>}
      {layout === 'covers' && <div className={styles.covers}>{books.map((b) => <BookCard key={b.id} book={b} open={open} extra={foundIn(b, filter.query)} />)}</div>}
      {layout === 'shelves' && byShelf(books, filter.shelf).map(({ name, books: of }) => {
        const read = of.filter(everRead).length
        return (
          <section key={name} className={styles.collected} aria-label={name || 'In no collection'}>
            <header><h2>{name || 'In no collection'}</h2><p>{plural(of.length, 'book')}{read > 0 && `, ${read === of.length ? 'all' : read} finished`}</p></header>
            <FirstFew of={of} first={phone ? 6 : 12}>{(some) => <div className={styles.covers}>{some.map((b) => <BookCard key={b.id} book={b} open={open} extra={foundIn(b, filter.query)} />)}</div>}</FirstFew>
          </section>
        )
      })}
      {layout === 'spines' && stretches(books, filter.sort).map(([name, of]) => <section key={name} className={styles.stretch} aria-label={name || 'Books'}>{name && <h2>{name}</h2>}<Bookcase books={of} open={open} /></section>)}
      {layout === 'lines' && books.length > 0 && (
        <ul className={styles.lines}>
          {books.map((b) => { const [k, p] = [kindOf(b), pagesOf(b)]; return (
            <li key={b.id}><button type="button" data-book={b.id} onClick={() => open(b.id)}>
              <Cover book={b} /><span className={styles.lineMain}><b><Found>{b.title}</Found></b><span><Found>{`${b.author}${b.series ? `${b.author ? ' · ' : ''}${b.series}${b.seriesNo ? ` ${b.seriesNo}` : ''}` : ''}`}</Found></span>{where(b) && <span><Found>{where(b)!}</Found></span>}{filter.trouble && <span className={styles.stickers}>{open_.get(b.id)!.map((t) => <Sticker key={t} state={TROUBLE[t].state}>{TROUBLE[t].filter}</Sticker>)}</span>}</span>
              <span className={styles.lineKind}>{[k.type, ...k.genres.slice(0, 2)].filter(Boolean).join(', ')}</span><span className={styles.lineWhen}>{whenWords(whenOf(b))}</span><span className={styles.linePages}>{p ? `${p} p.` : ''}</span><span className={styles.lineState} data-mine={b.mine.verdict ? '' : undefined}>{standing(b)}</span>
            </button></li>
          ) })}
        </ul>
      )}
      </Finding>
    </>
  )
}
function pick<T extends string>(label: string, value: T | '', all: readonly T[], set: (v: T | '') => void) {
  return { key: label, label, value, options: (value && !all.includes(value) ? [value, ...all] : all).map((x) => ({ value: x, label: label === 'Genre' ? genreName(x) : x })), set: (v: string) => set(v as T | '') }
}
