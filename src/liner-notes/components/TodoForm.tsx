import { useState } from 'react'
import { ChoiceChips, ChoiceGroup, ConfirmModal, Field, Modal, ModalFooter } from '../../ds'
import { Dictated } from '../../shared/Dictated'
import { useNotes } from '../app/state'
import { CATEGORIES, KINDS, type Category, type Kind, type Todo } from '../domain'
import { KIND } from '../lib/brief'
import { albumFor } from '../lib/merge'
import { sameKey } from '../lib/names'
import { formatOf } from '../lib/quality'
import { isEvery } from '../lib/shows'
import { firstState, needsFiles, type NewTodo } from '../lib/suggest'
import styles from '../styles'

/** Something to be done to the player, new or already on the list. */
export function TodoForm({ start, onClose }: { start: NewTodo | Todo; onClose: () => void }) {
  const { lib, addTodo, saveTodo, dropTodo, toast } = useNotes()
  const [t, setT] = useState(start)
  const [leaving, setLeaving] = useState(false)
  const old = 'id' in start
  const about = !!start.folder
  // One job for the whole player: there is no album to name and nothing to choose.
  const every = isEvery(start)
  const said = old ? (start as Todo).said : undefined
  // What is wrong was written in for the first choice. Under another it would mislead.
  const prefilled = !old && !!start.detail
  const set = (patch: Partial<Todo>) => setT((x) => ({ ...x, ...patch }))
  // Put back where it was: its files are on the laptop already, and there is nothing else to choose.
  const back = about && start.kind === 'add'
  const files = needsFiles(t.kind) && !back
  const named = t.kind === 'ask' ? t.detail.trim() : t.artist.trim() || t.title.trim()
  const yearOk = !t.year || /^\d{4}$/.test(t.year)
  // Only words are worth a question: a choice is made again in a second.
  const typed = (['artist', 'title', 'year', 'detail', 'source'] as const).some((k) => t[k].trim() !== start[k].trim() && t[k].trim() !== '')
    || (old && start.detail.trim() !== '' && !t.detail.trim())
  // Typed by hand, it may be there already, or be on the list already. Said, not forbidden.
  const there = !about && t.kind === 'add' && t.title.trim() ? albumFor(t, lib.albums.filter((a) => !a.gone)) : undefined
  const listed = !about && t.kind !== 'ask' && t.title.trim() ? lib.todos.some((x) => x.id !== (start as Todo).id && x.state !== 'done' && x.kind !== 'ask' && sameKey(x.artist, x.title) === sameKey(t.artist, t.title)) : false
  /** Back, Escape, the scrim and Cancel. False tells Back to stay. */
  const leave = () => { if (typed) { setLeaving(true); return false } onClose(); return undefined }
  const save = () => {
    if (!named || !yearOk) return
    const clean = { ...t, artist: t.artist.trim(), title: t.title.trim(), detail: t.detail.trim(), source: files ? t.source.trim() : '', state: files || t.state === 'done' ? t.state : ('ready' as const) }
    // Changed after the skill gave it back: that is an answer to its reason, and it goes to the skill again.
    if ('id' in clean) saveTodo({ ...(clean as Todo), said: JSON.stringify(t) === JSON.stringify(start) ? (start as Todo).said : undefined })
    else { addTodo(clean); toast('Added to your to-do list') }
    onClose()
  }
  return (
    <Modal open onClose={leave} title={old ? 'Change this job' : about ? t.title || t.artist : 'Add to your to-do list'}>
      <form className={styles.form} onSubmit={(e) => { e.preventDefault(); save() }}>
        {about ? <p className={styles.quiet}>{[t.artist, old && t.title].filter(Boolean).join(', ')}{t.year && ` (${t.year})`}. {back ? 'It was' : 'Now'} {t.was.replace(/ \([^)]*\)$/, '')}.</p> : null}
        {said && said.how !== 'done' && <p className={styles.warn}>The skill couldn’t do it: {said.text || 'it didn’t say why.'} <span className={styles.quiet}>Change something here and it can try again.</span></p>}
        {every ? <p>{start.title}. The skill puts them right in one go. The music isn’t touched.</p> : back ? <p>{KIND.add.label}, where it was before.</p> : <ChoiceGroup heading="What should happen to it?">
          <ChoiceChips mode="one" label="What should happen" value={t.kind} onChange={(k: Kind) => set({ kind: k, state: firstState(k), ...(prefilled && (t.detail === start.detail || !t.detail) ? { detail: k === start.kind ? start.detail : '' } : {}) })}
            options={KINDS.filter((k) => (about ? k !== 'add' : k === 'add' || k === 'ask' || k === t.kind)).map((k) => ({ value: k, label: KIND[k].label, hint: KIND[k].about }))} />
        </ChoiceGroup>}
        {!about && !every && t.kind !== 'ask' && (
          <>
            <Field label="Artist, or the film or show" value={t.artist} autoComplete="off" onChange={(e) => set({ artist: e.target.value })} />
            <div className={styles.pair}>
              <Field label="Album" value={t.title} autoComplete="off" onChange={(e) => set({ title: e.target.value })} />
              <Field label="Year" value={t.year} inputMode="numeric" maxLength={4} autoComplete="off" error={yearOk ? undefined : 'Four digits'} onChange={(e) => set({ year: e.target.value.trim() })} />
            </div>
            {(there || listed) && <p className={styles.quiet} role="status">{there ? `On the player already, in ${formatOf(there.tracks)}. For a better copy, open that album and choose Replace.` : 'This album is on your to-do list already.'}</p>}
            <ChoiceGroup heading="Which folder on the player">
              <ChoiceChips mode="one" label="Which folder on the player" value={t.category || 'Album'} onChange={(c: Category) => set({ category: c })} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
            </ChoiceGroup>
          </>
        )}
        {files && (
          <ChoiceGroup heading="The files">
            <ChoiceChips mode="one" label="The files" value={t.state === 'ready' ? 'ready' : 'looking'} onChange={(s: 'looking' | 'ready') => set({ state: s })}
              options={[{ value: 'looking', label: 'I still have to find them', hint: 'It waits on your shopping list.' }, { value: 'ready', label: 'I have them', hint: 'They’re in the Music folder on the laptop.' }]} />
          </ChoiceGroup>
        )}
        {files && t.state === 'ready' && <Field label="Their folder" hint="Inside the Music folder. Leave it empty and the skill will look for them." value={t.source} autoComplete="off" onChange={(e) => set({ source: e.target.value })} />}
        {!every && <div className={styles.labelled}>
        <label htmlFor="todo-detail">{t.kind === 'ask' ? 'Your question' : 'Anything to add'}</label>
        <Dictated value={t.detail} onChange={(detail) => set({ detail })} label="Speak it">
          <textarea id="todo-detail" className={styles.note} rows={3} value={t.detail} onChange={(e) => set({ detail: e.target.value })} placeholder={t.kind === 'ask' ? 'Which albums have I never had in FLAC?' : 'An edition, the tracks, where to look'} />
        </Dictated>
        </div>}
        {!old && t.kind !== 'ask' && <p className={styles.quiet}>Nothing changes on the player yet. It goes on your to-do list until you pass that to the skill.</p>}
        <ModalFooter onCancel={leave} onSave={save} saveLabel={old ? 'Save' : 'Add to the to-do list'} onDelete={old ? () => { dropTodo(start as Todo); onClose() } : undefined} deleteLabel="Delete this job" />
      </form>
      <ConfirmModal isOpen={leaving} title="Leave without saving?" message="What you typed here isn’t saved yet." confirmText="Leave" cancelText="Keep writing" onConfirm={() => { setLeaving(false); onClose() }} onCancel={() => setLeaving(false)} />
    </Modal>
  )
}
