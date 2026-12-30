import { useEffect, useMemo, useState } from 'react'
import { BookmarkCheck, BookmarkPlus, BookOpen, Shuffle, X } from 'lucide-react'
import { FilterBar } from '../../shared/FilterBar'
import { plural } from '../../shared/words'
import { keepFor, recall } from '../app/nav'
import { useLibrary } from '../app/state'
import { More, Section } from '../components/bits'
import { Cover } from '../components/Cover'
import { LookInside } from '../components/LookInside'
import { ToFind } from '../components/Wants'
import { GENRES, PERIODS, type Book, type Genre, type Period, type Want } from '../domain'
import { knowingOf, sizeWords } from '../lib/choose'
import { kindOf, periodFor, whenOf, whenWords, yearWords } from '../lib/kinds'
import { genreName } from '../lib/insights'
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
  const knowing = useMemo(() => knowingOf(lib, today), [lib, today])
  const put = (b: Book) => { say(b.id, { next: b.mine.next ? undefined : true }); if (!b.mine.next) toast(`${b.title} is on your pile`) }
  return (
    <>
      <h1 className={styles.title}>Next</h1>
      {given && <ToFind open={open} given={given} taken={taken} />}
      {!waiting.length && <p className={styles.empty}>{lib.books.length ? 'You’ve started or finished every book on your Kobo.' : 'Read your Kobo first. Then you’ll get three suggestions here from the books you haven’t started.'}</p>}
      {waiting.length > 0 && (
        <>
          <FilterBar
            className={styles.filters}
            lead={{ label: 'I’d like', value: wish.mood, set: (mood) => setWish({ mood: mood as Mood | '' }), options: [{ value: '', label: 'Anything' }, ...Object.entries(MOODS).map(([value, m]) => ({ value, label: m.name }))] }}
            fields={[
              { key: 'time', label: 'Length', value: wish.time === 'any' ? '' : wish.time, any: TIMES.any, set: (t) => setWish({ time: (t || 'any') as Time }), options: Object.entries(TIMES).filter(([k]) => k !== 'any').map(([value, label]) => ({ value, label })) },
              { key: 'genre', label: 'Genre', value: wish.genre, set: (g) => setWish({ genre: g as Genre | '' }), options: genres.map((value) => ({ value, label: genreName(value) })) },
              { key: 'period', label: 'Period', value: wish.period, set: (p) => setWish({ period: p as Period | '' }), options: periods.map((value) => ({ value })) },
            ]}
            found={picks.length ? `${plural(picks.length, 'book')} ${picks.length === 1 ? 'fits' : 'fit'}` : 'No book fits all of that'}
            tools={picks.length > 3 && <button type="button" className={styles.small} onClick={again}><Shuffle size={16} aria-hidden /> Show three others</button>}
            clear={() => setWish(NO_WISH)}
          />
            <ul className={styles.deal} key={`${round}${JSON.stringify(wish)}`} aria-live="polite">
              {three.map(({ book: b, why }) => <Suggestion key={b.id} b={b} why={why} size={sizeWords(b, knowing.wpm)} open={() => open(b.id)} look={() => setInside(b.id)} put={() => put(b)} />)}
            </ul>
        </>
      )}
      <div className={styles.columns}>
        {pile.length > 0 && (
          <Section title="Your pile">
            <p className={styles.quiet}>The books you’ve picked to read next.</p>
            <ul className={styles.careList} data-short="">
              {pile.map((b) => (
                <li key={b.id}>
                  <button type="button" className={styles.careBook} data-book={b.id} onClick={() => open(b.id)}><Cover book={b} /><span><b>{b.title}</b>{b.author && <span>{b.author}</span>}<small>{sizeWords(b, knowing.wpm)}</small></span></button>
                  <button type="button" className={styles.icon} aria-label={`Take ${b.title} off your pile`} title="Take it off" onClick={() => put(b)}><X size={18} aria-hidden /></button>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {!given && <ToFind open={open} given={null} taken={taken} />}
      </div>
      <Elsewhere />
      {looked && <LookInside book={looked} why={three.find((p) => p.book.id === looked.id)?.why ?? []} close={() => setInside(null)} open={open} />}
    </>
  )
}
/** One suggestion, with just enough to choose by. What it's about, how it begins and what to know are inside. */
function Suggestion({ b, why, size, open, look, put }: { b: Book; why: string[]; size: string; open: () => void; look: () => void; put: () => void }) {
  const k = kindOf(b)
  return (
    <li>
      <button type="button" className={styles.dealCover} data-book={b.id} onClick={look} tabIndex={-1} aria-hidden="true"><Cover book={b} /></button>
      <div className={styles.dealHead}>
        <h2><button type="button" onClick={open}>{b.title}</button></h2>
        <p className={styles.dealBy}>{b.author}</p>
        <p className={styles.dealKind}>{[k.genres[0] ? genreName(k.genres[0]) : k.type, whenWords(whenOf(b))].filter(Boolean).join(' · ')}<span>{size}</span></p>
        <ul className={styles.dealWhy} aria-label="Why this one">{why.slice(0, 2).map((x) => <li key={x}>{x}</li>)}</ul>
        <p className={styles.dealTools}><button type="button" className={styles.small} onClick={look} aria-label={`Look inside ${b.title}`}><BookOpen size={16} aria-hidden /> Look inside</button>
          <button type="button" className={styles.icon} aria-pressed={!!b.mine.next} aria-label={b.mine.next ? `Take ${b.title} off your pile` : `Add ${b.title} to your pile`} title={b.mine.next ? 'On your pile' : 'Add to your pile'} onClick={put}>{b.mine.next ? <BookmarkCheck size={19} aria-hidden /> : <BookmarkPlus size={19} aria-hidden />}</button></p>
      </div>
    </li>
  )
}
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
    <div className={styles.after}><More words="More by authors you like" less="Hide these authors">
      <p className={styles.quiet}>See what else they’ve written, according to Open Library. Books you already have are left out.</p>
      <ul className={styles.authors}>
        {best.map(([author, x]) => (
          <li key={author}>
            <p><b>{author}</b> <span>{x.best.mine.verdict === 'loved' ? 'You loved' : 'You read'} {x.best.title}</span></p>
            {ideas[author] ? <p className={styles.ideas}>{ideas[author].filter((i) => !haveIt(lib, { title: i.title, author }) && !onlyThere({ title: i.title, author })).slice(0, 6).map((i) => { const on = !!wantIt(lib, { title: i.title, author }); return <span key={i.key}><a href={`https://openlibrary.org${i.key}`} target="_blank" rel="noopener noreferrer">{i.title}</a>{i.year !== undefined && ` ${yearWords(i.year)}`}{i.rating && `, ${i.rating} out of 5`} <button type="button" className={styles.link} disabled={on} aria-label={on ? `${i.title} is on your list` : `Add ${i.title} to your list`} onClick={() => { want({ title: i.title, author, year: i.year, link: `https://openlibrary.org${i.key}`, why: `By the author of ${x.best.title}` }); toast(`${i.title} is on your list`) }}>{on ? 'On your list' : 'Add to your list'}</button></span> })}{!ideas[author].length && 'You already have everything it lists.'}</p>
              : <button type="button" className={styles.small} disabled={!!busy} onClick={() => void ask(author)}>{busy === author ? 'Looking…' : 'Show more books'}</button>}
          </li>
        ))}
      </ul>
    </More></div>
  )
}
