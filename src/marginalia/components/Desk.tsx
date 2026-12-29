import type { ReactNode } from 'react'
import styles from '../styles/objects.module.css'

/** The desk in the reading room, and the lamp over it: off by day, when the sun comes in, and the only light at night. */
export function Desk({ children }: { children: ReactNode }) {
  return (
    <div className={styles.desk}>
      <div className={styles.lamp} aria-hidden="true">
        <svg viewBox="0 0 240 132" width="240" height="132">
          <defs>
            <linearGradient id="mg-shade" x1="0" x2="1"><stop offset="0" stopColor="var(--shade-low)" /><stop offset="0.3" stopColor="var(--shade)" /><stop offset="0.44" stopColor="var(--shade-high)" /><stop offset="0.62" stopColor="var(--shade)" /><stop offset="1" stopColor="var(--shade-low)" /></linearGradient>
            <linearGradient id="mg-brass" x1="0" x2="1"><stop offset="0" stopColor="#7a5b22" /><stop offset="0.42" stopColor="#f0d48b" /><stop offset="1" stopColor="#6d4f1b" /></linearGradient>
          </defs>
          <path d="M119 0h2v40h-2z" fill="#3a2c14" />
          <path d="M108 36h24l4 14h-32z" fill="url(#mg-brass)" />
          <path d="M104 50h32c40 6 74 26 84 58H20c10-32 44-52 84-58z" fill="url(#mg-shade)" />
          <path d="M20 108h200v6H20z" fill="url(#mg-brass)" />
          <ellipse cx="120" cy="114" rx="92" ry="7" className={styles.bulb} />
        </svg>
      </div>
      <div className={styles.beam} aria-hidden="true" />
      <div className={styles.onDesk}>{children}</div>
      <div className={styles.sun} aria-hidden="true" />
    </div>
  )
}
