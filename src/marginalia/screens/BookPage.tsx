import { PageHead } from '../../collection/bits'
import { useEffect, useRef, useState } from 'react'
import { Clock, AlignLeft, BookCheck, Bookmark, BookmarkPlus, BookOpen, BookX, CalendarDays, Copy, LibraryBig, Lightbulb, PencilLine, Unplug } from 'lucide-react'
import { ChoiceChips, Field, Modal, ModalFooter, SelectField, SettingsToggle } from '../../ds'
import { Dictated } from '../../shared/Dictated'
import { copyRich } from '../../shared/share'
import { dayWords, hours, plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { More, Section, VerdictPicker } from '../components/bits'
import { Held } from '../components/Bookshelf'
import { Facts, type Fact } from '../components/BookRow'
import { Cover } from '../components/Cover'
import { InCalibre } from '../components/InCalibre'
import { ForeEdge } from '../components/ForeEdge'
import { Beginning, Knowing } from '../components/LookInside'
import { Passage } from '../components/Passage'
import { GENRES, TYPES, type Book, type Genre, type Note, type Type } from '../domain'
import { isSure, kindOf, whenOf, whenWords, yearWords } from '../lib/kinds'
import { knowingOf, languageName, ratingWords, worthKnowing } from '../lib/choose'
import { genreName, leftAlone } from '../lib/insights'
import { manyNotes } from '../lib/copy'
import { inBookOrder, onPile, pagesOf, paceOf, roundTime, secsFor, statusOf, tickedOff, type Filter } from '../lib/shelf'
import styles from '../styles'

export function BookPage({ book: b, back, beside, step, open, browse }: { book: Book; back: () => void; beside: { at: number; of: number; before?: string; after?: string } | null; step: (id: string) => void; open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { lib, today, say, forget, forgetNotes, ask, toast, lookUp, looking, showing } = useLibrary()
  const [editing, setEditing] = useState(false)
  const notes = inBookOrder(lib.notes.filter((n) => n.book === b.id))
  const lost = notes.filter((n) => n.gone && !b.gone)
  const [k, w, status, pages, pace] = [kindOf(b), whenOf(b), statusOf(b), pagesOf(b), paceOf(lib.books)]
  const secs = secsFor(b, pace.wpm, status === 'reading')
  const ticked = tickedOff(lib.books).has(b.id)
  const know = status === 'finished' ? [] : worthKnowing(b, lib, knowingOf(lib, today))
  const more = lib.books.filter((x) => x.id !== b.id && !x.gone && (b.series ? x.series === b.series : b.author && x.author === b.author)).sort((x, y) => (x.seriesNo ?? 0) - (y.seriesNo ?? 0))
  const byAuthor = b.series ? lib.books.filter((x) => x.id !== b.id && !x.gone && b.author && x.author === b.author && x.series !== b.series) : []
  const to = (n: Note) => { const el = document.getElementById(`note-${n.id}`); el?.scrollIntoView?.({ behavior: matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); el?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }) }
  // The arrows step through the list, as the two buttons do.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey || e.ctrlKey || editing || (e.target as HTMLElement).closest?.('input, textarea, select, [role="dialog"], [role="radiogroup"]')) return
      const id = e.key === 'ArrowLeft' ? beside?.before : e.key === 'ArrowRight' ? beside?.after : undefined
      if (id) step(id)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [beside, step, editing])
  const state: (Fact | false | undefined)[] = [
    status === 'reading' && [BookOpen, `${b.percent}% read`], status === 'reading' && !!b.chapter && [Bookmark, b.chapter], status === 'reading' && !!b.lastRead && [CalendarDays, `Last opened ${dayWords(b.lastRead, today)}`],
    status === 'finished' && [BookCheck, b.finished && !ticked ? `Finished ${dayWords(b.finished, today)}` : 'Finished'], status === 'dropped' && [BookX, `You gave up at ${b.percent}%`], status === 'unread' && [BookOpen, 'Not started'], status === 'unread' && b.secsRead >= 1800 && [Clock, `${hours(b.secsRead)} spent in it before`],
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
          {(notes.length > 0 || status === 'reading' || !!b.chapters?.length) && <ForeEdge book={b} notes={notes} to={to} />}
          <div className={styles.bookSay}>
            {status !== 'unread' && <VerdictPicker book={b} />}
            {!b.gone && (status === 'unread' || onPile(b) || leftAlone(b, today)) && <button type="button" className={styles.plain} aria-pressed={!!b.mine.next} onClick={() => say(b.id, { next: b.mine.next ? undefined : true })}><BookmarkPlus size={18} aria-hidden /> {b.mine.next ? 'On your pile' : 'Add to your pile'}</button>}
          </div>
          <Mine key={b.id} b={b} save={(note) => say(b.id, { note: note || undefined })} />
        </div>
      </article>
      {notes.length > 0 && (
        <Section title={plural(notes.length, 'note')} icon={PencilLine} side={<button type="button" className={styles.small} onClick={async () => { const { plain, html } = manyNotes(lib, notes); toast((await copyRich(plain, html)) ? `${plural(notes.length, 'note')} copied` : { message: 'Your browser didn’t allow copying.', tone: 'danger' }) }}><Copy size={15} aria-hidden /> {notes.length === 1 ? 'Copy it' : `Copy these ${notes.length}`}</button>}>
          {lost.length > 0 && <p className={styles.notice}>{lost.length === notes.length && lost.length > 1 ? 'These notes are' : `${plural(lost.length, 'note')} ${lost.length === 1 ? 'is' : 'are'}`} no longer on the Kobo. That can happen when you send a book to it again, so the app keeps them for you. <button type="button" className={styles.link} onClick={async () => { if (lost.length < 4 || await ask({ title: `Forget ${plural(lost.length, 'note')}?`, message: 'This is the only copy: they’re no longer on the Kobo.', yes: 'Forget them', danger: true })) forgetNotes(lost) }}>Forget {lost.length === 1 ? 'it' : 'them'}</button></p>}
          <div className={styles.passages}>{notes.map((n) => <Passage key={n.id} note={n} />)}</div>
        </Section>
      )}
      {status === 'unread' && (b.begins || know.length > 0) && (
        <div className={styles.columns}>
          {b.begins && <Section title="How it begins" icon={BookOpen}><Beginning text={b.begins} /></Section>}
          {know.length > 0 && <Section title="Good to know" icon={Lightbulb}><Knowing of={know} /></Section>}
        </div>
      )}
      {b.about && <Section title="What it’s about" icon={AlignLeft}><About text={b.about} /></Section>}
      <More words="More about this book" less="Hide the details">
        <dl className={styles.facts}>
          {([
            ['Length', [pages && plural(pages, 'page'), secs && status !== 'finished' && `about ${hours(roundTime(secs))}${status === 'reading' ? ' left' : ''}`].filter(Boolean).join(', ')],
            ['Time spent', b.secsRead >= 60 ? hours(b.secsRead) : ''], ['Added', dayWords(b.added, today)], ['Started', b.started && dayWords(b.started, today)], [ticked ? 'Marked finished' : 'Finished', b.finished && dayWords(b.finished, today)],
            ['Collections', b.shelves.join(', ')], ['Language', languageName(b.language)], ['Publisher', b.publisher], ['Format', b.format], ['Tags', b.tags.slice(0, 12).join(', ')],
            ['First published', b.asked?.year !== undefined ? yearWords(b.asked.year) : ''],
          ] as [string, string | undefined][]).filter(([, v]) => v).map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}
        </dl>
        {b.asked?.rating && <p className={styles.quiet}>{ratingWords(b) || `Rated ${b.asked.rating.toFixed(1)} out of 5 on Open Library, by only ${plural(b.asked.raters ?? 1, 'reader')}`}.</p>}
        {!b.gone && <p><InCalibre book={b} className={styles.go} /></p>}
        {b.asked?.key && showing === 'mine' ? <a className={styles.go} href={`https://openlibrary.org${b.asked.key}`} target="_blank" rel="noopener noreferrer">See it on Open Library</a>
          : showing === 'mine' && b.author && <button type="button" className={styles.link} disabled={!!looking} onClick={() => void lookUp([b])}>{looking ? 'Looking it up…' : b.asked ? 'Look it up again on Open Library' : 'Look it up on Open Library'}</button>}
        {status !== 'unread' && b.begins && <div className={styles.aside}><h3>How it begins</h3><Beginning text={b.begins} /></div>}
      </More>
      {more.length > 0 && <Section title={b.series ? b.series : `More by ${b.author.split(', ')[0]}`} icon={LibraryBig}><Row books={more} open={open} /></Section>}
      {byAuthor.length > 0 && <Section title={`More by ${b.author.split(', ')[0]}`} icon={LibraryBig}><Row books={byAuthor} open={open} /></Section>}
      {b.gone && <div className={styles.offer}><button type="button" className={styles.small} onClick={() => { back(); forget(b) }}>Forget this book</button><p>It’s no longer on the Kobo.{notes.length > 0 && ` Forgetting it removes its ${plural(notes.length, 'note')} too.`}</p></div>}
      {editing && <Edit b={b} close={() => setEditing(false)} />}
    </>
  )
}
const Row = ({ books, open }: { books: Book[]; open: (id: string) => void }) => <ul className={styles.row}>{books.slice(0, 12).map((x) => <li key={x.id}><button type="button" onClick={() => open(x.id)} data-book={x.id}><Cover book={x} /><span>{x.seriesNo ? `${x.seriesNo}. ` : ''}{x.title}</span></button></li>)}</ul>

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
function Edit({ b, close }: { b: Book; close: () => void }) {
  const { lib, say, toast } = useLibrary()
  const others = b.author ? lib.books.filter((x) => x.id !== b.id && x.author === b.author) : []
  const [all, setAll] = useState(false)
  const auto = { k: kindOf({ ...b, mine: {} }), w: whenOf({ ...b, mine: {} }) }
  const [type, setType] = useState<Type | ''>(kindOf(b).type ?? '')
  const [genres, setGenres] = useState<Genre[]>(kindOf(b).genres)
  const w = whenOf(b)
  const [year, setYear] = useState(w?.year !== undefined && isSure(w) ? String(w.year) : '')
  const [status, setStatus] = useState<'' | 'finished' | 'dropped'>(b.mine.status ?? '')
  const bad = !!year && !/^-?\d{1,4}$/.test(year.trim())
  const save = () => {
    if (bad) return
    const y = year.trim() ? Number(year) : undefined
    const same = [...genres].sort().join() === [...auto.k.genres].sort().join()
    // What agrees with the app's own reckoning isn't a decision: it can still get better by itself.
    say(b.id, { type: type && type !== auto.k.type ? type : undefined, genres: same ? undefined : genres, year: y !== undefined && !(isSure(auto.w) && auto.w!.year === y) ? y : undefined, status: status || undefined })
    if (all) { for (const x of others) say(x.id, { type: type || undefined, genres }); toast(`Updated ${plural(others.length + 1, 'book')} by ${b.author}`) }
    close()
  }
  return (
    <Modal open onClose={close} title="Edit details">
      <div className={styles.form}>
        <SelectField label="Form" value={type} onChange={(e) => setType(e.target.value as Type | '')}><option value="">Not sorted yet</option>{TYPES.map((t) => <option key={t}>{t}</option>)}</SelectField>
        <div><p className={styles.formLabel}>Genres</p><ChoiceChips mode="many" label="Genres" value={genres} onChange={(g) => setGenres(g.slice(-4))} options={GENRES.map((g) => ({ value: g, label: genreName(g) }))} /></div>
        {others.length > 0 && <SettingsToggle label={`Use the same for ${others.length === 1 ? 'the other book' : `the other ${others.length} books`} by ${b.author.split(', ')[0]}`} hint="Copies the form and the genres." checked={all} onChange={(e) => setAll(e.target.checked)} />}
        <Field label="Year it was written" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} hint={b.editionYear ? `The file says ${b.editionYear}, but that may only be this edition. For BC, add a minus: -720.` : 'For BC, add a minus: -720.'} error={bad ? 'Use digits, like 1927 or -720.' : undefined} />
        {b.status !== 'finished' && <SelectField label="Your progress" hint="The Kobo only knows about reading you do on it." value={status} onChange={(e) => setStatus(e.target.value as typeof status)}><option value="">What the Kobo says</option><option value="finished">Finished it elsewhere</option><option value="dropped">Gave up on it</option></SelectField>}
      </div>
      <ModalFooter onCancel={close} onSave={save} saveLabel="Save" />
    </Modal>
  )
}
