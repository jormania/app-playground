import { useState } from 'react'
import { ClipboardCopy, Plus } from 'lucide-react'
import { useNotes } from '../app/state'
import { copyText } from '../components/bits'
import { TodoForm } from '../components/TodoForm'
import type { Todo } from '../domain'
import { brief, KIND, lookFor, nameOf, shoppingList } from '../lib/brief'
import { blank, needsFiles, type NewTodo } from '../lib/suggest'
import { dayWords, plural } from '../lib/words'
import { ReadButton } from './Player'
import styles from '../styles/ui.module.css'

export function Todos() {
  const { lib, today, saveTodo, dropTodo, toast, there } = useNotes()
  const [form, setForm] = useState<NewTodo | Todo | null>(null)
  const [copied, setCopied] = useState(false)
  const [allDone, setAllDone] = useState(false)
  const of = (s: Todo['state']) => lib.todos.filter((t) => t.state === s).sort((a, b) => a.added.localeCompare(b.added))
  const [ready, looking] = [of('ready'), of('looking')]
  const done = of('done').sort((a, b) => (b.doneOn ?? '').localeCompare(a.doneOn ?? ''))
  const copy = async (text: string, said: string) => { const ok = await copyText(text); toast(ok ? said : { message: 'The browser wouldn’t copy it.', tone: 'danger' }); return ok }
  const finish = (t: Todo) => {
    saveTodo({ ...t, state: 'done', doneOn: today, result: t.kind === 'ask' ? 'Asked' : 'Ticked by hand' })
    toast({ message: 'Done', actionLabel: 'Undo', onAction: () => saveTodo(t) })
  }
  const row = (t: Todo) => (
    <li key={t.id}>
      <button type="button" className={styles.todoMain} onClick={() => setForm(t)}>
        <small>{KIND[t.kind].label}</small>
        <b>{nameOf(t)}{t.year && ` (${t.year})`}</b>
        {t.was && t.kind !== 'remove' && <span>{t.kind === 'add' ? 'Was' : 'Now'} {t.was.replace(/ \([^)]*\)$/, '')}</span>}
        {t.detail && nameOf(t) !== t.detail && <span>{t.detail}</span>}
        {t.state === 'looking' && <span>Look for {lookFor(t)}.</span>}
        {t.state === 'ready' && t.source && <span className={styles.path}>In “{t.source}”</span>}
      </button>
      {t.state === 'looking' && <button type="button" className={styles.small} onClick={() => { saveTodo({ ...t, state: 'ready' }); toast({ message: 'Ready for the skill', actionLabel: 'Undo', onAction: () => saveTodo(t) }) }}>I have the files</button>}
      {t.state === 'ready' && <button type="button" className={styles.small} onClick={() => finish(t)}>Mark as done</button>}
    </li>
  )
  return (
    <>
      <h1 className={styles.title}>To do</h1>
      <div className={styles.actions}>
        <button type="button" className={styles.plain} onClick={() => setForm(blank())}><Plus size={18} aria-hidden /> Add a job</button>
        <a className={styles.plain} href="#/new">Check the Music folder</a>
      </div>

      <section className={styles.section} aria-labelledby="ready">
        <h2 id="ready">Ready for the skill</h2>
        {ready.length ? (
          <>
            <ul className={styles.todos}>{ready.map(row)}</ul>
            <div className={styles.handover}>
              <button type="button" className={styles.main} onClick={() => void copy(brief(lib.todos, there === 'away'), there === 'away' ? 'Copied. The player isn’t connected: connect it before you paste this to Claude.' : 'Copied. Paste it to Claude, with the player connected.').then(setCopied)}><ClipboardCopy size={18} aria-hidden /> Copy for the skill</button>
              <p className={styles.quiet}>{copied ? 'Paste it to Claude where the music-library skill is. When it has finished, read the player: what was done is ticked off by itself.' : 'Copies these as one message for you to paste to Claude. Nothing happens to the player until then.'}</p>
              {copied && <ReadButton main={false} />}
            </div>
          </>
        ) : <p className={styles.quiet}>Nothing waits for it. Files you have go here, and so do albums to remove from the player.</p>}
      </section>

      <section className={styles.section} aria-labelledby="looking">
        <h2 id="looking">To find</h2>
        {looking.length ? (
          <>
            <ul className={styles.todos}>{looking.map(row)}</ul>
            <button type="button" className={styles.link} onClick={() => void copy(shoppingList(lib.todos), `${plural(looking.length, 'album')} copied as a shopping list`)}>Copy as a shopping list</button>
          </>
        ) : <p className={styles.quiet}>Nothing to look for.</p>}
      </section>

      {done.length > 0 && (
        <section className={styles.section} aria-labelledby="done">
          <h2 id="done">Done</h2>
          <ul className={styles.doneList}>
            {(allDone ? done : done.slice(0, 6)).map((t) => (
              <li key={t.id}>
                <span><b>{nameOf(t)}</b> <span>{KIND[t.kind].label}, {dayWords(t.doneOn ?? t.added, today)}. {t.result}</span></span>
                <button type="button" className={styles.link} aria-label={`Clear ${nameOf(t)} from this list`} onClick={() => dropTodo(t)}>Clear</button>
                {t.result === 'Ticked by hand' && <button type="button" className={styles.link} onClick={() => saveTodo({ ...t, state: needsFiles(t.kind) && !t.source && !(t.kind === 'add' && t.folder) ? 'looking' : 'ready', doneOn: null, result: '' })}>Not done yet</button>}
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            {done.length > 6 && <button type="button" className={styles.link} onClick={() => setAllDone((x) => !x)}>{allDone ? 'Show fewer' : `Show all ${done.length}`}</button>}
            {done.length > 1 && <button type="button" className={styles.link} onClick={() => dropTodo(done)}>Clear all {done.length}</button>}
          </div>
        </section>
      )}
      {form && <TodoForm start={form} onClose={() => setForm(null)} />}
    </>
  )
}
