import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, BookmarkPlus, ChevronLeft, ChevronRight, Copy, SlidersHorizontal } from 'lucide-react'
import { ChoiceChips, Field, Modal, ModalFooter, SelectField, SettingsToggle } from '../../ds'
import { Dictated } from '../../shared/Dictated'
import { copyRich } from '../../shared/share'
import { dayWords, hours, plural } from '../../shared/words'
import { usePhone } from '../../shared/usePhone'
import { useLibrary } from '../app/state'
import { Section, VerdictPicker } from '../components/bits'
import { Cover } from '../components/Cover'
import { ForeEdge } from '../components/ForeEdge'
import { Beginning, Knowing } from '../components/LookInside'
import { Passage } from '../components/Passage'
import { GENRES, TYPES, type Book, type Genre, type Note, type Type } from '../domain'
import { isSure, kindOf, whenOf, whenWords, yearWords } from '../lib/kinds'
import { inCalibre } from '../lib/calibre'
import { knowingOf, languageName, ratingWords, worthKnowing } from '../lib/choose'
import { manyNotes } from '../lib/copy'
import { inBookOrder, pagesOf, paceOf, roundTime, secsFor, statusOf, type Filter } from '../lib/shelf'
import styles from '../styles/ui.module.css'

export function BookPage({ book: b, back, beside, step, open, browse }: { book: Book; back: () => void; beside: { at: number; of: number; before?: string; after?: string } | null; step: (id: string) => void; open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { lib, today, say, forget, forgetNotes, ask, toast, lookUp, looking, showing, settings } = useLibrary()
  const phone = usePhone()
  const [editing, setEditing] = useState(false)
  const notes = inBookOrder(lib.notes.filter((n) => n.book === b.id))
  const lost = notes.filter((n) => n.gone && !b.gone)
  const [k, w, status, pages, pace] = [kindOf(b), whenOf(b), statusOf(b), pagesOf(b), paceOf(lib.books)]
  const secs = secsFor(b, pace.wpm, status === 'reading')
  const calibre = !phone && !b.gone ? inCalibre(settings.calibre, b) : null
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
  const lines = [
    status === 'reading' && `${b.chapter ? `${b.chapter}, ` : ''}${b.percent}% read${b.lastRead ? `, ${dayWords(b.lastRead, today)}` : ''}`,
    status === 'finished' && (b.finished ? `Finished ${dayWords(b.finished, today)}` : 'Finished'), status === 'dropped' && `You gave up at ${b.percent}%`, status === 'unread' && 'Not started',
  ].filter(Boolean)
  return (
    <>
      <div className={styles.stepper}>
        <button type="button" className={styles.back} onClick={back}><ArrowLeft size={18} aria-hidden /> Back</button>
        {beside && beside.of > 1 && <span><button type="button" className={styles.icon} disabled={!beside.before} aria-label="The book before" onClick={() => beside.before && step(beside.before)}><ChevronLeft size={20} aria-hidden /></button>{beside.at} of {beside.of}<button type="button" className={styles.icon} disabled={!beside.after} aria-label="The next book" onClick={() => beside.after && step(beside.after)}><ChevronRight size={20} aria-hidden /></button></span>}
      </div>
      <article className={styles.book}>
        <div className={styles.bookSide}><Cover book={b} shared /></div>
        <div className={styles.bookMain}>
          <h1>{b.title}</h1>
          <p className={styles.bookBy}>{b.author ? <button type="button" onClick={() => browse({ query: b.author })}>{b.author}</button> : 'No author in the file'}{b.series && <span>{b.series}{b.seriesNo ? `, no. ${b.seriesNo}` : ''}</span>}</p>
          <p className={styles.bookKind}>
            {k.type ? <button type="button" onClick={() => browse({ type: k.type! })}>{k.type}</button> : <span>Not sorted</span>}
            {k.genres.map((g) => <button key={g} type="button" onClick={() => browse({ genre: g })}>{g}</button>)}
            {w && (isSure(w) ? <button type="button" onClick={() => browse({ period: w.period })}>{whenWords(w)}</button> : <span>This edition: {w.year ?? w.period}</span>)}
          </p>
          <p className={styles.bookState}>{lines.join('. ')}.{b.gone && ` It left the Kobo ${dayWords(b.gone, today)}.`}</p>
          {(notes.length > 0 || status === 'reading' || !!b.chapters?.length) && <ForeEdge book={b} notes={notes} to={to} />}
          <div className={styles.bookSay}>
            {status !== 'unread' && <VerdictPicker book={b} />}
            {status === 'unread' && !b.gone && <button type="button" className={styles.plain} aria-pressed={!!b.mine.next} onClick={() => say(b.id, { next: b.mine.next ? undefined : true })}><BookmarkPlus size={18} aria-hidden /> {b.mine.next ? 'On your next pile' : 'Read next'}</button>}
            <button type="button" className={styles.plain} onClick={() => setEditing(true)}><SlidersHorizontal size={17} aria-hidden /> Set it right</button>
          </div>
          <Mine key={b.id} b={b} save={(note) => say(b.id, { note: note || undefined })} />
        </div>
      </article>
      {notes.length > 0 && (
        <Section title={plural(notes.length, 'note')} side={<button type="button" className={styles.small} onClick={async () => { const { plain, html } = manyNotes(lib, notes); toast((await copyRich(plain, html)) ? 'All of them copied' : { message: 'This browser wouldn’t copy them.', tone: 'danger' }) }}><Copy size={15} aria-hidden /> Copy all</button>}>
          {lost.length > 0 && <p className={styles.notice}>{lost.length === notes.length ? 'None of these are' : plural(lost.length, 'note')}{lost.length === notes.length ? '' : lost.length === 1 ? ' is' : ' are'} on the Kobo any more. A Kobo drops its notes when a book is sent to it again, so they’re kept here. <button type="button" className={styles.link} onClick={async () => { if (lost.length < 4 || await ask({ title: `Forget ${plural(lost.length, 'note')}?`, message: 'They’re no longer on the Kobo, so this is the only copy.', yes: 'Forget them', danger: true })) forgetNotes(lost) }}>Forget {lost.length === 1 ? 'it' : 'them'}</button></p>}
          <div className={styles.passages}>{notes.map((n) => <Passage key={n.id} note={n} />)}</div>
        </Section>
      )}
      {(b.begins || know.length > 0) && (
        <div className={styles.columns}>
          {b.begins && <Section title="How it begins"><Beginning text={b.begins} /></Section>}
          {know.length > 0 && <Section title="Worth knowing"><Knowing of={know} /></Section>}
        </div>
      )}
      <div className={styles.columns}>
        {b.about && <Section title="About it"><About text={b.about} /></Section>}
        <Section title="The copy">
          <dl className={styles.facts}>
            {([
              ['Length', [pages && plural(pages, 'page'), secs && status !== 'finished' && `about ${hours(roundTime(secs))}${status === 'reading' ? ' left' : ''}`].filter(Boolean).join(', ')],
              ['Time read', b.secsRead >= 60 ? hours(b.secsRead) : ''], ['Put on', dayWords(b.added, today)], ['Started', b.started && dayWords(b.started, today)], ['Finished', b.finished && dayWords(b.finished, today)],
              ['Collections', b.shelves.join(', ')], ['Language', languageName(b.language)], ['Publisher', b.publisher], ['Format', b.format], ['Tags', b.tags.slice(0, 12).join(', ')],
              ['First published', b.asked?.year !== undefined ? yearWords(b.asked.year) : ''],
            ] as [string, string | undefined][]).filter(([, v]) => v).map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}
          </dl>
          {b.asked?.rating && <p className={styles.quiet}>{ratingWords(b) || `Rated ${b.asked.rating.toFixed(1)} out of 5 in Open Library, by only ${b.asked.raters}`}.</p>}
          {calibre && <p><a className={styles.go} href={calibre}>Find it in Calibre</a></p>}
          {b.asked?.key && showing === 'mine' ? <a className={styles.go} href={`https://openlibrary.org${b.asked.key}`} target="_blank" rel="noopener noreferrer">Its page in Open Library</a>
            : showing === 'mine' && b.author && <button type="button" className={styles.link} disabled={!!looking} onClick={() => void lookUp([b])}>{looking ? 'Asking…' : b.asked ? 'Ask Open Library again' : 'Ask Open Library about it'}</button>}
        </Section>
      </div>
      {more.length > 0 && <Section title={b.series ? b.series : `More by ${b.author.split(', ')[0]}`}><Row books={more} open={open} /></Section>}
      {byAuthor.length > 0 && <Section title={`More by ${b.author.split(', ')[0]}`}><Row books={byAuthor} open={open} /></Section>}
      {b.gone && <p className={styles.notice}><button type="button" className={styles.small} onClick={() => { back(); forget(b) }}>Forget this book</button> It’s no longer on the Kobo. Its notes{notes.length ? ` (${notes.length})` : ''} go with it.</p>}
      {editing && <Edit b={b} close={() => setEditing(false)} />}
    </>
  )
}
const Row = ({ books, open }: { books: Book[]; open: (id: string) => void }) => <ul className={styles.row}>{books.slice(0, 12).map((x) => <li key={x.id}><button type="button" onClick={() => open(x.id)} data-book={x.id}><Cover book={x} /><span>{x.seriesNo ? `${x.seriesNo}. ` : ''}{x.title}</span></button></li>)}</ul>

function About({ text }: { text: string }) {
  const [all, setAll] = useState(false)
  const long = text.length > 700
  return <div className={styles.about}>{(all || !long ? text : `${text.slice(0, 600).replace(/\s+\S*$/, '')}…`).split('\n').map((l, i) => <p key={i}>{l}</p>)}{long && <button type="button" className={styles.link} onClick={() => setAll((x) => !x)}>{all ? 'Less' : 'All of it'}</button>}</div>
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
      <label htmlFor="mine">Your own words on it</label>
      <Dictated value={text} onChange={setText} label="Speak your note"><textarea id="mine" rows={text.length > 160 ? 5 : 2} value={text} onChange={(e) => setText(e.target.value)} placeholder="What stayed with you, who should read it" /></Dictated>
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
    if (all) { for (const x of others) say(x.id, { type: type || undefined, genres }); toast(`${plural(others.length + 1, 'book')} by ${b.author} set`) }
    close()
  }
  return (
    <Modal open onClose={close} title="Set it right">
      <div className={styles.form}>
        <SelectField label="Type" value={type} onChange={(e) => setType(e.target.value as Type | '')}><option value="">Not sorted</option>{TYPES.map((t) => <option key={t}>{t}</option>)}</SelectField>
        <div><p className={styles.formLabel}>Genres</p><ChoiceChips mode="many" label="Genres" value={genres} onChange={(g) => setGenres(g.slice(-4))} options={GENRES.map((g) => ({ value: g, label: g }))} /></div>
        {others.length > 0 && <SettingsToggle label={`Same for ${others.length === 1 ? 'the other book' : `the other ${others.length} books`} by ${b.author.split(', ')[0]}`} hint="The type and the genres." checked={all} onChange={(e) => setAll(e.target.checked)} />}
        <Field label="Year it was written" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} hint={b.editionYear ? `The file says ${b.editionYear}, which may only be this edition. For BC, use a minus: -720.` : 'For BC, use a minus: -720.'} error={bad ? 'A year in figures, like 1927 or -720.' : undefined} />
        {b.status !== 'finished' && <SelectField label="Where you are with it" hint="The Kobo only knows what you read on it." value={status} onChange={(e) => setStatus(e.target.value as typeof status)}><option value="">As the Kobo says</option><option value="finished">Finished elsewhere</option><option value="dropped">Gave up on it</option></SelectField>}
      </div>
      <ModalFooter onCancel={close} onSave={save} saveLabel="Save" />
    </Modal>
  )
}
