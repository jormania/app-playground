import { useEffect, useMemo, useState } from 'react'
import { BookmarkCheck, BookmarkPlus, BookOpen, Shuffle } from 'lucide-react'
import { keepFor, recall } from '../app/nav'
import { useLibrary } from '../app/state'
import { BookCard } from '../components/BookCard'
import { Section } from '../components/bits'
import { Cover } from '../components/Cover'
import { LookInside } from '../components/LookInside'
import { ToFind } from '../components/Wants'
import { GENRES, PERIODS, type Genre, type Period, type Want } from '../domain'
import { knowingOf } from '../lib/choose'
import { sentenceEnds } from '../lib/epub'
import { kindOf, periodFor, whenOf, whenWords, yearWords } from '../lib/kinds'
import { deal, MOODS, NO_WISH, tasteOf, TIMES, weighAll, type Mood, type Time, type Wish } from '../lib/next'
import { moreBy, type Idea } from '../lib/openLibrary'
import { statusOf } from '../lib/shelf'
import { haveIt, wantIt } from '../lib/wants'
import styles from '../styles/ui.module.css'

/** What to read next, from what is on the Kobo already. */
export function Next({ open, given, taken }: { open: (id: string) => void; given: Pick<Want, 'title' | 'author' | 'link'> | null; taken: () => void }) {
  const [inside, setInside] = useState<string | null>(null)
  const { lib, today, say, toast } = useLibrary()
  const [wish, setWish_] = useState<Wish>(() => ({ ...NO_WISH, ...(recall('wish') as Partial<Wish> | undefined) }))
  const [round, setRound] = useState(() => Number(recall('round')) || 0)
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set(Array.isArray(recall('dealt')) ? (recall('dealt') as string[]) : []))
  const waiting = lib.books.filter((b) => !b.gone && statusOf(b) === 'unread')
  const waitingIds = waiting.map((b) => b.id).join()
  const picks = useMemo(() => weighAll(lib, wish, today), [lib, wish, today])
  // What is on the table stays there while you put one on the pile: only a new wish or a new deal changes it.
  const dealt = useMemo(() => deal(picks, seen, round), [wish, seen, round, waitingIds]) // eslint-disable-line react-hooks/exhaustive-deps
  const three = dealt.map((p) => ({ ...p, book: lib.books.find((b) => b.id === p.book.id) ?? p.book }))
  const setWish = (p: Partial<Wish>) => { const next = { ...wish, ...p }; setWish_(next); keepFor('wish', next); setSeen(new Set()); setRound(0); keepFor('dealt', []); keepFor('round', 0) }
  const again = () => {
    const next = new Set([...seen, ...three.map((p) => p.book.id)])
    // All of them have been dealt: start over.
    const used = picks.every((p) => next.has(p.book.id)) ? new Set(three.map((p) => p.book.id)) : next
    setSeen(used); setRound(round + 1); keepFor('dealt', [...used]); keepFor('round', round + 1)
  }
  const looked = inside ? lib.books.find((b) => b.id === inside) : undefined
  const pile = waiting.filter((b) => b.mine.next)
  const [genres, periods] = [GENRES.filter((g) => waiting.some((b) => kindOf(b).genres.includes(g))), PERIODS.map((p) => p.name).filter((p) => waiting.some((b) => periodFor(b) === p))]
  return (
    <>
      <h1 className={styles.title}>What next?</h1>
      {given && <ToFind open={open} given={given} taken={taken} />}
      {waiting.length > 0 && <><div className={styles.moods} role="radiogroup" aria-label="What you’re in the mood for">
        {([['', { name: 'Anything', hint: 'Going by what you liked before' }], ...Object.entries(MOODS)] as [Mood | '', { name: string; hint: string }][]).map(([id, m]) => <button key={id} type="button" role="radio" aria-checked={wish.mood === id} onClick={() => setWish({ mood: id })}><b>{m.name}</b><span>{m.hint}</span></button>)}
      </div>
      <div className={styles.selects}>
        <label className={styles.pick} data-on={wish.time !== 'any' ? '' : undefined}><span>I have</span><select value={wish.time} onChange={(e) => setWish({ time: e.target.value as Time })}>{Object.entries(TIMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className={styles.pick} data-on={wish.genre ? '' : undefined}><span>Genre</span><select value={wish.genre} onChange={(e) => setWish({ genre: e.target.value as Genre | '' })}><option value="">Any</option>{genres.map((g) => <option key={g}>{g}</option>)}</select></label>
        <label className={styles.pick} data-on={wish.period ? '' : undefined}><span>Written</span><select value={wish.period} onChange={(e) => setWish({ period: e.target.value as Period | '' })}><option value="">Any time</option>{periods.map((p) => <option key={p}>{p}</option>)}</select></label>
      </div></>}
      {three.length ? (
        <>
          <ul className={styles.deal} key={`${round}${JSON.stringify(wish)}`} aria-live="polite">
            {three.map(({ book: b, why }) => { const [k, w] = [kindOf(b), whenOf(b)]; return (
              <li key={b.id}>
                <button type="button" className={styles.dealCover} data-book={b.id} onClick={() => open(b.id)} aria-label={`Open the page of ${b.title}`}><Cover book={b} /></button>
                <div>
                  <h2><button type="button" onClick={() => open(b.id)}>{b.title}</button></h2>
                  <p className={styles.dealBy}>{b.author}</p>
                  <p className={styles.dealKind}>{[k.type, ...k.genres.slice(0, 1), whenWords(w)].filter(Boolean).join(', ')}</p>
                  {b.begins && <p className={styles.firstWords}>{firstWords(b.begins)}</p>}
                  <ul>{why.map((x) => <li key={x}>{x}</li>)}</ul>
                  <span className={styles.dealTools}><button type="button" className={styles.small} onClick={() => setInside(b.id)}><BookOpen size={16} aria-hidden /> Look inside</button>
                  <button type="button" className={styles.small} aria-pressed={!!b.mine.next} onClick={() => { say(b.id, { next: b.mine.next ? undefined : true }); if (!b.mine.next) toast('On your next pile') }}>{b.mine.next ? <BookmarkCheck size={16} aria-hidden /> : <BookmarkPlus size={16} aria-hidden />} {b.mine.next ? 'On the pile' : 'Put on the pile'}</button></span>
                </div>
              </li>
            ) })}
          </ul>
          {picks.length > 3 && <div className={styles.actions}><button type="button" className={styles.main} onClick={again}><Shuffle size={18} aria-hidden /> Three others</button><span className={styles.quiet}>{picks.length} books fit</span></div>}
        </>
      ) : <p className={styles.empty}>{waiting.length ? 'Nothing unread on the Kobo fits all of that. Ask for less.' : lib.books.length ? 'There’s nothing unread on the Kobo.' : 'Once the Kobo has been read, three of its unread books are put on the table here.'} {waiting.length > 0 && (wish.mood || wish.genre || wish.period || wish.time !== 'any') && <button type="button" className={styles.link} onClick={() => setWish(NO_WISH)}>Start over</button>}</p>}
      {pile.length > 0 && <Section title="Your next pile"><div className={styles.covers}>{pile.map((b) => <BookCard key={b.id} book={b} open={open} />)}</div></Section>}
      {!given && <ToFind open={open} given={null} taken={taken} />}
      <Elsewhere />
      {looked && <LookInside book={looked} why={three.find((p) => p.book.id === looked.id)?.why ?? []} close={() => setInside(null)} open={open} />}
    </>
  )
}
/** The first sentence, or as much of it as a card holds. */
const firstWords = (t: string) => { const line = t.replace(/\n/g, ' '); const end = sentenceEnds(line).find((n) => n >= 20); return end && end <= 170 ? line.slice(0, end) : `${line.slice(0, 150).replace(/\s+\S*$/, '')} …` }
/** Beyond the Kobo: what else the authors you liked best wrote. Open Library is asked only on a press. */
function Elsewhere() {
  const { lib, today, showing, store, asking, toast, want, onlyThere } = useLibrary()
  const [ideas, setIdeas] = useState<Record<string, Idea[]>>({})
  const [busy, setBusy] = useState('')
  const best = useMemo(() => [...tasteOf(lib).authors].filter(([a, x]) => x.w >= 1 && !a.includes(', ')).sort((x, y) => y[1].w - x[1].w).slice(0, 8), [lib])
  useEffect(() => { if (showing === 'mine') void store.get<Record<string, Idea[]>>('ideas').then((x) => { if (x) setIdeas(x) }).catch(() => {}) }, [store, showing])
  if (showing === 'demo' || !best.length) return null
  const ask = async (author: string) => {
    setBusy(author)
    try {
      const found = await moreBy(author, lib.books.filter((b) => b.author === author).map((b) => ({ title: b.title, key: b.asked?.key })), knowingOf(lib, today).language, asking)
      const next = { ...ideas, [author]: found.slice(0, 12) }
      setIdeas(next)
      await store.set('ideas', next)
    } catch (e) { toast({ message: (e as Error).message, tone: 'danger' }) } finally { setBusy('') }
  }
  return (
    <Section title="Not on the Kobo yet">
      <p className={styles.quiet}>What else the authors you liked best have written, by Open Library. It’s asked when you press a name.</p>
      <ul className={styles.authors}>
        {best.map(([author, x]) => (
          <li key={author}>
            <p><b>{author}</b> <span>{x.best.mine.verdict === 'loved' ? 'You loved' : 'You read'} {x.best.title}</span></p>
            {ideas[author] ? <p className={styles.ideas}>{ideas[author].filter((i) => !haveIt(lib, { title: i.title, author }) && !onlyThere({ title: i.title, author })).slice(0, 6).map((i) => { const on = !!wantIt(lib, { title: i.title, author }); return <span key={i.key}><a href={`https://openlibrary.org${i.key}`} target="_blank" rel="noopener noreferrer">{i.title}</a>{i.year !== undefined && ` ${yearWords(i.year)}`}{i.rating && `, ${i.rating} of 5`} <button type="button" className={styles.link} disabled={on} aria-label={on ? `${i.title} is on your list` : `Put ${i.title} on the list to find`} onClick={() => { want({ title: i.title, author, year: i.year, link: `https://openlibrary.org${i.key}`, why: `By the author of ${x.best.title}` }); toast(`${i.title} is on the list to find`) }}>{on ? 'On the list' : 'I want it'}</button></span> })}{!ideas[author].length && 'Nothing you don’t have already.'}</p>
              : <button type="button" className={styles.small} disabled={!!busy} onClick={() => void ask(author)}>{busy === author ? 'Asking…' : 'What else?'}</button>}
          </li>
        ))}
      </ul>
    </Section>
  )
}
