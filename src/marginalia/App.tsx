/**
 * Marginalia: what is on the Kobo, how far you are in it, and what you wrote in its margins.
 *
 * It reads the Kobo in the browser and keeps the record, here and in Notion. It never writes to the Kobo:
 * books get there by Calibre. MARGINALIA.md has the whole of it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, ChartNoAxesColumn, Library, PenLine, SlidersHorizontal, Sparkle } from 'lucide-react'
import { ToastStack } from '../ds'
import { GuideLink } from '../shared/GuideLink'
import { readJson, writeJson } from '../shared/storage'
import { bookHash, keepFor, recall, useRoute, useSettled, type Screen } from './app/nav'
import { LibraryProvider, useLibrary, type ProviderProps } from './app/state'
import { useTheme } from './app/theme'
import { useTint } from './app/tint'
import { Ask, Connected } from './components/bits'
import { asFilter, find, NO_FILTER, underWay, type Filter } from './lib/shelf'
import { sharedWant } from './lib/wants'
import { Again } from './screens/Again'
import { BookPage } from './screens/BookPage'
import { Books, type Layout } from './screens/Books'
import { Calibre } from './screens/Calibre'
import { Care } from './screens/Care'
import { Insights } from './screens/Insights'
import { Next } from './screens/Next'
import { Notes } from './screens/Notes'
import { Reading } from './screens/Reading'
import { Settings } from './screens/Settings'
import styles from './styles/ui.module.css'

const TABS = [
  { screen: 'reading', label: 'Reading', icon: BookOpen }, { screen: 'books', label: 'Books', icon: Library },
  { screen: 'notes', label: 'Notes', icon: PenLine }, { screen: 'insights', label: 'Insights', icon: ChartNoAxesColumn }, { screen: 'next', label: 'Next', icon: Sparkle },
] as const
const LAYOUT_KEY = 'marginalia:layout'
/** Which tab a page belongs to. */
const TAB: Record<Screen, (typeof TABS)[number]['screen'] | 'settings'> = { reading: 'reading', insights: 'insights', books: 'books', book: 'books', notes: 'notes', next: 'next', settings: 'settings', calibre: 'books', care: 'books', again: 'notes' }
const TITLE: Partial<Record<Screen, string>> = { settings: 'Settings', calibre: 'Calibre', care: 'What needs a look', again: 'Revisit old passages' }

