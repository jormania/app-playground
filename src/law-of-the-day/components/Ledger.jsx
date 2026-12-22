import { standings } from '../lib/record'
import { Emblem } from './Emblem'
import styles from './Ledger.module.css'

const SAY = { named: 'named', missed: 'missed last time', unmet: 'not met yet' }

/** The 48 laws as 48 small marks. With `onSelect`, the ones you've met open. */
export function Ledger({ laws, history, selected = null, onSelect }) {
  const rows = standings(laws, history)
  const met = rows.filter((r) => r.standing !== 'unmet').length
  const mark = ({ law, standing }) =>
    standing === 'unmet' ? <span className={styles.number}>{law.lawNumber}</span> : <Emblem id={law.id} className={styles.emblem} />

  if (!onSelect) {
    return (
      <div className={styles.grid} role="img" aria-label={`${met} of ${laws.length} laws met`}>
        {rows.map((r) => (
          <span key={r.law.id} className={styles.mark} data-standing={r.standing}>{mark(r)}</span>
        ))}
      </div>
    )
  }
  return (
    <ul className={styles.grid}>
      {rows.map((r) => (
        <li key={r.law.id}>
          <button
            type="button"
            className={styles.mark}
            data-standing={r.standing}
            disabled={r.standing === 'unmet'}
            aria-pressed={selected === r.law.id}
            aria-label={r.standing === 'unmet' ? `Law ${r.law.lawNumber}, not met yet` : `Law ${r.law.lawNumber}: ${r.law.lawTitle}, ${SAY[r.standing]}`}
            onClick={() => onSelect(r.law.id)}
          >
            {mark(r)}
          </button>
        </li>
      ))}
    </ul>
  )
}
