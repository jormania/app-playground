import { useMemo, useState } from 'react'
import { CalendarClock, CalendarPlus, ListChecks, Play } from 'lucide-react'
import { SearchFor } from '../../collection/bits'
import { Start } from '../../collection/Start'
import { dayWords, list, plural } from '../../shared/words'
import { usePhone } from '../../shared/usePhone'
import { useDiary } from '../app/state'
import { AddVisit } from '../components/AddVisit'
import { Bringing, ChooseExport } from '../components/Bring'
import { Doubts } from '../components/Doubts'
import { FirstFew, Panel, PosterCard } from '../components/bits'
import { Drawn } from '../components/Poster'
import { Reel } from '../components/Reel'
import { OpenStremio } from '../components/OpenStremio'
import { coming } from '../lib/coming'
import { daysApart } from '../lib/days'
import { goingWords, lastOn, partWay, shelves } from '../lib/shelf'
import { runOf, type Filter } from '../lib/view'
import styles from '../styles'
import stage from '../styles/stage.module.css'

/** Days. */
const LATELY = 14
/** As many of what you're in the middle of as stand here. The rest is in the library. */
const FEW = 6
const DEMO = ['Stalker', 'Playtime', 'Paris, Texas', 'Ran', 'Heat']
/** What is on, as it stands today: the row, a sentence, the search, then what you are in the middle of and what the diary lacks. */
export function Now({ open, browse }: { open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { lib, items, seen, today, showing, show, linked, online, sync, syncNow, bringing, stremio } = useDiary()
  const phone = usePhone()
  const [adding, setAdding] = useState(false)
  const going = useMemo(() => shelves(items).going.filter((i) => lastOn(i)), [items])
  const soon = useMemo(() => coming(items, today), [items, today])
  // Only what was filled in lately: the rest was there to be seen before.
  const filled = useMemo(() => items.flatMap((i) => { const of = i.filled.flatMap((c) => c.viewings).filter((v) => daysApart(v.at.slice(0, 10), today) <= LATELY); return of.length ? [{ t: i.t, of }] : [] }), [items, today])
  if (!lib.titles.length) {
    return (
      <Start art={<div className={stage.still} aria-hidden="true">{DEMO.map((t) => <span key={t}><Drawn title={t} /></span>)}</div>} phone={false} linked={linked} online={online && !bringing} sync={sync} retry={() => void syncNow()}
        words={{ app: 'End Credits', things: 'diary', device: '', same: '' }} demo={null}>
        {!linked ? <>
          <h1>Every movie and every episode, kept in Notion.</h1>
          <p>Your diary lives in your own Notion, so it’s the same on every phone and computer. Connect Notion first, then Stremio.</p>
          <div className={styles.actions}><a className={styles.main} href="#/settings">Connect Notion</a><button type="button" className={styles.plain} onClick={() => show('demo')}>See the demo</button></div>
        </> : sync.state === 'failed' || !online ? <>
          <h1>Notion can’t be reached just now.</h1>
          <p>{online ? sync.error : 'You’re offline.'} Your diary shows up here as soon as it can.</p>
          {online && <div className={styles.actions}><button type="button" className={styles.main} onClick={() => void syncNow()}>Try again</button></div>}
        </> : <>
          <h1>Notion is connected. Now Stremio.</h1>
          <p>With <a href="#/settings">Stremio connected</a>, what you watch comes in by itself. Older history comes from Trakt: go to <a href="https://trakt.tv/settings/data" target="_blank" rel="noopener noreferrer">Settings, Data</a> and export your data. Choose the ZIP here as it is. Your account details in it are never opened.</p>
          {bringing && <Bringing />}
          <div className={styles.actions}><ChooseExport main>Choose the ZIP</ChooseExport><button type="button" className={styles.plain} onClick={() => setAdding(true)}>Add one by hand</button></div>
        </>}
        {adding && <AddVisit close={() => setAdding(false)} open={open} />}
      </Start>
    )
  }
  const week = seen.filter((s) => { const d = daysApart(s.day, today); return d >= 0 && d < 7 })
  const [films, eps] = [week.filter((s) => s.t.kind === 'film').length, week.filter((s) => s.t.kind === 'series').length]
  const last = seen.at(-1)
  const search = <SearchFor words="Movie, series, episode, person" search={(query) => browse({ query })} />
  return (
    <>
      {phone && <div className={styles.first}>{search}</div>}
      <Reel items={items} today={today} open={open} />
      <section className={styles.hero}>
        <h1>{films + eps ? <>This week, <a href="#/diary">{list([films && plural(films, 'movie'), eps && plural(eps, 'episode')].filter((x): x is string => !!x))}</a>.</> : last ? <>Nothing this week. The last was <button type="button" onClick={() => open(last.t.id)}>{last.t.title}</button>.</> : <>Nothing in your diary yet.</>}</h1>
        {!phone && search}
        <p><button type="button" className={styles.go} onClick={() => setAdding(true)}><CalendarPlus size={18} aria-hidden /> Add something you watched elsewhere</button></p>
      </section>
      <div className={styles.bands}>
        {showing === 'mine' && !bringing && <Unsent />}
        {bringing && <Bringing />}
        {stremio.error && <p className={styles.notice} data-tone="needs">{stremio.error} <a href="#/settings">Settings</a></p>}
        {going.length > 0 && (
          <Panel title="Continue watching" icon={Play}>
            <ul className={styles.fresh}>{going.slice(0, FEW).map((i) => { const far = partWay(i); return <li key={i.t.id} className={styles.withPlay}><PosterCard title={i.t} open={open} part={far && far / 100} under={<>{goingWords(i)}<br />{dayWords(lastOn(i)!, today)}</>} /><i><OpenStremio item={i} on /></i></li> })}</ul>
            {going.length > FEW && <p className={styles.few}><a href="#/library/going">All {going.length}</a></p>}
          </Panel>
        )}
        {soon.length > 0 && (
          <Panel title="Upcoming" icon={CalendarClock}>
            <FirstFew of={soon} first={6} what="series">{(some) => <ul className={styles.fresh}>{some.map((c) => <li key={c.t.id}><PosterCard title={c.t} open={open} under={<>{c.ep}, {dayWords(c.day, today)}</>} /></li>)}</ul>}</FirstFew>
          </Panel>
        )}
        <Doubts open={open} />
        {filled.length > 0 && (
          <Panel title="Filled in" icon={ListChecks}>
            <p className={styles.quiet}>{list(filled.slice(0, 3).map((f) => `${f.t.title} ${runOf(f.of)}`))}{filled.length > 3 ? ` and ${filled.length - 3} more series` : ''}: missing from your history, but you watched the next one, so {filled.length === 1 && filled[0].of.length === 1 ? 'it’s added with that date' : 'they’re added with that date'}.</p>
            <div className={styles.actions}><button type="button" className={styles.plain} onClick={() => browse({ only: 'filled', wide: true })}>See all filled in</button></div>
          </Panel>
        )}
      </div>
      {adding && <AddVisit close={() => setAdding(false)} open={open} />}
    </>
  )
}
/** Changes go to Notion by themselves. Only one that can't get there is worth a word. */
function Unsent() {
  const { unsent, sync, online, syncNow } = useDiary()
  const refused = sync.state === 'idle' ? Math.min(sync.refused.length, unsent) : 0
  if (!unsent || (online && sync.state !== 'failed' && !refused)) return null
  if (!online) return <p className={styles.notice}>You’re offline. {plural(unsent, 'change')} will go to Notion once you’re back.</p>
  return <p className={styles.notice} data-tone="needs">{refused ? `Notion didn’t take ${plural(refused, 'change')}.` : `${plural(unsent, 'change')} couldn’t be saved to Notion. The app will keep trying.`} <button type="button" className={styles.link} onClick={() => void syncNow()}>Try again</button></p>
}
