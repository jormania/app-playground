import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, LayoutGrid, List as ListIcon, ListChecks, Search, X } from 'lucide-react'
import { ChoiceChips, Modal, ModalFooter } from '../../ds'
import { useBackToClose } from '../../shared/useBackToClose'
import { keepFor, recall } from '../app/nav'
import { useNotes } from '../app/state'
import { copyText, Sticker } from '../components/bits'
import { Sleeve } from '../components/Sleeve'
import { CATEGORIES, TROUBLES, type Album, type Category, type Trouble } from '../domain'
import { openTroubles, twiceOver, TROUBLE, type AlbumCheck } from '../lib/checks'
import { askedFor, find, NO_FILTER, songFound, SORTS, type Filter, type Sort } from '../lib/find'
import { fingerprint, formatOf, TIER_LABEL, TIERS, type Tier } from '../lib/quality'
import { todoAbout, todoFor } from '../lib/suggest'
import { gb, plural } from '../lib/words'
import styles from '../styles/ui.module.css'

export type Layout = 'sleeves' | 'lines'
/** Sleeves drawn at first, and with each stretch of scrolling: covers are taken from the disk as they come up. */
const STRETCH = 60
const shownBefore = () => { const n = recall('shown'); return typeof n === 'number' && n > STRETCH ? n : STRETCH }

export function Albums({ filter, setFilter, layout, setLayout, open }: { filter: Filter; setFilter: (f: Filter) => void; layout: Layout; setLayout: (l: Layout) => void; open: (id: string) => void }) {
  const { lib, toast } = useNotes()
  const twice = useMemo(() => twiceOver(lib.albums), [lib.albums])
  // The box follows the fingers; the list follows when it can.
  const asked = useDeferredValue(filter)
  const shown = useMemo(() => find(lib.albums, asked, twice), [lib.albums, asked, twice])
  const [many, setMany] = useState(shownBefore)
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

  const [chosen, setChosen] = useState<Set<string> | null>(null)
  const [deciding, setDeciding] = useState(false)
  useBackToClose(!!chosen, () => setChosen(null))
  const choosing = !!chosen
  const press = useCallback((id: string) => {
    if (!choosing) { open(id); return }
    setChosen((c) => { const n = new Set(c); if (!n.delete(id)) n.add(id); return n })
  }, [choosing, open])
  // Only what is on the screen's list is ever acted on.
  const picked = useMemo(() => (chosen ? shown.filter((a) => chosen.has(a.id)) : []), [chosen, shown])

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
      <div className={styles.tools}>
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
          <option value="">Any condition</option><option value="any">Needs a look</option>{TROUBLES.map((t) => <option key={t} value={t}>{TROUBLE[t].filter}</option>)}
        </select>
        <select aria-label="Order" value={filter.sort} onChange={(e) => set({ sort: e.target.value as Sort })}>
          {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {(left > 0 || filter.left) && <button type="button" aria-pressed={filter.left} onClick={() => set({ left: !filter.left })}>No longer on the player ({left})</button>}
      </div>
      </div>
      <div className={styles.found}>
        <p role="status">{plural(shown.length, 'album')}, {gb(shown.reduce((s, a) => s + a.bytes, 0))}{narrowed && <> <button type="button" className={styles.link} onClick={() => { setFilter({ ...NO_FILTER, sort: filter.sort }); setMany(STRETCH) }}>Show all</button></>}</p>
        <span>
          {shown.length > 0 && !filter.left && <button type="button" className={styles.icon} aria-label="Choose several" title="Choose several" aria-pressed={choosing} onClick={() => setChosen(chosen ? null : new Set(filter.trouble ? shown.map((a) => a.id) : []))}><ListChecks size={18} aria-hidden /></button>}
          {shown.length > 0 && <button type="button" className={styles.icon} aria-label="Copy this list as text" title="Copy this list as text" onClick={() => void copyList()}><Copy size={18} aria-hidden /></button>}
          <button type="button" className={styles.icon} aria-label="As sleeves" title="As sleeves" aria-pressed={layout === 'sleeves'} onClick={() => setLayout('sleeves')}><LayoutGrid size={18} aria-hidden /></button>
          <button type="button" className={styles.icon} aria-label="As a list" title="As a list" aria-pressed={layout === 'lines'} onClick={() => setLayout('lines')}><ListIcon size={18} aria-hidden /></button>
        </span>
      </div>
      {!shown.length && <p className={styles.empty}>{lib.albums.length ? 'Nothing on the player matches that.' : 'Nothing has been read yet. Start on the Player tab.'}</p>}
      <ul className={layout === 'sleeves' ? styles.grid : styles.lines} data-choosing={choosing || undefined}>
        {shown.slice(0, many).map((a) => <Card key={a.id} a={a} troubles={openTroubles(a, twice)} song={asked.query ? songFound(a, asked.query) : null} press={press} chosen={chosen ? chosen.has(a.id) : undefined} />)}
      </ul>
      {more && <div ref={end} className={styles.rest} aria-hidden="true" />}
      {chosen && (
        <div className={styles.picked} role="region" aria-label="Chosen albums">
          <p role="status"><b>{picked.length}</b> chosen</p>
          <button type="button" className={styles.link} onClick={() => setChosen(new Set(picked.length === shown.length ? [] : shown.map((a) => a.id)))}>{picked.length === shown.length ? 'None' : `All ${shown.length}`}</button>
          <button type="button" className={styles.main} disabled={!picked.length} onClick={() => setDeciding(true)}>Continue</button>
          <button type="button" className={styles.icon} aria-label="Stop choosing" onClick={() => setChosen(null)}><X size={20} aria-hidden /></button>
        </div>
      )}
      {deciding && <Decide albums={picked} twice={twice} onClose={() => setDeciding(false)} onDone={() => { setDeciding(false); setChosen(null) }} />}
    </>
  )
}

