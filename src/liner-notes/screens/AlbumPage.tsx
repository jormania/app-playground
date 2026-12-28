import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, AudioLines, Check, ChevronLeft, ChevronRight, ExternalLink, ListMusic, PenLine, RotateCw, TriangleAlert } from 'lucide-react'
import { Modal } from '../../ds'
import { Dictated } from '../../shared/Dictated'
import { useNotes } from '../app/state'
import { Checklist, EveryFile, Panel, setWide, Sticker } from '../components/bits'
import { Groove, level } from '../components/Groove'
import { Record } from '../components/Record'
import { Sleeve } from '../components/Sleeve'
import { light, lightOf, useLights } from '../app/lights'
import { TodoForm } from '../components/TodoForm'
import type { Album, Todo, Trouble } from '../domain'
import { listen, sample, say, type Ceiling } from '../lib/audio/ceiling'
import { absent, checklist, clock, openTroubles, shortOnes, twiceOver } from '../lib/checks'
import { KIND } from '../lib/brief'
import { askedFor, firstDayOf } from '../lib/find'
import { catalogueOf, fit, pageOf } from '../lib/published'
import { formatOf, lowestKbps, meanKbps, tierOf } from '../lib/quality'
import { totalSecs } from '../lib/scan'
import { canRemember, type SourceFile } from '../lib/source'
import { todoAbout, todoBack, todoFor, type NewTodo } from '../lib/suggest'
import { dayWords, gb, hours, plural } from '../lib/words'
import type { Track } from '../domain'
import styles from '../styles/ui.module.css'

/** Decode three tracks here and see where their treble ends. */
export function useSoundTest() {
  const [state, setState] = useState<'idle' | 'busy' | 'failed' | ReturnType<typeof say>>('idle')
  const here = useRef(true)
  useEffect(() => { here.current = true; return () => { here.current = false } }, [])
  const run = async (tracks: Track[], fileOf: (t: Track) => SourceFile | undefined) => {
    setState('busy')
    const heard: Ceiling[] = []
    for (const t of sample(tracks)) { const f = fileOf(t); if (!f) continue; try { heard.push(await listen(await f.open())) } catch { /* the next one may do */ } if (!here.current) return }
    setState(heard.length ? say(heard) : 'failed')
  }
  return { state, run }
}
export function SoundTest({ test, go }: { test: ReturnType<typeof useSoundTest>['state']; go: () => void }) {
  if (typeof test === 'object') return <Checklist checks={[{ id: 'sound', label: test.state === 'bad' ? 'Not as good as it claims' : test.state === 'look' ? 'Maybe not as good as it claims' : 'As good as it claims', state: test.state, detail: test.detail }]} />
  return (
    <p className={styles.tryIt}>
      <button type="button" className={styles.small} disabled={test === 'busy'} onClick={go}><AudioLines size={16} aria-hidden /> {test === 'busy' ? 'Listening to three tracks…' : 'Test the sound'}</button>
      <span>{test === 'failed' ? 'The browser couldn’t play them.' : 'Listens for a poor copy dressed up as a good one.'}</span>
    </p>
  )
}

