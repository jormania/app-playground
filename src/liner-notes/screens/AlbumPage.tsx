import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, AudioLines, ExternalLink } from 'lucide-react'
import { Dictated } from '../../shared/Dictated'
import { useNotes } from '../app/state'
import { Checklist, Sticker } from '../components/bits'
import { Groove } from '../components/Groove'
import { Sleeve } from '../components/Sleeve'
import { TodoForm } from '../components/TodoForm'
import type { Album, Kind, Todo } from '../domain'
import { listen, sample, say, type Ceiling } from '../lib/audio/ceiling'
import { checklist, clock, openTroubles, SHORT_SECS, twiceOver } from '../lib/checks'
import { KIND } from '../lib/brief'
import { askedFor } from '../lib/find'
import { formatOf, lowestKbps, meanKbps, tierOf } from '../lib/quality'
import { totalSecs } from '../lib/scan'
import type { SourceFile } from '../lib/source'
import { todoAbout, todoFor, type NewTodo } from '../lib/suggest'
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
  if (typeof test === 'object') return <Checklist checks={[{ id: 'sound', label: 'As good as it says', state: test.state, detail: test.detail }]} />
  return (
    <p className={styles.tryIt}>
      <button type="button" className={styles.small} disabled={test === 'busy'} onClick={go}><AudioLines size={16} aria-hidden /> {test === 'busy' ? 'Listening to three tracks…' : 'Test the sound'}</button>
      <span>{test === 'failed' ? 'None of them could be decoded here.' : 'Finds a 128 dressed up as a 320 or a FLAC. Done in this browser.'}</span>
    </p>
  )
}

export function AlbumPage({ album: a, back }: { album: Album; back: () => void }) {
  const { lib, today, setNote, setFine, forget, filesOf, settings, showing } = useNotes()
  const [form, setForm] = useState<NewTodo | Todo | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const twice = useMemo(() => twiceOver(lib.albums), [lib.albums])
  const checks = checklist(a, twice.has(a.id))
  const open = openTroubles(a, twice)
  const flagged = new Set(open.flatMap((c) => c.files ?? []))
  const asked = askedFor(a, lib.todos)
  const sound = useSoundTest()
  const files = filesOf(a)
  const discs = new Set(a.tracks.map((t) => t.disc)).size > 1
  const other = twice.has(a.id) ? lib.albums.filter((x) => x.id !== a.id && !x.gone && x.title === a.title && x.artist === a.artist).map((x) => x.folder) : []
  const also = [{ kind: 'replace', label: 'Find a better copy' }, ...(a.missing.length ? [{ kind: 'fill' as const, label: 'Find the missing tracks' }] : []), { kind: 'tags', label: 'Fix tags or cover' }, { kind: 'remove', label: 'Take it off' }].filter((x) => !asked.some((t) => t.kind === x.kind)) as { kind: Kind; label: string }[]
  return (
    <article className={styles.album}>
      <button type="button" className={styles.back} onClick={back}><ArrowLeft size={18} aria-hidden /> Back</button>
      <header>
        <Sleeve album={a} />
        <div>
          <h1>{a.title}</h1>
          <p className={styles.by}>{[a.artist, a.year].filter(Boolean).join(', ')}</p>
          <p className={styles.format}>{formatOf(a.tracks)}</p>
          {!a.gone && open.length > 0 && <p className={styles.stickers}>{open.map((c) => <Sticker key={c.id} id={c.id} />)}</p>}
          <p className={styles.quiet}>{plural(a.tracks.length, 'track')}, {hours(totalSecs(a))}, {gb(a.bytes)}{a.genre && `. ${a.genre}`}</p>
          <p className={styles.quiet}>{a.gone ? `Left the player ${dayWords(a.gone, today)}.` : `On the player since ${dayWords(a.firstSeen, today)}.`}</p>
        </div>
      </header>

      <Groove album={a} tall={72} chosen={chosen} choose={setChosen} />

      {!a.gone && (
        <section className={styles.section}>
          <h2>{open.length ? 'What needs a look' : 'All in order'}</h2>
          <Checklist checks={checks} action={(c) => (c.state === 'ok' ? null : <button type="button" className={styles.link} onClick={() => setFine(a.id, c.id as Album['fine'][number], !c.fine)}>{c.fine ? 'Flag it again' : 'It’s fine'}</button>)} />
          {other.length > 0 && <p className={styles.quiet}>The other one is in {other.join(', ')}.</p>}
          {files.length > 0 && showing === 'mine' && <SoundTest test={sound.state} go={() => void sound.run(a.tracks, (t) => files.find((f) => f.path === `${a.folder}/${t.file}`))} />}
          {asked.length > 0
            ? <ul className={styles.asked}>{asked.map((t) => <li key={t.id}><span><b>{KIND[t.kind].label}</b> is on the list{t.state === 'looking' ? ', files still to find' : ', ready for the skill'}.</span> <button type="button" className={styles.link} onClick={() => setForm(t)}>Change</button></li>)}</ul>
            : open.length > 0 && <div className={styles.actions}><button type="button" className={styles.main} onClick={() => setForm(todoFor(a, open))}>Put it on the list</button></div>}
          <div className={styles.also}>{also.map((x) => <button key={x.kind} type="button" className={styles.small} onClick={() => setForm(todoAbout(a, x.kind, x.kind === 'fill' ? `Tracks ${a.missing.join(', ')}` : ''))}>{x.label}</button>)}</div>
        </section>
      )}

      <section className={styles.section}>
        <h2>Tracks</h2>
        <ol className={styles.tracks}>
          {a.tracks.map((t) => (
            <li key={t.file} data-chosen={chosen === t.file || undefined} data-flag={flagged.has(t.file) || undefined}>
              <span>{discs && `${t.disc}-`}{t.no ?? '–'}</span>
              <span>{t.title}{t.cutFrom && <em>Cut off: should be {clock(t.cutFrom)}</em>}{!t.cutFrom && t.secs < SHORT_SECS && !a.fine.includes('short') && <em>Very short</em>}</span>
              <span>{clock(t.secs)}</span>
              <span data-low={tierOf(t) === 'low' || undefined}>{t.codec === 'flac' ? `${t.bits}/${Math.round(t.hz / 100) / 10}` : `${t.vbr ? '~' : ''}${t.kbps}`}</span>
            </li>
          ))}
        </ol>
        {a.missing.length > 0 && <p className={styles.warn}>Not there: {a.missing.length === 1 ? 'track' : 'tracks'} {a.missing.join(', ')}.</p>}
        <p className={styles.quiet}>{a.tracks.every((t) => t.codec === 'flac') ? 'Bits and kHz.' : `Kilobits a second${a.tracks.some((t) => t.vbr && t.codec === 'mp3') ? ', ~ for an average' : ''}. Lowest ${lowestKbps(a.tracks)}, average ${meanKbps(a.tracks)}.`}</p>
      </section>

      <section className={styles.section}>
        <h2><label htmlFor="note">Your note</label></h2>
        <Note key={a.id} a={a} save={(t) => setNote(a.id, t)} />
      </section>

      <footer className={styles.colophon}>
        <p>{a.folder}</p>
        {a.notionId && settings.notionToken && <p><a href={`https://www.notion.so/${a.notionId.replace(/-/g, '')}`} target="_blank" rel="noopener noreferrer">Its page in Notion <ExternalLink size={13} aria-hidden /></a></p>}
        {a.gone && <p><button type="button" className={styles.link} onClick={() => { forget(a); back() }}>Forget this album</button></p>}
      </footer>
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
