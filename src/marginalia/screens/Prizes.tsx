import { useMemo, useState } from 'react'
import { Plus, Shuffle } from 'lucide-react'
import { Back } from '../../collection/bits'
import { FilterBar } from '../../shared/FilterBar'
import { Finding, Found } from '../../shared/Found'
import { dayWords, plural } from '../../shared/words'
import { keepFor, recall } from '../app/nav'
import { useLibrary } from '../app/state'
import { AddWant } from '../components/AddWant'
import { Cover, Jacket } from '../components/Cover'
import { PRIZES, PRIZES_READ_ON, type Prize } from '../data/prizes'
import { decadesOf, entriesOf, HAVE, knownBy, NO_PRIZE_LOOK, sift, standings, tally, winsLine, wonWords, type Entry, type Have, type PrizeLook } from '../lib/prizes'
import type { Wish } from '../lib/next'
import { statusOf } from '../lib/shelf'
import { wantIt } from '../lib/wants'
import objects from '../styles/objects.module.css'
import styles from '../styles'

/** How many are drawn before you ask for more, and how many can be put on the list in one go. */
const [SOME, AT_ONCE] = [40, 40]

/**
 * Every winner, and whether you've read it, have it, or have yet to find it: of all the prizes, or of the one in the address. The
 * books come right after the filters, which count them. The line for each prize is on Next and not here: it stood between, a press on one changed a
 * list that was out of sight on a phone, and a second press took it back (the owner, 2026-12-31).
 */
