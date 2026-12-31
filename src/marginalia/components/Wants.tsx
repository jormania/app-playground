import { useId, useRef, useState } from 'react'
import { Check, Copy, ExternalLink, ListTodo, Plus, ShoppingBag, X } from 'lucide-react'
import { copyRich } from '../../shared/share'
import { dayWords, plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import type { Want } from '../domain'
import { yearWords } from '../lib/kinds'
import { foundWants, haveIt, inYourWords, openWants, wantIt, wantsAsText } from '../lib/wants'
import { FirstFew, Section } from './bits'
import styles from '../styles'

/** Loom takes `?add=`; a # or an @ in a title would be read there as a list or a day. */
export const toLoom = (w: Pick<Want, 'title' | 'author'>) => `/loom-react.html?add=${encodeURIComponent(`Get the book: ${w.title}${w.author ? `, ${w.author}` : ''}`.replace(/[#@]/g, ''))}`

/** Books you want and don't have. What turns up on the Kobo is ticked off by itself. */
export function ToFind({ open, given, taken }: { open: (id: string) => void; /** One shared from another app, to put right and keep. */ given: Pick<Want, 'title' | 'author' | 'link'> | null; taken: () => void }) {
  const { lib, today, want, unwant, changeWant, toast } = useLibrary()
  const [adding, setAdding] = useState(false)
  const [came, setCame] = useState(false)
  const [waiting, arrived] = [openWants(lib), foundWants(lib)]
  const copy = async () => { const t = wantsAsText(waiting); toast((await copyRich(t, `<ul>${waiting.map((w) => `<li>${wantsAsText([w]).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</li>`).join('')}</ul>`)) ? 'List copied' : { message: 'Your browser didn’t allow copying.', tone: 'danger' }) }
  return (
    <Section title="Books to find" icon={ShoppingBag} id="to-find">
      <p className={styles.quiet}>Books you want but don’t have yet. When one turns up on your Kobo, the app ticks it off.</p>
      {adding || given ? <Add given={given} close={() => { setAdding(false); taken() }} keep={(w) => { want(w); toast(`${w.title} is on your books to find`) }} open={open} /> : <p className={styles.actions}><button type="button" className={styles.plain} onClick={() => setAdding(true)}><Plus size={18} aria-hidden /> Add a book</button>{waiting.length > 0 && <button type="button" className={styles.plain} onClick={() => void copy()}><Copy size={17} aria-hidden /> Copy the list</button>}</p>}
      {waiting.length > 0 && (
        <FirstFew of={waiting} first={3}>{(some) => <ul className={styles.wants}>
          {some.map((w) => (
            <li key={w.id}>
              <div><b>{w.title}</b>{w.author && <span>{w.author}{w.year !== undefined && `, ${yearWords(w.year)}`}</span>}{w.why && (inYourWords(w.why) ? <em>{w.why}</em> : <span>{w.why}</span>)}<small>Added {dayWords(w.on, today)}</small></div>
              <span className={styles.wantTools}>
                {w.link && /^https?:\/\//i.test(w.link) && <a className={styles.icon} href={w.link} target="_blank" rel="noopener noreferrer" aria-label={`Where you found ${w.title}`} title="Where you found it"><ExternalLink size={17} aria-hidden /></a>}
                <a className={styles.icon} href={toLoom(w)} aria-label={`Add ${w.title} to Loom`} title="Add to Loom"><ListTodo size={18} aria-hidden /></a>
                <button type="button" className={styles.icon} onClick={() => changeWant(w.id, { found: today })} aria-label={`Mark ${w.title} as found`} title="Got it"><Check size={18} aria-hidden /></button>
                <button type="button" className={styles.icon} onClick={() => unwant(w)} aria-label={`Take ${w.title} off your list`} title="Take it off"><X size={18} aria-hidden /></button>
              </span>
            </li>
          ))}
        </ul>}</FirstFew>
      )}
      {arrived.length > 0 && <><p className={styles.quiet}><button type="button" className={styles.link} aria-expanded={came} onClick={() => setCame(!came)}>{came ? 'Hide the ones you found' : `${plural(arrived.length, 'book')} found`}</button></p>{came && <ul className={styles.bookLines}>{arrived.map((w) => <li key={w.id}><b>{w.title}</b><small>Found {dayWords(w.found!, today)}</small></li>)}</ul>}</>}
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
      {given && <p className={styles.quiet}>Shared from another app. Check the title and author, then save.</p>}
      {field('title', 'Title', { ref: first, autoFocus: true, required: true })}
      {field('author', 'Author')}
      {field('why', 'Why you want it', { placeholder: 'Who recommended it? What for?' })}
      {have && <p className={styles.quiet} role="status">{have.gone ? `You used to have ${have.title} on the Kobo.` : `You already have ${have.title}.`} <button type="button" className={styles.link} onClick={() => { close(); open(have.id) }}>Open its page</button></p>}
      {named && !have && !wanted && onlyThere(named) && <p className={styles.quiet} role="status">It’s in Calibre, but not on the Kobo.</p>}
      {!have && wanted && <p className={styles.quiet} role="status">It’s already on your books to find.</p>}
      <p className={styles.actions}><button type="submit" className={styles.main} disabled={!!wanted && !have}>Save</button><button type="button" className={styles.plain} onClick={close}>Cancel</button></p>
    </form>
  )
}
