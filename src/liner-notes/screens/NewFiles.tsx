import { useMemo, useState } from 'react'
import { ArrowLeft, FolderSearch } from 'lucide-react'
import { ChoiceChips, Field } from '../../ds'
import { useNotes } from '../app/state'
import { Checklist, EveryFile, FolderButton } from '../components/bits'
import { Groove } from '../components/Groove'
import { CATEGORIES, type Category } from '../domain'
import { arrivalKey, compare, VERDICT, type Arrival } from '../lib/arrivals'
import { KIND } from '../lib/brief'
import { wasOf } from '../lib/merge'
import { formatOf } from '../lib/quality'
import { canRemember } from '../lib/source'
import { hours, list, plural } from '../lib/words'
import { totalSecs } from '../lib/scan'
import { SoundTest, useSoundTest } from './AlbumPage'
import styles from '../styles/ui.module.css'

/** New music, checked before it goes anywhere. */
export function NewFiles({ back }: { back: () => void }) {
  const { newFiles, checkNew, clearNew, reading, stopReading, showing, lib } = useNotes()
  const plain = showing === 'mine' && !canRemember()
  const ready = lib.todos.filter((t) => t.state === 'ready').length
  const button = (label: string, className: string) => <FolderButton className={className} disabled={!!reading} onFiles={(f) => void checkNew(f)} onPick={plain ? undefined : () => void checkNew()}><FolderSearch size={18} aria-hidden /> {label}</FolderButton>
  return (
    <>
      <button type="button" className={styles.back} onClick={back}><ArrowLeft size={18} aria-hidden /> Back</button>
      <h1 className={styles.title}>New files</h1>
      <p className={styles.lead}>Put what you have found in your music folder, then check it here. Each release is measured against the player: is it whole, is it good enough, is it better than what is there. What passes goes on the list for the skill.</p>
      {reading
        ? <p className={styles.quiet} role="status">{reading.total ? `${reading.done} of ${plural(reading.total, 'file')}` : 'Looking at the folders'} <button type="button" className={styles.link} onClick={stopReading}>Stop</button></p>
        : <div className={styles.actions}>{button(newFiles ? 'Check again' : 'Check the music folder', newFiles ? styles.plain : styles.main)}{newFiles && showing === 'mine' && <button type="button" className={styles.link} onClick={clearNew}>Another folder</button>}</div>}
      {newFiles?.player && <p className={newFiles.player.length ? styles.done : styles.quiet}>{newFiles.player.length ? `The player was read too. Sorted out since last time: ${list(newFiles.player)}.` : 'The player was read too, so this compares with what is on it now.'}</p>}
      {newFiles?.player === null && <p className={styles.quiet}>The player couldn’t be read just now, so this compares with its last reading. If something was put right since, connect it and check again.</p>}
      {newFiles && !newFiles.arrivals.length && <p className={styles.empty}>Nothing new in there. Albums already filed under Album, OST or Classical are left out.</p>}
      {newFiles?.arrivals.map((a) => <Release key={arrivalKey(a)} arrival={a} />)}
      {showing === 'mine' && !plain && !reading && newFiles?.arrivals.some((a) => a.missing.length) && <EveryFile onFiles={(f) => void checkNew(f)} />}
      {!!newFiles?.unreadable.length && <section className={styles.section}><h2>Couldn’t be read</h2><p className={styles.quiet}>Damaged, or still being written. Try again when the download has finished.</p><ul className={styles.files}>{newFiles.unreadable.map((f) => <li key={f}>{f}</li>)}</ul></section>}
      {ready > 0 && newFiles && <p className={styles.next}>{plural(ready, 'job')} ready. <a href="#/todo">On to the list, to hand it to the skill</a></p>}
    </>
  )
}

