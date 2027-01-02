/**
 * End Credits: the films and series you watched, when, and how far you got.
 *
 * Notion is the record. It is filled from Trakt's export, by hand, and with what you watched at Stremio since the app was last
 * open. It never changes anything at either. END_CREDITS.md has the whole of it.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChartNoAxesColumn, Clapperboard, LibraryBig } from 'lucide-react'
import { Shell } from '../collection/Shell'
import { readJson, writeJson } from '../shared/storage'
import { lightBy, useLights } from './app/lights'
import { useReminders } from './app/reminders'
import { keepFor, recall, screenOf, titleHash, useRoute, useSettled, type Screen } from './app/nav'
import { DiaryProvider, useDiary, type ProviderProps } from './app/state'
import { useTheme } from './app/theme'
import { asFilter, find, NO_FILTER, type Filter } from './lib/view'
import { asPart, listOf, type Part } from './lib/shelf'
import { asMonth, Diary } from './screens/Diary'
import { Insights } from './screens/Insights'
import { Library, type Layout } from './screens/Library'
import { Now } from './screens/Now'
import { Settings } from './screens/Settings'
import { TitlePage } from './screens/TitlePage'
import styles from './styles'

/** What is on, the days, all there is, and what the years say. */
const TABS = [
  { screen: 'now', label: 'Now', icon: Clapperboard }, { screen: 'diary', label: 'Diary', icon: CalendarDays },
  { screen: 'library', label: 'Library', icon: LibraryBig }, { screen: 'insights', label: 'Insights', icon: ChartNoAxesColumn },
] as const
const LAYOUT_KEY = 'end-credits:layout'
const TAB: Record<Screen, (typeof TABS)[number]['screen'] | 'settings'> = { now: 'now', diary: 'diary', library: 'library', insights: 'insights', title: 'library', settings: 'settings' }

function Screens() {
  const { items, byId, ready, today, showing, show, sync, toasts, question, lib, settings } = useDiary()
  const { route, go, swap, back, settle } = useRoute()
  const [theme, setTheme] = useTheme()
  const [filter, setFilterState] = useState<Filter>(() => asFilter(recall('filter')))
  const setFilter = useCallback((f: Filter) => { setFilterState(f); keepFor('filter', f) }, [])
  const [layout, setLayoutState] = useState<Layout>(() => (readJson<unknown>(LAYOUT_KEY, 'posters') === 'lines' ? 'lines' : 'posters'))
  const setLayout = (l: Layout) => { setLayoutState(l); writeJson(LAYOUT_KEY, l) }
  const open = useCallback((id: string) => go(titleHash(id)), [go])

  useReminders({ items, today, on: settings.remind, mine: ready && showing === 'mine' })

  const at = screenOf(route.screen)
  const item = at === 'title' ? byId.get(route.id) : undefined
  const screen: Screen = at === 'title' && ready && !item ? 'library' : at
  const tab = TAB[screen]
  // The section you were in last, when the address names none.
  const [part, setPartState] = useState<Part>(() => asPart(recall('part')) ?? 'going')
  const setPart = useCallback((p: Part) => { setPartState(p); keepFor('part', p) }, [])
  const named = screen === 'library' ? asPart(route.id) : null
  useEffect(() => { if (named) setPart(named) }, [named, setPart])
  /** To the library with something asked for already. What a year or a genre leads to is watched. */
  const browse = (f: Partial<Filter>) => { setFilter({ ...NO_FILTER, ...f }); go('#/library/watched', true) }
  useEffect(() => { if (at !== route.screen) swap(`#/${at}${at === 'insights' && route.id ? `/${route.id}` : asPart(route.id) ? `/${route.id}` : ''}`) }, [at, route, swap])
  // The room is lit by the title you are looking at, or else by the one you watched last. On the front page the row sees to it, in the diary and in Insights they do themselves.
  const last = useMemo(() => items.filter((i) => i.last).sort((a, b) => b.viewings.at(-1)!.at.localeCompare(a.viewings.at(-1)!.at))[0], [items])
  const lit = item?.t ?? last?.t
  const lights = useLights()
  const own = (screen === 'now' && lib.titles.length > 0) || screen === 'diary' || screen === 'insights'
  useEffect(() => { if (!own) lightBy(lit) }, [own, lit, lights])
  // A title that isn't here any more: the address shouldn't go on naming it.
  useEffect(() => { if (route.screen === 'title' && ready && !item) swap('#/library') }, [route, ready, item, swap])
  useSettled(route, ready, settle)
  const beside = useMemo(() => {
    if (!item) return null
    let of = listOf(items, filter, part)
    if (!of.includes(item)) of = find(items, { ...NO_FILTER, sort: filter.sort })
    const i = of.indexOf(item)
    return i < 0 ? null : { at: i + 1, of: of.length, before: of[i - 1]?.t.id, after: of[i + 1]?.t.id }
  }, [item, items, filter, part])
  useEffect(() => { document.title = `${item?.t.title ?? (screen === 'settings' ? 'Settings' : TABS.find((t) => t.screen === tab)?.label ?? '')} · End Credits` }, [item, screen, tab])
  return (
    <Shell
      app="films" styles={styles} homeSays="what’s on now" tabs={TABS} tab={tab} screen={screen} at={item?.t.id ?? screen} narrow={screen === 'settings' || screen === 'title'}
      connected={null} demo={showing === 'demo'} showMine={() => show('mine')} sync={sync} ready={ready} toasts={toasts} question={question}
    >
      {screen === 'now' && <Now open={open} browse={browse} />}
      {screen === 'diary' && <Diary month={asMonth(route.id) ?? today.slice(0, 7)} turn={(m) => swap(`#/diary/${m}`)} open={open} />}
      {screen === 'library' && <Library part={named ?? part} turn={(p) => swap(`#/library/${p}`, true)} filter={filter} setFilter={setFilter} layout={layout} setLayout={setLayout} open={open} />}
      {screen === 'title' && item && <TitlePage key={item.t.id} item={item} back={() => back('#/library')} beside={beside} step={(id) => swap(titleHash(id))} browse={browse} />}
      {screen === 'insights' && <Insights year={route.id} turn={(y) => swap(`#/insights/${y}`)} open={open} browse={browse} />}
      {screen === 'settings' && <Settings theme={theme} setTheme={setTheme} />}
    </Shell>
  )
}
export default function App(props: Omit<ProviderProps, 'children'>) {
  return <DiaryProvider {...props}><Screens /></DiaryProvider>
}
