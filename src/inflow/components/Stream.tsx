/**
 * The period's income as it added up: a line that rises with every payment, over a lighter one
 * for the whole of the period before. The figures are beside it in words; this is the shape.
 */
import { shortDate } from '../lib/dates'
import { lei } from '../lib/money'
import { easedPath, type Stream as StreamData } from '../lib/stream'
import { useWidth } from './useWidth'
import styles from '../styles/ui.module.css'

export function Stream({ data, from, to, previousLabel }: { data: StreamData; from: string; to: string; previousLabel: string }) {
  const [ref, W] = useWidth<HTMLDivElement>(320)
  const H = 92
  const pad = 6
  const max = Math.max(...data.current, ...data.previous)
  if (max <= 0) return null
  const y = (v: number) => H - 2 - (Math.max(0, v) / max) * (H - 2 - pad)
  const line = (vs: number[], steps: number): [number, number][] => vs.map((v, i) => [(i / steps) * (W - 2 * pad) + pad, y(v)])
  const cur = line(data.current, data.steps)
  const prev = line(data.previous, data.previous.length - 1)
  const [ex, ey] = cur[cur.length - 1]
  const total = data.current[data.current.length - 1]
  return (
    <div className={styles.stream} ref={ref}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className={styles.chart} role="img"
        aria-label={`How it added up: ${lei(total)} so far, against ${lei(data.previous[data.previous.length - 1])} in all ${previousLabel}`}>
        <line x1={0} x2={W} y1={H - 1} y2={H - 1} className={styles.gridLine} />
        <path d={easedPath(prev)} className={styles.streamPrev} />
        <path d={easedPath(cur)} className={styles.streamCur} />
        <circle cx={ex} cy={ey} r={4.5} className={styles.streamDot} />
      </svg>
      <div className={styles.streamEnds} aria-hidden>
        <span>{shortDate(from)}</span>
        <span className={styles.streamKey}><i />{previousLabel}</span>
        <span>{shortDate(to)}</span>
      </div>
    </div>
  )
}
