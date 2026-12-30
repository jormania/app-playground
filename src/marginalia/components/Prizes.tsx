import { useMemo } from 'react'
import { Award, Check, Plus } from 'lucide-react'
import { Levels } from '../../collection/Levels'
import { useLibrary } from '../app/state'
import type { Winner } from '../data/prizes'
import { standings, type Held } from '../lib/prizes'
import { statusOf } from '../lib/shelf'
import { wantIt } from '../lib/wants'
import { FirstFew, Section } from './bits'
import styles from '../styles'

/** Four prizes, and where you stand with each: what waits on your Kobo first, then what you've read, then what there is to look for. */
export function Prizes({ open }: { open: (id: string) => void }) {
  const { lib } = useLibrary()
  const all = useMemo(() => standings(lib), [lib])
  return (
    <Section title="Prize winners" icon={Award}>
      <p className={styles.quiet}>How many you’ve read. Open one to see which wait on your Kobo, and which you don’t have.</p>
      <Levels
        wide of={all.map(({ prize, read, waiting }) => ({ id: prize.id, name: prize.name, n: read.length, part: read.length / prize.of.length, shown: `${read.length} of ${prize.of.length}`, aloud: `${read.length} of ${prize.of.length} read`, note: waiting.length ? `${waiting.length} waiting` : undefined }))}
        inside={(id) => {
          const s = all.find((x) => x.prize.id === id)!
          return (
            <div className={styles.prize}>
              {s.waiting.length > 0 && <div><h4>On your Kobo</h4><Have of={s.waiting} open={open} say={(h) => (statusOf(h.book) === 'reading' ? `${h.book.percent}% read` : statusOf(h.book) === 'dropped' ? 'you gave up on it' : '')} /></div>}
              {s.read.length > 0 && <div><h4>You’ve read</h4><Have of={s.read} open={open} say={() => ''} /></div>}
              {s.lacking.length > 0 && <div><h4>To look for</h4><FirstFew of={s.lacking} first={6}>{(some) => <ul className={styles.winners}>{some.map((w) => <Lacking key={`${w.year}${w.title}`} w={w} />)}</ul>}</FirstFew></div>}
            </div>
          )
        }}
      />
    </Section>
  )
}
const Have = ({ of, open, say }: { of: Held[]; open: (id: string) => void; say: (h: Held) => string }) => (
  <FirstFew of={of} first={6}>{(some) => <ul className={styles.winners}>{some.map((h) => <li key={`${h.won.year}${h.book.id}`}><i>{h.won.year}</i><span><button type="button" className={styles.bookLink} data-book={h.book.id} onClick={() => open(h.book.id)}>{h.won.title}</button><small>{[h.won.author, say(h)].filter(Boolean).join(', ')}</small></span></li>)}</ul>}</FirstFew>
)
function Lacking({ w }: { w: Winner }) {
  const { lib, want, toast } = useLibrary()
  const on = !!wantIt(lib, w)
  return (
    <li>
      <i>{w.year}</i><span><b>{w.title}</b><small>{w.author}</small></span>
      <button type="button" className={styles.link} disabled={on} aria-label={on ? `${w.title} is on your list` : `Add ${w.title} to your list`} onClick={() => { want({ title: w.title, author: w.author }); toast(`${w.title} is on your list of books to find`) }}>{on ? <><Check size={15} aria-hidden /> On your list</> : <><Plus size={15} aria-hidden /> Add</>}</button>
    </li>
  )
}
