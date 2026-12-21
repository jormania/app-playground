// The temperature line (hand-rolled SVG, no charting dependency): 1–10 over weeks 1–6, with a
// faint 1/5/10 scale, week labels, and the value at each point.

export interface SparkPoint {
  week: number
  temperature: number
}

const WEEKS = 6
const W = 360
const PAD_L = 24 // room for the y-scale (1 / 10)
const INSET = 16 // so week 1's value clears the scale
const PAD_R = 14
const PAD_T = 20 // room for value labels above the top point
const PLOT_H = 88
const PAD_B = 24 // room for week labels
const H = PAD_T + PLOT_H + PAD_B

export function Sparkline({ points }: { points: SparkPoint[] }) {
  const valid = points.filter((p) => p.temperature >= 1).sort((a, b) => a.week - b.week)
  if (valid.length < 2) return null // a trend needs at least two weeks

  const x = (week: number) => PAD_L + INSET + ((week - 1) / (WEEKS - 1)) * (W - PAD_L - INSET - PAD_R)
  const y = (t: number) => PAD_T + (1 - (t - 1) / 9) * PLOT_H
  const line = valid.map((p) => `${x(p.week).toFixed(1)},${y(p.temperature).toFixed(1)}`).join(' ')
  const said = valid.map((p) => `week ${p.week}, ${p.temperature}`).join('; ')

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="so-temp" role="img" aria-label={`Weekly temperature out of 10: ${said}`}>
      {[1, 5, 10].map((lvl) => (
        <g key={lvl}>
          <line x1={PAD_L} x2={W - PAD_R} y1={y(lvl)} y2={y(lvl)} stroke="var(--so-rule)" strokeWidth={1} />
          <text x={PAD_L - 8} y={y(lvl) + 4} textAnchor="end" className="fill-text-secondary font-mono" fontSize={11}>
            {lvl}
          </text>
        </g>
      ))}
      {Array.from({ length: WEEKS }, (_, i) => i + 1).map((wk) => (
        <text key={wk} x={x(wk)} y={H - 5} textAnchor="middle" className="fill-text-secondary font-mono" fontSize={11}>
          {wk}
        </text>
      ))}
      <g className="text-energy">
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {valid.map((p) => (
          <g key={p.week}>
            <circle cx={x(p.week)} cy={y(p.temperature)} r={4} fill="currentColor" stroke="var(--color-background-primary)" strokeWidth={2} />
            <text x={x(p.week)} y={y(p.temperature) - 10} textAnchor="middle" className="fill-text-primary font-mono" fontSize={12} fontWeight={600}>
              {p.temperature}
            </text>
          </g>
        ))}
      </g>
    </svg>
  )
}
