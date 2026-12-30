import { useId, useRef, useState } from 'react'
import { Check, Copy, ExternalLink, ListTodo, Plus, X } from 'lucide-react'
import { copyRich } from '../../shared/share'
import { dayWords, plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import type { Want } from '../domain'
import { yearWords } from '../lib/kinds'
import { foundWants, haveIt, openWants, wantIt, wantsAsText } from '../lib/wants'
import { Section } from './bits'
import styles from '../styles/ui.module.css'

/** Loom takes `?add=`; a # or an @ in a title would be read there as a list or a day. */
export const toLoom = (w: Pick<Want, 'title' | 'author'>) => `/loom-react.html?add=${encodeURIComponent(`Get the book: ${w.title}${w.author ? `, ${w.author}` : ''}`.replace(/[#@]/g, ''))}`

/** Books you want and don't have. What turns up on the Kobo is ticked off by itself. */
export function ToFind({ open, given, taken }: { open: (id: string) => void; /** One shared from another app, to put right and keep. */ given: Pick<Want, 'title' | 'author' | 'link'> | null; taken: () => void }) {
  const { lib, today, want, unwant, changeWant, toast } = useLibrary()
  const [adding, setAdding] = useState(false)
  const [came, setCame] = useState(false)
  const [waiting, arrived] = [openWants(lib), foundWants(lib)]
  const copy = async () => { const t = wantsAsText(waiting); toast((await copyRich(t, `<ul>${waiting.map((w) => `<li>${wantsAsText([w]).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</li>`).join('')}</ul>`)) ? 'The list is copied' : { message: 'This browser wouldn’t copy it.', tone: 'danger' }) }
  return (
    <Section title="To find" id="to-find" side={waiting.length > 0 ? <button type="button" className={styles.small} onClick={() => void copy()}><Copy size={15} aria-hidden /> Copy the list</button> : undefined}>
      <p className={styles.quiet}>Books you want and don’t have. Once one is on the Kobo, it’s ticked off when the Kobo is read.</p>
      {adding || given ? <Add given={given} close={() => { setAdding(false); taken() }} keep={(w) => { want(w); toast(`${w.title} is on the list`) }} open={open} /> : <p className={styles.actions}><button type="button" className={styles.plain} onClick={() => setAdding(true)}><Plus size={18} aria-hidden /> Add a book</button></p>}
      {waiting.length > 0 && (
        <ul className={styles.wants}>
          {waiting.map((w) => (
            <li key={w.id}>
              <div><b>{w.title}</b>{w.author && <span>{w.author}{w.year !== undefined && `, ${yearWords(w.year)}`}</span>}{w.why && <em>{w.why}</em>}<small>Since {dayWords(w.on, today)}</small></div>
              <span className={styles.wantTools}>
                {w.link && /^https?:\/\//i.test(w.link) && <a className={styles.icon} href={w.link} target="_blank" rel="noopener noreferrer" aria-label={`Where you found ${w.title}`} title="Where you found it"><ExternalLink size={17} aria-hidden /></a>}
                <a className={styles.icon} href={toLoom(w)} aria-label={`Put ${w.title} in Loom as something to do`} title="Put it in Loom"><ListTodo size={18} aria-hidden /></a>
                <button type="button" className={styles.icon} onClick={() => changeWant(w.id, { found: today })} aria-label={`You have ${w.title} now`} title="I have it"><Check size={18} aria-hidden /></button>
                <button type="button" className={styles.icon} onClick={() => unwant(w)} aria-label={`Take ${w.title} off the list`} title="Take it off"><X size={18} aria-hidden /></button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {arrived.length > 0 && <p className={styles.quiet}><button type="button" className={styles.link} aria-expanded={came} onClick={() => setCame(!came)}>{plural(arrived.length, 'book')} found</button>{came && `: ${arrived.map((w) => `${w.title} (${dayWords(w.found!, today)})`).join(', ')}`}</p>}
    </Section>
  )
}

function Add({ given, close, keep, open }: { given: Pick<Want, 'title' | 'author' | 'link'> | null; close: () => void; keep: (w: Pick<Want, 'title' | 'author'> & Partial<Want>) => void; open: (id: string) => void }) {
  const { lib, onlyThere } = useLibrary()
  const [w, setW] = useState({ title: given?.title ?? '', author: given?.author ?? '', why: '' })
  const id = useId()
  const first = useRef<HTMLInputElement>(null)
  const named = w.title.trim().length > 1 ? { title: w.title.trim(), author: w.author.trim() } : null
  const [have, wanted] = [named && haveIt(lib, named), named && wantIt(lib, named)]
  const field = (k: 'title' | 'author' | 'why', label: string, more = {}) => <p><label htmlFor={`${id}${k}`}>{label}</label><input id={`${id}${k}`} value={w[k]} onChange={(e) => setW({ ...w, [k]: e.target.value })} maxLength={300} autoComplete="off" {...more} /></p>
  return (
    <form className={styles.add} onSubmit={(e) => { e.preventDefault(); if (!named) { first.current?.focus(); return } keep({ ...named, why: w.why.trim() || undefined, link: given?.link }); close() }}>
      {given && <p className={styles.quiet}>Shared from another app. Put the title and the author right, and keep it.</p>}
      {field('title', 'Title', { ref: first, autoFocus: true, required: true })}
      {field('author', 'Author')}
      {field('why', 'Why you want it', { placeholder: 'Who told you about it, what for' })}
      {have && <p className={styles.quiet} role="status">{have.gone ? `You had ${have.title} on the Kobo before.` : `You have ${have.title} already.`} <button type="button" className={styles.link} onClick={() => { close(); open(have.id) }}>Open its page</button></p>}
      {named && !have && !wanted && onlyThere(named) && <p className={styles.quiet} role="status">It’s in Calibre, and not on the Kobo.</p>}
      {!have && wanted && <p className={styles.quiet} role="status">It’s on the list already.</p>}
      <p className={styles.actions}><button type="submit" className={styles.main} disabled={!!wanted && !have}>Keep it</button><button type="button" className={styles.plain} onClick={close}>Cancel</button></p>
    </form>
  )
}
