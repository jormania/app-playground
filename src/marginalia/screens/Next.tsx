import { useMemo, useState } from 'react'
import { ArrowRight, BookOpen, BookmarkCheck, BookmarkPlus, Shuffle, X } from 'lucide-react'
import { Halves } from '../../collection/bits'
import { FilterBar } from '../../shared/FilterBar'
import { plural } from '../../shared/words'
import { keepFor, recall } from '../app/nav'
import { useLibrary } from '../app/state'
import { Section } from '../components/bits'
import { ByAuthors } from '../components/ByAuthors'
import { LikeOneYouLoved } from '../components/MoreLike'
import { Prizes } from '../components/Prizes'
import { Cover } from '../components/Cover'
import { LookInside } from '../components/LookInside'
import { ToFind } from '../components/Wants'
import { PRIZES } from '../data/prizes'
import { GENRES, PERIODS, TYPES, type Book, type Genre, type Period, type Type, type Want } from '../domain'
import { knowingOf, sizeWords } from '../lib/choose'
import { kindOf, periodFor, whenOf, whenWords } from '../lib/kinds'
import { genreName } from '../lib/insights'
import { deal, MOODS, NO_WISH, TIMES, weighAll, type Mood, type Time, type Wish } from '../lib/next'
import { openings } from '../lib/openings'
import { awards, type PrizeLook } from '../lib/prizes'
import { onPile, statusOf } from '../lib/shelf'
import styles from '../styles'

/**
 * What to read next, in two halves with an address each: what is on the Kobo already (#/next/kobo), and what to look for
 * beyond it (#/next/find). In one page they were six phone screens and two questions (the owner, 2026-12-31). Everything that
 * looks ahead is here, and everything that looks back is in Insights. Neither says what the other does (2026-12-30).
 */
