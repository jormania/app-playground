import { useMemo, useState } from 'react'
import { CalendarClock, CalendarPlus, ListChecks, Play, Tv } from 'lucide-react'
import { SearchFor } from '../../collection/bits'
import { Start } from '../../collection/Start'
import { dayWords, list, plural } from '../../shared/words'
import { usePhone } from '../../shared/usePhone'
import { useDiary } from '../app/state'
import { AddVisit } from '../components/AddVisit'
import { Bringing, ChooseExport, FromTrakt } from '../components/Bring'
import { Doubts } from '../components/Doubts'
import { FirstFew, Panel, PosterCard } from '../components/bits'
import { Drawn } from '../components/Poster'
import { Reel } from '../components/Reel'
import { epOf, epWords } from '../lib/names'
import { coming } from '../lib/coming'
import { daysApart } from '../lib/days'
import { latestFirst, runOf, type Filter } from '../lib/view'
import styles from '../styles'
import stage from '../styles/stage.module.css'

/** Days. */
const LATELY = 14
const DEMO = ['Stalker', 'Playtime', 'Paris, Texas', 'Ran', 'Heat']
/** What is on, as it stands today: the row, a sentence, the search, then what you are in the middle of and what the diary lacks. */
export function Now({ open, browse }: { open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { lib, items, seen, today, showing, show, linked, online, sync, syncNow, bringing, unsent } = useDiary()
  const phone = usePhone()
  const [adding, setAdding] = useState(false)
  const going = useMemo(() => items.filter((i) => i.t.kind === 'series' && i.state === 'watching').sort(latestFirst), [items])
  const soon = useMemo(() => coming(items, today), [items, today])
  // Only what was filled in lately: the rest was there to be seen before.
  const filled = useMemo(() => items.flatMap((i) => { const of = i.filled.flatMap((c) => c.viewings).filter((v) => daysApart(v.at.slice(0, 10), today) <= LATELY); return of.length ? [{ t: i.t, of }] : [] }), [items, today])
  if (!lib.titles.length) {
    return (
      <Start art={<div className={stage.still} aria-hidden="true">{DEMO.map((t) => <span key={t}><Drawn title={t} /></span>)}</div>} phone={false} linked={linked} online={online && !bringing} sync={sync} retry={() => void syncNow()}
        words={{ app: 'End Credits', things: 'diary', device: '', same: '' }} demo={null}>
        {!linked ? <>
          <h1>Every film and every episode, kept in Notion.</h1>
          <p>Your diary lives in your own Notion, so it’s the same on every phone and computer. Connect Notion first, then add your export from Trakt.</p>
          <div className={styles.actions}><a className={styles.main} href="#/settings">Connect Notion</a><button type="button" className={styles.plain} onClick={() => show('demo')}>See the demo</button></div>
        </> : sync.state === 'failed' || !online ? <>
          <h1>Notion can’t be reached just now.</h1>
          <p>{online ? sync.error : 'You’re offline.'} Your diary shows up here as soon as it can.</p>
          {online && <div className={styles.actions}><button type="button" className={styles.main} onClick={() => void syncNow()}>Try again</button></div>}
        </> : <>
          <h1>Notion is connected. Now your export from Trakt.</h1>
          <p>In Trakt, go to <a href="https://trakt.tv/settings/data" target="_blank" rel="noopener noreferrer">Settings, Data</a> and export your data. Choose the ZIP here as it is. The file with your account’s details in it is never opened.</p>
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
  const search = <SearchFor words="Film, series, episode, cinema" search={(query) => browse({ query })} />
  return (
    <>
      {phone && <div className={styles.first}>{search}</div>}
      <Reel items={items} today={today} open={open} />
      <section className={styles.hero}>
        <h1>{films + eps ? <>This week, <a href="#/diary">{list([films && plural(films, 'film'), eps && plural(eps, 'episode')].filter((x): x is string => !!x))}</a>.</> : last ? <>Nothing this week. The last was <button type="button" onClick={() => open(last.t.id)}>{last.t.title}</button>.</> : <>Nothing in your diary yet.</>}{' '}
          {going.length > 0 && <span>You’re in the middle of <a href="#/progress/watching">{plural(going.length, 'series', 'series')}</a>.</span>}</h1>
        {!phone && search}
        <p><button type="button" className={styles.go} onClick={() => setAdding(true)}><CalendarPlus size={18} aria-hidden /> Add one you saw at the cinema</button></p>
      </section>
      <div className={styles.bands}>
        {showing === 'mine' && !bringing && unsent > 0 && sync.state !== 'busy' && <p className={styles.notice} data-tone="needs">{plural(unsent, 'change')} {unsent === 1 ? 'isn’t' : 'aren’t'} in Notion yet. <button type="button" className={styles.link} disabled={!online} onClick={() => void syncNow()}>{online ? 'Send now' : 'Waiting for a connection'}</button></p>}
        {going.length > 0 && (
          <Panel title="Going on" icon={Play}>
            <FirstFew of={going} first={6} what="series">{(some) => <ul className={styles.fresh}>{some.map((i) => <li key={i.t.id}><PosterCard title={i.t} open={open} part={i.part} under={<>{i.next ? <>Next {epWords(...epOf(i.next))}</> : <>Last {epWords(i.at!.season!, i.at!.episode!)}</>}{i.t.aired ? `, ${i.seen} of ${i.t.aired}` : ''}<br />{dayWords(i.last!, today)}</>} /></li>)}</ul>}</FirstFew>
          </Panel>
        )}
        {soon.length > 0 && (
          <Panel title="Coming up" icon={CalendarClock}>
            <FirstFew of={soon} first={6} what="series">{(some) => <ul className={styles.fresh}>{some.map((c) => <li key={c.t.id}><PosterCard title={c.t} open={open} under={<>{c.ep}, {dayWords(c.day, today)}</>} /></li>)}</ul>}</FirstFew>
          </Panel>
        )}
        <Doubts open={open} />
        {filled.length > 0 && (
          <Panel title="Filled in" icon={ListChecks}>
            <p className={styles.quiet}>{list(filled.slice(0, 3).map((f) => `${f.t.title} ${runOf(f.of)}`))}{filled.length > 3 ? ` and ${filled.length - 3} more series` : ''}: nobody noted {filled.length === 1 && filled[0].of.length === 1 ? 'it' : 'them'}, but you watched what comes after, so {filled.length === 1 && filled[0].of.length === 1 ? 'it has' : 'they have'} the day of that.</p>
            <div className={styles.actions}><a className={styles.plain} href="#/progress/filled">See all</a></div>
          </Panel>
        )}
        <AtStremio />
        <FromTrakt />
      </div>
      {adding && <AddVisit close={() => setAdding(false)} open={open} />}
    </>
  )
}
/** The way to what you have at Stremio, with what was there the last time it was read. */
function AtStremio() {
  const { items, showing, stremio, today } = useDiary()
  if (showing === 'demo') return null
  const there = items.filter((i) => i.t.stremio)
  const on = there.map((i) => i.t.stremio!.on).sort().at(-1)
  const [half, waits] = [there.filter((i) => i.t.stremio!.percent).length, there.filter((i) => i.t.stremio!.library && i.state === 'waiting').length]
  return (
    <Panel title="Your Stremio" icon={Tv}>
      {stremio.error && <p className={styles.warn}>{stremio.error}</p>}
      <p className={styles.quiet} role="status">{stremio.busy ? 'Asking Stremio what you’ve watched…' : on ? `${[half && `${half} part way`, waits && `${waits} waiting`].filter(Boolean).join(' and ') || 'Nothing part way or waiting'}, as of ${dayWords(on, today)}.` : 'Connect it, and what you watch there is added each time you open the app.'}</p>
      <div className={styles.actions}><a className={styles.plain} href="#/stremio">{stremio.on ? 'See what’s there now' : 'Connect Stremio'}</a></div>
    </Panel>
  )
}
