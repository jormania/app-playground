import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, FolderSearch, ListPlus } from 'lucide-react'
import { ChoiceChips, Field } from '../../ds'
import { useNotes, type Edit } from '../app/state'
import { Checklist, EveryFile, FolderButton } from '../components/bits'
import { Groove } from '../components/Groove'
import { CATEGORIES, type Category, type Todo } from '../domain'
import { adds, compare, fits, isNamed, passing, VERDICT, type Arrival, type Comparison } from '../lib/arrivals'
import { KIND } from '../lib/brief'
import { missingWords } from '../lib/checks'
import { wasOf } from '../lib/merge'
import type { NewTodo } from '../lib/suggest'
import { formatOf } from '../lib/quality'
import { room } from '../lib/room'
import { canRemember } from '../lib/source'
import { gb, hours, list, plural } from '../lib/words'
import { totalSecs } from '../lib/scan'
import { SoundTest, useSoundTest } from './AlbumPage'
import styles from '../styles/ui.module.css'

/** What the skill is told about a release that has been looked at. */
function jobFor(a: Arrival, c: Comparison): NewTodo {
  const p = c.onPlayer
  const wrong = c.checks.filter((x) => x.state === 'bad').map((x) => x.detail)
  return {
    kind: c.kind, state: 'ready', artist: a.artist.trim(), title: a.title.trim(), year: p?.year || a.year, category: p?.category ?? a.category, folder: p?.folder ?? '', source: a.source, was: p ? wasOf(p) : '',
    detail: [c.kind === 'fill' && p ? missingWords(p) : '', wrong.length ? `Checked and still wanted: ${wrong.join('. ')}` : ''].filter(Boolean).join('. '),
  }
}

/** New music, checked before it goes anywhere. */
export function NewFiles({ back }: { back: () => void }) {
  const { newFiles, checkNew, clearNew, reading, stopReading, showing, lib, settings, addTodos } = useNotes()
  // Found out by its sound: not as good as it says, so it isn't added with the rest.
  const [dull, setDull] = useState<string[]>([])
  const heard = useCallback((id: string, bad: boolean) => setDull((d) => (d.includes(id) === bad ? d : bad ? [...d, id] : d.filter((x) => x !== id))), [])
  const plain = showing === 'mine' && !canRemember()
  // What is on the list from here will take its room before the next one does.
  const onList = (a: Arrival) => lib.todos.find((t) => t.state !== 'done' && t.source === a.source && (t.title === a.title.trim() || (t.folder && t.folder === compare(a, lib.albums).onPlayer?.folder)))
  const weighed = (newFiles?.arrivals ?? []).map((a) => { const c = compare(a, lib.albums); return { a, c, asked: onList(a), bytes: adds(a, c.onPlayer, c.kind) } })
  const free = room(lib, settings.cardGb).free - weighed.filter((x) => x.asked).reduce((s, x) => s + x.bytes, 0)
  const open = weighed.filter((x) => !x.asked)
  const wanted = open.filter((x) => x.c.verdict !== 'same' && x.c.verdict !== 'worse').reduce((s, x) => s + x.bytes, 0)
  const ready = lib.todos.filter((t) => t.state === 'ready').length
  const good = passing(open.filter((x) => !dull.includes(x.a.id)), free)
  const rest = open.length - good.length
  const handOver = ready > 0 && newFiles && <p className={styles.next}>{plural(ready, 'job')} ready. <a href="#/todo">See the to-do list and hand it to the skill</a></p>
  const button = (label: string, className: string) => <FolderButton className={className} disabled={!!reading} onFiles={(f) => void checkNew(f)} onPick={plain ? undefined : () => void checkNew()}><FolderSearch size={18} aria-hidden /> {label}</FolderButton>
  return (
    <>
      <button type="button" className={styles.back} onClick={back}><ArrowLeft size={18} aria-hidden /> Back</button>
      <h1 className={styles.title}>New files</h1>
      <p className={styles.lead}>Put what you have found in your music folder, then check it here. Each release is measured against the player: is it whole, is it good enough, is it better than what is there. What you choose goes on your to-do list, and the skill does the copying.</p>
      {reading
        ? <p className={styles.quiet} role="status">{reading.total ? `${reading.done} of ${plural(reading.total, 'file')}` : 'Looking at the folders'} <button type="button" className={styles.link} onClick={stopReading}>Stop</button></p>
        : <div className={styles.actions}>{button(newFiles ? 'Check again' : 'Check the Music folder', newFiles ? styles.plain : styles.main)}{newFiles && showing === 'mine' && <button type="button" className={styles.link} onClick={clearNew}>Choose another folder</button>}</div>}
      {newFiles?.player && <p className={newFiles.player.length ? styles.done : styles.quiet}>{newFiles.player.length ? `The player was read too. Sorted out since last time: ${list(newFiles.player)}.` : 'The player was read too, so this compares with what is on it now.'}</p>}
      {newFiles?.player === null && <p className={styles.quiet}>The player couldn’t be read just now, so this compares with its last reading. If something was put right since, connect it and check again.</p>}
      {newFiles && !newFiles.arrivals.length && <p className={styles.empty}>Nothing new in there. Albums already filed under Album, OST or Classical are left out.</p>}
      {open.length > 1 && wanted > 0 && <p className={wanted > free ? styles.warn : styles.quiet}>{wanted > free ? `All of it won’t fit: it needs ${gb(wanted)}, and about ${gb(Math.max(0, free))} is free.` : `All that is new or better here needs ${gb(wanted)}. About ${gb(free)} is free.`}{wanted > free && <> <a href="#/space">Make room</a></>}</p>}
      {good.length > 1 && !reading && (
        <div className={styles.handover}>
          <button type="button" className={styles.main} onClick={() => addTodos(good.map((x) => jobFor(x.a, x.c)))}><ListPlus size={18} aria-hidden /> {rest ? `Put the ${good.length} that pass on the to-do list` : good.length === 2 ? 'Put both on the to-do list' : `Put all ${good.length} on the to-do list`}</button>
          <p className={styles.quiet}>{list(good.map((x) => `${x.a.title.trim()}${x.c.onPlayer ? '' : ` (goes in ${x.a.category})`}`))}.{rest ? ` The other ${rest === 1 ? 'one needs' : `${rest} need`} you to decide, below.` : ''}</p>
        </div>
      )}
      {weighed.length > 1 && !open.length && handOver}
      {weighed.map((x) => <Release key={x.a.id} arrival={x.a} bytes={x.bytes} free={free} asked={x.asked} heard={heard} />)}
      {showing === 'mine' && !plain && !reading && newFiles?.arrivals.some((a) => a.missing.length) && <EveryFile onFiles={(f) => void checkNew(f)} />}
      {!!newFiles?.unreadable.length && <section className={styles.section}><h2>Couldn’t be read</h2><p className={styles.quiet}>Damaged, or still being written. Try again when the download has finished.</p><ul className={styles.files}>{newFiles.unreadable.map((f) => <li key={f}>{f}</li>)}</ul></section>}
      {!(weighed.length > 1 && !open.length) && handOver}
    </>
  )
}

