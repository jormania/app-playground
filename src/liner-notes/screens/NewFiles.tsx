import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, FolderSearch, ListPlus, TriangleAlert } from 'lucide-react'
import { ChoiceChips, Field } from '../../ds'
import { useNotes, type Edit } from '../app/state'
import { albumHash } from '../app/nav'
import { useWeighed } from '../app/weighed'
import { Checklist, EveryFile, FolderButton, Panel, setWide } from '../components/bits'
import { DrawnSleeve } from '../components/drawn'
import { Groove } from '../components/Groove'
import { TrackList } from '../components/TrackList'
import { Sleeve } from '../components/Sleeve'
import { CATEGORIES, type Category } from '../domain'
import { fits, isNamed, undecided, VERDICT, type Weighed } from '../lib/arrivals'
import { KIND, toHandOver } from '../lib/brief'
import { absent } from '../lib/checks'
import { formatOf } from '../lib/quality'
import { canRemember } from '../lib/source'
import { gb, hours, list, plural } from '../lib/words'
import { totalSecs } from '../lib/scan'
import { SoundTest, useSoundTest } from './AlbumPage'
import styles from '../styles/ui.module.css'

/** New music: what is in the folder on the laptop, checked before it goes anywhere. */
export function NewFiles() {
  const { newFiles, checkNew, clearNew, reading, stopReading, showing, lib, folder, askFolder, putOn, settings } = useNotes()
  // Found out by its sound: not as good as it says, so it isn't added with the rest.
  const [dull, setDull] = useState<string[]>([])
  const heard = useCallback((id: string, bad: boolean) => setDull((d) => (d.includes(id) === bad ? d : bad ? [...d, id] : d.filter((x) => x !== id))), [])
  const plain = showing === 'mine' && !canRemember()
  const { rows, free } = useWeighed(dull)
  const open = rows.filter((x) => !x.on)
  const on = rows.filter((x) => x.on)
  const good = open.filter((x) => x.ok)
  const needs = open.filter(undecided)
  const wanted = open.filter((x) => x.c.verdict !== 'same' && x.c.verdict !== 'worse').reduce((s, x) => s + x.bytes, 0)
  const ready = lib.todos.filter(toHandOver).length
  const button = (label: string, main: boolean) => <FolderButton className={main ? styles.main : styles.plain} disabled={!!reading} onFiles={(f) => void checkNew(f)} onPick={plain ? undefined : () => void checkNew()}><FolderSearch size={18} aria-hidden /> {label}</FolderButton>
  const first = !newFiles && folder?.state !== 'here'

  const [state, says, more] = ((): ['on' | 'off' | 'busy', string, string] => {
    if (folder?.state === 'here' && folder.arriving) return ['busy', `${plural(folder.arriving, 'file')} still being copied`, 'Each album is read once its files have stopped changing.']
    if (folder?.state === 'here') return ['on', 'Watching your Music folder', 'Copy music in, and it shows up here within seconds. If you were looking for it, it’s matched up for you.']
    if (folder?.state === 'unsure') return ['off', 'Chrome has to ask you first', 'Choose “Allow on every visit” and it won’t ask again.']
    if (folder?.state === 'away') return ['off', 'The Music folder isn’t where it was', 'Was it renamed, or is it on a drive that isn’t connected?']
    if (folder) return ['off', 'Which one is your Music folder?', 'Choose it once. From then on the app keeps an eye on it while it is open.']
    if (showing === 'demo') return ['on', 'The demo’s Music folder', 'Four invented albums have just arrived in it.']
    return ['off', 'Your Music folder', settings.watch || plain ? 'This browser can’t keep an eye on a folder, so choose it each time. Chrome and Edge on a computer can.' : 'It’s checked when you ask. To have it watched for you, turn that on in Settings.']
  })()

  return (
    <>
      <h1 className={styles.title}>New music</h1>
      <Panel title={says} tone="main" className={styles.intake} side={<i className={styles.led} data-on={state} />}>
        <p className={styles.quiet}>{more}</p>
        {reading
          ? <p className={styles.quiet} role="status">{reading.total ? `${reading.done} of ${plural(reading.total, 'file')}` : 'Looking at the folders'} <button type="button" className={styles.link} onClick={stopReading}>Stop</button></p>
          : (
            <div className={styles.actions}>
              {folder?.state === 'unsure' ? <button type="button" className={styles.main} onClick={() => void askFolder()}>Let it look</button>
                : folder?.state === 'none' ? button('Choose the Music folder', true)
                  : button(newFiles ? 'Check again' : 'Check the Music folder', first)}
              {showing === 'mine' && (newFiles || folder?.state === 'away') && <button type="button" className={styles.link} onClick={clearNew}>Choose another folder</button>}
            </div>
          )}
        {newFiles?.player && <p className={newFiles.player.length ? styles.done : styles.quiet}>{newFiles.player.length ? `The player was checked too. Sorted since last time: ${list(newFiles.player)}.` : 'The player was checked too, so this is up to date.'}</p>}
        {newFiles?.player === null && <p className={styles.quiet}>The player couldn’t be read just now, so this goes by the last time it was. If you’ve fixed something since, plug it in and check again.</p>}
        {!!folder?.packed.length && <p className={styles.warn}>Still zipped: {list(folder.packed.slice(0, 4))}. Unzip {folder.packed.length === 1 ? 'it' : 'them'} there and {folder.packed.length === 1 ? 'it’ll' : 'they’ll'} show up.</p>}
        {!!folder?.other.length && <p className={styles.warn}>{plural(folder.other.length, 'file')} in another format, such as {folder.other[0].split('/').at(-1)}. The app and the skill handle MP3 and FLAC.</p>}
      </Panel>

      {newFiles && !newFiles.arrivals.length && !folder?.arriving && <p className={styles.empty}>Nothing new in there. What’s already filed under Album, OST, Classical or VA doesn’t count.</p>}
      {wanted > free && <p className={styles.notice} data-tone="needs"><TriangleAlert size={18} aria-hidden /> <span>It won’t all fit: it needs {gb(wanted)} and you have about {gb(Math.max(0, free))}.</span> <a href="#/space">Make room</a></p>}
      {good.length > 1 && !reading && (
        <div className={styles.handover}>
          <button type="button" className={styles.main} onClick={() => putOn(good)}><ListPlus size={18} aria-hidden /> {needs.length || good.length < open.length ? `Add the ${good.length} good ones to the to-do list` : good.length === 2 ? 'Add both to the to-do list' : `Add all ${good.length} to the to-do list`}</button>
          <p className={styles.quiet}>{list(good.map((x) => `${x.a.title.trim()}${x.c.onPlayer ? '' : ` (goes in ${x.a.category})`}`))}.</p>
        </div>
      )}
      {on.length > 0 && (
        <Panel title="On your list" icon={ListPlus} count={on.length} side={ready > 0 && <a className={styles.go} href="#/todo">Hand over <ArrowRight size={16} aria-hidden /></a>}>
          <ul className={styles.rows}>{on.map((x) => <OnList key={x.a.id} x={x} />)}</ul>
        </Panel>
      )}
      {open.map((x) => <Release key={x.a.id} x={x} free={free} heard={heard} />)}
      {showing === 'mine' && !plain && !reading && newFiles?.arrivals.some((a) => a.missing.length) && <EveryFile onFiles={(f) => void checkNew(f)} />}
      {!!newFiles?.unreadable.length && <Panel title="These won’t open" icon={TriangleAlert} tone="needs"><p className={styles.quiet}>They’re damaged, or still downloading. Try again once the download is done.</p><ul className={styles.files}>{newFiles.unreadable.map((f) => <li key={f}>{f}</li>)}</ul></Panel>}
    </>
  )
}
const Cover = ({ x }: { x: Weighed }) => (x.c.onPlayer ? <Sleeve album={x.c.onPlayer} /> : <span className={styles.sleeve}><DrawnSleeve artist={x.a.artist} title={x.a.title} /></span>)

