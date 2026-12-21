import { useEffect, useMemo, useState } from 'react'
import { Modal } from './Modal.jsx'
import { useLexicon } from '../lib/lexiconContext.jsx'
import { orderForRestore } from '../lib/model.js'
import styles from './TrashModal.module.css'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// 'YYYY-MM-DD' → 'Mon 7 Dec', read as a local day (no UTC shift).
function dayLabel(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || '')
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
}

// Recently unravelled — the threads in the trash (Notion's, or the demo store's
// own), each with a one-tap restore. The list is fetched each time the modal
// opens; a restored row leaves the list at once and comes back to the board at
// the bottom of its skein and day (orderForRestore). Read-only otherwise: the
// API can't empty the trash, so that stays in Notion.
export default function TrashModal({ open, onClose, mode, threads, listTrashed, restoreThread, notify }) {
  const { t } = useLexicon()
  const [state, setState] = useState({ status: 'idle', items: [], error: '' })
  const [busy, setBusy] = useState(() => new Set())

  useEffect(() => {
    if (!open) return undefined
    let alive = true
    setState({ status: 'loading', items: [], error: '' })
    listTrashed()
      .then(items => { if (alive) setState({ status: 'ready', items, error: '' }) })
      .catch(err => { if (alive) setState({ status: 'error', items: [], error: err?.message || 'Couldn’t read the trash.' }) })
    return () => { alive = false }
  }, [open, listTrashed])

  // Search is indexed and can trail a restore by a moment: never offer a thread
  // that is already back on the board.
  const items = useMemo(() => {
    const live = new Set((threads || []).map(th => th.id))
    return state.items.filter(it => !live.has(it.id))
  }, [state.items, threads])

  async function restore(item) {
    setBusy(cur => new Set(cur).add(item.id))
    const ok = await restoreThread(item, orderForRestore(threads, item))
    setBusy(cur => { const next = new Set(cur); next.delete(item.id); return next })
    if (ok) setState(cur => ({ ...cur, items: cur.items.filter(it => it.id !== item.id) }))
    notify?.(ok ? `Restored “${(item.title || 'untitled').slice(0, 40)}”` : `Couldn’t restore “${(item.title || 'untitled').slice(0, 40)}” — try again`)
  }

  const demo = mode !== 'live'

  return (
    <Modal open={open} onClose={onClose} title={t('trash')}>
      <div className={styles.body}>
        <p className={styles.lede}>{t(demo ? 'trashLedeDemo' : 'trashLede')}</p>

        {state.status === 'loading' && <p className={styles.empty}>{t('trashLoading')}</p>}
        {state.status === 'error' && <p className={styles.error} role="alert">{state.error}</p>}
        {state.status === 'ready' && items.length === 0 && <p className={styles.empty}>{t('trashEmpty')}</p>}

        {items.length > 0 && (
          <section className={styles.card}>
          <h3 className={styles.cardTitle}>
            {items.length} {items.length === 1 ? t('thread') : t('threads')} to bring back
          </h3>
          <ul className={styles.list}>
            {items.map(item => {
              const meta = [item.skein || t('loose'), dayLabel(item.day) || t('Distaff'), item.done ? t('woven') : null]
                .filter(Boolean).join(' · ')
              return (
                <li key={item.id} className={styles.row}>
                  <div className={styles.text}>
                    <p className={styles.title}>{item.title || '—'}</p>
                    <p className={styles.meta}>{meta}</p>
                  </div>
                  <button
                    type="button"
                    className={styles.restore}
                    disabled={busy.has(item.id)}
                    onClick={() => restore(item)}
                  >{t('restore')}</button>
                </li>
              )
            })}
          </ul>
          </section>
        )}

        <p className={styles.foot}>{t(demo ? 'trashFootDemo' : 'trashFoot')}</p>
      </div>
    </Modal>
  )
}
