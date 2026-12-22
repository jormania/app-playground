import { dollarsLabel, modelLabel, monthKey, monthName, requestsLabel } from '../../shared/apiUsage'
import { COUNTED_FROM, usageMonths, usageSummary } from '../lib/usage'
import styles from './Spend.module.css'

const sentence = (text) => text[0].toUpperCase() + text.slice(1)

/** What Claude has cost on this device: this month and what it was for, then the
 *  months before it. Read on every render, so a key test shows at once. */
export function Spend() {
  const now = monthKey()
  const month = usageSummary(now)
  const earlier = usageMonths().filter((m) => m !== now).map((m) => usageSummary(m))
  const total = month.dollars + earlier.reduce((sum, m) => sum + m.dollars, 0)

  return (
    <>
      <p className={styles.total}>
        {month.requests === 0 ? 'Nothing spent this month.' : <><strong>{sentence(dollarsLabel(month.dollars))}</strong> this month</>}
      </p>
      {month.requests > 0 && (
        <dl className={styles.rows}>
          {month.byCategory.map((c) => (
            <div key={c.label}>
              <dt>{c.label}<span>{requestsLabel(c.requests)}</span></dt>
              <dd>{dollarsLabel(c.dollars)}</dd>
            </div>
          ))}
        </dl>
      )}
      {earlier.length > 0 && (
        <details className={styles.earlier}>
          <summary>Earlier months</summary>
          <dl className={styles.rows}>
            {earlier.map((m) => (
              <div key={m.month}>
                <dt>{monthName(m.month)}<span>{requestsLabel(m.requests)}</span></dt>
                <dd>{dollarsLabel(m.dollars)}</dd>
              </div>
            ))}
            <div>
              <dt>All of it</dt>
              <dd>{dollarsLabel(total)}</dd>
            </div>
          </dl>
        </details>
      )}
      <p className={styles.note}>
        Counted on this device from {COUNTED_FROM}, {month.byModel.length > 0 && `${month.byModel.map((m) => modelLabel(m.model)).join(' and ')} `}at
        list prices. It is an estimate: the Anthropic Console has the bill, and anything earlier.
      </p>
    </>
  )
}
