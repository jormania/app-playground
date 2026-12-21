import { useEffect, useMemo, useState } from 'react'
import { Modal } from './Modal.jsx'
import Menu from './Menu.jsx'
import { useLexicon } from '../lib/lexiconContext.jsx'
import { draftItemsFromWeek, newThreadsForDraftWeek, draftAlreadyLabel, weekDays } from '../lib/model.js'
import { loadDrafts, addDraft, updateDraft, removeDraft, restoreDraft } from '../lib/drafts.js'
import { tap } from '../lib/haptics.js'
import styles from './DraftsModal.module.css'

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// Drafts: weeks you reuse. One job up top — put a draft on this week — with
// one button per draft that says exactly what it will do ("Add 6 threads", or
// "Already on this week" when every thread is there — or "All in the distaff,
// none on a day" when that is where they are — which used to be a button
// that silently did nothing). Saving the week is the second section; rename,
// repeat, the thread list and delete live in each draft's ⋯ menu.
// `weekStart` is the week it all applies to: the Warp's week, or this week if
// the Warp is showing a past one (App.jsx, planWeek). Drafts are device-local.
export default function DraftsModal({ open, onClose, threads, weekStart, weekLabel, rhythmSkeinNames, onUse }) {
  const { t } = useLexicon()
  const [drafts, setDrafts] = useState([])
  const [name, setName] = useState('')
  const [withDistaff, setWithDistaff] = useState(false)
  const [removed, setRemoved] = useState(null) // { draft, index } — for undo
  const [openId, setOpenId] = useState(null) // the draft whose threads are shown
  const [renaming, setRenaming] = useState(null) // the draft being renamed
  const [saved, setSaved] = useState('')
  const refresh = () => setDrafts(loadDrafts())

  useEffect(() => {
    if (open) { refresh(); setName(''); setRemoved(null); setWithDistaff(false); setOpenId(null); setRenaming(null); setSaved('') }
  }, [open])

  const days = useMemo(() => weekDays(weekStart), [weekStart])
  const dated = draftItemsFromWeek(threads, days, { excludeSkeins: rhythmSkeinNames })
  const snapshot = withDistaff ? draftItemsFromWeek(threads, days, { excludeSkeins: rhythmSkeinNames, includeDistaff: true }) : dated
  const distaffCount = draftItemsFromWeek(threads, days, { excludeSkeins: rhythmSkeinNames, includeDistaff: true }).length - dated.length
  const plural = n => (n === 1 ? t('thread') : t('threads'))

  function save() {
    if (snapshot.length === 0) return
    const draftName = name.trim() || `Week of ${weekLabel}`
    addDraft({ name: draftName, items: snapshot })
    setName('')
    setSaved(`Saved “${draftName}”.`)
    refresh()
    tap(10)
  }
  function use(draft) {
    tap(10)
    onUse(draft)
  }
  function rename(draft, value) {
    const next = value.trim()
    if (next && next !== draft.name) updateDraft(draft.id, { name: next })
    setRenaming(null)
    refresh()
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
        <p className={styles.week}>For the week of <b>{weekLabel}</b></p>

        {removed && (
          <p className={styles.removed} role="status">
            “{removed.draft.name}” deleted.{' '}
            <button type="button" className={styles.undo} onClick={undoRemove}>Undo</button>
          </p>
        )}

        {drafts.length === 0 ? (
          <p className={styles.empty}>
            No {t('drafts')} yet. Lay out a week you'll want again, then save it below.
          </p>
        ) : (
          <ul className={styles.list}>
            {drafts.map(d => {
              const items = d.items || []
              const adds = newThreadsForDraftWeek(d, weekStart, threads).length
              const menu = [
                { key: 'show', label: openId === d.id ? `Hide its ${t('threads')}` : `Show its ${t('threads')}`, onSelect: () => setOpenId(id => (id === d.id ? null : d.id)) },
                { key: 'rename', label: 'Rename', onSelect: () => setRenaming(d.id) },
                { key: 'repeat', label: t('repeatWeekly'), hint: 'Offered on each new week', checked: !!d.repeat, onSelect: () => toggleRepeat(d) },
                { key: 'delete', label: 'Delete', onSelect: () => remove(d) },
              ]
              return (
                <li key={d.id} className={styles.draft}>
                  <div className={styles.draftHead}>
                    <div className={styles.draftMain}>
                      {renaming === d.id ? (
                        <input
                          className={styles.draftName}
                          defaultValue={d.name}
                          autoFocus
                          aria-label={`New name for ${d.name}`}
                          onBlur={e => rename(d, e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') e.currentTarget.blur()
                            if (e.key === 'Escape') { e.stopPropagation(); setRenaming(null) }
                          }}
                        />
                      ) : (
                        <span className={styles.draftTitle}>{d.name}</span>
                      )}
                      <span className={styles.draftMeta}>
                        {items.length} {plural(items.length)}{d.repeat ? ' · repeats weekly' : ''}
                      </span>
                    </div>
                    <Menu label={`More for ${d.name}`} icon={<span aria-hidden="true">⋯</span>} items={menu} buttonClassName={styles.more} />
                  </div>
                  <button
                    type="button"
                    className={styles.use}
                    disabled={adds === 0}
                    onClick={() => use(d)}
                  >
                    {adds === 0 ? draftAlreadyLabel(d, threads, rhythmSkeinNames, { distaff: t('distaff'), rhythms: t('rhythms'), woven: t('woven') }, { thisWeek: true }) : `Add ${adds} ${plural(adds)} to this week`}
                  </button>
                  {adds > 0 && adds < items.length && (
                    <span className={styles.draftMeta}>{items.length - adds} already there, skipped</span>
                  )}
                  {openId === d.id && (
                    <ul className={styles.items}>
                      {items.map((it, i) => (
                        <li key={`${i}-${it.title}`} className={styles.item}>
                          <span className={styles.itemDay}>{typeof it.dayIndex === 'number' ? DAY_SHORT[it.dayIndex] : '—'}</span>
                          <span className={styles.itemTitle}>{it.title}{it.skein ? <span className={styles.itemSkein}> · {it.skein}</span> : null}</span>
                          <button type="button" className={styles.itemDrop} aria-label={`Remove ${it.title} from ${d.name}`} onClick={() => dropItem(d, i)}>✕</button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        <section className={styles.saveBox} aria-label="Save this week as a draft">
          <h3 className={styles.saveTitle}>Save this week</h3>
          <p className={styles.hint}>
            {snapshot.length > 0
              ? `Keeps the ${snapshot.length} open ${plural(snapshot.length)} on ${weekLabel}, each on its weekday, to add to another week later.`
              : `No open ${t('threads')} on ${weekLabel} to save yet.`}
          </p>
          {distaffCount > 0 && (
            <label className={styles.check}>
              <input type="checkbox" checked={withDistaff} onChange={e => setWithDistaff(e.target.checked)} />
              Also keep the {distaffCount} on {t('distaff')}
            </label>
          )}
          <div className={styles.saveRow}>
            <input
              className={styles.name}
              value={name}
              placeholder={`Week of ${weekLabel}`}
              aria-label="Name for the new draft"
              onChange={e => setName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') save() }}
            />
            <button type="button" className={styles.save} onClick={save} disabled={snapshot.length === 0}>Save</button>
          </div>
          {saved && <p className={styles.saved} role="status">{saved}</p>}
        </section>
      </div>
    </Modal>
  )
}
