import { ArrowRight, FolderOpen } from 'lucide-react'
import { dayWords, plural } from '../../shared/words'
import { lead } from '../app/nav'
import { useLibrary } from '../app/state'
import { newThere } from '../lib/calibre'
import { Section } from './bits'
import { InCalibre } from './InCalibre'
import styles from '../styles'

const FIRST = 3

/** Among the news, on the computer that has Calibre: what was put there lately and isn't on the Kobo. Said, never counted or suggested as a book to read. */
export function CameToCalibre() {
  const { apart, today } = useLibrary()
  const of = apart ? newThere(apart, today) : []
  if (!of.length) return null
  return (
    <Section title="New in Calibre" icon={FolderOpen}>
      <p className={styles.quiet}>You added {plural(of.length, 'book')} there in the last month that {of.length === 1 ? 'isn’t' : 'aren’t'} on your Kobo.</p>
      <ul className={`${styles.wants} ${styles.lately}`}>{of.slice(0, FIRST).map(({ c }) => (
        <li key={c.id}><div><b>{c.title}</b>{c.author && <span>{c.author}</span>}<small>Added {dayWords(c.added!, today)}</small></div><InCalibre book={c} className={styles.link}>Open in Calibre</InCalibre></li>
      ))}</ul>
      <p className={styles.after}><button type="button" className={styles.go} onClick={() => lead('#/calibre', 'only-there')}>{of.length > FIRST ? `See all ${of.length}` : 'What’s in Calibre'} <ArrowRight size={16} aria-hidden /></button></p>
    </Section>
  )
}