export type Half = 'kobo' | 'find'
const HALVES = [{ id: 'kobo', name: 'On your Kobo' }, { id: 'find', name: 'To look for' }] as const
export const asHalf = (x: unknown): Half | undefined => HALVES.find((h) => h.id === x)?.id
export function Next({ half, turn, open, given, taken, winners }: { half: Half; turn: (h: Half) => void;  winners: (look: Partial<PrizeLook>) => void; open: (id: string) => void; given: Pick<Want, 'title' | 'author' | 'link'> | null; taken: () => void }) {
  const { lib } = useLibrary()
  return (
    <>
      <h1 className={styles.title}>Next</h1>
      <Halves of={HALVES} at={half} turn={turn} label="Books to choose from" />
      {half === 'kobo' ? <OnTheKobo open={open} find={() => turn('find')} /> : (
        <div className={styles.half}>
          <div className={styles.columns}>
            <ToFind open={open} given={given} taken={taken} />
            {lib.books.length > 0 && <Prizes winners={winners} />}
          </div>
          <ByAuthors open={open} />
        </div>
      )}
    </>
  )
}
/** What waits there, and which of it could be next. */
function OnTheKobo({ open, find }: { open: (id: string) => void; find: () => void }) {
  const [inside, setInside] = useState<string | null>(null)
  const { lib, today, say, toast } = useLibrary()
  const [asked, setWish_] = useState<Wish>(() => ({ ...NO_WISH, ...(recall('wish') as Partial<Wish> | undefined) }))
  const [round, setRound] = useState(() => Number(recall('round')) || 0)
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set(Array.isArray(recall('dealt')) ? (recall('dealt') as string[]) : []))
  const waiting = lib.books.filter((b) => !b.gone && statusOf(b) === 'unread')
  const waitingIds = waiting.map((b) => b.id).join()
  const [types, genres, periods] = [TYPES.filter((t) => waiting.some((b) => kindOf(b).type === t)), GENRES.filter((g) => waiting.some((b) => kindOf(b).genres.includes(g))), PERIODS.map((p) => p.name).filter((p) => waiting.some((b) => periodFor(b) === p))]
  const shelves = [...new Set(waiting.flatMap((b) => b.shelves))].sort((a, b) => a.localeCompare(b))
  const prizes = useMemo(() => { const won = awards(lib); return PRIZES.filter((p) => waiting.some((b) => won.get(b.id)?.ids.includes(p.id))) }, [waitingIds]) // eslint-disable-line react-hooks/exhaustive-deps
  // Asked for once and by now all read: left in, it would find nothing and show no reason why.
  const wish = useMemo(() => { const still = <T extends string>(of: readonly T[], x: T | ''): T | '' => (x && of.includes(x) ? x : ''); return { ...asked, type: still(types, asked.type), genre: still(genres, asked.genre), period: still(periods, asked.period), shelf: still(shelves, asked.shelf), prize: still(prizes.length ? ['any', ...prizes.map((p) => p.id)] : [], asked.prize) } }, [asked, waitingIds]) // eslint-disable-line react-hooks/exhaustive-deps
  const fits = useMemo(() => weighAll(lib, wish, today), [lib, wish, today])
  // Your pile stands right below. Suggested again, three books on it were the same three twice.
  const picks = useMemo(() => fits.filter((p) => !onPile(p.book)), [fits])
  const none = !picks.length
  // What is on the table stays there while you put one on the pile: only a new wish or a new deal changes it.
  const dealt = useMemo(() => deal(picks, seen, round), [wish, seen, round, waitingIds, none]) // eslint-disable-line react-hooks/exhaustive-deps
  const three = dealt.map((p) => ({ ...p, book: lib.books.find((b) => b.id === p.book.id) ?? p.book }))
  const setWish = (p: Partial<Wish>) => { const next = { ...wish, ...p }; setWish_(next); keepFor('wish', next); setSeen(new Set()); setRound(0); keepFor('dealt', []); keepFor('round', 0) }
  const again = () => {
    const next = new Set([...seen, ...three.map((p) => p.book.id)])
    // All of them have been dealt: start over.
    const used = picks.every((p) => next.has(p.book.id)) ? new Set(three.map((p) => p.book.id)) : next
    setSeen(used); setRound(round + 1); keepFor('dealt', [...used]); keepFor('round', round + 1)
  }
  const looked = inside ? lib.books.find((b) => b.id === inside) : undefined
  const pile = lib.books.filter(onPile)
  const begin = useMemo(() => openings(lib, today).length > 0, [lib, today])
  const knowing = useMemo(() => knowingOf(lib, today), [lib, today])
  const put = (b: Book) => { say(b.id, { next: b.mine.next ? undefined : true }); if (!b.mine.next) toast(`${b.title} is on your pile`) }
  return (
    <>
      {!waiting.length && <p className={styles.empty}>{lib.books.length ? 'You’ve started or finished every book on your Kobo.' : 'Read your Kobo first. Then you’ll get three suggestions here from the books you haven’t started.'}</p>}
      {waiting.length > 0 && (
        <>
          <FilterBar
            className={styles.filters}
            lead={{ label: 'I’d like', value: wish.mood, set: (mood) => setWish({ mood: mood as Mood | '' }), options: [{ value: '', label: 'Anything' }, ...Object.entries(MOODS).map(([value, m]) => ({ value, label: m.name }))] }}
            fields={[
              { key: 'time', label: 'Length', value: wish.time === 'any' ? '' : wish.time, any: TIMES.any, set: (t) => setWish({ time: (t || 'any') as Time }), options: Object.entries(TIMES).filter(([k]) => k !== 'any').map(([value, label]) => ({ value, label })) },
              { key: 'type', label: 'Form', value: wish.type, set: (t) => setWish({ type: t as Type | '' }), options: types.map((value) => ({ value })) },
              { key: 'genre', label: 'Genre', value: wish.genre, set: (g) => setWish({ genre: g as Genre | '' }), options: genres.map((value) => ({ value, label: genreName(value) })) },
              ...(shelves.length ? [{ key: 'shelf', label: 'Collection', value: wish.shelf, set: (shelf: string) => setWish({ shelf }), options: shelves.map((value) => ({ value })) }] : []),
              { key: 'period', label: 'Period', value: wish.period, set: (p) => setWish({ period: p as Period | '' }), options: periods.map((value) => ({ value })) },
              ...(prizes.length ? [{ key: 'prize', label: 'Prize', value: wish.prize, set: (prize: string) => setWish({ prize }), options: [{ value: 'any', label: 'Any prize winner' }, ...prizes.map((p) => ({ value: p.id, label: p.name }))] }] : []),
            ]}
            found={picks.length ? `${plural(picks.length, 'book')} ${picks.length === 1 ? 'fits' : 'fit'}` : fits.length ? `${fits.length === 1 ? 'The only one that fits is' : `The ${fits.length} that fit are`} on your pile` : 'No book fits all of that'}
            tools={<>{picks.length > 3 && <button type="button" className={styles.small} onClick={again}><Shuffle size={16} aria-hidden /> Show three others</button>}{begin && <a href="#/lines">Pick by first lines</a>}</>}
            clear={() => setWish(NO_WISH)}
          />
            <ul className={styles.deal} key={`${round}${JSON.stringify(wish)}`} aria-live="polite">
              {three.map(({ book: b, why }) => <Suggestion key={b.id} b={b} why={why} size={sizeWords(b, knowing.wpm)} open={() => open(b.id)} look={() => setInside(b.id)} put={() => put(b)} />)}
            </ul>
        </>
      )}
      {pile.length > 0 && (
          <Section title="Your pile" icon={BookmarkCheck}>
            <p className={styles.quiet}>The books you’ve picked to read next.</p>
            <ul className={`${styles.careList} ${styles.pile}`} data-short="">
              {pile.map((b) => (
                <li key={b.id}>
                  <button type="button" className={styles.careBook} data-book={b.id} onClick={() => open(b.id)}><Cover book={b} /><span><b>{b.title}</b>{b.author && <span>{b.author}</span>}<small>{sizeWords(b, knowing.wpm)}</small></span></button>
                  <button type="button" className={styles.icon} aria-label={`Take ${b.title} off your pile`} title="Take it off" onClick={() => put(b)}><X size={18} aria-hidden /></button>
                </li>
              ))}
            </ul>
          </Section>
        )}
      <LikeOneYouLoved open={open} />
      <p className={styles.onwards}><button type="button" className={styles.go} onClick={find}>Look for books you don’t have <ArrowRight size={16} aria-hidden /></button></p>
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
        {why[0] && <p className={styles.dealWhy}>{why[0]}</p>}
        <p className={styles.dealTools}><button type="button" className={styles.small} onClick={look} aria-label={`Look inside ${b.title}`}><BookOpen size={16} aria-hidden /> Look inside</button>
          <button type="button" className={styles.icon} aria-pressed={!!b.mine.next} aria-label={b.mine.next ? `Take ${b.title} off your pile` : `Add ${b.title} to your pile`} title={b.mine.next ? 'On your pile' : 'Add to your pile'} onClick={put}>{b.mine.next ? <BookmarkCheck size={19} aria-hidden /> : <BookmarkPlus size={19} aria-hidden />}</button></p>
      </div>
    </li>
  )
}