function Release({ arrival: a, bytes, free, asked, heard }: { arrival: Arrival; bytes: number; free: number; asked?: Todo; heard: (id: string, bad: boolean) => void }) {
  const { lib, addTodo, dropTodo, editNew, toast } = useNotes()
  const set = (p: Edit) => editNew(a.id, p)
  const compared = useMemo(() => compare(a, lib.albums), [a, lib.albums])
  const c = { ...compared, checks: asked ? compared.checks : [...compared.checks, fits(bytes, free)] }
  const sound = useSoundTest()
  const dull = typeof sound.state === 'object' && sound.state.state === 'bad'
  useEffect(() => heard(a.id, dull), [heard, a.id, dull])
  const bad = c.checks.filter((x) => x.state === 'bad').length + (dull ? 1 : 0)
  const look = c.checks.filter((x) => x.state === 'look').length
  const named = isNamed(a)
  const add = () => {
    addTodo(jobFor(a, compared))
    toast('Added to your to-do list, ready for the skill')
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
          <ChoiceChips mode="one" label="Which folder on the player" value={a.category} onChange={(x: Category) => set({ category: x })} options={CATEGORIES.map((x) => ({ value: x, label: x }))} />
        </div>
      )}
      {asked
        ? <p className={styles.done}>{KIND[asked.kind].label}: on your to-do list. <button type="button" className={styles.link} onClick={() => dropTodo(asked)}>Undo</button></p>
        : (
          <div className={styles.actions}>
            <button type="button" className={bad || c.verdict === 'same' || c.verdict === 'worse' ? styles.plain : styles.main} disabled={!named} onClick={add}>{c.kind === 'add' ? (bad ? 'Add it to the player anyway' : 'Add it to the player') : c.kind === 'fill' ? 'Add the missing tracks' : c.verdict === 'worse' || c.verdict === 'same' || bad ? 'Replace the player’s copy anyway' : 'Replace the player’s copy'}</button>
            <p className={styles.quiet}>{!named ? 'It needs an artist, a title and a year.' : bad ? `${plural(bad, 'thing')} to put right first, if you can.` : look ? `${plural(look, 'thing')} to look at. Otherwise it passes.` : 'It passes.'}</p>
          </div>
        )}
    </section>
  )
}
