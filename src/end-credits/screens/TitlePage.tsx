import { useEffect, useRef, useState } from 'react'
import { CalendarClock, CalendarDays, CalendarPlus, ExternalLink, History, Hourglass, ListVideo, PenLine, Tv } from 'lucide-react'
import { SameName } from '../../collection/SameName'
import { Dictated } from '../../shared/Dictated'
import { dayWords, hours, plural } from '../../shared/words'
import { useDiary } from '../app/state'
import { AddVisit } from '../components/AddVisit'
import { PageHead, Panel, type Beside } from '../components/bits'
import { Poster } from '../components/Poster'
import { Seasons } from '../components/Seasons'
import type { OnStremio, Viewing } from '../domain'
import { dayOf, longDay, timeOf } from '../lib/days'
import { epOf, epWords, keyWords } from '../lib/names'
import { standing, STATE_NAME, type Filter, type Item } from '../lib/view'
import { inStremio } from '../lib/stremio'
import styles from '../styles'

const stremioWords = (s: OnStremio, today: string) => [s.library ? `In your library${s.added ? ` since ${dayWords(s.added, today)}` : ''}` : 'Not in your library, but played there', s.last && `last played ${dayWords(dayOf(s.last), today)}`, s.at && `at ${keyWords(s.at)}`, s.percent && `${s.percent}% in`, s.watched && 'marked as watched', s.ticked && `${plural(s.ticked, 'episode')} ticked`].filter(Boolean).join(', ')
/** One title: how it stands, when you watched it, what you thought, and for a series every episode. */
export function TitlePage({ item: i, back, beside, step, browse }: { item: Item; back: () => void; beside: Beside | null; step: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { lib, today, say, showing, setViewing, dropViewing } = useDiary()
  const [adding, setAdding] = useState(false)
  const { t } = i
  const series = t.kind === 'series'
  const d = t.details
  const seek = (query: string) => browse({ query })
  const next = d?.next && d.next.day >= today ? d.next : undefined
  const link = inStremio(t)
  const out = lib.viewings.filter((v) => v.title === t.id && v.out && !v.gone)
  const spent = t.minutes ? t.minutes * 60 * i.viewings.length : 0
  useEffect(() => {
    if (!beside) return undefined
    const on = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('[role="dialog"]') || (e.target as HTMLElement)?.closest?.('input, textarea, select')) return
      if (e.key === 'ArrowLeft' && beside.before) step(beside.before)
      if (e.key === 'ArrowRight' && beside.after) step(beside.after)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [beside, step])
  const when = (v: Viewing) => `${v.about ? 'Around ' : ''}${longDay(dayOf(v.at))} ${dayOf(v.at).slice(0, 4)}${timeOf(v.at) ? `, ${timeOf(v.at)}` : ''}`
  return (
    <>
      <PageHead back={back} beside={beside} step={step} what="title" />
      <article className={styles.titlePage}>
        <div className={styles.titlePoster}><Poster title={t} shared /></div>
        <div>
          <h1>{t.title}</h1>
          <p className={styles.titleKind}>{[series ? 'Series' : 'Film', t.year, t.minutes && `${hours(t.minutes * 60)}${series ? ' an episode' : ''}`].filter(Boolean).join(', ')}</p>
          {d && (d.genres || d.countries || d.by || d.cast) && <dl className={styles.credits}>
            {([['Genre', d.genres, (genre: string) => browse({ genre })], ['From', d.countries, seek], [series ? 'By' : 'Directed by', d.by, seek], ['With', d.cast, seek]] as const).map(([name, of, go]) => of && <div key={name}><dt>{name}</dt><dd>{of.map((x) => <button key={x} type="button" onClick={() => go(x)}>{x}</button>)}</dd></div>)}
          </dl>}
          <ul className={styles.facts}>
            <li><Tv size={18} aria-hidden /> {series && i.state === 'seen' ? (i.upToDate ? 'Up to date' : 'Seen to the end') : STATE_NAME[i.state]}{series && i.viewings.length > 0 && (i.upToDate ? `, ${plural(i.seen, 'episode')}` : `. ${standing(i)}`)}{series && i.state !== 'seen' && i.next && `, next ${epWords(...epOf(i.next))}`}{!series && (i.state === 'left' || i.state === 'dropped') && i.stopped ? ` at ${i.stopped.percent}%` : ''}</li>
            {i.last && <li><CalendarDays size={18} aria-hidden /> {series ? 'Last watched' : 'Watched'} {dayWords(i.last, today)}</li>}
            {series && spent > 0 && <li><Hourglass size={18} aria-hidden /> About {hours(Math.round(spent / 3600) * 3600 || spent)} with it</li>}
            {i.before > 0 && <li><History size={18} aria-hidden /> {plural(i.before, 'episode')} from before your diary, taken as watched</li>}
            {next && <li><CalendarClock size={18} aria-hidden /> {epWords(...epOf(next.key))} comes out {dayWords(next.day, today)}</li>}
            {i.stopped && series && i.stopped.season !== undefined && <li><Hourglass size={18} aria-hidden /> Stopped {i.stopped.percent}% into {epWords(i.stopped.season, i.stopped.episode!)}, {dayWords(dayOf(i.stopped.at), today)}</li>}
            {t.stremio && <li><ExternalLink size={18} aria-hidden /> Stremio, as of {dayWords(t.stremio.on, today)}: {stremioWords(t.stremio, today).replace(/^./, (c) => c.toLowerCase())}</li>}
          </ul>
          <div className={styles.actions}>
            <button type="button" className={styles.plain} onClick={() => setAdding(true)}><CalendarPlus size={18} aria-hidden /> Add a viewing</button>
            {i.state !== 'seen' && <button type="button" className={styles.plain} aria-pressed={t.mine.says === 'dropped'} onClick={() => say(t.id, { says: t.mine.says === 'dropped' ? undefined : 'dropped' })}>{t.mine.says === 'dropped' ? 'Not dropped after all' : 'I’ve dropped it'}</button>}
            {series && (i.state === 'left' || t.mine.says === 'watching') && <button type="button" className={styles.plain} aria-pressed={t.mine.says === 'watching'} onClick={() => say(t.id, { says: t.mine.says === 'watching' ? undefined : 'watching' })}>{t.mine.says === 'watching' ? 'Not watching it any more' : 'Still watching it'}</button>}
            {link && showing === 'mine' && <a className={styles.go} href={link} target="_blank" rel="noopener noreferrer">Open in Stremio</a>}
          </div>
        </div>
      </article>
      {showing === 'mine' && <SameName title={t.title} me="films" />}
      {series && i.seasons.length > 0 && <Panel title="Episodes" icon={ListVideo} count={i.seen}><Seasons key={t.id} item={i} /></Panel>}
      {!series && i.viewings.length > 0 && (
        <Panel title={i.viewings.length === 1 ? 'When you watched it' : `${i.viewings.length} times`} icon={CalendarDays}>
          <ul className={styles.times}>{[...i.viewings].reverse().map((v) => <li key={v.id}><p>{when(v)}</p><Where key={v.where ?? ''} v={v} save={(where) => setViewing(v.id, { where: where || undefined })} see={(where) => browse({ where })} />
            <button type="button" className={styles.link} onClick={() => (v.by === 'hand' ? dropViewing(v) : setViewing(v.id, { out: true }))}>{v.by === 'hand' ? 'Take it out' : 'I didn’t watch this'}</button></li>)}</ul>
        </Panel>
      )}
      {out.length > 0 && <p className={styles.quiet} data-over="">{plural(out.length, 'viewing')} {out.length === 1 ? 'doesn’t' : 'don’t'} count, as you said. <button type="button" className={styles.link} onClick={() => out.forEach((v) => setViewing(v.id, { out: undefined }))}>Count {out.length === 1 ? 'it' : 'them'} again</button></p>}
      <Panel title={<label htmlFor="mine">What you thought</label>} icon={PenLine} className={styles.thoughts}><Thoughts key={t.id} kept={t.mine.note ?? ''} save={(note) => say(t.id, { note: note || undefined })} /></Panel>
      {adding && <AddVisit title={t} close={() => setAdding(false)} />}
    </>
  )
}
function Where({ v, save, see }: { v: Viewing; save: (where: string) => void; see: (where: string) => void }) {
  const [text, setText] = useState<string | null>(null)
  if (text === null) return <p className={styles.quiet}>{v.where ? <><button type="button" className={styles.link} onClick={() => see(v.where!)}>{v.where}</button> <button type="button" className={styles.link} onClick={() => setText(v.where!)}>Change</button></> : <>At home. <button type="button" className={styles.link} onClick={() => setText('')}>It was somewhere else</button></>}</p>
  return <form className={styles.where} onSubmit={(e) => { e.preventDefault(); save(text.trim()); setText(null) }}><input autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label="Where you watched it" placeholder="The cinema it was in" autoComplete="off" /><button type="submit" className={styles.small}>Keep it</button></form>
}
/** Kept a moment after you stop typing, and when you leave. */
function Thoughts({ kept, save }: { kept: string; save: (t: string) => void }) {
  const [text, setText] = useState(kept)
  const latest = useRef({ text, kept, save })
  latest.current = { text, kept, save }
  useEffect(() => { if (text === kept) return undefined; const t = setTimeout(() => save(text), 700); return () => clearTimeout(t) }, [text]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { const l = latest.current; if (l.text !== l.kept) l.save(l.text) }, [])
  return <Dictated value={text} onChange={setText} label="Speak your thoughts"><textarea id="mine" rows={text.length > 160 ? 5 : 2} value={text} onChange={(e) => setText(e.target.value)} placeholder="What stayed with you? Who would you watch it with again?" /></Dictated>
}
