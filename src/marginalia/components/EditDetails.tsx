import { useState } from 'react'
import { ChoiceChips, Field, Modal, ModalFooter, SelectField, SettingsToggle } from '../../ds'
import { plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { GENRES, TYPES, type Book, type Genre, type Type } from '../domain'
import { genreName } from '../lib/insights'
import { isSure, kindOf, whenOf } from '../lib/kinds'
import styles from '../styles'

/** What the app worked out about a book, set right by you. */
export function EditDetails({ b, close }: { b: Book; close: () => void }) {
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
      <p className={styles.quiet}>{b.title}{b.author && `, by ${b.author}`}</p>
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
