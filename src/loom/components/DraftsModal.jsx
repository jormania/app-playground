import { useEffect, useState } from 'react'
import { Modal } from './Modal.jsx'
import { useLexicon } from '../lib/lexiconContext.jsx'
import { draftItemsFromWeek } from '../lib/model.js'
import { loadDrafts, addDraft, updateDraft, removeDraft, restoreDraft } from '../lib/drafts.js'
import { tap } from '../lib/haptics.js'
import styles from './DraftsModal.module.css'

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// Drafts — recurring weaves. Save this week's open threads as a named set, then
// weave any draft onto the shown week in one tap. Flag a draft to re-weave every
// week and the week view will offer it on each fresh Monday. All device-local.
export default function DraftsModal({ open, onClose, threads, days, weekStartDate, weekLabel, actions, rhythmSkeinNames }) {
  const { t } = useLexicon()
  const [drafts, setDrafts] = useState([])
  const [name, setName] = useState('')
  const [withDistaff, setWithDistaff] = useState(false)
  const [removed, setRemoved] = useState(null) // { draft, index } — for undo
  const [openId, setOpenId] = useState(null) // the draft whose threads are shown
  const refresh = () => setDrafts(loadDrafts())

  useEffect(() => { if (open) { refresh(); setName(''); setRemoved(null); setWithDistaff(false) } }, [open])

  const snapshot = draftItemsFromWeek(threads, days, { excludeSkeins: rhythmSkeinNames, includeDistaff: withDistaff })
  const distaffCount = draftItemsFromWeek(threads, days, { excludeSkeins: rhythmSkeinNames, includeDistaff: true }).length - draftItemsFromWeek(threads, days, { excludeSkeins: rhythmSkeinNames }).length

  function save() {
    const items = snapshot
    if (items.length === 0) return
    addDraft({ name: name.trim() || 'Untitled week', items })
    setName('')
    refresh()
    tap(10)
  }
  function cast(draft) {
    // castDraft skips threads already on the week and settles a repeating
    // draft's offer for it, so the banner can't cast it a second time.
    actions.castDraft(draft, weekStartDate)
    tap(10)
    onClose()
  }
  function rename(draft, name) {
    const next = name.trim()
    if (next && next !== draft.name) { updateDraft(draft.id, { name: next }); refresh() }
  }
  function dropItem(draft, index) {
    updateDraft(draft.id, { items: (draft.items || []).filter((_, i) => i !== index) })
    refresh()
  }
  function toggleRepeat(draft) {
    updateDraft(draft.id, { repeat: !draft.repeat })
    refresh()
  }
  function remove(draft) {
    const index = removeDraft(draft.id)
    setRemoved({ draft, index })
    refresh()
  }
  function undoRemove() {
    if (!removed) return
    restoreDraft(removed.draft, removed.index)
    setRemoved(null)
    refresh()
  }

  return (
    <Modal open={open} onClose={onClose} title={t('Drafts')}>
      <div className={styles.body}>
        <p className={styles.lede}>{t('draftsLede')}</p>

        <div className={styles.saveRow}>
          <input
            className={styles.name}
            value={name}
            placeholder={`Name this week (${weekLabel})…`}
            aria-label="Name for the new draft"
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') save() }}
          />
          <button
            type="button"
            className={styles.save}
            onClick={save}
            disabled={snapshot.length === 0}
            title={snapshot.length === 0 ? 'Nothing open on this week to save' : t('saveDraft')}
          >{t('saveDraft')}</button>
        </div>
        <p className={styles.hint}>
          {snapshot.length > 0
            ? `Saves the ${snapshot.length} open ${snapshot.length === 1 ? t('thread') : t('threads')} on this week, each on its weekday.`
            : `No open ${t('threads')} on this week yet.`}
        </p>
        {distaffCount > 0 && (
          <label className={styles.hint}>
            <input type="checkbox" checked={withDistaff} onChange={e => setWithDistaff(e.target.checked)} />{' '}
            Include {distaffCount} from {t('distaff')}
          </label>
        )}

        {removed && (
          <p className={styles.removed} role="status">
            “{removed.draft.name}” deleted.{' '}
            <button type="button" className={styles.undo} onClick={undoRemove}>Undo</button>
          </p>
        )}

        {drafts.length === 0 ? (
          <p className={styles.empty}>No {t('drafts')} yet — save a week above to make your first.</p>
        ) : (
          <ul className={styles.list}>
            {drafts.map(d => (
              <li key={d.id} className={styles.draft}>
                <div className={styles.draftMain}>
                  <input
                    className={styles.draftName}
                    defaultValue={d.name}
                    aria-label={`Name of ${d.name}`}
                    onBlur={e => rename(d, e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
                  />
                  <button
                    type="button"
                    className={styles.draftCount}
                    aria-expanded={openId === d.id}
                    onClick={() => setOpenId(id => (id === d.id ? null : d.id))}
                  >{(d.items || []).length} {(d.items || []).length === 1 ? t('thread') : t('threads')} {openId === d.id ? '▴' : '▾'}</button>
                </div>
                <div className={styles.draftActions}>
                  <button
                    type="button"
                    className={`${styles.repeat} ${d.repeat ? styles.repeatOn : ''}`}
                    aria-pressed={!!d.repeat}
                    onClick={() => toggleRepeat(d)}
                    title={t('repeatWeekly')}
                  >⟳</button>
                  <button type="button" className={styles.cast} onClick={() => cast(d)}>{t('castDraft')}</button>
                  <button type="button" className={styles.del} aria-label={`Delete ${d.name}`} onClick={() => remove(d)}>✕</button>
                </div>
                {openId === d.id && (
                  <ul className={styles.items}>
                    {(d.items || []).map((it, i) => (
                      <li key={`${i}-${it.title}`} className={styles.item}>
                        <span className={styles.itemDay}>{typeof it.dayIndex === 'number' ? DAY_SHORT[it.dayIndex] : '—'}</span>
                        <span className={styles.itemTitle}>{it.title}{it.skein ? <span className={styles.itemSkein}> · {it.skein}</span> : null}</span>
                        <button type="button" className={styles.itemDrop} aria-label={`Remove ${it.title} from ${d.name}`} onClick={() => dropItem(d, i)}>✕</button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}
