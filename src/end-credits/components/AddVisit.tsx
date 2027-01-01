import { useId, useMemo, useState, type FormEvent } from 'react'
import { Field, Modal, ModalFooter, SegmentedControl } from '../../ds'
import { useDiary } from '../app/state'
import type { Kind, Title } from '../domain'
import { nameKey } from '../lib/names'
import { placesOf } from '../lib/view'
import styles from '../styles'

/** One you saw somewhere Trakt doesn't look: at the cinema, on a plane, at a friend's. `title` where it is known which. */
export function AddVisit({ title: t, day, close, open }: { title?: Title; day?: string; close: () => void; open?: (id: string) => void }) {
  const { lib, items, today, addVisit, toast } = useDiary()
  const [kind, setKind] = useState<Kind>(t?.kind ?? 'film')
  const [v, setV] = useState({ title: t?.title ?? '', year: '', day: day ?? today, where: '', season: '', episode: '' })
  const [wrong, setWrong] = useState<Partial<Record<keyof typeof v, string>>>({})
  const id = useId()
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => { setV({ ...v, [k]: e.target.value }); setWrong({}) }
  const places = useMemo(() => placesOf(lib), [lib])
  const same = !t && v.title.trim() ? items.find((i) => i.t.kind === kind && nameKey(i.t.title) === nameKey(v.title)) : undefined
  const save = (e: FormEvent) => {
    e.preventDefault()
    const no: typeof wrong = {}
    const n = (s: string) => (/^\d{1,4}$/.test(s.trim()) ? Number(s) : undefined)
    if (!v.title.trim()) no.title = 'What did you watch?'
    if (v.year && !(n(v.year)! >= 1888 && n(v.year)! <= 2100)) no.year = 'Four digits, or leave it empty.'
    if (!v.day || v.day > today) no.day = 'A day up to today.'
    if (kind === 'series' && !(n(v.season)! >= 0)) no.season = 'A number.'
    if (kind === 'series' && !(n(v.episode)! >= 1)) no.episode = 'A number.'
    if (Object.keys(no).length) { setWrong(no); return }
    const made = addVisit({ id: t?.id, title: v.title, kind, year: n(v.year), day: v.day, where: v.where, ...(kind === 'series' ? { season: n(v.season), episode: n(v.episode) } : {}) })
    if (!made) return
    close()
    toast({ message: `${v.title.trim()} is in your diary`, ...(open && !t ? { actionLabel: 'See it', onAction: () => open(made) } : {}) })
  }
  return (
    <Modal open onClose={close} title={t ? `You watched ${t.title}` : 'Add something you watched'}>
      <form className={styles.form} onSubmit={save} noValidate>
        {!t && <><SegmentedControl label="What it is" value={kind} onChange={(k) => { setKind(k as Kind); setWrong({}) }} options={[{ value: 'film', label: 'A film' }, { value: 'series', label: 'An episode' }]} />
          <Field label={kind === 'film' ? 'Title' : 'Series'} value={v.title} onChange={set('title')} error={wrong.title} autoComplete="off" hint={same ? `${same.t.title}${same.t.year ? ` (${same.t.year})` : ''} is here already, so this is added to it.` : undefined} />
          {!same && <Field label="Year" value={v.year} onChange={set('year')} error={wrong.year} inputMode="numeric" autoComplete="off" hint="So it can be told from another by that name. You can leave it empty." />}</>}
        {kind === 'series' && <div className={styles.pair}><Field label="Season" value={v.season} onChange={set('season')} error={wrong.season} inputMode="numeric" autoComplete="off" /><Field label="Episode" value={v.episode} onChange={set('episode')} error={wrong.episode} inputMode="numeric" autoComplete="off" /></div>}
        <Field label="When" type="date" max={today} value={v.day} onChange={set('day')} error={wrong.day} />
        <Field label="Where" value={v.where} onChange={set('where')} list={`${id}places`} autoComplete="off" placeholder="The cinema it was in" hint="Leave it empty if it was at home." />
        <datalist id={`${id}places`}>{places.map((p) => <option key={p} value={p} />)}</datalist>
        <ModalFooter onCancel={close} saveLabel="Add it" />
      </form>
    </Modal>
  )
}
