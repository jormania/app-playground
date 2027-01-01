import { SameName } from '../../collection/SameName'
import { PageHead } from '../../collection/bits'
import { Checklist, Sticker } from '../../collection/Checks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Award, Clock, AlignLeft, ClipboardList, BookCheck, Bookmark, BookmarkPlus, BookOpen, BookX, CalendarDays, Copy, Feather, Folder, LibraryBig, Lightbulb, PencilLine, ShoppingBag, Telescope, TriangleAlert, Unplug } from 'lucide-react'
import { Dictated } from '../../shared/Dictated'
import { copyRich } from '../../shared/share'
import { dayWords, hours, plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { More, Section, VerdictPicker } from '../components/bits'
import { Held } from '../components/Bookshelf'
import { Facts, type Fact } from '../components/BookRow'
import { Cover } from '../components/Cover'
import { EditDetails } from '../components/EditDetails'
import { FixForm } from '../components/FixForm'
import { InCalibre } from '../components/InCalibre'
import { ForeEdge } from '../components/ForeEdge'
import { Beginning, Knowing } from '../components/LookInside'
import { MoreLike } from '../components/MoreLike'
import { ToLookFor, useToLookFor } from '../components/TheirBooks'
import { Passage } from '../components/Passage'
import type { Book, Note } from '../domain'
import { around, asked, checklist, HERE, TROUBLE, YOURS } from '../lib/checks'
import { people, theirs } from '../lib/authors'
import { isSure, kindOf, whenOf, whenWords, yearWords } from '../lib/kinds'
import { knowingOf, ratingWords, worthKnowing } from '../lib/choose'
import { genreName, leftAlone } from '../lib/insights'
import { manyNotes } from '../lib/copy'
import { languageName, languageOf } from '../lib/tongue'
import { openingToShow } from '../lib/openings'
import { standings, wonBy, type PrizeLook } from '../lib/prizes'
import { everRead, inBookOrder, onPile, pagesOf, paceOf, roundTime, secsFor, statusOf, tickedOff, type Filter } from '../lib/shelf'
import { foundWants } from '../lib/wants'
import { sameWork } from '../lib/openLibrary'
import styles from '../styles'

export function BookPage({ book: b, back, beside, step, open, browse, winners }: { winners: (look: Partial<PrizeLook>) => void; book: Book; back: () => void; beside: { at: number; of: number; before?: string; after?: string } | null; step: (id: string) => void; open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { lib, today, say, fine, forget, forgetNotes, ask, toast, lookUp, looking, showing } = useLibrary()
  const [editing, setEditing] = useState(false)
  const [asking, setAsking] = useState(false)
  const among = useMemo(() => around(lib.books, showing === 'mine'), [lib.books, showing])
  const checks = b.gone ? [] : checklist(b, among)
  const wrong = checks.filter((c) => c.state !== 'ok' && !c.fine)
  const listed = b.mine.fix && !b.mine.fix.done
  const forIt = wrong.filter((c) => !YOURS.has(c.id)).length > 0
  const list = <button type="button" className={forIt ? styles.plain : styles.link} onClick={() => setAsking(true)}>{listed ? 'Change the job' : forIt ? <><ClipboardList size={18} aria-hidden /> Put it on the to-do list</> : 'Something else wrong with this book?'}</button>
  const notes = inBookOrder(lib.notes.filter((n) => n.book === b.id))
  const lost = notes.filter((n) => n.gone && !b.gone)
  const [k, w, status, pages, pace] = [kindOf(b), whenOf(b), statusOf(b), pagesOf(b), paceOf(lib.books)]
  const secs = secsFor(b, pace.wpm, status === 'reading')
  const ticked = tickedOff(lib.books).has(b.id)
  const know = status === 'finished' ? [] : worthKnowing(b, lib, knowingOf(lib, today))
  const begins = openingToShow(b)
  const wanted = foundWants(lib).find((x) => x.why && sameWork(b, x))
  const won = useMemo(() => wonBy(standings({ books: [b] }), b.id), [b])
  const more = lib.books.filter((x) => x.id !== b.id && !x.gone && !!b.series && x.series === b.series).sort((x, y) => (x.seriesNo ?? 0) - (y.seriesNo ?? 0))
  const author = useMemo(() => { const name = people(b)[0]; return name ? theirs(lib, name) : null }, [lib, b])
  const byAuthor = author?.books.filter((x) => x.id !== b.id && !x.gone && (!b.series || x.series !== b.series)) ?? []
  const toFind = useToLookFor(author?.name ?? '')
  const to = (n: Note) => { const el = document.getElementById(`note-${n.id}`); el?.scrollIntoView?.({ behavior: matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); el?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }) }
  // The arrows step through the list, as the two buttons do.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey || e.ctrlKey || editing || asking || (e.target as HTMLElement).closest?.('input, textarea, select, [role="dialog"], [role="radiogroup"]')) return
      const id = e.key === 'ArrowLeft' ? beside?.before : e.key === 'ArrowRight' ? beside?.after : undefined
      if (id) step(id)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [beside, step, editing, asking])
  const state: (Fact | false | undefined)[] = [
    status === 'reading' && [BookOpen, `${b.percent}% read`], status === 'reading' && !!b.chapter && [Bookmark, b.chapter], status === 'reading' && !!b.lastRead && [CalendarDays, `Last opened ${dayWords(b.lastRead, today)}`],
    status === 'finished' && [BookCheck, b.finished && !ticked ? `Finished ${dayWords(b.finished, today)}` : 'Finished'], status === 'dropped' && [BookX, `You gave up at ${b.percent}%`], status === 'unread' && [BookOpen, 'Not started'], status === 'unread' && b.secsRead >= 1800 && [Clock, `${hours(b.secsRead)} spent in it before`],
    !!wanted && [ShoppingBag, `Why you wanted it: ${wanted.why}`],
    ...won.map((w): Fact => [Award, <button key={w.says} type="button" className={styles.factLink} onClick={() => winners({ prize: w.prize })}>{w.says}</button>]),
    ...b.shelves.map((shelf): Fact => [Folder, <button key={shelf} type="button" className={styles.factLink} aria-label={`The collection ${shelf}`} onClick={() => browse({ shelf })}>{shelf}</button>]),
    !!b.gone && [Unplug, `Left the Kobo ${dayWords(b.gone, today)}`],
  ]
  return (
    <>
      <PageHead back={back} beside={beside} step={step} what="book" />
      <article className={styles.book}>
        <Held book={b} />
        <div className={styles.bookMain}>
          <h1>{b.title}</h1>
          <p className={styles.bookBy}>{b.author ? <button type="button" onClick={() => browse({ query: b.author })}>{b.author}</button> : 'Author unknown'}{b.series && <span>{b.series}{b.seriesNo ? `, book ${b.seriesNo}` : ''}</span>}</p>
          <p className={styles.bookKind}>
            {k.type ? <button type="button" onClick={() => browse({ type: k.type! })}>{k.type}</button> : <span>Not sorted yet</span>}
            {k.genres.map((g) => <button key={g} type="button" onClick={() => browse({ genre: g })}>{genreName(g)}</button>)}
            {w && (isSure(w) ? <button type="button" onClick={() => browse({ period: w.period })}>{whenWords(w)}</button> : <span>{w.year ? `This edition is from ${yearWords(w.year)}` : w.period}</span>)}
            <button type="button" data-edit="" onClick={() => setEditing(true)}>Edit details</button>
          </p>
          <div className={styles.bookState}><Facts of={state} /></div>
          {wrong.length > 0 && <p className={styles.stickers}>{wrong.map((c) => <Sticker key={c.id} state={TROUBLE[c.id].state}>{TROUBLE[c.id].filter}</Sticker>)}</p>}
          {(notes.length > 0 || status === 'reading' || !!b.chapters?.length) && <ForeEdge book={b} notes={notes} to={to} />}
          <div className={styles.bookSay}>
            {status !== 'unread' && <VerdictPicker book={b} />}
            {!b.gone && (status === 'unread' || onPile(b) || leftAlone(b, today)) && <button type="button" className={styles.plain} aria-pressed={!!b.mine.next} onClick={() => say(b.id, { next: b.mine.next ? undefined : true })}><BookmarkPlus size={18} aria-hidden /> {b.mine.next ? 'On your pile' : 'Add to your pile'}</button>}
          </div>
          <Mine key={b.id} b={b} save={(note) => say(b.id, { note: note || undefined })} />
        </div>
      </article>
      {showing === 'mine' && <SameName title={b.title} me="books" />}
      {(wrong.length > 0 || listed) && (
        <Section title={wrong.length ? 'What needs a look' : 'On your to-do list'} icon={wrong.length ? TriangleAlert : ClipboardList} tone={wrong.length ? 'needs' : undefined}>
          {wrong.length > 0 && <Checklist checks={checks} action={(c) => (c.state === 'ok' ? null : (
            <span className={styles.acts}>
              {!c.fine && YOURS.has(c.id) && <span className={styles.quiet}>Put it in one on the Kobo, and this goes away the next time it’s read.</span>}
              {!c.fine && HERE.has(c.id) && <button type="button" className={styles.small} onClick={() => setEditing(true)}>Fill it in</button>}
              <button type="button" className={styles.link} onClick={() => fine(b, [c.id], !c.fine)}>{c.fine ? 'Warn me again' : 'It’s fine, don’t warn me'}</button>
            </span>
          ))} />}
          {listed && <p className={styles.quiet}>{b.mine.fix!.said && b.mine.fix!.said.how !== 'done' ? `The skill couldn’t do it: ${b.mine.fix!.said.text || 'it didn’t say why.'}` : wrong.length && !wrong.some((c) => asked(b, c.id)) ? 'Something else about it is on your to-do list.' : 'It’s on your to-do list, for the skill to put right.'} <a href="#/todo">See the list</a></p>}
          {(listed || forIt) && <div className={styles.actions}>{list}</div>}
        </Section>
      )}
      {notes.length > 0 && (
        <Section title={plural(notes.length, 'note')} icon={PencilLine} side={<button type="button" className={styles.small} onClick={async () => { const { plain, html } = manyNotes(lib, notes); toast((await copyRich(plain, html)) ? `${plural(notes.length, 'note')} copied` : { message: 'Your browser didn’t allow copying.', tone: 'danger' }) }}><Copy size={15} aria-hidden /> {notes.length === 1 ? 'Copy it' : `Copy these ${notes.length}`}</button>}>
          {lost.length > 0 && <p className={styles.notice}>{lost.length === notes.length && lost.length > 1 ? 'These notes are' : `${plural(lost.length, 'note')} ${lost.length === 1 ? 'is' : 'are'}`} no longer on the Kobo. That can happen when you send a book to it again, so the app keeps them for you. <button type="button" className={styles.link} onClick={async () => { if (lost.length < 4 || await ask({ title: `Forget ${plural(lost.length, 'note')}?`, message: 'This is the only copy: they’re no longer on the Kobo.', yes: 'Forget them', danger: true })) forgetNotes(lost) }}>Forget {lost.length === 1 ? 'it' : 'them'}</button></p>}
          <div className={styles.passages}>{notes.map((n) => <Passage key={n.id} note={n} />)}</div>
        </Section>
      )}
      {status === 'unread' && (begins || know.length > 0) && (
        <div className={styles.columns}>
          {begins && <Section title="How it begins" icon={BookOpen}><Beginning text={begins} /></Section>}
          {know.length > 0 && <Section title="Good to know" icon={Lightbulb}><Knowing of={know} /></Section>}
        </div>
      )}
      {b.about && <Section title="What it’s about" icon={AlignLeft}><About text={b.about} /></Section>}
      <More words="More about this book" less="Hide the details">
        <dl className={styles.facts}>
          {([
            ['Length', [pages && plural(pages, 'page'), secs && status !== 'finished' && `about ${hours(roundTime(secs))}${status === 'reading' ? ' left' : ''}`].filter(Boolean).join(', ')],
            ['Time spent', b.secsRead >= 60 ? hours(b.secsRead) : ''], ['Added', dayWords(b.added, today)], ['Started', b.started && dayWords(b.started, today)], [ticked ? 'Marked finished' : 'Finished', b.finished && dayWords(b.finished, today)],
            ['Language', languageName(languageOf(b))], ['Publisher', b.publisher], ['Format', b.format], ['Tags', b.tags.slice(0, 12).join(', ')],
            ['First published', b.asked?.year !== undefined ? yearWords(b.asked.year) : ''],
          ] as [string, string | undefined][]).filter(([, v]) => v).map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}
        </dl>
        {b.asked?.rating && <p className={styles.quiet}>{ratingWords(b) || `Rated ${b.asked.rating.toFixed(1)} out of 5 on Open Library, by only ${plural(b.asked.raters ?? 1, 'reader')}`}.</p>}
        {!b.gone && <p><InCalibre book={b} className={styles.go} /></p>}
        {b.asked?.key && showing === 'mine' ? <a className={styles.go} href={`https://openlibrary.org${b.asked.key}`} target="_blank" rel="noopener noreferrer">See it on Open Library</a>
          : showing === 'mine' && b.author && <button type="button" className={styles.link} disabled={!!looking} onClick={() => void lookUp([b])}>{looking ? 'Looking it up…' : b.asked ? 'Look it up again on Open Library' : 'Look it up on Open Library'}</button>}
        {!wrong.length && checks.length > 0 && <div className={styles.aside}><h3>Its check-up</h3><Checklist checks={checks} action={(c) => (c.fine ? <button type="button" className={styles.link} onClick={() => fine(b, [c.id], false)}>Warn me again</button> : null)} />{!listed && <p>{list}</p>}</div>}
        {status !== 'unread' && begins && <div className={styles.aside}><h3>How it begins</h3><Beginning text={begins} /></div>}
      </More>
      {more.length > 0 && <Section title={b.series!} icon={LibraryBig}><Row books={more} open={open} /></Section>}
      {author && (byAuthor.length > 0 || (showing === 'mine' ? status !== 'dropped' : !!toFind)) && (
        <Section title={`More by ${author.name}`} icon={Feather}>
          {byAuthor.length > 0 && <div className={styles.part}><h3>On your Kobo</h3><Row books={byAuthor} open={open} /></div>}
          {(showing === 'mine' || toFind) && <div className={styles.part}><h3>To look for</h3><ToLookFor of={author} /></div>}
        </Section>
      )}
      {everRead(b) && status !== 'dropped' && b.mine.verdict !== 'so-so' && <Section title="More like this" icon={Telescope}><MoreLike book={b} open={open} /></Section>}
      {b.gone && <div className={styles.offer}><button type="button" className={styles.small} onClick={() => { back(); forget(b) }}>Forget this book</button><p>It’s no longer on the Kobo.{notes.length > 0 && ` Forgetting it removes its ${plural(notes.length, 'note')} too.`}</p></div>}
      {editing && <EditDetails b={b} close={() => setEditing(false)} />}
      {asking && <FixForm book={b} close={() => setAsking(false)} />}
    </>
  )
}
const Row = ({ books, open }: { books: Book[]; open: (id: string) => void }) => <ul className={styles.row}>{books.map((x) => <li key={x.id}><button type="button" onClick={() => open(x.id)} data-book={x.id}><Cover book={x} /><span>{x.seriesNo ? `${x.seriesNo}. ` : ''}{x.title}</span></button></li>)}</ul>

