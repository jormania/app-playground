import { useState } from 'react'
import { Modal } from '../../ds'
import { Emblem } from './Emblem'
import { Ledger } from './Ledger'
import styles from './StatsModal.module.css'

export function StatsModal({ open, onClose, laws, history, streak, bestStreak, stats }) {
  const [selected, setSelected] = useState(null)
  const law = selected && laws.find((l) => l.id === selected)
  const entry = law && history[law.id]
  const times = entry ? entry.correctCount + entry.incorrectCount : 0

  return (
    <Modal open={open} onClose={onClose} title="Your record">
      <p className={styles.lede}>
        <strong>{stats.lawsSeen}</strong> of {stats.totalLaws} laws met
        {stats.totalAnswers > 0 && <>, <strong>{stats.accuracyPercent}%</strong> of answers right</>}.
      </p>

      <Ledger laws={laws} history={history} selected={selected} onSelect={(id) => setSelected((was) => (was === id ? null : id))} />

      <div aria-live="polite">
        {entry ? (
          <div className={styles.law}>
            <Emblem id={law.id} className={styles.emblem} />
            <div>
              <h3 className={styles.lawTitle}>{law.lawTitle}</h3>
              <p className={styles.count}>
                Law {law.lawNumber} · right {entry.correctCount} of {times} time{times === 1 ? '' : 's'}
              </p>
            </div>
            <p className={styles.why}>{law.explanationText}</p>
          </div>
        ) : (
          <p className={styles.key}>
            {stats.lawsSeen > 0
              ? 'Shaded: named the last time it came up. Dashed: missed. A number is a law you haven’t met. Tap a drawing to read it.'
              : 'Answer today’s law and its drawing takes the place of its number here.'}
          </p>
        )}
      </div>

      <dl className={styles.facts}>
        <div><dt>Days in a row</dt><dd>{streak}</dd></div>
        <div><dt>Longest run</dt><dd>{bestStreak}</dd></div>
        <div><dt>Scenarios answered</dt><dd>{stats.totalAnswers}</dd></div>
        <div><dt>Seasons completed</dt><dd>{stats.seasonsCompleted}</dd></div>
      </dl>
    </Modal>
  )
}