function OnList({ x }: { x: Weighed }) {
  const { dropTodo, saveTodo, toast, today } = useNotes()
  const t = x.on!
  // A job of its own goes with it. One that was waiting before goes back to waiting.
  const off = () => { if (t.added !== today) { saveTodo({ ...t, state: 'looking', source: '' }); toast({ message: 'Back under To find', actionLabel: 'Undo', onAction: () => saveTodo(t) }) } else dropTodo(t) }
  return (
    <li className={styles.row}>
      <div className={styles.rowMain}><Cover x={x} /><span><small>{KIND[t.kind].label}{!x.c.onPlayer && `, in ${t.category || x.a.category}`}</small><b>{t.title || x.a.title}</b><span>{t.artist || x.a.artist}. {formatOf(x.a.tracks)}, {plural(x.a.tracks.length, 'track')}</span></span></div>
      <button type="button" className={styles.link} onClick={off}>Take it off the list</button>
    </li>
  )
}

function Release({ x, free, heard }: { x: Weighed; free: number; heard: (id: string, bad: boolean) => void }) {
  const { editNew, putOn } = useNotes()
  const { a, c: compared, bytes, sought } = x
  const set = (p: Edit) => editNew(a.id, p)
  const c = useMemo(() => ({ ...compared, checks: [...compared.checks, fits(bytes, free)] }), [compared, bytes, free])
  const sound = useSoundTest()
  const dull = typeof sound.state === 'object' && sound.state.state === 'bad'
  useEffect(() => heard(a.id, dull), [heard, a.id, dull])
  const bad = c.checks.filter((k) => k.state === 'bad').length + (dull ? 1 : 0)
  const look = c.checks.filter((k) => k.state === 'look').length
  const named = !!c.onPlayer || isNamed(a)
  const no = c.verdict === 'worse' || c.verdict === 'same'
  const asks = !c.onPlayer && !(sought && named)
  const act = (
      <div className={styles.actions}>
        <button type="button" className={bad || no ? styles.plain : styles.main} disabled={!named} onClick={() => putOn([x])}>{c.kind === 'add' ? (bad ? 'Add it to the player anyway' : 'Add it to the player') : c.kind === 'fill' ? 'Add the missing tracks' : no || bad ? 'Replace the one you have anyway' : 'Replace the one you have'}</button>
        <p className={styles.quiet}>{!named ? 'It needs an artist, a title and a year.' : c.verdict === 'worse' ? 'You already have a better copy.' : c.verdict === 'same' ? 'It wouldn’t sound any better.' : bad ? `${plural(bad, 'thing')} to fix first, if you can.` : look ? `${plural(look, 'thing')} to look at. The rest is fine.` : 'All good.'}</p>
      </div>
  )
  return (
    <section className={`${styles.panel} ${styles.release}`} aria-label={a.title || a.source} data-tone={bad ? 'needs' : undefined}>
      <div>
      <header>
        <Cover x={x} />
        <div>
          {sought && <p className={styles.sought}>You were looking for this</p>}
          <p className={styles.verdict} data-verdict={c.verdict}>{VERDICT[c.verdict]}</p>
          <h2 style={setWide(a.title)}>{a.title || 'Untitled'}</h2>
          <p>{a.artist || 'No artist'}. {formatOf(a.tracks)}, {plural(a.tracks.length, 'track')}, {hours(totalSecs(a))}</p>
          <p className={styles.path}>{a.source || 'Not in a folder of its own'}</p>
        </div>
      </header>
      <Groove album={a} tall={44} />
      <TrackList tracks={a.tracks} gaps={absent(a)} />
      <Checklist checks={c.checks} />
      {a.files.length > 0 && <SoundTest test={sound.state} go={() => void sound.run(a.tracks, (t) => a.files.find((f) => f.path === (a.source ? `${a.source}/${t.file}` : t.file)))} />}
      {!asks && !c.onPlayer && act}
      </div>
      {c.onPlayer && (
        <div>
          <h3><a href={albumHash(c.onPlayer.id)}>The one you have</a></h3>
          <p>{formatOf(c.onPlayer.tracks)}, {plural(c.onPlayer.tracks.length, 'track')}, {hours(totalSecs(c.onPlayer))}</p>
          <Groove album={{ ...c.onPlayer, missing: absent(c.onPlayer).map((g) => g.key) }} tall={44} />
          {act}
        </div>
      )}
      {asks && (
        <div>
        <div className={styles.form}>
          <Field label="Artist, or the film or show" value={a.artist} onChange={(e) => set({ artist: e.target.value })} />
          <div className={styles.pair}>
            <Field label="Album" value={a.title} onChange={(e) => set({ title: e.target.value })} />
            <Field label="Year" value={a.year} inputMode="numeric" maxLength={4} onChange={(e) => set({ year: e.target.value.trim() })} />
          </div>
          {a.originalYear && a.originalYear !== a.year && <button type="button" className={styles.link} onClick={() => set({ year: a.originalYear })}>Use {a.originalYear}, the first release</button>}
          <ChoiceChips mode="one" label="Which folder on the player" value={a.category} onChange={(k: Category) => set({ category: k })} options={CATEGORIES.map((k) => ({ value: k, label: k }))} />
        </div>
          {act}
        </div>
      )}
    </section>
  )
}