export function AlbumPage({ album: a, back, beside, step }: { album: Album; back: () => void; beside: { at: number; of: number; before?: string; after?: string }; step: (id: string) => void }) {
  const { lib, today, addTodos, setNote, setFine, forget, filesOf, settings, showing, readPlayer, reading, recheck, rechecking, lookUp, looking, stopLooking } = useNotes()
  const [said, setSaid] = useState<Partial<Record<Trouble, string>>>({})
  const [large, setLarge] = useState(false)
  const [form, setForm] = useState<NewTodo | Todo | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const twice = useMemo(() => twiceOver(lib.albums), [lib.albums])
  const checks = checklist(a, twice.has(a.id))
  const open = openTroubles(a, twice)
  const flagged = new Set(open.flatMap((c) => c.files ?? []))
  const asked = askedFor(a, lib.todos)
  const sound = useSoundTest()
  const files = filesOf(a)
  const gaps = absent(a)
  const short = new Map(shortOnes(a).map((x) => [x.t.file, x.published]))
  const list = a.published
  const laid = useMemo(() => (list?.id ? fit(a.tracks, list.tracks) : null), [a.tracks, list])
  // Where the player can be plugged in: a phone and the browsers that can't open a folder again have the whole reading.
  const canCheck = showing === 'demo' || canRemember()
  const again = async (id: Trouble) => { setSaid((s) => ({ ...s, [id]: undefined })); const r = await recheck(a, id); if (r) setSaid((s) => ({ ...s, [id]: r.solved ? undefined : r.said })) }
  // Left and right walk the shelf, unless something is being typed or a dialog is open.
  const walk = useRef({ beside, step }); walk.current = { beside, step }
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented || (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [role=slider], [role=radiogroup]') || document.querySelector('[role=dialog]')) return
      const to = e.key === 'ArrowLeft' ? walk.current.beside.before : e.key === 'ArrowRight' ? walk.current.beside.after : undefined
      if (to) { e.preventDefault(); walk.current.step(to) }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
  // The room takes this record's light.
  const lights = useLights()
  useEffect(() => { light(lightOf(a)) }, [a.id, a.artist, a.title, a.hasCover, lights]) // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (file: string | null) => setChosen((c) => (c === file ? null : file))
  const older = a.filesFrom && a.filesFrom < a.firstSeen && a.firstSeen === firstDayOf(lib.albums)
  const discs = new Set([...a.tracks, ...gaps].map((t) => t.disc)).size > 1
  // What isn't there stands where it would be, by name once a published list is known.
  const rows = !gaps.length ? a.tracks : [...a.tracks, ...gaps].sort((x, y) => x.disc - y.disc || (x.no ?? 999) - (y.no ?? 999))
  const toName = gaps.length > 0 && !list && !a.gone
  const other = twice.has(a.id) ? lib.albums.filter((x) => x.id !== a.id && !x.gone && x.title === a.title && x.artist === a.artist).map((x) => x.folder) : []
  return (
    <article className={styles.album}>
      <div className={styles.shelf}>
        <button type="button" className={styles.back} onClick={back}><ArrowLeft size={18} aria-hidden /> Back</button>
        <nav aria-label="Albums beside this one">
          <button type="button" className={styles.icon} aria-label="The album before" title="The album before" disabled={!beside.before} onClick={() => step(beside.before!)}><ChevronLeft size={22} aria-hidden /></button>
          <span>{beside.at} of {beside.of}</span>
          <button type="button" className={styles.icon} aria-label="The next album" title="The next album" disabled={!beside.after} onClick={() => step(beside.after!)}><ChevronRight size={22} aria-hidden /></button>
        </nav>
      </div>
      <header>
        <div className={styles.deck}>
          <Record album={{ ...a, missing: gaps.map((g) => g.key) }} label={<Sleeve album={a} />} chosen={chosen} choose={setChosen} />
          <button type="button" className={styles.enlarge} aria-label="The cover, larger" onClick={() => setLarge(true)}><Sleeve album={a} shared /></button>
        </div>
        <div>
          <h1 style={setWide(a.title)}>{a.title}</h1>
          <p className={styles.by}>{[a.artist, a.year].filter(Boolean).join(', ')}</p>
          <p className={styles.format}>{formatOf(a.tracks)}</p>
          {!a.gone && open.length > 0 && <p className={styles.stickers}>{open.map((c) => <Sticker key={c.id} id={c.id} />)}</p>}
          <p className={styles.quiet}>{plural(a.tracks.length, 'track')}, {hours(totalSecs(a))}, {gb(a.bytes)}{a.genre && `. ${a.genre}`}</p>
          <p className={styles.quiet}>{a.gone ? `Left the player ${dayWords(a.gone, today)}.` : older ? `It was there the first time, ${dayWords(a.firstSeen, today)}. The files are from ${dayWords(a.filesFrom!, today)}.` : `On the player since ${dayWords(a.firstSeen, today)}.`}</p>
        </div>
      </header>

      {a.gone && (
        <Panel title="No longer on the player">
          <p className={styles.quiet}>It’s remembered here, with your note. If the skill removed it, the files are on your laptop in “Music - removed from player”.</p>
          {asked.length > 0
            ? <ul className={styles.asked}>{asked.map((t) => <li key={t.id}><span><b>{KIND[t.kind].label}</b> is on your to-do list.</span> <button type="button" className={styles.link} onClick={() => setForm(t)}>Change</button></li>)}</ul>
            : <div className={styles.actions}><button type="button" className={styles.plain} onClick={() => addTodos([todoBack(a)])}>Put it back on the player</button></div>}
        </Panel>
      )}
      <div className={styles.columns}>
      <div>

      {!a.gone && (
        <Panel title={open.length ? 'What needs a look' : 'All in order'} icon={open.length ? TriangleAlert : Check} tone={open.length ? 'needs' : undefined}>
          <Checklist checks={checks.map((c) => ({ ...c, after: c.state === 'ok' || c.fine ? undefined : said[c.id] }))} action={(c) => {
            if (c.state === 'ok') return null
            const id = c.id as Trouble
            const now = rechecking === `${a.id} ${id}`
            return (
              <span className={styles.acts}>
                {!c.fine && canCheck && <button type="button" className={styles.small} disabled={!!rechecking || !!reading || !!looking} onClick={() => void again(id)}><RotateCw size={15} aria-hidden data-turning={now || undefined} /> {now ? 'Checking…' : 'Check again'}</button>}
                <button type="button" className={styles.link} onClick={() => setFine(a.id, id, !c.fine)}>{c.fine ? 'Warn me again' : 'It’s fine, don’t warn me'}</button>
              </span>
            )
          }} />
          <div className={styles.listed}>
            {list && <p className={styles.quiet}>{list.id
              ? <>Checked {dayWords(list.on, today)} against the {list.id === '0' ? 'official track list' : <a href={pageOf(list.id)} target="_blank" rel="noopener noreferrer">official track list</a>} on {catalogueOf(list.id)}: {plural(list.tracks.length, 'track')}{laid?.extra.length ? `. ${plural(laid.extra.length, 'track')} of yours ${laid.extra.length === 1 ? 'isn’t' : 'aren’t'} on it, so you may have another edition` : gaps.length ? '' : ', and you have them all'}.</>
              : `Looked it up ${dayWords(list.on, today)}, but found no track list that clearly matches.`}</p>}
            {looking
              ? <p className={styles.quiet} role="status">Looking it up… <button type="button" className={styles.link} onClick={stopLooking}>Stop</button></p>
              : !toName && <button type="button" className={list ? styles.link : styles.small} onClick={() => void lookUp([a])}>{list ? 'Look it up again' : 'Check for missing tracks'}</button>}
          </div>
          {other.length > 0 && <p className={styles.quiet}>The other copy is in {other.join(', ')}.</p>}
          {files.length > 0 && showing === 'mine' && <SoundTest test={sound.state} go={() => void sound.run(a.tracks, (t) => files.find((f) => f.path === `${a.folder}/${t.file}`))} />}
          {asked.length > 0
            ? <ul className={styles.asked}>{asked.map((t) => <li key={t.id}><span><b>{KIND[t.kind].label}</b> is on your to-do list{t.state === 'looking' ? ', but you still need the files' : ', ready for the skill'}.</span> <button type="button" className={styles.link} onClick={() => setForm(t)}>Change</button></li>)}</ul>
            : <div className={styles.actions}>{open.length > 0
              ? <button type="button" className={styles.main} onClick={() => setForm(todoFor(a, open))}>Choose how to fix it</button>
              : <button type="button" className={styles.plain} onClick={() => setForm(todoAbout(a, 'replace'))}>Replace, remove or correct it</button>}</div>}
        </Panel>
      )}
      <Panel title={<label htmlFor="note">Your note</label>} icon={PenLine}>
        <Note key={a.id} a={a} save={(t) => setNote(a.id, t)} />
      </Panel>
      </div>
      <div>
      <Panel title="Tracks" icon={ListMusic} count={a.tracks.length}>
        <Groove album={{ ...a, missing: gaps.map((g) => g.key) }} tall={48} chosen={chosen} choose={setChosen} />
        <ol className={styles.tracks}>
          {rows.map((t) => ('key' in t ? (
            <li key={`gap ${t.key}`} data-absent>
              <span>{discs && `${t.disc}-`}{t.no}</span>
              <span>{t.title ?? 'Name unknown'}</span>
              <span>{t.secs ? clock(t.secs) : ''}</span>
              <span>missing</span>
            </li>
          ) : (
            <li key={t.file} data-chosen={chosen === t.file || undefined} data-flag={flagged.has(t.file) || undefined}>
              <span>{discs && `${t.disc}-`}{t.no ?? '–'}</span>
              <span><button type="button" aria-pressed={chosen === t.file} title="Show it on the record" onClick={() => pick(t.file)}>{t.title}</button>{t.cutFrom && <em>Cut off, should run {clock(t.cutFrom)}</em>}{short.has(t.file) && !a.fine.includes('short') && <em>{short.get(t.file) ? `Should run ${clock(short.get(t.file)!)}` : 'Very short'}</em>}</span>
              <span>{clock(t.secs)}</span>
              <span data-low={tierOf(t) === 'low' || undefined}>{t.codec === 'flac' ? `${t.bits}/${Math.round(t.hz / 100) / 10}` : `${t.vbr ? '~' : ''}${t.kbps}`}<i style={{ width: `${level(t.kbps) * 100}%` }} /></span>
            </li>
          )))}
        </ol>
        {toName && !looking && <button type="button" className={styles.small} onClick={() => void lookUp([a])}>{gaps.length === 1 ? 'Find its name' : 'Find their names'}</button>}
        {!!a.unread?.length && <p className={styles.warn}>These won’t open: {a.unread.join(', ')}.</p>}
        {gaps.length > 0 && !a.gone && showing === 'mine' && canRemember() && !reading && <EveryFile onFiles={(f) => void readPlayer(f)} />}
        <p className={styles.quiet}>{a.tracks.every((t) => t.codec === 'flac') ? 'The numbers are bits and kHz.' : `The numbers are kbps${a.tracks.some((t) => t.vbr && t.codec === 'mp3') ? ', with ~ for an average' : ''}. Lowest ${lowestKbps(a.tracks)}, average ${meanKbps(a.tracks)}.`}</p>
      </Panel>
      </div>
      </div>

      <footer className={styles.colophon}>
        <p>{a.folder}</p>
        {a.notionId && settings.notionToken && <p><a href={`https://www.notion.so/${a.notionId.replace(/-/g, '')}`} target="_blank" rel="noopener noreferrer">Its page in Notion <ExternalLink size={13} aria-hidden /></a></p>}
        {a.gone && <p><button type="button" className={styles.link} onClick={() => { forget(a); back() }}>Forget this album</button></p>}
      </footer>
      <Modal open={large} onClose={() => setLarge(false)} title={a.title} className={styles.poster}><Sleeve album={a} /></Modal>
      {form && <TodoForm start={form} onClose={() => setForm(null)} />}
    </article>
  )
}

function Note({ a, save }: { a: Album; save: (t: string) => void }) {
  const [text, setText] = useState(a.note)
  const latest = useRef({ text, save, saved: a.note })
  latest.current = { text, save, saved: a.note }
  // Another device's words arrive while this box is left alone.
  useEffect(() => { setText(a.note) }, [a.note])
  useEffect(() => { if (text === a.note) return undefined; const t = setTimeout(() => save(text), 700); return () => clearTimeout(t) }, [text]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { const l = latest.current; if (l.text !== l.saved) l.save(l.text) }, [])
  return <Dictated value={text} onChange={setText} label="Speak your note"><textarea id="note" className={styles.note} rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Which edition, where it came from, why it stays" /></Dictated>
}
