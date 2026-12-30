/**
 * Liner Notes: what is on the music player, how good it is, and what is still to be done to it.
 *
 * It reads the player in the browser and keeps the record, here and in Notion. It never writes to the
 * player: moving files is the music-library skill's work, and the list is how the two hand over.
 * LINER_NOTES.md has the whole of it.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Disc3, FolderInput, LayoutGrid, ListChecks } from 'lucide-react'
import { Shell } from '../collection/Shell'
import { readJson, writeJson } from '../shared/storage'
import { NotesProvider, useNotes, type ProviderProps } from './app/state'
import { albumHash, keepFor, recall, useRoute, useSettled, type Screen } from './app/nav'
import { useTheme } from './app/theme'
import { usePhone } from './app/usePhone'
import { useWeighed } from './app/weighed'
import { Connected } from './components/Status'
import { twiceOver } from './lib/checks'
import { asFilter, find, NO_FILTER, type Filter } from './lib/find'
import { AlbumPage } from './screens/AlbumPage'
import { Albums, type Layout } from './screens/Albums'
import { History } from './screens/History'
import { NewFiles } from './screens/NewFiles'
import { Player } from './screens/Player'
import { Settings } from './screens/Settings'
import { Space } from './screens/Space'
import { Todos } from './screens/Todos'
import styles from './styles'

const TABS = [
  { screen: 'player', label: 'Player', icon: Disc3 }, { screen: 'albums', label: 'Albums', icon: LayoutGrid },
  { screen: 'new', label: 'New music', icon: FolderInput }, { screen: 'todo', label: 'To do', icon: ListChecks },
] as const
const LAYOUT_KEY = 'liner-notes:layout'
/** Which tab a page belongs to. */
const TAB: Record<Screen, (typeof TABS)[number]['screen'] | 'settings'> = { player: 'player', history: 'player', space: 'player', albums: 'albums', album: 'albums', todo: 'todo', new: 'new', settings: 'settings' }
/** Screens for reading rather than looking. */
const NARROW = new Set<Screen>(['todo', 'new', 'settings', 'history', 'space'])
const TITLE: Partial<Record<Screen, string>> = { history: 'History', space: 'Space', settings: 'Settings' }

function Screens() {
  const { lib, ready, showing, show, sync, toasts, question } = useNotes()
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
    if (!of.includes(album)) of = find(lib.albums, NO_FILTER, twice)
    const i = of.indexOf(album)
    return { at: i + 1, of: of.length, before: of[i - 1]?.id, after: of[i + 1]?.id }
  }, [album, lib.albums, filter])
  useEffect(() => { document.title = `${album?.title ?? TITLE[screen] ?? (TABS.find((t) => t.screen === tab)?.label ?? '')} · Liner Notes` }, [album, screen, tab])
  const waiting = lib.todos.filter((t) => t.state !== 'done').length
  const { open: undecided } = useWeighed()
  // The music folder is on the computer. A phone has no use for its page, unless it was sent there.
  const phone = usePhone()
  const badge = { new: undecided.length, todo: waiting, player: 0, albums: 0 }
  const tabs = TABS.filter((t) => t.screen !== 'new' || !phone || screen === 'new').map((t) => ({ ...t, badge: badge[t.screen] }))

  return (
    <Shell
      app="music" styles={styles} homeSays="the player" tabs={tabs} tab={tab} screen={screen} at={album?.id ?? screen} narrow={NARROW.has(screen)}
      connected={<Connected />} demo={showing === 'demo'} showMine={() => show('mine')} sync={sync} ready={ready} toasts={toasts} question={question}
    >
      {screen === 'player' && <Player open={open} browse={browse} />}
      {screen === 'history' && <History back={() => back('#/player')} />}
      {screen === 'space' && <Space back={() => back('#/player')} open={open} browse={browse} />}
      {screen === 'albums' && <Albums filter={filter} setFilter={setFilter} layout={layout} setLayout={setLayout} open={open} />}
      {screen === 'album' && album && <AlbumPage key={album.id} album={album} back={() => back('#/albums')} beside={beside!} step={(id) => swap(albumHash(id))} />}
      {screen === 'todo' && <Todos />}
      {screen === 'new' && <NewFiles />}
      {screen === 'settings' && <Settings theme={theme} setTheme={setTheme} />}
    </Shell>
  )
}

export default function App(props: Omit<ProviderProps, 'children'>) {
  return <NotesProvider {...props}><Screens /></NotesProvider>
}
