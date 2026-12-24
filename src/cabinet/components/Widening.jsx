import { Fragment } from 'react'
import styles from './Widening.module.css'

/** A page's name that opens letter by letter, like the front page's. Read out as plain words. */
export function Widening({ children: text }) {
  const words = text.split(' ')
  const letters = text.replaceAll(' ', '').length
  let i = 0
  return (
    <>
      <span className={styles.words}>{text}</span>
      <span aria-hidden="true">
        {words.map((word, w) => (
          <Fragment key={w}>
            {w > 0 && <i className={styles.space} />}
            <span className={styles.word}>
              {[...word].map((c, k) => <span key={k} style={{ fontStretch: `${Math.round(62 + (i++ / (letters - 1)) * 54)}%` }}>{c}</span>)}
            </span>
          </Fragment>
        ))}
      </span>
    </>
  )
}
