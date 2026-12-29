import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { dayWords, hours, plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { NewsList, Section } from '../components/bits'
import { Cover } from '../components/Cover'
import { dayOf } from '../lib/merge'
import { statusOf } from '../lib/shelf'
import styles from '../styles/ui.module.css'

/** What you finished, year by year, and what each reading of the Kobo found different. */
export function History({ back, open }: { back: () => void; open: (id: string) => void }) {
  const { lib, today } = useLibrary()
  const [all, setAll] = useState(false)
  const done = lib.books.filter((b) => statusOf(b) === 'finished')
  const years = new Map<string, typeof done>()
  for (const b of done) { const y = b.finished?.slice(0, 4) ?? ''; years.set(y, [...(years.get(y) ?? []), b]) }
  const list = [...years].sort(([a], [b]) => b.localeCompare(a))
  const secs = lib.books.reduce((n, b) => n + b.secsRead, 0)
  const past = all ? lib.past : lib.past.slice(0, 8)
  return (
    <>
      <button type="button" className={styles.back} onClick={back}><ArrowLeft size={18} aria-hidden /> Back</button>
      <h1 className={styles.title}>History</h1>
      <p className={styles.lead}>{plural(done.length, 'book')} finished, {plural(lib.notes.length, 'passage')} marked{secs > 3600 && `, ${hours(Math.round(secs / 3600) * 3600)} of reading by the Kobo’s clock`}.</p>
      {list.map(([y, books]) => (
        <Section key={y} title={y || 'Some other time'} side={<span className={styles.count}>{books.length}</span>}>
          <ul className={styles.row} data-wrap>{books.sort((a, b) => (b.finished ?? '').localeCompare(a.finished ?? '')).map((b) => <li key={b.id}><button type="button" data-book={b.id} onClick={() => open(b.id)}><Cover book={b} /><span>{b.title}</span></button></li>)}</ul>
        </Section>
      ))}
      <Section title="Each time it was read">
        {!lib.past.length && <p className={styles.quiet}>Nothing yet. This is kept on the computer that reads the Kobo.</p>}
        <ol className={styles.past}>
          {past.map((r) => (
            <li key={r.at}><h3>{dayWords(dayOf(new Date(r.at)), today).replace(/^./, (c) => c.toUpperCase())}</h3>{r.first ? <p className={styles.quiet}>The first time: {plural(r.books, 'book')} and {plural(r.notes, 'note')}.</p> : <NewsList news={r.news} books={lib.books} open={open} />}</li>
          ))}
        </ol>
        {lib.past.length > past.length && <button type="button" className={styles.plain} onClick={() => setAll(true)}>Show all {lib.past.length}</button>}
      </Section>
    </>
  )
}
