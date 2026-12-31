import { useMemo } from 'react'
import { Search, Sunrise } from 'lucide-react'
import { dayWords, plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { enjoyed } from '../lib/authors'
import type { Idea } from '../lib/openLibrary'
import { Ideas } from './Ideas'
import { Section } from './bits'
import { useFresh, useQuietly } from './TheirBooks'
import styles from '../styles'

/** How many authors are asked about, how many books of one are shown here, and after how many days it is asked again. */
const [ASKED, EACH, DAYS] = [20, 2, 30]

/** What the authors you enjoyed most have brought out since the beginning of last year, and you don't have. */
export function NewBooks() {
  const { lib, today, showing, online, fresh, author: at, lookAuthors, stopAuthors } = useLibrary()
  const [demo, last] = [showing === 'demo', Number(today.slice(0, 4)) - 1]
  const of = useFresh()
  const all = useMemo(() => enjoyed(lib).slice(0, ASKED), [lib])
  const old = (on = '') => !on || (Date.parse(today) - Date.parse(on)) / 86_400_000 > DAYS || on.slice(0, 4) !== today.slice(0, 4)
  const todo = all.filter((a) => old(fresh[a.name]?.on))
  useQuietly(todo, 'new')
  if (!all.length) return null
  const author = at?.fresh ? at : null
  const each = all.map((a) => ({ a, of: of(a.name) }))
  const answered = each.filter((x) => x.of)
  const found: Idea[] = each.flatMap(({ a, of: xs }) => (xs ?? []).slice(0, EACH).map((i) => ({ ...i, why: a.why }))).sort((x, y) => y.year! - x.year!)
  const more = answered.some((x) => x.of!.length > EACH)
  const asked = all.map((a) => fresh[a.name]?.on).filter(Boolean).sort()[0]
  return (
    <Section title="New from authors you enjoyed" icon={Sunrise}>
      <p className={styles.quiet}>New books and translations since the start of {last}, by {all.length === 1 ? 'the author' : `the ${all.length} authors`} you enjoyed most. They come from Open Library, which doesn’t know them all.{more && ` Two each at most: the rest are under their names below.`}</p>
      {author ? <p className={styles.notice} role="status">{author.busy ? 'Open Library is slow just now. Asking again about' : `${author.done} of ${plural(author.total, 'author')} looked up. Now`} {author.name}. <button type="button" className={styles.link} onClick={stopAuthors}>Stop</button></p>
        : !demo && !answered.length && <p className={styles.actions}><button type="button" className={styles.plain} disabled={!online} onClick={() => void lookAuthors(all, false, 'new')}><Search size={18} aria-hidden /> Look for new books</button></p>}
      {found.length > 0 ? <Ideas of={found} by why={(i) => `New from ${i.author}, ${i.year}`} /> : answered.length > 0 && !author && <p className={styles.quiet}>Nothing new that you don’t have.</p>}
      {asked && !demo && !author && answered.length > 0 && <p className={styles.authorsEnd}><span>{answered.length < all.length && `${answered.length} of ${plural(all.length, 'author')} looked up. `}From Open Library, {dayWords(asked, today)}. <button type="button" className={styles.link} disabled={!online || !!at} onClick={() => void lookAuthors(answered.length < all.length ? all.filter((a) => !fresh[a.name]) : all, false, 'new')}>{answered.length < all.length ? 'Look up the others' : 'Look again'}</button></span></p>}
    </Section>
  )
}
