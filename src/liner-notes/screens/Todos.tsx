import { useMemo, useState } from 'react'
import { CheckCheck, ClipboardCopy, Disc3, FolderInput, Hourglass, Plus, ShoppingBag, TriangleAlert } from 'lucide-react'
import { useNotes } from '../app/state'
import { usePhone } from '../app/usePhone'
import { useWeighed } from '../app/weighed'
import { copyText, Panel } from '../components/bits'
import { DrawnSleeve } from '../components/drawn'
import { Sleeve } from '../components/Sleeve'
import { Leds, ReadButton } from '../components/Status'
import { TodoForm } from '../components/TodoForm'
import type { Todo } from '../domain'
import { BY_HAND } from '../lib/answers'
import { plain } from '../lib/checks'
import { brief, KIND, lookFor, nameOf, shoppingList, toHandOver } from '../lib/brief'
import { albumFor } from '../lib/merge'
import { blank, needsFiles, type NewTodo } from '../lib/suggest'
import { dayWords, plural } from '../lib/words'
import styles from '../styles/ui.module.css'

export function Todos() {
  const { lib, today, saveTodo, dropTodo, toast, there, folder, work } = useNotes()
  const phone = usePhone()
  const [form, setForm] = useState<NewTodo | Todo | null>(null)
  const [copied, setCopied] = useState(false)
  const [allDone, setAllDone] = useState(false)
  const { open: undecided } = useWeighed()
  const of = (s: Todo['state']) => lib.todos.filter((t) => t.state === s).sort((a, b) => a.added.localeCompare(b.added))
  const [waiting, looking] = [of('ready'), of('looking')]
  const ready = waiting.filter(toHandOver)
  const refused = waiting.filter((t) => t.said && t.said.how !== 'done')
  const unseen = waiting.filter((t) => t.said?.how === 'done')
  const done = of('done').sort((a, b) => (b.doneOn ?? '').localeCompare(a.doneOn ?? ''))
  const albumOf = useMemo(() => new Map(lib.todos.map((t) => [t.id, albumFor(t, lib.albums)])), [lib.todos, lib.albums])
  const copy = async (text: string, said: string) => { const ok = await copyText(text); toast(ok ? said : { message: 'The browser wouldn’t copy it.', tone: 'danger' }); return ok }
  const change = (t: Todo, to: Partial<Todo>, said: string) => { saveTodo({ ...t, ...to }); toast({ message: said, actionLabel: 'Undo', onAction: () => saveTodo(t) }) }
  const row = (t: Todo, acts: React.ReactNode) => {
    const a = albumOf.get(t.id)
    return (
      <li key={t.id} className={styles.row}>
        <button type="button" className={styles.rowMain} onClick={() => setForm(t)}>
          {t.kind !== 'ask' && (a ? <Sleeve album={a} /> : <span className={styles.sleeve}><DrawnSleeve artist={t.artist} title={t.title} /></span>)}
          <span>
            <small>{KIND[t.kind].label}{t.kind === 'add' && t.category && !t.folder && `, in ${t.category}`}</small>
            <b>{nameOf(t)}{t.year && ` (${t.year})`}</b>
            {t.was && t.kind !== 'remove' && <span>{t.kind === 'add' ? 'Was' : 'Now'} {t.was.replace(/ \([^)]*\)$/, '')}</span>}
            {t.detail && nameOf(t) !== t.detail && <span>{plain(t.detail)}</span>}
            {t.state === 'looking' && <span>Look for {lookFor(t)}.</span>}
            {t.state === 'ready' && t.source && !t.said && <span className={styles.path}>In “{t.source}”</span>}
            {t.said && t.said.how !== 'done' && <em>{t.said.text || 'The skill didn’t say why.'}</em>}
            {t.said?.how === 'done' && t.said.text && <span>{t.said.text}</span>}
          </span>
        </button>
        {acts}
      </li>
    )
  }
  const finish = (t: Todo) => <button type="button" className={styles.small} onClick={() => change(t, { state: 'done', doneOn: today, result: t.kind === 'ask' ? 'Asked' : BY_HAND, said: undefined }, 'Done')}>Mark as done</button>
  const stations = [
    { to: 'refused', label: 'Couldn’t do', n: refused.length, needs: true }, { to: 'looking', label: 'To find', n: looking.length }, { to: 'ready', label: 'Ready', n: ready.length },
    ...(unseen.length ? [{ to: 'unseen', label: 'To check', n: unseen.length }] : []), { to: 'done', label: 'Done', n: done.length },
  ].filter((s) => s.n || !s.needs)
  return (
    <>
      <div className={styles.head}>
        <h1 className={styles.title}>To do</h1>
        <button type="button" className={styles.plain} onClick={() => setForm(blank())}><Plus size={18} aria-hidden /> Add a job</button>
      </div>
      <ol className={styles.path_} aria-label="Where the jobs are">
        {stations.map((s) => <li key={s.to} data-needs={s.needs || undefined} data-empty={!s.n || undefined}><button type="button" disabled={!s.n && s.to === 'done'} onClick={() => document.getElementById(s.to)?.closest('section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><b>{s.n}</b><span>{s.label}</span></button></li>)}
      </ol>
      {work && <div className={styles.notice} role="status"><Disc3 size={18} data-turning aria-hidden /> <span>The skill is working: {work.done} of {plural(work.total, 'job')} done.</span><Leds part={work.total ? work.done / work.total : 0} /></div>}
      {undecided.length > 0 && <p className={styles.notice}><FolderInput size={18} aria-hidden /> <span>{undecided.length === 1 ? `${undecided[0].a.title || 'Something new'} is in your Music folder, waiting for your OK.` : `${undecided.length} new albums in your Music folder are waiting for your OK.`}</span> <a href="#/new">Have a look</a></p>}

      {refused.length > 0 && (
        <Panel title="Couldn’t be done" icon={TriangleAlert} tone="needs" count={refused.length} id="refused">
          <ul className={styles.rows}>{refused.map((t) => row(t, needsFiles(t.kind) && t.said!.how === 'files'
            ? <button type="button" className={styles.small} onClick={() => change(t, { state: 'looking', source: '', said: undefined, detail: t.detail }, 'Back on the shopping list')}>Look for other files</button>
            : <button type="button" className={styles.small} onClick={() => change(t, { said: undefined }, 'Ready for the skill again')}>Try it again</button>))}</ul>
          <p className={styles.quiet}>They’re left out of the message until you decide. {refused.some((t) => t.said!.how === 'files') && !phone && 'If better files arrive in your Music folder, they’re matched up for you.'}</p>
        </Panel>
      )}

      <Panel title="Ready for the skill" icon={ClipboardCopy} tone="main" count={ready.length} id="ready">
        {ready.length ? (
          <>
            <ul className={styles.rows}>{ready.map((t) => row(t, finish(t)))}</ul>
            <div className={styles.handover}>
              <button type="button" className={styles.main} onClick={() => void copy(brief(lib.todos, there === 'away'), there === 'away' ? 'Copied. The player isn’t connected: connect it before you paste this to Claude.' : 'Copied. Paste it to Claude, with the player connected.').then(setCopied)}><ClipboardCopy size={18} aria-hidden /> Copy for the skill</button>
              <p className={styles.quiet}>{!copied ? 'This copies one message with all of it. Paste it to Claude, and the skill does the rest.'
                : folder?.state === 'here' ? 'Paste it to Claude where the music-library skill is. Keep this open and you’ll see here how it goes.'
                  : 'Paste it to Claude where the music-library skill is. When it’s finished, read the player and the done ones are ticked off.'}</p>
              {copied && <ReadButton main={false} />}
            </div>
          </>
        ) : <p className={styles.quiet}>Nothing yet. When you have the files for something, or want an album removed, it shows up here.</p>}
      </Panel>

      {unseen.length > 0 && (
        <Panel title="Done, but not checked yet" icon={Hourglass} count={unseen.length} id="unseen">
          <ul className={styles.rows}>{unseen.map((t) => row(t, null))}</ul>
          <p className={styles.quiet}>Read the player to make sure. If it all went well, they’re ticked off.</p>
          <div className={styles.actions}><ReadButton main={false} /></div>
        </Panel>
      )}

      <Panel title="To find" icon={ShoppingBag} count={looking.length} id="looking">
        {looking.length ? (
          <>
            <ul className={styles.rows}>{looking.map((t) => row(t, <button type="button" className={styles.small} onClick={() => change(t, { state: 'ready' }, 'Ready for the skill')}>I have the files</button>))}</ul>
            <div className={styles.actions}><button type="button" className={styles.link} onClick={() => void copy(shoppingList(lib.todos), `${plural(looking.length, 'album')} copied as a shopping list`)}>Copy as a shopping list</button></div>
            {folder?.state === 'here' && <p className={styles.quiet}>Put the files in your Music folder and they’re matched up for you.</p>}
          </>
        ) : <p className={styles.quiet}>Nothing on the shopping list.</p>}
      </Panel>

      {done.length > 0 && (
        <Panel title="Done" icon={CheckCheck} count={done.length} id="done">
          <ul className={styles.doneList}>
            {(allDone ? done : done.slice(0, 6)).map((t) => (
              <li key={t.id}>
                <span><b>{nameOf(t)}</b> <span>{KIND[t.kind].label}, {dayWords(t.doneOn ?? t.added, today)}. {t.result}</span></span>
                <button type="button" className={styles.link} aria-label={`Clear ${nameOf(t)} from this list`} onClick={() => dropTodo(t)}>Clear</button>
                {t.result === BY_HAND && <button type="button" className={styles.link} onClick={() => saveTodo({ ...t, state: needsFiles(t.kind) && !t.source && !(t.kind === 'add' && t.folder) ? 'looking' : 'ready', doneOn: null, result: '' })}>Not done yet</button>}
              </li>
            ))}
          </ul>
          {done.length > 1 && <div className={styles.actions}>
            {done.length > 6 && <button type="button" className={styles.link} onClick={() => setAllDone((x) => !x)}>{allDone ? 'Show fewer' : `Show all ${done.length}`}</button>}
            {done.length > 1 && <button type="button" className={styles.link} onClick={() => dropTodo(done)}>Clear all {done.length}</button>}
          </div>}
        </Panel>
      )}
      {form && <TodoForm start={form} onClose={() => setForm(null)} />}
    </>
  )
}
