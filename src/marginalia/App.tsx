/**
 * Marginalia: what is on the Kobo, how far you are in it, and what you wrote in its margins.
 *
 * It reads the Kobo in the browser and keeps the record, here and in Notion. It never writes to the Kobo:
 * books get there by Calibre. MARGINALIA.md has the whole of it.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { BookOpen, ChartNoAxesColumn, Library, PenLine, Sparkle } from 'lucide-react'
import { Shell } from '../collection/Shell'
import { readJson, writeJson } from '../shared/storage'
import { lightBy, useLights } from './app/lights'
import { bookHash, keepFor, parse, recall, useRoute, useSettled, type Screen } from './app/nav'
import { useKeepUp } from './app/keepUp'
import { LibraryProvider, useLibrary, type ProviderProps } from './app/state'
import { useTheme } from './app/theme'
import { Connected } from './components/bits'
import { asFilter, find, NO_FILTER, underWay, type Filter } from './lib/shelf'
import { NO_WISH, type Wish } from './lib/next'
import { PRIZES } from './data/prizes'
import { NO_PRIZE_LOOK, type PrizeLook } from './lib/prizes'
import { sharedWant } from './lib/wants'
import { Again } from './screens/Again'
import { BookPage } from './screens/BookPage'
import { Books, type Layout } from './screens/Books'
import { Calibre } from './screens/Calibre'
import { FirstLines } from './screens/FirstLines'
import { History } from './screens/History'
import { Insights } from './screens/Insights'
import { asHalf, Next, type Half } from './screens/Next'
import { Notes } from './screens/Notes'
import { Rate } from './screens/Rate'
import { PrizeWinners } from './screens/Prizes'
import { Settings } from './screens/Settings'
import { asSide, Today, type Side } from './screens/Today'
import { Todo } from './screens/Todo'
import styles from './styles'

/** How things stand, what comes next, everything you have, what you wrote in it, and what it says of you over time. */
const TABS = [
  { screen: 'today', label: 'Today', icon: BookOpen }, { screen: 'next', label: 'Next', icon: Sparkle }, { screen: 'books', label: 'Books', icon: Library },
  { screen: 'notes', label: 'Notes', icon: PenLine }, { screen: 'insights', label: 'Insights', icon: ChartNoAxesColumn },
] as const
const LAYOUT_KEY = 'marginalia:layout'
/** The half of Next, and of Today, you were in last. */
const [HALF_KEY, SIDE_KEY] = ['marginalia:next', 'marginalia:today']
/** Which tab a page belongs to. */
const TAB: Record<Screen, (typeof TABS)[number]['screen'] | 'settings'> = { today: 'today', insights: 'insights', books: 'books', book: 'books', notes: 'notes', next: 'next', settings: 'settings', calibre: 'books', todo: 'today', again: 'notes', history: 'today', rate: 'today', prizes: 'next', lines: 'next' }
/** Screens for reading rather than looking. */
const NARROW = new Set<Screen>(['settings', 'notes', 'book', 'calibre', 'again', 'history', 'rate', 'lines'])
const TITLE: Partial<Record<Screen, string>> = { settings: 'Settings', calibre: 'Calibre', todo: 'To do', again: 'Reread a passage', history: 'History', rate: 'What did you think?', prizes: 'Prize winners', lines: 'First lines' }

