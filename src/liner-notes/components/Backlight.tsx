import { useEffect, useRef, useState } from 'react'
import { asVars, useLamp } from '../app/lights'
import styles from '../styles/stage.module.css'

/** The light behind the page. Two layers that cross-fade: opacity is all that moves, so a phone doesn't mind. */
export function Backlight() {
  const lamp = useLamp()
  const [{ of, on }, set] = useState({ of: [lamp, lamp], on: 0 })
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    set(({ of: was, on: now }) => ({ of: now ? [lamp, was[1]] : [was[0], lamp], on: 1 - now }))
  }, [lamp])
  return <div className={styles.backlight} aria-hidden="true">{of.map((l, i) => <i key={i} data-on={on === i || undefined} style={asVars(l)} />)}</div>
}
