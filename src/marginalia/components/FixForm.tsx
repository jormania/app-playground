import { useMemo, useState } from 'react'
import { ChoiceChips, ConfirmModal, Modal, ModalFooter } from '../../ds'
import { Dictated } from '../../shared/Dictated'
import { useLibrary } from '../app/state'
import { TROUBLES, type Book, type Trouble } from '../domain'
import { around, forSkill, openTroubles, TROUBLE } from '../lib/checks'
import styles from '../styles'

/** What is to be put right in one book, new or already on the list. */
export function FixForm({ book: b, close }: { book: Book; close: () => void }) {
  const { lib, showing, putOn, takeOff } = useLibrary()
  const fix = b.mine.fix && !b.mine.fix.done ? b.mine.fix : undefined
  const open = useMemo(() => forSkill(openTroubles(b, around(lib.books, showing === 'mine'))), [b, lib.books, showing])
  const [what, setWhat] = useState<Trouble[]>(fix?.what ?? open)
  const [note, setNote] = useState(fix?.note ?? '')
  const [leaving, setLeaving] = useState(false)
  const choices = TROUBLES.filter((t) => open.includes(t) || fix?.what.includes(t))
  /** Back, Escape, the scrim and Cancel. False tells Back to stay. Only words are worth a question. */
  const leave = () => { if (note.trim() !== (fix?.note ?? '')) { setLeaving(true); return false } close(); return undefined }
  const refused = fix?.said && fix.said.how !== 'done' ? fix.said : undefined
  const save = () => { if (!what.length && !note.trim()) return; putOn([{ id: b.id, what, note }], fix ? '' : `${b.title} is on your to-do list`); close() }
  return (
    <Modal open onClose={leave} title={fix ? 'Change this job' : 'Put it on the to-do list'}>
      <form className={styles.form} onSubmit={(e) => { e.preventDefault(); save() }}>
        <p className={styles.quiet}>{b.title}{b.author && `, by ${b.author}`}</p>
        {refused && <p className={styles.warn}>The skill couldn’t do it: {refused.text || 'it didn’t say why.'} <span className={styles.quiet}>Save it and the skill can try again.</span></p>}
        {choices.length > 0 && <div><p className={styles.formLabel}>What should be put right?</p><ChoiceChips mode="many" label="What should be put right" value={what} onChange={setWhat} options={choices.map((t) => ({ value: t, label: TROUBLE[t].filter }))} /></div>}
        <div className={styles.labelled}>
          <label htmlFor="fix-note">{choices.length ? 'Anything to add' : 'What’s wrong with it?'}</label>
          <Dictated value={note} onChange={setNote} label="Speak it">
            <textarea id="fix-note" className={styles.note} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="The right title, another cover, a better copy" />
          </Dictated>
        </div>
        {!fix && <p className={styles.quiet}>Nothing changes yet. It waits on your to-do list until you hand that to the skill.</p>}
        <ModalFooter onCancel={leave} onSave={save} saveLabel={fix ? 'Save' : 'Put it on the list'} onDelete={fix ? () => { takeOff([b], `${b.title} is off your to-do list`); close() } : undefined} deleteLabel="Take it off the list" />
      </form>
      <ConfirmModal isOpen={leaving} title="Leave without saving?" message="What you typed here isn’t saved yet." confirmText="Leave" cancelText="Keep writing" onConfirm={() => { setLeaving(false); close() }} onCancel={() => setLeaving(false)} />
    </Modal>
  )
}
