import { EMBLEMS } from '../data/emblems'

/** A law's drawing, in the colour of the text around it. Always decorative: the title is beside it. */
export function Emblem({ id, className }) {
  const { d, dots = [] } = EMBLEMS[id]
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      {dots.map(([x, y, r]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="currentColor" />
      ))}
    </svg>
  )
}