function Release({ arrival }: { arrival: Arrival }) {
  const { lib, addTodo, dropTodo, toast } = useNotes()
  const [a, setA] = useState(arrival)
  const set = (p: Partial<Arrival>) => setA((x) => ({ ...x, ...p }))
  const c = useMemo(() => compare(a, lib.albums), [a, lib.albums])
  const sound = useSoundTest()
  const bad = c.checks.filter((x) => x.state === 'bad').length + (typeof sound.state === 'object' && sound.state.state === 'bad' ? 1 : 0)
  const look = c.checks.filter((x) => x.state === 'look').length
  const asked = lib.todos.find((t) => t.state !== 'done' && t.source === a.source && (t.title === a.title || t.folder === c.onPlayer?.folder))
  const named = a.title.trim() && a.artist.trim() && /^\d{4}$/.test(a.year)
  const add = () => {
    const p = c.onPlayer
    addTodo({
      kind: c.kind, state: 'ready', artist: a.artist.trim(), title: a.title.trim(), year: p?.year || a.year, category: p?.category ?? a.category, folder: p?.folder ?? '', source: a.source, was: p ? wasOf(p) : '',
      detail: [c.kind === 'fill' && p ? `Tracks ${p.missing.join(', ')}` : '', bad ? `Checked and still wanted: ${c.checks.filter((x) => x.state === 'bad').map((x) => x.detail).join('. ')}` : ''].filter(Boolean).join('. '),
    })
    toast('On the list, ready for the skill')
  }
  return (
    <section className={styles.release} aria-label={a.title || a.source}>
      <header>
        <p className={styles.verdict} data-verdict={c.verdict}>{VERDICT[c.verdict]}</p>
        <h2>{a.title || 'Untitled'}</h2>
        <p>{a.artist || 'No artist'}. {formatOf(a.tracks)}, {plural(a.tracks.length, 'track')}, {hours(totalSecs(a))}</p>
        <p className={styles.path}>{a.source || 'Loose in the folder'}</p>
      </header>
      <Groove album={a} tall={56} />
      <Checklist checks={c.checks} />
      {a.files.length > 0 && <SoundTest test={sound.state} go={() => void sound.run(a.tracks, (t) => a.files.find((f) => f.path === (a.source ? `${a.source}/${t.file}` : t.file)))} />}
      {!c.onPlayer && (
        <div className={styles.form}>
          <Field label="Artist, or the film or show" value={a.artist} onChange={(e) => set({ artist: e.target.value })} />
          <div className={styles.pair}>
            <Field label="Album" value={a.title} onChange={(e) => set({ title: e.target.value })} />
            <Field label="Year" value={a.year} inputMode="numeric" maxLength={4} onChange={(e) => set({ year: e.target.value.trim() })} />
          </div>
          {a.originalYear && a.originalYear !== a.year && <button type="button" className={styles.link} onClick={() => set({ year: a.originalYear })}>Use {a.originalYear}, the first release</button>}
          <ChoiceChips mode="one" label="Goes under" value={a.category} onChange={(x: Category) => set({ category: x })} options={CATEGORIES.map((x) => ({ value: x, label: x }))} />
        </div>
      )}
      {asked
        ? <p className={styles.done}>{KIND[asked.kind].label}: on the list. <button type="button" className={styles.link} onClick={() => dropTodo(asked)}>Take it off the list</button></p>
        : (
          <div className={styles.actions}>
            <button type="button" className={bad || c.verdict === 'same' || c.verdict === 'worse' ? styles.plain : styles.main} disabled={!named} onClick={add}>{c.verdict === 'worse' || c.verdict === 'same' ? 'Swap it in anyway' : c.kind === 'add' ? (bad ? 'Add it anyway' : 'Add it to the player') : c.kind === 'fill' ? 'Fill the gaps with it' : bad ? 'Swap it in anyway' : 'Swap it in'}</button>
            <p className={styles.quiet}>{!named ? 'It needs an artist, a title and a year.' : bad ? `${plural(bad, 'thing')} to put right first, if you can.` : look ? `${plural(look, 'thing')} to look at. Otherwise it passes.` : 'It passes.'}</p>
          </div>
        )}
    </section>
  )
}