function About({ text }: { text: string }) {
  const [all, setAll] = useState(false)
  const long = text.length > 700
  return <div className={styles.about}>{(all || !long ? text : `${text.slice(0, 600).replace(/\s+\S*$/, '')}…`).split('\n').map((l, i) => <p key={i}>{l}</p>)}{long && <button type="button" className={styles.link} onClick={() => setAll((x) => !x)}>{all ? 'Show less' : 'Read more'}</button>}</div>
}
/** What you think of the whole of it. Kept a moment after you stop typing, and when you leave. */
function Mine({ b, save }: { b: Book; save: (t: string) => void }) {
  const kept = b.mine.note ?? ''
  const [text, setText] = useState(kept)
  const latest = useRef({ text, save, kept })
  latest.current = { text, save, kept }
  useEffect(() => { setText(kept) }, [kept])
  useEffect(() => { if (text === kept) return undefined; const t = setTimeout(() => save(text), 700); return () => clearTimeout(t) }, [text]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { const l = latest.current; if (l.text !== l.kept) l.save(l.text) }, [])
  return (
    <div className={styles.mine}>
      <label htmlFor="mine">Your thoughts on it</label>
      <Dictated value={text} onChange={setText} label="Dictate your thoughts"><textarea id="mine" rows={text.length > 160 ? 5 : 2} value={text} onChange={(e) => setText(e.target.value)} placeholder="What stayed with you? Who would you give it to?" /></Dictated>
    </div>
  )
}
