import { useId, useState } from 'react'
import { Check, Copy, PenLine, Sprout, Star } from 'lucide-react'
import { Found } from '../../shared/Found'
import { copyRich } from '../../shared/share'
import { Dictated } from '../../shared/Dictated'
import { dayWords } from '../../shared/words'
import { useLibrary } from '../app/state'
import type { Book, Note } from '../domain'
import { oneNote, toSilva } from '../lib/copy'
import { pick } from './jacket'
import styles from '../styles/objects.module.css'

/** A line down the margin, as a hand draws it: never quite straight, never twice the same. */
export function Stroke({ seed, long }: { seed: string; /** How much it runs beside: a short line hasn't room to waver. */ long: number }) {
  const k = Math.min(1, long / 160)
  const [a, b, c] = [pick(`${seed}a`, 5) - 2, pick(`${seed}b`, 5) - 2, pick(`${seed}c`, 7) - 3].map((x) => x * k)
  return <svg className={styles.stroke} viewBox="0 0 12 100" preserveAspectRatio="none" aria-hidden="true"><path d={`M${6 + c / 2} 1 C${6 - k + a} 24 ${6 + k + b} 38 ${6 + a / 2} 52 S${6 - k - b} 82 ${6 + b / 2} 99`} vectorEffect="non-scaling-stroke" /></svg>
}
/** Words worth marking, long or short, set to be read. */
export const Words = ({ text }: { text: string }) => <>{text.split('\n').map((l, i) => <p key={i}><Found>{l}</Found></p>)}</>

export function Passage({ note: n, book, open, quiet, narrow }: { note: Note; /** Said under it, where the page isn't the book's own. */ book?: Book; open?: (id: string) => void; /** Without its buttons. */ quiet?: boolean; /** One of two side by side: your words go under it. */ narrow?: boolean }) {
  const { lib, changeNote, toast, today } = useLibrary()
  const [writing, setWriting] = useState<string | null>(null)
  const id = useId()
  const copy = async () => {
    const { plain, html } = oneNote(n, lib.books.find((b) => b.id === n.book))
    toast((await copyRich(plain, html)) ? 'Copied' : { message: 'Your browser didn’t allow that. Select the words and copy them yourself.', tone: 'danger' })
  }
  const keep = () => { if (writing !== null) changeNote(n.id, { later: writing.trim() || undefined }); setWriting(null) }
  const silva = toSilva(n, lib.books.find((b) => b.id === n.book))
  const mine = n.said || n.later || writing !== null
  return (
    <article className={styles.passage} data-mine={mine ? '' : undefined} data-narrow={narrow ? '' : undefined} data-gone={n.gone ? '' : undefined} id={`note-${n.id}`}>
      {n.text && <blockquote className={styles.text}><Stroke seed={n.id} long={n.text.length} /><Words text={n.text} /></blockquote>}
      {mine && (
        <div className={styles.beside}>
          {n.said && <Words text={n.said} />}
          {writing === null ? n.later && <Words text={n.later} /> : (
            <form onSubmit={(e) => { e.preventDefault(); keep() }}>
              <label htmlFor={id}>What do you think of it now?</label>
              <Dictated value={writing} onChange={setWriting} label="Dictate your thought"><textarea id={id} rows={3} autoFocus value={writing} onChange={(e) => setWriting(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setWriting(null); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) keep() }} /></Dictated>
              <p><button type="submit" className={styles.tool} data-words><Check size={16} aria-hidden /> Save</button> <button type="button" className={styles.tool} data-words onClick={() => setWriting(null)}>Cancel</button></p>
            </form>
          )}
        </div>
      )}
      <footer>
        {book && <button type="button" className={styles.source} onClick={() => open?.(book.id)}><Found>{book.title}</Found>{book.author && <span>, <Found>{book.author.split(', ')[0]}</Found></span>}</button>}
        <span><Found>{[n.chapter, n.at !== undefined && `${Math.round(n.at * 100)}%`, dayWords(n.on, today).replace(/ /g, '\u00a0'), n.gone && 'no longer on the Kobo'].filter(Boolean).join('\u00a0· ')}</Found></span>
        {!quiet && (
          <span className={styles.tools}>
            <button type="button" className={styles.tool} aria-pressed={!!n.star} aria-label={n.star ? 'Remove the star' : 'Star this note'} title={n.star ? 'Starred' : 'Star this note'} onClick={() => changeNote(n.id, { star: n.star ? undefined : true })}><Star size={17} fill={n.star ? 'currentColor' : 'none'} aria-hidden /></button>
            <button type="button" className={styles.tool} aria-label={n.later ? 'Edit your thought' : 'Add a thought'} title={n.later ? 'Edit your thought' : 'Add a thought'} onClick={() => setWriting(n.later ?? '')}><PenLine size={17} aria-hidden /></button>
            <button type="button" className={styles.tool} aria-label="Copy this note" title="Copy" onClick={() => void copy()}><Copy size={17} aria-hidden /></button>
            {silva && <a className={styles.tool} href={silva} aria-label="Save this to Silva" title="Save to Silva"><Sprout size={18} aria-hidden /></a>}
          </span>
        )}
      </footer>
    </article>
  )
}