const Card = memo(function Card({ a, troubles, song, press, chosen }: { a: Album; troubles: AlbumCheck[]; song: string | null; press: (id: string) => void; chosen?: boolean }) {
  return (
    <li data-album={a.id}>
      <button type="button" onClick={() => press(a.id)} data-gone={a.gone || undefined} aria-pressed={chosen}>
        <span className={styles.cover}><Sleeve album={a} />{chosen !== undefined && <i aria-hidden>{chosen && <Check size={18} strokeWidth={3} />}</i>}</span>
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
})

type What = 'fix' | 'replace' | 'remove'
/** What should happen to all of them. */
function Decide({ albums, twice, onClose, onDone }: { albums: Album[]; twice: Set<string>; onClose: () => void; onDone: () => void }) {
  const { lib, addTodos } = useNotes()
  const free = albums.filter((a) => !askedFor(a, lib.todos).length)
  const hurt = free.filter((a) => openTroubles(a, twice).length)
  const [what, setWhat] = useState<What>(hurt.length ? 'fix' : 'replace')
  const of = what === 'fix' ? hurt : free
  const there = albums.length - free.length
  const save = () => {
    if (!of.length) return
    addTodos(of.map((a) => (what === 'fix' ? todoFor(a, openTroubles(a, twice)) : todoAbout(a, what))))
    onDone()
  }
  return (
    <Modal open onClose={onClose} title={`What should happen to ${albums.length === 1 ? 'it' : `these ${albums.length}`}?`}>
      <form className={styles.form} onSubmit={(e) => { e.preventDefault(); save() }}>
        <ChoiceChips mode="one" label="What should happen to them" value={what} onChange={setWhat} options={[
          { value: 'fix', label: 'Fix what is wrong', hint: 'Each gets what it needs: a better copy, its missing tracks, or corrected names.' },
          { value: 'replace', label: 'Replace with better copies', hint: 'They wait on your shopping list until you have the files.' },
          { value: 'remove', label: 'Remove from the player', hint: 'They are moved to a folder on your laptop, not deleted.' },
        ]} />
        <p className={styles.quiet}>{of.length ? `${plural(of.length, 'job')} go${of.length === 1 ? 'es' : ''} on your to-do list. Nothing changes on the player until you hand it to the skill.` : what === 'fix' ? 'Nothing is wrong with these.' : 'All of these are on your to-do list already.'}{there > 0 && of.length > 0 && ` ${there} ${there === 1 ? 'is' : 'are'} on it already and stay${there === 1 ? 's' : ''} as ${there === 1 ? 'it is' : 'they are'}.`}{what === 'fix' && free.length > hurt.length && hurt.length > 0 && ` ${free.length - hurt.length} ${free.length - hurt.length === 1 ? 'has' : 'have'} nothing wrong.`}</p>
        <ModalFooter onCancel={onClose} onSave={save} saveLabel="Add to the to-do list" />
      </form>
    </Modal>
  )
}
