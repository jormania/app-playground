import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { CalendarDays, CalendarPlus, Info, ListVideo, PenLine } from 'lucide-react'
import { FirstFew } from '../../collection/bits'
import { Entry, Particulars, widest } from '../../collection/Entry'
import { SameName } from '../../collection/SameName'
import { Dictated } from '../../shared/Dictated'
import { dayWords, hours, onDay, plural } from '../../shared/words'
import { useDiary } from '../app/state'
import { AddVisit } from '../components/AddVisit'
import { PageHead, Panel, type Beside } from '../components/bits'
import { OpenStremio } from '../components/OpenStremio'
import { Poster } from '../components/Poster'
import { Seasons } from '../components/Seasons'
import type { Viewing } from '../domain'
import { aheadOf } from '../lib/coming'
import { dayOf, longDay, timeOf } from '../lib/days'
import { epWords, keyWords } from '../lib/names'
import { lastOn, onlyMarked, partWay, saying, undated, upNext } from '../lib/shelf'
import type { Filter, Item } from '../lib/view'
import styles from '../styles'

/** What only Stremio can tell. The rest of what it has is said above, in the page's own words. */
function stremioSays(i: Item, today: string): string {
  const s = i.t.stremio
  if (!s) return ''
  const on = s.last ? ` ${onDay(dayWords(dayOf(s.last), today))}` : ''
  if (onlyMarked(i) && i.t.kind === 'film') return `Marked as watched${on}`
  if (i.t.kind === 'series' && i.state === 'seen' && !i.viewings.length) return 'Marked as watched, without dates'
  return s.library && !i.viewings.length && !i.seen && i.state !== 'seen' ? `In your library${s.added ? ` since ${dayWords(s.added, today)}` : ''}` : ''
}
const capital = (s: string) => s && s[0].toUpperCase() + s.slice(1)
/** "S2 E3, S2 E5 and 4 more". */
const keyList = (keys: string[]) => (keys.length > 3 ? `${keys.slice(0, 2).map(keyWords).join(', ')} and ${keys.length - 2} more` : keys.map(keyWords).join(', '))
/** One title: how it stands, when you watched it, what you thought, and for a series every episode. */
export function TitlePage({ item: i, back, beside, step, browse }: { item: Item; back: () => void; beside: Beside | null; step: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { lib, today, say, showing, setViewing, dropViewing, mark, toast } = useDiary()
  const [adding, setAdding] = useState(false)
  const { t } = i
  const series = t.kind === 'series'
  const d = t.details
  const seek = (query: string) => browse({ query })
  const missed = undated(i)
  const ahead = useMemo(() => aheadOf(t, today), [t, today])
  const [next, far] = [series ? upNext(i) : undefined, partWay(i)]
  const out = lib.viewings.filter((v) => v.title === t.id && v.out && !v.gone)
  const skipFilled = () => {
    const keys = i.filled.map((c) => c.key)
    mark(t.id, keys, 'skipped')
    toast({ message: `${keys.length === 1 ? keyWords(keys[0]) : plural(keys.length, 'episode')} skipped`, actionLabel: 'Undo', onAction: () => mark(t.id, keys, null) })
  }
  // The movie's own day is under "When you watched it", unless Stremio alone has one.
  const day = lastOn(i)
  const film: [string, string | false | undefined] = i.viewings.length ? ['Watched', false] : i.state === 'seen' ? ['Watched', onlyMarked(i) || !day ? 'Date unknown' : capital(dayWords(day, today))] : ['Last watched', !!far && !!day && capital(dayWords(day, today))]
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
          by={<p>{[series ? 'Series' : 'Movie', t.year, t.minutes && `${hours(t.minutes * 60)}${series ? ' per episode' : ''}`].filter(Boolean).join(', ')}</p>}
          state={<p><b>{saying(i)}</b></p>}
          act={<OpenStremio item={i} />}
        >
          <Particulars of={[
            series ? ['Last watched', i.last ? capital(dayWords(i.last, today)) : i.state === 'seen' && 'Date unknown'] : film,
            ['Next episode', next && `${keyWords(next)}${far ? `, ${far}% watched` : ''}`],
            ['Upcoming', ahead.length > 0 && `${ahead[0].ep}, ${dayWords(ahead[0].day, today)}`],
            ['Stopped', series && i.seen > 0 && !far && i.stopped?.season !== undefined && `${i.stopped.percent}% into ${epWords(i.stopped.season, i.stopped.episode!)}, ${dayWords(dayOf(i.stopped.at), today)}`],
            ['Time spent', series && spent > 0 && `About ${hours(Math.round(spent / 3600) * 3600 || spent)}`],
            ['Watched earlier', i.before > 0 && `${plural(i.before, 'episode')} from before your diary`],
            ['No date', missed.length > 0 && i.viewings.length > 0 && `${keyList(missed)}, marked as watched in Stremio`],
            ['In Stremio', stremioSays(i, today)],
          ]} />
          <div className={styles.actions}>
            <button type="button" className={styles.plain} onClick={() => setAdding(true)}><CalendarPlus size={18} aria-hidden /> Add a viewing</button>
            {i.state !== 'seen' && <button type="button" className={styles.plain} aria-pressed={t.mine.says === 'dropped'} onClick={() => say(t.id, { says: t.mine.says === 'dropped' ? undefined : 'dropped' })}>{t.mine.says === 'dropped' ? 'Undo dropped' : 'I’ve dropped it'}</button>}
            {series && (i.state === 'left' || t.mine.says === 'watching') && <button type="button" className={styles.plain} aria-pressed={t.mine.says === 'watching'} onClick={() => say(t.id, { says: t.mine.says === 'watching' ? undefined : 'watching' })}>{t.mine.says === 'watching' ? 'Not watching it anymore' : 'Still watching it'}</button>}
          </div>
        </Entry>
      </article>
      {series && i.seasons.length > 0 && (
        <Panel title="Episodes" icon={ListVideo} count={i.seen}>
          {i.filled.length > 0 && <p className={styles.quiet}>{keyList(i.filled.map((c) => c.key))} {i.filled.length === 1 ? 'was' : 'were'} missing from your history and filled in. <button type="button" className={styles.link} onClick={skipFilled}>I skipped {i.filled.length === 1 ? 'it' : 'them'}</button></p>}
          <Seasons key={t.id} item={i} />
        </Panel>
      )}
      {!series && i.viewings.length > 0 && (
        <Panel title={i.viewings.length === 1 ? 'When you watched it' : `Watched ${i.viewings.length} times`} icon={CalendarDays}>
          <ul className={styles.times}>{[...i.viewings].reverse().map((v) => <li key={v.id}><p>{when(v)}</p><Where key={v.where ?? ''} v={v} save={(where) => setViewing(v.id, { where: where || undefined })} see={(where) => browse({ where })} />
            <button type="button" className={styles.link} onClick={() => (v.by === 'hand' ? dropViewing(v) : setViewing(v.id, { out: true }))}>{v.by === 'hand' ? 'Remove' : 'I didn’t watch this'}</button></li>)}</ul>
        </Panel>
      )}
      {out.length > 0 && <p className={styles.quiet} data-over="">{plural(out.length, 'viewing')} {out.length === 1 ? 'isn’t' : 'aren’t'} counted, because you said you didn’t watch {out.length === 1 ? 'it' : 'them'}. <button type="button" className={styles.link} onClick={() => out.forEach((v) => setViewing(v.id, { out: undefined }))}>Count {out.length === 1 ? 'it' : 'them'}</button></p>}
      <Panel title={<label htmlFor="mine">What you thought</label>} icon={PenLine} className={styles.thoughts}><Thoughts key={t.id} kept={t.mine.note ?? ''} save={(note) => say(t.id, { note: note || undefined })} /></Panel>
      {d && (d.genres || d.countries || d.by || d.writers || d.cast) && <Panel title={series ? 'About the series' : 'About the movie'} icon={Info}>
        <Particulars of={([[d.genres?.length === 1 ? 'Genre' : 'Genres', d.genres, (genre: string) => browse({ genre })], [d.countries?.length === 1 ? 'Country' : 'Countries', d.countries, seek], [d.by?.length === 1 ? 'Director' : 'Directors', d.by, seek], ['Written by', d.writers, seek], ['Cast', d.cast, seek]] as const)
          .map(([name, of, go]) => of && ([name, <FirstFew key={t.id} of={of} first={8}>{(few) => few.map((x) => <button key={x} type="button" onClick={() => go(x)}>{x}</button>)}</FirstFew>] as const))} />
      </Panel>}
      {showing === 'mine' && <SameName title={t.title} me="films" />}
      {adding && <AddVisit title={t} close={() => setAdding(false)} />}
    </>
  )
}
function Where({ v, save, see }: { v: Viewing; save: (where: string) => void; see: (where: string) => void }) {
  const [text, setText] = useState<string | null>(null)
  if (text === null) return <p className={styles.quiet}>{v.where ? <><button type="button" className={styles.link} onClick={() => see(v.where!)}>{v.where}</button> <button type="button" className={styles.link} onClick={() => setText(v.where!)}>Change</button></> : <>At home. <button type="button" className={styles.link} onClick={() => setText('')}>Somewhere else?</button></>}</p>
  return <form className={styles.where} onSubmit={(e) => { e.preventDefault(); save(text.trim()); setText(null) }}><input autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label="Where you watched it" placeholder="Cinema name" autoComplete="off" /><button type="submit" className={styles.small}>Save</button></form>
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
