import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { CalendarDays, CalendarPlus, Info, ListVideo, PenLine } from 'lucide-react'
import { Entry, Particulars, widest } from '../../collection/Entry'
import { SameName } from '../../collection/SameName'
import { Dictated } from '../../shared/Dictated'
import { dayWords, hours, plural } from '../../shared/words'
import { useDiary } from '../app/state'
import { AddVisit } from '../components/AddVisit'
import { PageHead, Panel, type Beside } from '../components/bits'
import { OpenStremio } from '../components/OpenStremio'
import { Poster } from '../components/Poster'
import { Seasons } from '../components/Seasons'
import type { OnStremio, Viewing } from '../domain'
import { dayOf, longDay, timeOf } from '../lib/days'
import { epOf, epWords, keyWords } from '../lib/names'
import { partWay, unnoted } from '../lib/shelf'
import { standing, STATE_NAME, type Filter, type Item } from '../lib/view'
import styles from '../styles'

/** What Stremio says of it, the telling things first. */
const stremioWords = (s: OnStremio, today: string) => capital([
  s.percent && `${s.percent}% in${s.at ? ` ${keyWords(s.at)}` : ''}`, s.watched && 'watched', s.ticked && `${plural(s.ticked, 'episode')} ticked`, s.last && `last played ${dayWords(dayOf(s.last), today)}`,
  s.library && !s.last && `in your library${s.added ? ` since ${dayWords(s.added, today)}` : ''}`,
].filter(Boolean).join(', '))
const capital = (s: string) => s && s[0].toUpperCase() + s.slice(1)
/** "S2 E3, S2 E5 and 4 more". */
const keyList = (keys: string[]) => (keys.length > 3 ? `${keys.slice(0, 2).map(keyWords).join(', ')} and ${keys.length - 2} more` : keys.map(keyWords).join(', '))
/** One title: how it stands, when you watched it, what you thought, and for a series every episode. */
export function TitlePage({ item: i, back, beside, step, browse }: { item: Item; back: () => void; beside: Beside | null; step: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { lib, today, say, showing, setViewing, dropViewing } = useDiary()
  const [adding, setAdding] = useState(false)
  const { t } = i
  const series = t.kind === 'series'
  const d = t.details
  const seek = (query: string) => browse({ query })
  const missed = unnoted(i)
  const next = d?.next && d.next.day >= today ? d.next : undefined
  // Begun at Stremio, which the diary only hears of at the end.
  const begun = !i.viewings.length && partWay(i)
  const how = begun ? `Part way: ${begun}%${t.stremio?.at ? ` into ${keyWords(t.stremio.at)}` : ''}` : (series && i.state === 'seen' ? (i.upToDate ? 'Up to date' : 'Seen to the end') : STATE_NAME[i.state]) + (series && i.seen > 0 ? (i.upToDate ? `, ${plural(i.seen, 'episode')}` : `. ${standing(i)}`) : '') + (!series && (i.state === 'left' || i.state === 'dropped') && i.stopped ? ` at ${i.stopped.percent}%` : '')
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
        <Entry
          beside
          picture={<Poster title={t} shared />}
          name={<h1 style={{ '--word': widest(t.title) } as CSSProperties}>{t.title}</h1>}
          by={<p>{[series ? 'Series' : 'Film', t.year, t.minutes && `${hours(t.minutes * 60)}${series ? ' an episode' : ''}`].filter(Boolean).join(', ')}</p>}
          state={<p><b>{how}</b></p>}
          act={<OpenStremio item={i} />}
        >
          <Particulars of={[
            [series ? 'Last watched' : 'Watched', i.last && capital(dayWords(i.last, today))],
            ['Next', series && i.state !== 'seen' && i.next && epWords(...epOf(i.next))],
            ['Comes out', next && `${epWords(...epOf(next.key))}, ${dayWords(next.day, today)}`],
            ['Stopped', i.stopped && series && i.stopped.season !== undefined && `${i.stopped.percent}% into ${epWords(i.stopped.season, i.stopped.episode!)}, ${dayWords(dayOf(i.stopped.at), today)}`],
            ['Time with it', series && spent > 0 && `About ${hours(Math.round(spent / 3600) * 3600 || spent)}`],
            ['Before your diary', i.before > 0 && `${plural(i.before, 'episode')}, taken as watched`],
            ['Without a day', i.viewings.length > 0 && missed.length > 0 && `${keyList(missed)}. Watched at Stremio, which doesn’t say when.`],
            ['At Stremio', t.stremio && stremioWords(t.stremio, today)],
          ]} />
          <div className={styles.actions}>
            <button type="button" className={styles.plain} onClick={() => setAdding(true)}><CalendarPlus size={18} aria-hidden /> Add a viewing</button>
            {i.state !== 'seen' && <button type="button" className={styles.plain} aria-pressed={t.mine.says === 'dropped'} onClick={() => say(t.id, { says: t.mine.says === 'dropped' ? undefined : 'dropped' })}>{t.mine.says === 'dropped' ? 'Not dropped after all' : 'I’ve dropped it'}</button>}
            {series && (i.state === 'left' || t.mine.says === 'watching') && <button type="button" className={styles.plain} aria-pressed={t.mine.says === 'watching'} onClick={() => say(t.id, { says: t.mine.says === 'watching' ? undefined : 'watching' })}>{t.mine.says === 'watching' ? 'Not watching it any more' : 'Still watching it'}</button>}
          </div>
        </Entry>
      </article>
      {series && i.seasons.length > 0 && <Panel title="Episodes" icon={ListVideo} count={i.seen}><Seasons key={t.id} item={i} /></Panel>}
      {!series && i.viewings.length > 0 && (
        <Panel title={i.viewings.length === 1 ? 'When you watched it' : `${i.viewings.length} times`} icon={CalendarDays}>
          <ul className={styles.times}>{[...i.viewings].reverse().map((v) => <li key={v.id}><p>{when(v)}</p><Where key={v.where ?? ''} v={v} save={(where) => setViewing(v.id, { where: where || undefined })} see={(where) => browse({ where })} />
            <button type="button" className={styles.link} onClick={() => (v.by === 'hand' ? dropViewing(v) : setViewing(v.id, { out: true }))}>{v.by === 'hand' ? 'Take it out' : 'I didn’t watch this'}</button></li>)}</ul>
        </Panel>
      )}
      {out.length > 0 && <p className={styles.quiet} data-over="">{plural(out.length, 'viewing')} {out.length === 1 ? 'doesn’t' : 'don’t'} count, as you said. <button type="button" className={styles.link} onClick={() => out.forEach((v) => setViewing(v.id, { out: undefined }))}>Count {out.length === 1 ? 'it' : 'them'} again</button></p>}
      <Panel title={<label htmlFor="mine">What you thought</label>} icon={PenLine} className={styles.thoughts}><Thoughts key={t.id} kept={t.mine.note ?? ''} save={(note) => say(t.id, { note: note || undefined })} /></Panel>
      {d && (d.genres || d.countries || d.by || d.cast) && <Panel title={series ? 'About the series' : 'About the film'} icon={Info}>
        <Particulars of={([['Genre', d.genres, (genre: string) => browse({ genre })], ['From', d.countries, seek], [series ? 'By' : 'Directed by', d.by, seek], ['With', d.cast, seek]] as const)
          .map(([name, of, go]) => of && ([name, of.map((x) => <button key={x} type="button" onClick={() => go(x)}>{x}</button>)] as const))} />
      </Panel>}
      {showing === 'mine' && <SameName title={t.title} me="films" />}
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
