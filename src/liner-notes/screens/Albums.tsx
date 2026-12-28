import { useMemo } from 'react'
import { Copy, LayoutGrid, List as ListIcon, Search, X } from 'lucide-react'
import { useNotes } from '../app/state'
import { copyText, Sticker } from '../components/bits'
import { Sleeve } from '../components/Sleeve'
import { CATEGORIES, TROUBLES, type Album, type Category, type Trouble } from '../domain'
import { openTroubles, twiceOver, TROUBLE } from '../lib/checks'
import { find, NO_FILTER, songFound, SORTS, type Filter, type Sort } from '../lib/find'
import { fingerprint, formatOf, TIER_LABEL, TIERS, type Tier } from '../lib/quality'
import { gb, plural } from '../lib/words'
import styles from '../styles/ui.module.css'

export type Layout = 'sleeves' | 'lines'
export function Albums({ filter, setFilter, layout, setLayout, open }: { filter: Filter; setFilter: (f: Filter) => void; layout: Layout; setLayout: (l: Layout) => void; open: (id: string) => void }) {
  const { lib, toast } = useNotes()
  const twice = useMemo(() => twiceOver(lib.albums), [lib.albums])
  const shown = useMemo(() => find(lib.albums, filter, twice), [lib.albums, filter, twice])
  const set = (p: Partial<Filter>) => setFilter({ ...filter, ...p })
  const left = lib.albums.filter((a) => a.gone).length
  const narrowed = !!(filter.query || filter.category || filter.tier || filter.trouble || filter.left)
  const has = new Set(lib.albums.filter((a) => !a.gone).map((a) => a.category))
  const copyList = async () => {
    const text = shown.map((a) => `${a.artist}, ${a.title}${a.year ? ` (${a.year})` : ''}: ${fingerprint(a.tracks)}${openTroubles(a, twice).map((c) => `. ${c.detail}`).join('')}`).join('\n')
    toast(await copyText(text) ? `${plural(shown.length, 'album')} copied as text` : { message: 'The browser wouldn’t copy it.', tone: 'danger' })
  }
  return (
    <>
      <h1 className={styles.title}>Albums</h1>
      <div className={styles.search}>
        <Search size={18} aria-hidden />
        <input type="search" value={filter.query} onChange={(e) => set({ query: e.target.value })} placeholder="Artist, album, song, FLAC, 1998…" aria-label="Search the player" autoComplete="off" />
        {filter.query && <button type="button" aria-label="Clear the search" onClick={() => set({ query: '' })}><X size={18} aria-hidden /></button>}
      </div>
      <div className={styles.filters}>
        <select aria-label="Category" data-on={!!filter.category || undefined} value={filter.category} onChange={(e) => set({ category: e.target.value as Category | '' })}>
          <option value="">All categories</option>{CATEGORIES.filter((c) => has.has(c)).map((c) => <option key={c}>{c}</option>)}
        </select>
        <select aria-label="Quality" data-on={!!filter.tier || undefined} value={filter.tier} onChange={(e) => set({ tier: e.target.value as Tier | '' })}>
          <option value="">Any quality</option>{TIERS.map((t) => <option key={t} value={t}>{TIER_LABEL[t]}</option>)}
        </select>
        <select aria-label="Needs a look" data-on={!!filter.trouble || undefined} value={filter.trouble} onChange={(e) => set({ trouble: e.target.value as Trouble | 'any' | '' })}>
          <option value="">In any state</option><option value="any">Needs a look</option>{TROUBLES.map((t) => <option key={t} value={t}>{TROUBLE[t].filter}</option>)}
        </select>
        <select aria-label="Order" value={filter.sort} onChange={(e) => set({ sort: e.target.value as Sort })}>
          {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {(left > 0 || filter.left) && <button type="button" aria-pressed={filter.left} onClick={() => set({ left: !filter.left })}>Left the player ({left})</button>}
      </div>
      <div className={styles.found}>
        <p role="status">{plural(shown.length, 'album')}, {gb(shown.reduce((s, a) => s + a.bytes, 0))}{narrowed && <> <button type="button" className={styles.link} onClick={() => setFilter({ ...NO_FILTER, sort: filter.sort })}>Show all</button></>}</p>
        <span>
          {shown.length > 0 && <button type="button" className={styles.icon} aria-label="Copy this list as text" title="Copy this list as text" onClick={() => void copyList()}><Copy size={18} aria-hidden /></button>}
          <button type="button" className={styles.icon} aria-label="As sleeves" aria-pressed={layout === 'sleeves'} onClick={() => setLayout('sleeves')}><LayoutGrid size={18} aria-hidden /></button>
          <button type="button" className={styles.icon} aria-label="As a list" aria-pressed={layout === 'lines'} onClick={() => setLayout('lines')}><ListIcon size={18} aria-hidden /></button>
        </span>
      </div>
      {!shown.length && <p className={styles.empty}>{lib.albums.length ? 'Nothing on the player fits that.' : 'Nothing has been read yet. Start on the Player tab.'}</p>}
      <ul className={layout === 'sleeves' ? styles.grid : styles.lines}>
        {shown.map((a) => <Card key={a.id} a={a} twice={twice} query={filter.query} open={() => open(a.id)} />)}
      </ul>
    </>
  )
}

function Card({ a, twice, query, open }: { a: Album; twice: Set<string>; query: string; open: () => void }) {
  const troubles = openTroubles(a, twice)
  const song = songFound(a, query)
  return (
    <li>
      <button type="button" onClick={open} data-gone={a.gone || undefined}>
        <Sleeve album={a} />
        <span className={styles.cardText}>
          <b>{a.title}</b>
          <span>{[a.artist, a.year].filter(Boolean).join(', ')}</span>
          <span className={styles.format}>{formatOf(a.tracks)}</span>
          {song && <span>♪ {song}</span>}
          {troubles.length > 0 && <span className={styles.stickers}>{troubles.map((c) => <Sticker key={c.id} id={c.id} />)}</span>}
        </span>
      </button>
    </li>
  )
}
