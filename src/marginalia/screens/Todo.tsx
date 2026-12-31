import { useMemo, useState, type ReactNode } from 'react'
import { BookOpen, CheckCheck, ClipboardCopy, Hourglass, TriangleAlert } from 'lucide-react'
import { Back } from '../../collection/bits'
import { HandOver, Stations, Working } from '../../collection/Checks'
import { copyText } from '../../shared/share'
import { usePhone } from '../../shared/usePhone'
import { dayWords, list, plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { FirstFew, ReadButton, Section } from '../components/bits'
import { Cover } from '../components/Cover'
import { EditDetails } from '../components/EditDetails'
import { FixForm } from '../components/FixForm'
import { InCalibre } from '../components/InCalibre'
import { LookUp } from '../components/LookUp'
import type { Book, Trouble } from '../domain'
import { findings, fineOf, HERE, howMany, onceEach, TROUBLE, YOURS } from '../lib/checks'
import { brief, jobsIn, jobWords } from '../lib/fixes'
import styles from '../styles'

/**
 * What is wrong with your books, and what becomes of it. Put together as Liner Notes' own to-do page is: where the jobs
 * are, then what only you can settle, what goes to the skill, what was found, and what is done.
 */
export function Todo({ back, open }: { back: () => void; open: (id: string) => void }) {
  const { lib, showing, today, fine, putOn, askAgain, takeOff, work, calibre, record, settings, toast, there } = useLibrary()
  const phone = usePhone()
  const mine = showing === 'mine'
  const [form, setForm] = useState<Book | null>(null)
  const [edit, setEdit] = useState<Book | null>(null)
  const [copied, setCopied] = useState(false)
  const [allDone, setAllDone] = useState(false)
  const [silence, setSilence] = useState(false)
  const found = useMemo(() => findings(lib, mine, false), [lib, mine])
  const [refused, ready, unseen] = useMemo(() => [jobsIn(lib, 'refused'), jobsIn(lib, 'ready'), jobsIn(lib, 'unseen')], [lib])
  const done = useMemo(() => jobsIn(lib, 'done').sort((a, b) => b.mine.fix.done!.localeCompare(a.mine.fix.done!)), [lib])
  const silent = useMemo(() => lib.books.filter((b) => !b.gone).flatMap((book) => fineOf(book).map((trouble) => ({ book, trouble }))), [lib.books])
  const n = howMany(found)
  /** Each book once, under the gravest thing that is wrong with it, with the rest beside it. */
  const kinds = useMemo(() => onceEach(found), [found])
  const add = (b: Book, of: Trouble[]) => ({ id: b.id, what: [...(b.mine.fix && !b.mine.fix.done ? b.mine.fix.what : []), ...of], note: b.mine.fix?.done ? undefined : b.mine.fix?.note })
  const copy = async () => {
    const text = brief(lib, { library: calibre.shelf?.name || settings.calibre || undefined, record, notes: (b) => lib.notes.filter((x) => x.book === b.id && !x.gone).length, covers: mine })
    const ok = await copyText(text)
    toast(ok ? 'Copied. Paste it to Claude.' : { message: 'The browser wouldn’t copy it.', tone: 'danger' })
    setCopied(ok)
  }
  const job = (b: Book, acts: ReactNode) => {
    const f = b.mine.fix!
    return (
      <li key={b.id} className={styles.job}>
        <button type="button" className={styles.jobMain} onClick={() => setForm(b)}>
          <Cover book={b} />
          <span>
            <small>{jobWords(f)}</small>
            <b>{b.title}</b>
            {b.author && <span>{b.author}</span>}
            {f.note && <span>{f.note}</span>}
            {f.said && (f.said.how === 'done' ? f.said.text && <span>{f.said.text}</span> : <em>{f.said.text || 'The skill didn’t say why.'}</em>)}
          </span>
        </button>
        {acts}
      </li>
    )
  }
  return (
    <>
      <Back onClick={back} />
      <h1 className={styles.title}>To do</h1>
      <Stations of={[
        { to: 'refused', label: 'Couldn’t do', n: refused.length, needs: true }, { to: 'look', label: 'To look at', n, last: true }, { to: 'ready', label: 'Ready', n: ready.length, last: true },
        ...(unseen.length ? [{ to: 'unseen', label: 'To check', n: unseen.length }] : []), { to: 'done', label: 'Done', n: done.length, last: true },
      ].filter((s) => s.n || !s.needs)} />
      {work && <Working work={work} sign={<BookOpen size={18} aria-hidden />} />}

      {refused.length > 0 && (
        <Section title="Couldn’t be done" icon={TriangleAlert} tone="needs" count={refused.length} id="refused">
          <ul className={styles.jobs}>{refused.map((b) => job(b, <span className={styles.acts}><button type="button" className={styles.small} onClick={() => askAgain(b)}>Try it again</button><button type="button" className={styles.small} onClick={() => takeOff([b], `${b.title} is off your to-do list`)}>Take it off</button></span>))}</ul>
          <p className={styles.quiet}>They’re left out of the message until you decide.</p>
        </Section>
      )}

      {ready.length > 0 && (
        <Section title="Ready for the skill" icon={ClipboardCopy} tone="main" count={ready.length} id="ready">
          <FirstFew of={ready} first={6}>{(some) => <ul className={styles.jobs}>{some.map((b) => job(b, null))}</ul>}</FirstFew>
          <HandOver copy={() => void copy()}>
            {!copied ? 'This copies one message with all of it. Paste it to Claude, and the skill does the rest in Calibre.'
              : calibre.state === 'here' ? 'Paste it to Claude on the computer with Calibre. Keep this open and you’ll see here how it goes.'
                : 'Paste it to Claude on the computer with Calibre. When it’s finished, send the changed books to the Kobo and read it again.'}
          </HandOver>
        </Section>
      )}

      {unseen.length > 0 && (
        <Section title="Done, but not checked yet" icon={Hourglass} count={unseen.length} id="unseen">
          <ul className={styles.jobs}>{unseen.map((b) => job(b, null))}</ul>
          <p className={styles.quiet}>These are right in Calibre. Send them to the Kobo from there, then read it again. If all is well, they’re ticked off.</p>
          {!phone && <div className={styles.actions}><ReadButton main={false} /></div>}
          {there === 'away' && !phone && <p className={styles.quiet}>The Kobo isn’t plugged in right now.</p>}
        </Section>
      )}

      <Section title="To look at" icon={TriangleAlert} tone={n ? 'needs' : undefined} count={n} id="look">
        {!n ? <p className={styles.quiet}>{ready.length + refused.length + unseen.length ? 'Everything else is in order.' : 'All good. Every book on your Kobo has what it needs. If you notice something yourself, you can add a job from that book’s page.'}</p> : (
          <>
            {kinds.some((k) => !YOURS.has(k.trouble)) && <p className={styles.quiet}>Put what needs fixing on the list, then hand it all to the skill in one go. If something is right as it is, press <b>It’s fine</b> and it goes away.</p>}
            {kinds.map(({ trouble: t, books }) => (
              <div key={t} className={styles.kind}>
                <div className={styles.kindHead}>
                  <h3>{TROUBLE[t].wrong} <span>{books.length}</span></h3>
                  {books.length > 1 && !YOURS.has(t) && <button type="button" className={styles.small} onClick={() => putOn(books.map((x) => add(x.book, x.of)), `${plural(books.length, 'book')} are on your to-do list`)}>Put all {books.length} on the list</button>}
                </div>
                {t === 'sort' && <LookUp />}
                {t === 'shelf' && <p className={styles.quiet}>Only you can do this, on the Kobo: hold your finger on the cover and choose <b>Add to collection</b>. The next time the Kobo is read, it’s off this list.</p>}
                <FirstFew of={books} first={4}>{(some) => <ul className={styles.jobs}>
                  {some.map(({ book: b, why, of }) => (
                    <li key={b.id} className={styles.job}>
                      <button type="button" className={styles.jobMain} data-book={b.id} onClick={() => open(b.id)}><Cover book={b} /><span><b>{b.title}</b>{b.author && <span>{b.author}</span>}<span>{why}</span>{of.length > 1 && <small>Also: {list(of.slice(1).map((x) => TROUBLE[x].filter.toLowerCase()))}</small>}</span></button>
                      <span className={styles.acts}>
                        {!YOURS.has(t) && <button type="button" className={styles.small} aria-label={`Put ${b.title} on the list`} onClick={() => putOn([add(b, of)], `${b.title} is on your to-do list`)}>Put it on the list</button>}
                        {YOURS.has(t) ? null : of.some((x) => HERE.has(x)) ? <button type="button" className={styles.small} aria-label={`Fill it in for ${b.title}`} onClick={() => setEdit(b)}>Fill it in</button> : <InCalibre book={b} className={styles.small} />}
                        <button type="button" className={styles.small} aria-label={`${b.title} is fine as it is`} onClick={() => fine(b, of, true)}>It’s fine</button>
                      </span>
                    </li>
                  ))}
                </ul>}</FirstFew>
              </div>
            ))}
          </>
        )}
        {silent.length > 0 && (
          <div className={styles.kind}>
            <button type="button" className={styles.link} aria-expanded={silence} onClick={() => setSilence(!silence)}>{silence ? 'Hide' : 'Show'} the {silent.length} you said {silent.length === 1 ? 'is' : 'are'} fine</button>
            {silence && <ul className={styles.doneList}>{silent.map(({ book: b, trouble: t }) => <li key={b.id + t}><span><b>{b.title}</b> <span>{TROUBLE[t].wrong}</span></span><button type="button" className={styles.link} aria-label={`Warn me again about ${b.title}`} onClick={() => fine(b, [t], false)}>Warn me again</button></li>)}</ul>}
          </div>
        )}
      </Section>

      {done.length > 0 && (
        <Section title="Done" icon={CheckCheck} count={done.length} id="done">
          <ul className={styles.doneList}>
            {(allDone ? done : done.slice(0, 6)).map((b) => (
              <li key={b.id}>
                <span><b>{b.title}</b> <span>{jobWords(b.mine.fix)}, {dayWords(b.mine.fix.done!, today)}. {b.mine.fix.said?.text}</span></span>
                <button type="button" className={styles.link} aria-label={`Clear ${b.title} from this list`} onClick={() => takeOff([b], `${b.title} cleared`)}>Clear</button>
              </li>
            ))}
          </ul>
          {done.length > 1 && <div className={styles.actions}>
            {done.length > 6 && <button type="button" className={styles.link} onClick={() => setAllDone((x) => !x)}>{allDone ? 'Show fewer' : `Show all ${done.length}`}</button>}
            <button type="button" className={styles.link} onClick={() => takeOff(done, `${plural(done.length, 'job')} cleared`)}>Clear all {done.length}</button>
          </div>}
        </Section>
      )}
      {form && <FixForm book={lib.books.find((b) => b.id === form.id) ?? form} close={() => setForm(null)} />}
      {edit && <EditDetails b={edit} close={() => setEdit(null)} />}
    </>
  )
}
