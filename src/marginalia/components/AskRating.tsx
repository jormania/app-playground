import { useState } from 'react'
import { ArrowRight, Heart } from 'lucide-react'
import { readJson, writeJson } from '../../shared/storage'
import { dayWords } from '../../shared/words'
import { useLibrary } from '../app/state'
import { justFinished, unrated } from '../lib/rate'
import { VERDICT_NAME } from '../store/schema'
import { Section, Verdicts } from './bits'
import { Cover } from './Cover'
import styles from '../styles'

const PASSED = 'marginalia:rate-passed'
const LATER = 'marginalia:rate-later'
/** Said "not now", it isn't asked again for this long. */
const DAYS = 30
export const passedOver = () => { const x = readJson<unknown>(PASSED, []); return new Set(Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string') : []) }
export const passOver = (ids: Iterable<string>) => writeJson(PASSED, [...ids])

/** On the front page: a book you have just finished, while you still know what you thought; or else all the others you never said it of. */
export function AskRating({ open }: { open: (id: string) => void }) {
  const { lib, today, sayAll } = useLibrary()
  const [passed, setPassed] = useState(passedOver)
  const [later, setLater] = useState(() => readJson<string>(LATER, ''))
  const b = justFinished(lib, today).find((x) => !passed.has(x.id))
  const all = unrated(lib)
  if (b) return (
    <Section title="How was it?" icon={Heart}>
      <div className={styles.askOne} key={b.id}>
        <button type="button" className={styles.dealCover} data-book={b.id} aria-label={b.title} onClick={() => open(b.id)}><Cover book={b} /></button>
        <div><b>{b.title}</b>{b.author && <span>{b.author}</span>}<small>Finished {dayWords(b.finished!, today)}</small></div>
      </div>
      <Verdicts big pick={(verdict) => sayAll(new Map([[b.id, { verdict }]]), `${b.title}: ${VERDICT_NAME[verdict].toLowerCase()}`)} />
      <p className={styles.askEnd}><button type="button" className={styles.link} onClick={() => { const next = new Set([...passed, b.id]); setPassed(next); passOver(next) }}>I’d rather not say</button>{all.length > 1 && <a className={styles.go} href="#/rate">Rate all {all.length} <ArrowRight size={16} aria-hidden /></a>}</p>
    </Section>
  )
  const quiet = typeof later === 'string' && later && (Date.parse(today) - Date.parse(later)) / 86_400_000 < DAYS
  if (all.length < 3 || quiet) return null
  return (
    <Section title="How were they?" icon={Heart}>
      <p className={styles.lead}>You’ve finished {all.length} books and haven’t said what you thought of them.</p>
      <p className={styles.quiet}>It’s one tap a book, and <i>Next</i> gets better at suggesting with every one.</p>
      <div className={styles.actions}><a className={styles.main} href="#/rate"><Heart size={18} aria-hidden /> Rate them</a><button type="button" className={styles.plain} onClick={() => { setLater(today); writeJson(LATER, today) }}>Not now</button></div>
    </Section>
  )
}
