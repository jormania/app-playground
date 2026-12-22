import { FAMILIES } from '../data/families'
import { neighbours } from '../lib/record'
import { Emblem } from './Emblem'
import styles from './LawPage.module.css'

/** What there is to read once a law is named: why, its family, what to watch for,
 *  and the laws it is most easily mistaken for. */
export function LawPage({ law, laws }) {
  const family = FAMILIES[law.family]
  return (
    <>
      <p className={styles.explanation}>{law.explanationText}</p>
      <div className={styles.family}>
        <h3 className={styles.heading}>{family.name}</h3>
        <p className={styles.gist}>{family.gist}</p>
        <p className={styles.notice}>{family.notice}</p>
      </div>
      <h3 className={styles.heading}>Easily mistaken for</h3>
      <ul className={styles.near}>
        {neighbours(law, laws).map((l) => (
          <li key={l.id}>
            <Emblem id={l.id} className={styles.emblem} />
            <span>{l.lawTitle}</span>
          </li>
        ))}
      </ul>
    </>
  )
}
