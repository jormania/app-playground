import { Emblem } from './Emblem'
import { LawPage } from './LawPage'
import { Ledger } from './Ledger'
import styles from './LockedView.module.css'

export function LockedView({ law, laws, history, lastResult, streak, seasonDay, onOpenRecord }) {
  const met = laws.filter((l) => history[l.id]).length
  return (
    <div className={styles.view}>
      <div className={styles.head}>
        <Emblem id={law.id} className={styles.emblem} />
        <h2 className={styles.title}>{law.lawTitle}</h2>
        <p className={styles.sub}>
          Law {law.lawNumber}
          {lastResult && (lastResult.correct ? ' · you named it' : ' · not quite today')}
        </p>
      </div>

      <details className={styles.again}>
        <summary>Read it again</summary>
        <p className={styles.scenario}>{law.scenarioText}</p>
        <LawPage law={law} laws={laws} />
      </details>

      <p className={styles.tomorrow}>
        <strong>
          {streak} day{streak === 1 ? '' : 's'} in a row.
        </strong>{' '}
        The next scenario opens after midnight, your time.
      </p>

      <section className={styles.record}>
        <div className={styles.recordHead}>
          <h3 className={styles.heading}>{met} of {laws.length} laws met</h3>
          <button type="button" className={styles.link} onClick={onOpenRecord}>Open the record</button>
        </div>
        <Ledger laws={laws} history={history} />
        {seasonDay && <p className={styles.season}>Day {seasonDay} of {laws.length} this season</p>}
      </section>
    </div>
  )
}
