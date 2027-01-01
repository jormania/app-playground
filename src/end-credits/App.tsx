/**
 * End Credits: the films and series you watched, when, and how far you got.
 *
 * Notion is the record. It is filled from Trakt's export, by hand, and with what you watched at Stremio since the app was last
 * open. It never changes anything at either. END_CREDITS.md has the whole of it.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, Clapperboard, LibraryBig, ListVideo, Sparkles } from 'lucide-react'
import { Shell } from '../collection/Shell'
import { readJson, writeJson } from '../shared/storage'
import { lightBy, useLights } from './app/lights'
import { keepFor, recall, titleHash, useRoute, useSettled, type Screen } from './app/nav'
import { DiaryProvider, useDiary, type ProviderProps } from './app/state'
import { useTheme } from './app/theme'
import { asFilter, find, NO_FILTER, type Filter } from './lib/view'
import { asMonth, Diary } from './screens/Diary'
import { Now } from './screens/Now'
import { asSide, Progress, type Side } from './screens/Progress'
import { Settings } from './screens/Settings'
import { Stremio } from './screens/Stremio'
import { TitlePage } from './screens/TitlePage'
import { Titles, type Layout } from './screens/Titles'
import { Year } from './screens/Year'
import styles from './styles'

/** What is on, the calendar, how far you are, everything there is, and the year behind you. */
const TABS = [
  { screen: 'now', label: 'Now', icon: Clapperboard }, { screen: 'diary', label: 'Diary', icon: CalendarDays }, { screen: 'progress', label: 'Progress', icon: ListVideo },
  { screen: 'titles', label: 'Titles', icon: LibraryBig }, { screen: 'year', label: 'Year', icon: Sparkles },
] as const
const [LAYOUT_KEY, SIDE_KEY] = ['end-credits:layout', 'end-credits:progress']
const TAB: Record<Screen, (typeof TABS)[number]['screen'] | 'settings'> = { now: 'now', diary: 'diary', progress: 'progress', titles: 'titles', year: 'year', title: 'titles', stremio: 'now', settings: 'settings' }
const NARROW = new Set<Screen>(['settings', 'title', 'progress'])
const TITLE: Partial<Record<Screen, string>> = { settings: 'Settings', stremio: 'Your Stremio' }

function Screens() {
  const { items, byId, ready, today, showing, show, sync, toasts, question, lib, seen } = useDiary()
  const { route, go, swap, back, settle } = useRoute()
  const [theme, setTheme] = useTheme()
  const [filter, setFilterState] = useState<Filter>(() => asFilter(recall('filter')))
  const setFilter = useCallback((f: Filter) => { setFilterState(f); keepFor('filter', f) }, [])
  const [layout, setLayoutState] = useState<Layout>(() => (readJson<unknown>(LAYOUT_KEY, 'posters') === 'lines' ? 'lines' : 'posters'))
  const setLayout = (l: Layout) => { setLayoutState(l); writeJson(LAYOUT_KEY, l) }
  // The first days of a month have little in them: until this one has something, the diary opens on the last that does.
  const month = useMemo(() => { const now = today.slice(0, 7); return seen.some((s) => s.day.startsWith(now)) ? now : seen.at(-1)?.day.slice(0, 7) ?? now }, [seen, today])
  const open = useCallback((id: string) => go(titleHash(id)), [go])
  const browse = (f: Partial<Filter>) => { setFilter({ ...NO_FILTER, ...f }); go('#/titles', true) }

  const item = route.screen === 'title' ? byId.get(route.id) : undefined
  const screen: Screen = route.screen === 'title' && ready && !item ? 'titles' : route.screen
  const tab = TAB[screen]
  const side: Side = (screen === 'progress' && asSide(route.id)) || asSide(readJson<unknown>(SIDE_KEY, 'watching')) || 'watching'
  useEffect(() => { if (screen !== 'progress') return; writeJson(SIDE_KEY, side); if (route.id !== side) swap(`#/progress/${side}`) }, [screen, side, route, swap])
  // The room is lit by the title you are looking at, or else by the one you watched last. On the front page the row sees to it, in the diary and the year they do themselves.
  const last = useMemo(() => items.filter((i) => i.last).sort((a, b) => b.viewings.at(-1)!.at.localeCompare(a.viewings.at(-1)!.at))[0], [items])
  const lit = item?.t ?? last?.t
  const lights = useLights()
  const own = (screen === 'now' && lib.titles.length > 0) || screen === 'diary' || screen === 'year'
  useEffect(() => { if (!own) lightBy(lit) }, [own, lit, lights])
  // A title that isn't here any more: the address shouldn't go on naming it.
  useEffect(() => { if (route.screen === 'title' && ready && !item) swap('#/titles') }, [route, ready, item, swap])
  useSettled(route, ready, settle)
  const beside = useMemo(() => {
    if (!item) return null
    let of = find(items, filter)
    if (!of.includes(item)) of = find(items, { ...NO_FILTER, sort: filter.sort })
    const i = of.indexOf(item)
    return { at: i + 1, of: of.length, before: of[i - 1]?.t.id, after: of[i + 1]?.t.id }
  }, [item, items, filter])
  useEffect(() => { document.title = `${item?.t.title ?? TITLE[screen] ?? TABS.find((t) => t.screen === tab)?.label ?? ''} · End Credits` }, [item, screen, tab])
  return (
    <Shell
      app="films" styles={styles} homeSays="what’s on now" tabs={TABS} tab={tab} screen={screen} at={item?.t.id ?? screen} narrow={NARROW.has(screen)}
      connected={null} demo={showing === 'demo'} showMine={() => show('mine')} sync={sync} ready={ready} toasts={toasts} question={question}
    >
      {screen === 'now' && <Now open={open} browse={browse} />}
      {screen === 'diary' && <Diary month={asMonth(route.id) ?? month} turn={(m) => swap(`#/diary/${m}`)} open={open} />}
      {screen === 'progress' && <Progress side={side} turn={(s) => swap(`#/progress/${s}`, true)} open={open} />}
      {screen === 'titles' && <Titles filter={filter} setFilter={setFilter} layout={layout} setLayout={setLayout} open={open} />}
      {screen === 'title' && item && <TitlePage key={item.t.id} item={item} back={() => back('#/titles')} beside={beside} step={(id) => swap(titleHash(id))} browse={browse} />}
      {screen === 'year' && <Year year={route.id} turn={(y) => swap(`#/year/${y}`)} open={open} browse={browse} />}
      {screen === 'stremio' && <Stremio back={() => back('#/now')} open={open} />}
      {screen === 'settings' && <Settings theme={theme} setTheme={setTheme} />}
    </Shell>
  )
}
export default function App(props: Omit<ProviderProps, 'children'>) {
  return <DiaryProvider {...props}><Screens /></DiaryProvider>
}
