import { Emblem } from './Emblem'
import styles from './Seal.module.css'

// The wax: a poured disc, not quite round. CRACK is the line it breaks along,
// shared by the two halves so they fit.
const WAX = 'M50 5C62 3 72 9 80 16 90 22 95 34 94 47 97 60 90 72 82 80 74 90 62 95 50 94 37 97 26 91 18 82 8 75 4 62 6 50 3 38 9 26 18 18 26 9 38 3 50 5Z'
const CRACK = ['58 -2', '51 16', '57 30', '45 44', '54 58', '44 72', '51 86', '46 102']

/** The unbroken seal, pressed with the app's crown: the day's law is still inside. */
export function Seal({ className }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path d={WAX} fill="var(--lotd-wax)" />
      <circle cx="50" cy="50" r="33" fill="none" stroke="var(--lotd-wax-edge)" strokeWidth="2.5" />
      <path d="M31 41 39 52 50 36 61 52 69 41 65 63H35Z" fill="none" stroke="var(--lotd-on-wax)" strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

/** The seal breaking open on the law's emblem. With reduced motion, only the emblem. */
export function BrokenSeal({ lawId }) {
  const line = CRACK.join(' ')
  return (
    <div className={styles.broken} aria-hidden="true">
      <Emblem id={lawId} className={styles.emblem} />
      <svg viewBox="0 0 100 100" className={styles.wax}>
        <defs>
          <clipPath id="lotd-seal-left"><path d={`M-5 -5 L${line} L-5 105Z`} /></clipPath>
          <clipPath id="lotd-seal-right"><path d={`M105 -5 L${line} L105 105Z`} /></clipPath>
        </defs>
        <g className={styles.left}><path d={WAX} fill="var(--lotd-wax)" clipPath="url(#lotd-seal-left)" /></g>
        <g className={styles.right}><path d={WAX} fill="var(--lotd-wax)" clipPath="url(#lotd-seal-right)" /></g>
      </svg>
    </div>
  )
}
