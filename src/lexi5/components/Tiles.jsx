import React from 'react'
import styles from './Tiles.module.css'

/**
 * A short run of small, static letter tiles: the wordmark, the answer on the result card,
 * the worked example in How to play. Purely visual — callers provide the accessible text.
 */
export function Tiles({ letters, statuses = [], size, tumble = false }) {
  return (
    <span
      className={`${styles.tiles} ${tumble ? styles.tumble : ''}`}
      style={size ? { '--mini': size } : undefined}
      aria-hidden="true"
    >
      {letters.split('').map((letter, i) => (
        <span key={i} className={`${styles.mini} ${styles[statuses[i]] || ''}`} style={{ '--i': i }}>
          {letter}
        </span>
      ))}
    </span>
  )
}
