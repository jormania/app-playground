import { useState } from 'react'
import { price } from '../lib/spending'
import styles from './Spending.module.css'

/**
 * Bars over time, hours or weekdays, in one colour. Touch, hover or the arrow keys
 * pick a bar and the line above says what it holds; the same figures are in a table
 * beneath. `points`: `{ key, name, tick, dollars, requests, note? }`, where `tick` is the
 * axis label or empty.
 */
export function SpendBars({ title, points, idle }) {
  const [at, setAt] = useState(null)
  const top = Math.max(...points.map((p) => p.dollars), 0)
  const p = at === null ? null : points[Math.min(at, points.length - 1)]
  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    setAt(Math.max(0, Math.min(points.length - 1, Math.floor(((e.clientX - box.left) / box.width) * points.length))))
  }
  const onKeyDown = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!step) return
    e.preventDefault()
    setAt((i) => Math.max(0, Math.min(points.length - 1, i === null ? points.length - 1 : i + step)))
  }
  return (
    <figure className={styles.figure}>
      <figcaption className={styles.readout} aria-live="polite">
        {p ? <><strong>{price(p.dollars)}</strong> {p.name}{p.requests > 0 && ` · ${p.requests} ${p.requests === 1 ? 'request' : 'requests'}`}{p.note && ` · ${p.note}`}</> : idle}
      </figcaption>
      <div
        className={styles.bars} role="img" tabIndex={0} aria-label={`${title}. ${idle}. Use the arrow keys to read each bar.`}
        onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) pick(e) }} onPointerDown={pick}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null) }}
        onKeyDown={onKeyDown} onBlur={() => setAt(null)}
      >
        {points.map((b, i) => (
          <span key={b.key} className={styles.slot} data-on={i === at || undefined}>
            <span className={styles.bar} style={{ height: top > 0 && b.dollars > 0 ? `max(2px, ${(b.dollars / top) * 100}%)` : 0 }} />
          </span>
        ))}
      </div>
      <div className={styles.ticks} aria-hidden="true">
        {points.map((b) => <span key={b.key}><i>{b.tick}</i></span>)}
      </div>
      <details className={styles.fold}>
        <summary>As a table</summary>
        <table className={styles.table}>
          <thead><tr><th scope="col">When</th><th scope="col">Requests</th><th scope="col">Cost</th></tr></thead>
          <tbody>
            {points.filter((b) => b.requests > 0).map((b) => <tr key={b.key}><th scope="row">{b.name}</th><td>{b.requests}</td><td>{price(b.dollars)}</td></tr>)}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