function Shell() {
  const { lib, ready, showing, show, sync, toasts } = useLibrary()
  const { route, go, swap, back, settle } = useRoute()
  const [theme, setTheme] = useTheme()
  const [filter, setFilterState] = useState<Filter>(() => asFilter(recall('filter')))
  const setFilter = useCallback((f: Filter) => { setFilterState(f); keepFor('filter', f) }, [])
  const [layout, setLayoutState] = useState<Layout>(() => { const l = readJson<unknown>(LAYOUT_KEY, 'covers'); return l === 'lines' || l === 'spines' ? l : 'covers' })
  const setLayout = (l: Layout) => { setLayoutState(l); writeJson(LAYOUT_KEY, l) }
  const open = useCallback((id: string) => go(bookHash(id)), [go])
  const browse = (f: Partial<Filter>) => { setFilter({ ...NO_FILTER, ...f }); go('#/books', true) }

  // A book shared from another app (public/marginalia.webmanifest) is put on the list to find, once you have looked at it.
  const [given, setGiven] = useState(() => sharedWant(location.search))
  const taken = useCallback(() => setGiven(null), [])
  useEffect(() => { if (given) { history.replaceState(history.state, '', `${location.pathname}#/next`); swap('#/next') } }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // It is for your own list, never for the example's.
  useEffect(() => { if (given && ready && showing === 'demo') show('mine') }, [given, ready, showing, show])

  const book = route.screen === 'book' ? lib.books.find((b) => b.id === route.id) : undefined
  const screen: Screen = route.screen === 'book' && ready && !book ? 'books' : route.screen
  const tab = TAB[screen]
  const front = useMemo(() => underWay(lib.books)[0], [lib.books])
  useTint(book ?? front)
  // A book that isn't here any more: the address shouldn't go on naming it.
  useEffect(() => { if (route.screen === 'book' && ready && !book) swap('#/books') }, [route, ready, book, swap])
  useSettled(route, ready, settle)
  // The books before and after, in the list as it is filtered; one that isn't in it has its place among all of them.
  const beside = useMemo(() => {
    if (!book) return null
    let of = find(lib, filter)
    if (!of.includes(book)) of = find(lib, { ...NO_FILTER, sort: filter.sort, left: !!book.gone })
    const i = of.indexOf(book)
    return { at: i + 1, of: of.length, before: of[i - 1]?.id, after: of[i + 1]?.id }
  }, [book, lib, filter])
  useEffect(() => { document.title = `${book?.title ?? TITLE[screen] ?? TABS.find((t) => t.screen === tab)?.label ?? ''} · Marginalia` }, [book, screen, tab])

  // What you pressed goes away with its page. The keyboard, and a screen reader, go on from the new one, not from the top of everything.
  const page = useRef<HTMLElement>(null)
  const at = book?.id ?? screen
  const was = useRef(at)
  useEffect(() => {
    if (was.current === at) return
    was.current = at
    if (!document.activeElement || document.activeElement === document.body) page.current?.focus({ preventScroll: true })
  }, [at])

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <div>
          <a href="#/reading" className={styles.brand} aria-label="Marginalia, to what you’re reading"><svg viewBox="0 0 28 28" width="26" height="26" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" d="M5 3.5h18v21H5z" /><path stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" d="M12 9.5h7.5M12 13.5h7.5M12 17.5h5" /><path stroke="var(--pencil)" strokeWidth="2.4" strokeLinecap="round" fill="none" d="M8.6 8.4c-.7 2.6.6 5.2 0 10.4" /></svg><span>Marginalia</span></a>
          <nav className={styles.tabs} aria-label="Sections">
            {TABS.map(({ screen: s, label, icon: Icon }) => (
              <a key={s} href={`#/${s}`} aria-current={tab === s ? 'page' : undefined} onClick={(e) => { if (screen === s) { e.preventDefault(); window.scrollTo?.({ top: 0, behavior: 'smooth' }) } }}><Icon size={20} strokeWidth={1.7} aria-hidden /><span>{label}</span></a>
            ))}
          </nav>
          <div className={styles.said}>
            <Connected />
            {showing === 'demo' ? <a href="#/settings" className={styles.tag}>Example</a> : sync.state !== 'off' && <a href="#/settings" className={styles.tag} data-state={sync.state}>{sync.state === 'busy' ? (sync.total ? `Notion ${sync.done}/${sync.total}` : 'Notion…') : sync.state === 'failed' ? 'Can’t reach Notion' : 'Notion'}</a>}
            <GuideLink href="/marginalia-guide.html" className={styles.icon} />
            <a href="#/settings" className={styles.icon} aria-label="Settings" title="Settings" aria-current={screen === 'settings' ? 'page' : undefined}><SlidersHorizontal size={19} strokeWidth={1.7} aria-hidden /></a>
          </div>
        </div>
      </header>
      <main ref={page} tabIndex={-1} className={styles.page} data-screen={screen}>
        {!ready ? <p className={styles.empty} role="status">Opening…</p> : (
          <>
            {showing === 'demo' && screen !== 'settings' && <p className={styles.demo}>This is an example, not your own library. <button type="button" className={styles.link} onClick={() => { show('mine'); location.hash = '#/reading' }}>Use my own Kobo</button></p>}
            {screen === 'reading' && <Reading open={open} browse={browse} />}
            {screen === 'insights' && <Insights open={open} browse={browse} />}
            {screen === 'books' && <Books filter={filter} setFilter={setFilter} layout={layout} setLayout={setLayout} open={open} />}
            {screen === 'book' && book && <BookPage key={book.id} book={book} back={() => back('#/books')} beside={beside} step={(id) => swap(bookHash(id))} open={open} browse={browse} />}
            {screen === 'notes' && <Notes open={open} />}
            {screen === 'next' && <Next open={open} given={given} taken={taken} />}
            {screen === 'calibre' && <Calibre back={() => back('#/books')} open={open} />}
            {screen === 'care' && <Care back={() => back('#/books')} open={open} />}
            {screen === 'again' && <Again back={() => back('#/notes')} open={open} />}
            {screen === 'settings' && <Settings theme={theme} setTheme={setTheme} />}
          </>
        )}
      </main>
      <Ask />
      <ToastStack toasts={toasts.toasts} onDismiss={toasts.dismiss} />
    </div>
  )
}

export default function App(props: Omit<ProviderProps, 'children'>) {
  return <LibraryProvider {...props}><Shell /></LibraryProvider>
}
