import { useState } from 'react'
import { ChoiceChips, ChoiceGroup, ConfirmModal, Field, Modal, ModalFooter } from '../../ds'
import { Dictated } from '../../shared/Dictated'
import { useNotes } from '../app/state'
import { CATEGORIES, KINDS, type Category, type Kind, type Todo } from '../domain'
import { KIND } from '../lib/brief'
import { firstState, needsFiles, type NewTodo } from '../lib/suggest'
import styles from '../styles/ui.module.css'

/** Something to be done to the player, new or already on the list. */
export function TodoForm({ start, onClose }: { start: NewTodo | Todo; onClose: () => void }) {
  const { addTodo, saveTodo, dropTodo, toast } = useNotes()
  const [t, setT] = useState(start)
  const [leaving, setLeaving] = useState(false)
  const old = 'id' in start
  const about = !!start.folder
  // What is wrong was written in for the first choice. Under another it would mislead.
  const prefilled = !old && !!start.detail
  const set = (patch: Partial<Todo>) => setT((x) => ({ ...x, ...patch }))
  const files = needsFiles(t.kind)
  const named = t.kind === 'ask' ? t.detail.trim() : t.artist.trim() || t.title.trim()
  const yearOk = !t.year || /^\d{4}$/.test(t.year)
  // Only words are worth a question: a choice is made again in a second.
  const typed = (['artist', 'title', 'year', 'detail', 'source'] as const).some((k) => t[k].trim() !== start[k].trim() && t[k].trim() !== '')
    || (old && start.detail.trim() !== '' && !t.detail.trim())
  /** Back, Escape, the scrim and Cancel. False tells Back to stay. */
  const leave = () => { if (typed) { setLeaving(true); return false } onClose(); return undefined }
  const save = () => {
    if (!named || !yearOk) return
    const clean = { ...t, artist: t.artist.trim(), title: t.title.trim(), detail: t.detail.trim(), source: files ? t.source.trim() : '', state: files || t.state === 'done' ? t.state : ('ready' as const) }
    if ('id' in clean) saveTodo(clean as Todo)
    else { addTodo(clean); toast('On the list') }
    onClose()
  }
  return (
    <Modal open onClose={leave} title={old ? 'Change it' : about ? KIND[t.kind].label : 'Add something'}>
      <form className={styles.form} onSubmit={(e) => { e.preventDefault(); save() }}>
        {about ? <p className={styles.quiet}>{[t.artist, t.title].filter(Boolean).join(', ')}{t.year && ` (${t.year})`}. Now {t.was.replace(/ \([^)]*\)$/, '')}.</p> : null}
        <ChoiceGroup heading="What should happen">
          <ChoiceChips mode="one" label="What should happen" value={t.kind} onChange={(k: Kind) => set({ kind: k, state: firstState(k), ...(prefilled && (t.detail === start.detail || !t.detail) ? { detail: k === start.kind ? start.detail : '' } : {}) })}
            options={KINDS.filter((k) => (about ? k !== 'add' : k === 'add' || k === 'ask' || k === t.kind)).map((k) => ({ value: k, label: KIND[k].label, hint: KIND[k].about }))} />
        </ChoiceGroup>
        {!about && t.kind !== 'ask' && (
          <>
            <Field label="Artist, or the film or show" value={t.artist} autoComplete="off" onChange={(e) => set({ artist: e.target.value })} />
            <div className={styles.pair}>
              <Field label="Album" value={t.title} autoComplete="off" onChange={(e) => set({ title: e.target.value })} />
              <Field label="Year" value={t.year} inputMode="numeric" maxLength={4} autoComplete="off" error={yearOk ? undefined : 'Four digits'} onChange={(e) => set({ year: e.target.value.trim() })} />
            </div>
            <ChoiceGroup heading="Goes under">
              <ChoiceChips mode="one" label="Goes under" value={t.category || 'Album'} onChange={(c: Category) => set({ category: c })} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
            </ChoiceGroup>
          </>
        )}
        {files && (
          <ChoiceGroup heading="The files">
            <ChoiceChips mode="one" label="The files" value={t.state === 'ready' ? 'ready' : 'looking'} onChange={(s: 'looking' | 'ready') => set({ state: s })}
              options={[{ value: 'looking', label: 'Still to find', hint: 'It waits on your shopping list.' }, { value: 'ready', label: 'In the music folder', hint: 'The skill can take it from there.' }]} />
          </ChoiceGroup>
        )}
        {files && t.state === 'ready' && <Field label="Their folder" hint="Inside the music folder. Leave it empty and the skill looks for them." value={t.source} autoComplete="off" onChange={(e) => set({ source: e.target.value })} />}
        <div className={styles.labelled}>
        <label htmlFor="todo-detail">{t.kind === 'ask' ? 'Your question' : 'Anything to add'}</label>
        <Dictated value={t.detail} onChange={(detail) => set({ detail })} label="Speak it">
          <textarea id="todo-detail" className={styles.note} rows={3} value={t.detail} onChange={(e) => set({ detail: e.target.value })} placeholder={t.kind === 'ask' ? 'Which albums have I never had in FLAC?' : 'An edition, the tracks, where to look'} />
        </Dictated>
        </div>
        <ModalFooter onCancel={leave} onSave={save} saveLabel={old ? 'Save' : 'Put it on the list'} onDelete={old ? () => { dropTodo(start as Todo); onClose() } : undefined} deleteLabel="Remove" />
      </form>
      <ConfirmModal isOpen={leaving} title="Leave without saving?" message="What you typed here isn’t on the list yet." confirmText="Leave it" cancelText="Keep writing" onConfirm={() => { setLeaving(false); onClose() }} onCancel={() => setLeaving(false)} />
    </Modal>
  )
}
