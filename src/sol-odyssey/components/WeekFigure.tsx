import { legFor } from '../content/voyage'

/** A week's figure: its seven days joined up, the same points the chart plots. */
export function WeekFigure({ week, className }: { week: number; className?: string }) {
  const pts = legFor(week).course.map((v, i) => [6 + i * 10, 6 + v * 28] as const)
  return (
    <svg viewBox="0 0 72 40" className={className ?? 'so-figure'} fill="none" aria-hidden>
      <polyline points={pts.map((p) => p.join(',')).join(' ')} stroke="currentColor" strokeWidth="1" strokeOpacity="0.55" />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === 6 ? 3 : 1.9} fill="currentColor" />
      ))}
    </svg>
  )
}
