import { useEffect, useRef } from 'react'
import { Button } from '../../ds'
import { BrokenSeal } from './Seal'
import { LawPage } from './LawPage'
import styles from './RevealView.module.css'

export function RevealView({ law, laws, correct, chosen, onContinue }) {
  // The answer tapped sat far down the page; the result starts at the top.
  const ref = useRef(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    ref.current?.focus({ preventScroll: true })
  }, [])

  return (
    <div className={styles.view}>
      <BrokenSeal lawId={law.id} />
      <div ref={ref} tabIndex={-1} className={styles.head}>
        <p className={correct ? styles.right : styles.wrong}>{correct ? 'Correct' : 'Not quite'}</p>
        <h2 className={styles.lawTitle}>{law.lawTitle}</h2>
        <p className={styles.sub}>Law {law.lawNumber}</p>
        {!correct && chosen && <p className={styles.chosen}>You said: {chosen}</p>}
      </div>
      <LawPage law={law} laws={laws} />
      <Button className={styles.continue} onClick={onContinue}>
        Continue
      </Button>
    </div>
  )
}
