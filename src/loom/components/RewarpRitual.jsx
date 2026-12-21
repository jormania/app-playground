import { useMemo, useState } from 'react'
import { Modal } from './Modal.jsx'
import { useLexicon } from '../lib/lexiconContext.jsx'
import { orderForNew } from '../lib/model.js'
import { tap } from '../lib/haptics.js'
import styles from './RewarpRitual.module.css'

// The re-warp ritual — a guided, one-at-a-time pass over the threads still hanging
// from past weeks. For each: flick it forward onto a day of the new week (its own
// weekday is pre-lit), drop it back on the distaff, weave it done, or leave it.
// Batch escapes at the top handle "all of it the same way" in one tap.
export default function RewarpRitual({ open, carried, threads, days, actions, onClose }) {
  const { t } = useLexicon()
  // Freeze the queue when the ritual opens so acting on a thread doesn't reshuffle
  // the list under the finger.
  const queue = useMemo(() => carried, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0)
  // What this pass did, for the closing line and the toast.
  const [tally, setTally] = useState({ placed: 0, distaff: 0, woven: 0, left: 0 })
  // Each opening starts from the first thread (LOOM_AUDIT.md P1-5): the queue is
  // re-frozen on open, so an index kept from last time pointed past it.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) { setI(0); setTally({ placed: 0, distaff: 0, woven: 0, left: 0 }) }
  }
  const bump = (key, n = 1) => setTally(tl => ({ ...tl, [key]: tl[key] + n }))

  const current = queue[i]
  const done = i >= queue.length

  function place(day) {
    const group = threads.filter(th => th.day === day)
    actions.moveThread(current.id, { day, order: orderForNew(group) }, { quiet: true })
    bump('placed')
    advance()
  }
  function toDistaff() {
    actions.moveThread(current.id, { day: null }, { quiet: true })
    bump('distaff')
    advance()
  }
  function weave() {
    actions.toggleWoven(current.id, true, { quiet: true })
    bump('woven')
    advance()
  }
  function leave() { bump('left'); advance() }
  function advance() { tap(8); setI(n => n + 1) }

  // Batch escapes over whatever's left in the queue from here on.
  function restToDistaff() {
    for (let k = i; k < queue.length; k++) actions.moveThread(queue[k].id, { day: null }, { quiet: true })
    const n = queue.length - i
    bump('distaff', n)
    actions.notify?.(`Moved ${n} ${n === 1 ? t('thread') : t('threads')} to ${t('distaff')}`)
    setI(queue.length)
  }
  function restToWeekday() {
    // Ranks are taken one after another per day, so a batch placing three
    // threads on Tuesday stacks them in order rather than giving all three the
    // same rank.
    const placed = new Map()
    for (let k = i; k < queue.length; k++) {
      const th = queue[k]
      const wd = weekdayFor(th.day)
      const day = days[wd].key
      const group = [...threads.filter(x => x.day === day && x.id !== th.id), ...(placed.get(day) || [])]
      const order = orderForNew(group)
      placed.set(day, [...(placed.get(day) || []), { id: th.id, order }])
      actions.moveThread(th.id, { day, order }, { quiet: true })
    }
    const n = queue.length - i
    bump('placed', n)
    actions.notify?.(`Moved ${n} ${n === 1 ? t('thread') : t('threads')} onto this week, each on its old weekday`)
    setI(queue.length)
  }

  const suggestedWeekday = current ? weekdayFor(current.day) : 0

  return (
    <Modal open={open} onClose={onClose} title={t('rewarp')}>
      <div className={styles.body}>
        {queue.length === 0 ? (
          <p className={styles.empty}>{t('rewarpEmpty')}</p>
        ) : done ? (
          <div className={styles.summary}>
            <p className={styles.summaryLine}>{t('rewarpDone')}</p>
            <p className={styles.tally}>{tallyLine(tally, t)}</p>
            <button type="button" className={styles.close} onClick={onClose}>Close</button>
          </div>
        ) : (
          <>
            <p className={styles.lede}>{t('rewarpLede')}</p>
            <div className={styles.progress}>
              <span>{i + 1} / {queue.length}</span>
              <div className={styles.batch}>
                <button type="button" className={styles.batchBtn} onClick={restToWeekday} title="Put every remaining thread on the same weekday this week">All to their weekday</button>
                <button type="button" className={styles.batchBtn} onClick={restToDistaff} title={`Put every remaining thread on ${t('distaff')}`}>All to {t('distaff')}</button>
              </div>
            </div>

            <div className={styles.card}>
              <p className={styles.cardTitle}>{current.title || <span className={styles.untitled}>untitled {t('thread')}</span>}</p>
              <p className={styles.cardMeta}>
                {current.skein && <span className={styles.skein}>{current.skein}</span>}
                <span className={styles.oldDate}>was {prettyDate(current.day)}</span>
              </p>
            </div>

            <p className={styles.rowLabel}>Move it to a day this week</p>
            <div className={styles.warpRow}>
              {days.map((d, idx) => (
                <button
                  key={d.key}
                  type="button"
                  className={`${styles.dayDot} ${idx === suggestedWeekday ? styles.suggested : ''}`}
                  onClick={() => place(d.key)}
                  title={`${d.label} ${d.dayNum}`}
                  aria-label={`Move to ${d.label} ${d.dayNum}${idx === suggestedWeekday ? ' (same weekday)' : ''}`}
                >
                  <span className={styles.dotLabel}>{d.label[0]}</span>
                  <span className={styles.dotNum}>{d.dayNum}</span>
                </button>
              ))}
            </div>

            <div className={styles.choices}>
              <button type="button" className={styles.choice} onClick={toDistaff}>↓ To {t('distaff')}</button>
              <button type="button" className={styles.choice} onClick={weave}>✧ {t('weave')} it done</button>
              <button type="button" className={`${styles.choice} ${styles.leave}`} onClick={leave} title="Skip it for now; it stays where it is">Leave it</button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )

  // 0 = Monday … 6 = Sunday for a day key, defaulting to Monday.
  function weekdayFor(key) {
    const [y, m, d] = String(key).split('-').map(Number)
    return (new Date(y, m - 1, d).getDay() + 6) % 7
  }
  function prettyDate(key) {
    const [y, m, d] = String(key).split('-').map(Number)
    const date = new Date(y, m - 1, d)
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  }
}

function tallyLine(tl, t) {
  const parts = []
  if (tl.placed) parts.push(`${tl.placed} moved to this week`)
  if (tl.distaff) parts.push(`${tl.distaff} to ${t('distaff')}`)
  if (tl.woven) parts.push(`${tl.woven} ${t('woven').toLowerCase()}`)
  if (tl.left) parts.push(`${tl.left} left where they were`)
  return parts.length ? parts.join(' · ') : 'Nothing changed.'
}
