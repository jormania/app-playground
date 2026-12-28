/**
 * Liner Notes: what is on the music player, how good it is, and what is still to be done to it.
 *
 * It reads the player in the browser and keeps the record, here and in Notion. It never writes to the
 * player: moving files is the music-library skill's work, and the list is how the two hand over.
 * LINER_NOTES.md has the whole of it.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AudioLines, Disc3, ListChecks, SlidersHorizontal } from 'lucide-react'
import { ToastStack } from '../ds'
import { GuideLink } from '../shared/GuideLink'
import { readJson, writeJson } from '../shared/storage'
import { NotesProvider, useNotes, type ProviderProps } from './app/state'
import { albumHash, keepFor, recall, useRoute, useSettled, type Screen } from './app/nav'
import { useTheme } from './app/theme'
import { Ask } from './components/bits'
import { twiceOver } from './lib/checks'
import { asFilter, find, NO_FILTER, type Filter } from './lib/find'
import { AlbumPage } from './screens/AlbumPage'
import { Albums, type Layout } from './screens/Albums'
import { History } from './screens/History'
import { NewFiles } from './screens/NewFiles'
import { Connected, Player } from './screens/Player'
import { Settings } from './screens/Settings'
import { Space } from './screens/Space'
import { Todos } from './screens/Todos'
import styles from './styles/ui.module.css'

const TABS = [
  { screen: 'player', label: 'Player', icon: Disc3 }, { screen: 'albums', label: 'Albums', icon: AudioLines },
  { screen: 'todo', label: 'To do', icon: ListChecks }, { screen: 'settings', label: 'Settings', icon: SlidersHorizontal },
] as const
const LAYOUT_KEY = 'liner-notes:layout'
/** Which tab a page belongs to. */
const TAB: Record<Screen, (typeof TABS)[number]['screen']> = { player: 'player', history: 'player', space: 'player', albums: 'albums', album: 'albums', todo: 'todo', new: 'todo', settings: 'settings' }
const TITLE: Partial<Record<Screen, string>> = { new: 'New files', history: 'History', space: 'Space' }

function Shell() {
  const { lib, ready, showing, show, sync, toasts } = useNotes()
  const { route, go, swap, back, settle } = useRoute()
  const [theme, setTheme] = useTheme()
  const [filter, setFilterState] = useState<Filter>(() => asFilter(recall('filter')))
  const setFilter = useCallback((f: Filter) => { setFilterState(f); keepFor('filter', f) }, [])
  const [layout, setLayoutState] = useState<Layout>(() => (readJson<unknown>(LAYOUT_KEY, 'sleeves') === 'lines' ? 'lines' : 'sleeves'))
  const setLayout = (l: Layout) => { setLayoutState(l); writeJson(LAYOUT_KEY, l) }
  const open = useCallback((id: string) => go(albumHash(id)), [go])
  const browse = (f: Partial<Filter>) => { setFilter({ ...NO_FILTER, ...f }); go('#/albums', true) }

  const album = route.screen === 'album' ? lib.albums.find((a) => a.id === route.id) : undefined
  const screen: Screen = route.screen === 'album' && ready && !album ? 'albums' : route.screen
  const tab = TAB[screen]
  // An album that isn't here any more: the address shouldn't go on naming it.
  useEffect(() => { if (route.screen === 'album' && ready && !album) swap('#/albums') }, [route, ready, album, swap])
  useSettled(route, ready, settle)
  // The albums before and after, in the list as it is filtered; one that isn't in it has its place among all of them.
  const beside = useMemo(() => {
    if (!album) return null
    const twice = twiceOver(lib.albums)
    let of = find(lib.albums, filter, twice)
    if (!of.includes(album)) of = find(lib.albums, { ...NO_FILTER, left: !!album.gone }, twice)
    const i = of.indexOf(album)
    return { at: i + 1, of: of.length, before: of[i - 1]?.id, after: of[i + 1]?.id }
  }, [album, lib.albums, filter])
  useEffect(() => { document.title = `${album?.title ?? TITLE[screen] ?? (TABS.find((t) => t.screen === tab)!.label)} · Liner Notes` }, [album, screen, tab])
  const waiting = lib.todos.filter((t) => t.state !== 'done').length

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <div>
          <a href="#/player" className={styles.brand} aria-label="Liner Notes, to the player"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M2 4h3v16H2zM6.5 4H8v16H6.5zM9.5 4h4v16h-4zM15 4h1v16h-1zM20.5 4H22v16h-1.5z" /><path fill="var(--sticker)" d="M17.5 4H19v18.5h-1.5z" /></svg>Liner Notes</a>
          <Connected />
          {showing === 'demo' ? <a href="#/settings" className={styles.tag}>Demo</a> : sync.state !== 'off' && <a href="#/settings" className={styles.tag}>{sync.state === 'busy' ? (sync.total ? `Saving to Notion ${sync.done}/${sync.total}` : 'Notion…') : sync.state === 'failed' ? 'Notion: not reached' : 'Notion'}</a>}
          <GuideLink href="/liner-notes-guide.html" className={styles.icon} />
        </div>
      </header>
      <main className={styles.page} data-wide={screen === 'albums' || undefined}>
        {!ready ? <p className={styles.empty} role="status">Opening…</p> : (
          <>
            {showing === 'demo' && screen !== 'settings' && <p className={styles.demo}>This is a demo player, invented. <button type="button" className={styles.link} onClick={() => { show('mine'); location.hash = '#/player' }}>Use my own</button></p>}
            {screen === 'player' && <Player open={open} browse={browse} />}
            {screen === 'history' && <History back={() => back('#/player')} />}
            {screen === 'space' && <Space back={() => back('#/player')} open={open} browse={browse} />}
            {screen === 'albums' && <Albums filter={filter} setFilter={setFilter} layout={layout} setLayout={setLayout} open={open} />}
            {screen === 'album' && album && <AlbumPage key={album.id} album={album} back={() => back('#/albums')} beside={beside!} step={(id) => swap(albumHash(id))} />}
            {screen === 'todo' && <Todos />}
            {screen === 'new' && <NewFiles back={() => back('#/todo')} />}
            {screen === 'settings' && <Settings theme={theme} setTheme={setTheme} />}
          </>
        )}
      </main>
      <nav className={styles.tabs} aria-label="Sections">
        <div>
          {TABS.map(({ screen: s, label, icon: Icon }) => (
            <a key={s} href={`#/${s}`} aria-current={tab === s ? 'page' : undefined} onClick={(e) => { if (screen === s) { e.preventDefault(); window.scrollTo?.({ top: 0, behavior: 'smooth' }) } }}>
              <Icon size={21} strokeWidth={1.8} aria-hidden /><span>{label}{s === 'todo' && waiting > 0 && <b>{waiting}</b>}</span>
            </a>
          ))}
        </div>
      </nav>
      <Ask />
      <ToastStack toasts={toasts.toasts} onDismiss={toasts.dismiss} />
    </div>
  )
}

export default function App(props: Omit<ProviderProps, 'children'>) {
  return <NotesProvider {...props}><Shell /></NotesProvider>
}