export function PrizeWinners({ prize, turnTo, back, open, seek }: { prize?: Prize; /** To another prize, or all of them, in place of this one. */ turnTo: (l: PrizeLook) => void; seek: (w: Partial<Wish>) => void; back: () => void; open: (id: string) => void }) {
  const { lib, today, wantAll, onlyThere } = useLibrary()
  const here = prize ? `#/prizes/${prize.id}` : '#/prizes'
  const [look, setLook_] = useState<PrizeLook>(() => ({ ...NO_PRIZE_LOOK, ...(recall(here) as Partial<PrizeLook> | undefined), prize: prize?.id ?? '' }))
  const [most, setMost] = useState(SOME)
  const setLook = (p: Partial<PrizeLook>) => { const next = { ...look, ...p }; setLook_(next); setMost(SOME); keepFor(here, next) }
  const all = useMemo(() => standings(lib), [lib])
  const entries = useMemo(() => entriesOf(all), [all])
  const known = useMemo(() => knownBy(lib), [lib])
  const found = useMemo(() => sift(entries, look, known), [entries, look, known])
  const per = tally(sift(entries, { ...look, have: '' }))
  const toAdd = look.have === 'lacking' ? found.filter((e) => !wantIt(lib, e.won)) : []
  return (
    <>
      <Back onClick={back} />
      <h1 className={styles.title}>{prize?.name ?? 'Prize winners'}</h1>
      <FilterBar
        className={styles.filters}
        lead={{ label: 'Winners of', value: look.prize, set: (id) => turnTo({ ...look, prize: id }), options: [{ value: '', label: 'All six prizes' }, ...PRIZES.map((p) => ({ value: p.id, label: p.name }))] }}
        search={{ value: look.query, set: (query) => setLook({ query }), label: 'Find a winner', placeholder: 'A book or an author' }}
        quick={{ label: 'Which winners', value: look.have, set: (have) => setLook({ have: have as Have | '' }), options: [{ value: '', label: 'All' }, ...Object.entries(HAVE).map(([value, label]) => ({ value, label, count: per[value as Have] }))] }}
        fields={[
          { key: 'decade', label: 'Won in', value: look.decade, any: 'Any time', set: (decade) => setLook({ decade }), options: decadesOf(entries, look.prize).map((d) => ({ value: d, label: `The ${d}s` })) },
        ]}
        sort={{ label: 'Order', value: look.order, set: (order) => setLook({ order: order as PrizeLook['order'] }), options: [{ value: 'new', label: 'Newest first' }, { value: 'old', label: 'Oldest first' }, { value: 'author', label: 'Author' }, { value: 'known', label: 'Authors you like' }] }}
        found={plural(found.length, 'winner')}
        tools={look.have === 'here' && !look.query && !look.decade && found.length > 3 ? <button type="button" onClick={() => seek({ prize: look.prize || 'any' })}><Shuffle size={15} aria-hidden /> Suggest one of these</button> : toAdd.length > 1 && toAdd.length <= AT_ONCE && <button type="button" onClick={() => wantAll(toAdd.map(wantOf), `${plural(toAdd.length, 'book')} are on your books to find`)}><Plus size={15} aria-hidden /> Add all {toAdd.length} to your list</button>}
        clear={() => (prize ? turnTo : setLook)({ ...NO_PRIZE_LOOK, order: look.order })}
      />
      <Finding query={look.query}>
        {found.length ? <ul className={styles.won}>{found.slice(0, most).map((e) => <One key={e.key} e={e} known={known(e)?.says} open={open} there={!e.book && !!onlyThere(e.won)} />)}</ul>
          : <p className={styles.empty}>{look.have === 'here' && !look.query ? 'None of these is on your Kobo. Choose “Don’t have” to see which to look for.' : look.have === 'read' && !look.query ? 'You haven’t read any of these yet.' : 'No winner matches. Try fewer words or filters.'}</p>}
      </Finding>
      {found.length > most && <button type="button" className={styles.plain} onClick={() => setMost(most + SOME)}>Show more ({found.length - most} left)</button>}
      <p className={`${styles.quiet} ${styles.sources}`}>
        Checked {dayWords(PRIZES_READ_ON, today)} against the lists the prizes keep: <a href="https://thebookerprizes.com/the-booker-library/prize-years" target="_blank" rel="noopener noreferrer">Booker and International Booker</a>, <a href="https://womensprize.com/prizes/womens-prize-for-fiction/previous-prizes/" target="_blank" rel="noopener noreferrer">Women’s Prize</a>, <a href="https://www.thehugoawards.org/hugo-history/" target="_blank" rel="noopener noreferrer">Hugo</a> and <a href="https://sfwa.org/nebulas/winners/" target="_blank" rel="noopener noreferrer">Nebula</a>.
        {' '}The Pulitzer’s own site can’t be read by a program, so there <a href="https://en.wikipedia.org/wiki/Pulitzer_Prize_for_Fiction" target="_blank" rel="noopener noreferrer">Wikipedia</a> and <a href="https://www.wikidata.org/wiki/Q833633" target="_blank" rel="noopener noreferrer">Wikidata</a> have to agree. New winners are looked for every month.
      </p>
    </>
  )
}
const wantOf = (e: Entry) => ({ title: e.won.title, author: e.won.author, why: wonWords(e.wins) })
function One({ e, known, open, there }: { e: Entry; known?: string; open: (id: string) => void; there: boolean }) {
  const { won, wins, book: b, have } = e
  const says = !b ? there && 'In Calibre, not on the Kobo' : have === 'read' ? 'Read' : statusOf(b) === 'reading' ? `${b.percent}% read` : statusOf(b) === 'dropped' ? 'You gave up on it' : 'Not started'
  const words = <span><b><Found>{won.title}</Found></b><span><Found>{won.author}</Found></span><small>{winsLine(wins)}</small>{known && have !== 'read' && <small data-known="">{known}</small>}</span>
  return (
    <li data-have={have}>
      {b ? <button type="button" data-book={b.id} onClick={() => open(b.id)}><Cover book={b} />{words}</button> : <div><span className={objects.cover}><Jacket author={won.author} title={won.title} /></span>{words}</div>}
      {says && <em>{says}</em>}
      {!b && !there && <AddWant w={wantOf(e)} />}
    </li>
  )
}
