/**
 * Liner Notes: what is on the music player, how good it is, and what is still to be done to it.
 *
 * It reads the player in the browser and keeps the record, here and in Notion. It never writes to the
 * player: moving files is the music-library skill's work, and the list is how the two hand over.
 * LINER_NOTES.md has the whole of it.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { AudioLines, Disc3, ListChecks, SlidersHorizontal } from 'lucide-react'
import { ToastStack } from '../ds'
import { GuideLink } from '../shared/GuideLink'
import { readJson, writeJson } from '../shared/storage'
import { NotesProvider, useNotes, type ProviderProps } from './app/state'
import { useTheme } from './app/theme'
import { Ask } from './components/bits'
import { NO_FILTER, type Filter } from './lib/find'
import { AlbumPage } from './screens/AlbumPage'
import { Albums, type Layout } from './screens/Albums'
import { NewFiles } from './screens/NewFiles'
import { Player } from './screens/Player'
import { Settings } from './screens/Settings'
import { Todos } from './screens/Todos'
import styles from './styles/ui.module.css'

const TABS = [
  { screen: 'player', label: 'Player', icon: Disc3 }, { screen: 'albums', label: 'Albums', icon: AudioLines },
  { screen: 'todo', label: 'To do', icon: ListChecks }, { screen: 'settings', label: 'Settings', icon: SlidersHorizontal },
] as const
type Screen = (typeof TABS)[number]['screen'] | 'album' | 'new'
const SCREENS: Screen[] = ['player', 'albums', 'todo', 'settings', 'album', 'new']
const LAYOUT_KEY = 'liner-notes:layout'

const parse = (hash: string): { screen: Screen; id: string } => { const [, s = '', id = ''] = hash.replace(/^#/, '').split('/'); return { screen: SCREENS.includes(s as Screen) ? (s as Screen) : 'player', id: decodeURIComponent(id) } }

function Shell() {
  const { lib, ready, showing, show, sync, toasts } = useNotes()
  const [route, setRoute] = useState(() => parse(location.hash))
  const [theme, setTheme] = useTheme()
  const [filter, setFilter] = useState<Filter>(NO_FILTER)
  const [layout, setLayoutState] = useState<Layout>(() => (readJson<unknown>(LAYOUT_KEY, 'sleeves') === 'lines' ? 'lines' : 'sleeves'))
  const setLayout = (l: Layout) => { setLayoutState(l); writeJson(LAYOUT_KEY, l) }
  /** Where each list was, so Back from an album lands on the album. */
  const place = useRef(new Map<string, number>())
  const from = useRef(false)
  useEffect(() => {
    let was = location.hash
    const on = () => {
      const next = parse(location.hash)
      const back = parse(was).screen === 'album' || parse(was).screen === 'new'
      was = location.hash
      setRoute(next)
      requestAnimationFrame(() => window.scrollTo?.({ top: back ? place.current.get(next.screen) ?? 0 : 0 }))
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const go = useCallback((hash: string) => { place.current.set(parse(location.hash).screen, window.scrollY); from.current = true; location.hash = hash }, [])
  const open = (id: string) => go(`#/album/${encodeURIComponent(id)}`)
  const browse = (f: Partial<Filter>) => { setFilter({ ...NO_FILTER, ...f }); go('#/albums') }
  // Back is the browser's, unless this page was opened straight at an album.
  const back = () => { if (from.current) history.back(); else location.hash = '#/player' }

  const album = route.screen === 'album' ? lib.albums.find((a) => a.id === route.id) : undefined
  const screen: Screen = route.screen === 'album' && ready && !album ? 'albums' : route.screen
  const tab = screen === 'album' ? 'albums' : screen === 'new' ? 'todo' : screen
  useEffect(() => { document.title = `${album?.title ?? (screen === 'new' ? 'New files' : TABS.find((t) => t.screen === tab)!.label)} · Liner Notes` }, [album, screen, tab])
  const waiting = lib.todos.filter((t) => t.state !== 'done').length

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <div>
          <a href="#/player" className={styles.brand} aria-label="Liner Notes, to the player"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M2 4h3v16H2zM6.5 4H8v16H6.5zM9.5 4h4v16h-4zM15 4h1v16h-1zM20.5 4H22v16h-1.5z" /><path fill="var(--sticker)" d="M17.5 4H19v18.5h-1.5z" /></svg>Liner Notes</a>
          {showing === 'demo' ? <a href="#/settings" className={styles.tag}>Demo</a> : sync.state !== 'off' && <a href="#/settings" className={styles.tag}>{sync.state === 'busy' ? (sync.total ? `Notion ${sync.done}/${sync.total}` : 'Notion…') : sync.state === 'failed' ? 'Notion: not reached' : 'Notion'}</a>}
          <GuideLink href="/liner-notes-guide.html" className={styles.icon} />
        </div>
      </header>
      <main className={styles.page} data-wide={screen === 'albums' || undefined}>
        {!ready ? <p className={styles.empty} role="status">Opening…</p> : (
          <>
            {showing === 'demo' && screen !== 'settings' && <p className={styles.demo}>This is a demo player, invented. <button type="button" className={styles.link} onClick={() => { show('mine'); location.hash = '#/player' }}>Use my own</button></p>}
            {screen === 'player' && <Player open={open} browse={browse} />}
            {screen === 'albums' && <Albums filter={filter} setFilter={setFilter} layout={layout} setLayout={setLayout} open={open} />}
            {screen === 'album' && album && <AlbumPage key={album.id} album={album} back={back} />}
            {screen === 'todo' && <Todos />}
            {screen === 'new' && <NewFiles back={back} />}
            {screen === 'settings' && <Settings theme={theme} setTheme={setTheme} />}
          </>
        )}
      </main>
      <nav className={styles.tabs} aria-label="Sections">
        <div>
          {TABS.map(({ screen: s, label, icon: Icon }) => (
            <a key={s} href={`#/${s}`} aria-current={tab === s ? 'page' : undefined} onClick={(e) => { from.current = true; if (screen === s) { e.preventDefault(); window.scrollTo?.({ top: 0, behavior: 'smooth' }) } }}>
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