function Screens() {
  const { lib, ready, showing, show, sync, toasts, question } = useLibrary()
  const { route, go, swap, back, settle } = useRoute()
  useKeepUp()
  const [theme, setTheme] = useTheme()
  const [filter, setFilterState] = useState<Filter>(() => asFilter(recall('filter')))
  const setFilter = useCallback((f: Filter) => { setFilterState(f); keepFor('filter', f) }, [])
  const [layout, setLayoutState] = useState<Layout>(() => { const l = readJson<unknown>(LAYOUT_KEY, 'covers'); return l === 'lines' || l === 'spines' || l === 'shelves' ? l : 'covers' })
  const setLayout = (l: Layout) => { setLayoutState(l); writeJson(LAYOUT_KEY, l) }
  const open = useCallback((id: string) => go(bookHash(id)), [go])
  const browse = (f: Partial<Filter>) => { setFilter({ ...NO_FILTER, ...f }); go('#/books', true) }

  /** To Next, with something in mind already. */
  const seek = (w: Partial<Wish>) => { keepFor('wish', { ...NO_WISH, ...w }); keepFor('dealt', []); keepFor('round', 0); go('#/next/kobo', true) }

  /** To the prize winners, of one prize or all of them. */
  const toPrize = (l: Partial<PrizeLook>) => { const to = l.prize ? `#/prizes/${l.prize}` : '#/prizes'; keepFor(to, { ...NO_PRIZE_LOOK, ...l }); return to }
  const winners = (l: Partial<PrizeLook>) => { go(toPrize(l), true) }

  // A book shared from another app (public/marginalia.webmanifest) is put on the list to find, once you have looked at it.
  const [given, setGiven] = useState(() => sharedWant(location.search))
  const taken = useCallback(() => setGiven(null), [])
  useEffect(() => { if (given) { history.replaceState(history.state, '', `${location.pathname}#/next/find`); swap('#/next/find') } }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // It is for your own list, never for the example's.
  useEffect(() => { if (given && ready && showing === 'demo') show('mine') }, [given, ready, showing, show])

  const book = route.screen === 'book' ? lib.books.find((b) => b.id === route.id) : undefined
  const screen: Screen = route.screen === 'book' && ready && !book ? 'books' : route.screen
  const tab = TAB[screen]
  const half: Half = asHalf(route.id) ?? asHalf(readJson<unknown>(HALF_KEY, 'kobo')) ?? 'kobo'
  useEffect(() => { if (screen !== 'next') return; writeJson(HALF_KEY, half); if (route.id !== half) swap(`#/next/${half}`) }, [screen, half, route, swap])
  const side: Side = (screen === 'today' && asSide(route.id)) || asSide(readJson<unknown>(SIDE_KEY, 'reading')) || 'reading'
  // The address is asked again: a book shared from another app has just been taken to Next (above).
  useEffect(() => { if (screen !== 'today' || parse(location.hash).screen !== 'today') return; writeJson(SIDE_KEY, side); if (route.id !== side) swap(`#/today/${side}`) }, [screen, side, route, swap])
  const prize = screen === 'prizes' ? PRIZES.find((p) => p.id === route.id) : undefined
  const front = useMemo(() => underWay(lib.books)[0], [lib.books])
  // The room is lit by the book you are looking at, or else by the one you are reading. On the front page the shelf sees to it.
  const lit = book ?? front
  const lights = useLights()
  const shelf = screen === 'today' && side === 'reading' && lib.books.some((b) => !b.gone)
  useEffect(() => { if (!shelf) lightBy(lit) }, [shelf, lit, lights])
  // A book that isn't here any more: the address shouldn't go on naming it.
  useEffect(() => { if (route.screen === 'book' && ready && !book) swap('#/books') }, [route, ready, book, swap])
  useSettled(route, ready, settle)
  // The books before and after, in the list as it is filtered; one that isn't in it has its place among all of them.
  const beside = useMemo(() => {
    if (!book) return null
    const covers = showing === 'mine'
    let of = find(lib, filter, covers)
    if (!of.includes(book)) of = find(lib, { ...NO_FILTER, sort: filter.sort, left: !!book.gone }, covers)
    const i = of.indexOf(book)
    return { at: i + 1, of: of.length, before: of[i - 1]?.id, after: of[i + 1]?.id }
  }, [book, lib, filter, showing])
  useEffect(() => { document.title = `${book?.title ?? prize?.name ?? TITLE[screen] ?? TABS.find((t) => t.screen === tab)?.label ?? ''} · Marginalia` }, [book, prize, screen, tab])

  return (
    <Shell
      app="books" styles={styles} homeSays="today" tabs={TABS} tab={tab} screen={screen} at={book?.id ?? prize?.id ?? screen} narrow={NARROW.has(screen)}
      connected={<Connected />} demo={showing === 'demo'} showMine={() => show('mine')} sync={sync} ready={ready} toasts={toasts} question={question}
    >
      {screen === 'today' && <Today side={side} turn={(s) => swap(`#/today/${s}`, true)} open={open} browse={browse} />}
      {screen === 'history' && <History back={() => back('#/today/news')} open={open} />}
      {screen === 'rate' && <Rate back={() => back('#/today/news')} open={open} />}
      {screen === 'insights' && <Insights open={open} browse={browse} seek={seek} />}
      {screen === 'books' && <Books filter={filter} setFilter={setFilter} layout={layout} setLayout={setLayout} open={open} seek={seek} />}
      {screen === 'book' && book && <BookPage key={book.id} book={book} back={() => back('#/books')} beside={beside} step={(id) => swap(bookHash(id))} open={open} browse={browse} winners={winners} />}
      {screen === 'prizes' && <PrizeWinners key={prize?.id ?? ''} prize={prize} turnTo={(l) => swap(toPrize(l), true)} back={() => back('#/next/find')} open={open} seek={seek} />}
      {screen === 'lines' && <FirstLines back={() => back('#/next/kobo')} open={open} />}
      {screen === 'notes' && <Notes open={open} />}
      {screen === 'next' && <Next half={half} turn={(h) => swap(`#/next/${h}`, true)} open={open} given={given} taken={taken} winners={winners} />}
      {screen === 'calibre' && <Calibre back={() => back('#/books')} open={open} />}
      {screen === 'todo' && <Todo back={() => back('#/today/news')} open={open} />}
      {screen === 'again' && <Again back={() => back('#/notes')} open={open} />}
      {screen === 'settings' && <Settings theme={theme} setTheme={setTheme} />}
    </Shell>
  )
}

export default function App(props: Omit<ProviderProps, 'children'>) {
  return <LibraryProvider {...props}><Screens /></LibraryProvider>
}
