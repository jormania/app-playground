import type { ReactNode } from 'react'
import type { Album, Track } from '../domain'
import { tierOf } from '../lib/quality'
import { bandsOf } from './Groove'
import styles from '../styles/stage.module.css'

const [OUTER, INNER, LABEL] = [48, 19.5, 16.5]
const PIVOT = [93, 7]
const ARM = 50
/** How far the arm must turn for its needle to stand at a radius: a triangle of pivot, needle and spindle. */
const angleAt = (r: number) => { const d = Math.hypot(PIVOT[0] - 50, PIVOT[1] - 50); return 135 - (Math.acos((d * d + ARM * ARM - r * r) / (2 * d * ARM)) * 180) / Math.PI }
const REST = 74

/**
 * An album as its record. The grooves are its own: a band a track, as wide as the track is long, outermost first.
 * One that isn't there is an empty band in the sticker's orange, and one that is cut off stops short.
 * Press a band and the needle goes to it.
 */
export function Record({ album, label, chosen, choose }: { album: Pick<Album, 'tracks' | 'missing'>; label: ReactNode; chosen: string | null; choose: (file: string | null) => void }) {
  const bars = bandsOf(album)
  const length = (b: (typeof bars)[number]) => Math.min(Math.max(b.track?.cutFrom ?? b.secs, 40), 1500)
  const total = bars.reduce((s, b) => s + length(b), 0) || 1
  const gap = Math.min(0.55, 9 / bars.length)
  const room = OUTER - INNER - gap * Math.max(0, bars.length - 1)
  let edge = OUTER
  const bands = bars.map((b) => { const w = (length(b) / total) * room; const r = edge - w / 2; edge -= w + gap; return { ...b, r, w } })
  const at = bands.find((b) => b.track && b.track.file === chosen)
  const part = (t: Track) => (t.cutFrom ? Math.max(0.05, Math.min(1, t.secs / t.cutFrom)) : 1)
  return (
    <div className={styles.record} data-playing={!!at || undefined}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="49.6" className={styles.rim} />
        {bands.map((b) => {
          if (!b.track) return <g key={b.key}><circle cx="50" cy="50" r={b.r} fill="none" stroke="var(--sticker)" strokeOpacity="0.22" strokeWidth={b.w} /><circle cx="50" cy="50" r={b.r} fill="none" stroke="var(--sticker)" strokeWidth={Math.min(0.7, b.w / 2)} strokeDasharray="2.2 1.8" /></g>
          const t = b.track
          const round = 2 * Math.PI * b.r
          const bad = tierOf(t) === 'low' || !!t.cutFrom
          return (
            <g key={b.key} className={styles.band} data-on={at?.key === b.key || undefined} data-bad={bad || undefined} onClick={() => choose(chosen === t.file ? null : t.file)}>
              {t.cutFrom && <circle cx="50" cy="50" r={b.r} fill="none" stroke="var(--sticker)" strokeWidth={Math.min(0.7, b.w / 2)} strokeDasharray="2.2 1.8" />}
              <circle cx="50" cy="50" r={b.r} fill="none" strokeWidth={b.w} strokeDasharray={t.cutFrom ? `${round * part(t)} ${round}` : undefined} />
              {/* The fine lines a needle follows. */}
              {Array.from({ length: Math.max(1, Math.floor(b.w / 0.75)) }, (_, i, all = Math.max(1, Math.floor(b.w / 0.75))) => <circle key={i} className={styles.line} cx="50" cy="50" r={b.r - b.w / 2 + ((i + 0.5) * b.w) / all} strokeDasharray={t.cutFrom ? `${2 * Math.PI * b.r * part(t)} 400` : undefined} />)}
            </g>
          )
        })}
        <circle cx="50" cy="50" r={LABEL + 1.4} className={styles.deadwax} />
      </svg>
      <i className={styles.sheen} />
      <span className={styles.label}>{label}</span>
      <svg viewBox="0 0 100 100" className={styles.arm} aria-hidden="true">
        <g style={{ transform: `rotate(${at ? angleAt(at.r) : REST}deg)`, transformOrigin: `${PIVOT[0]}px ${PIVOT[1]}px` }}>
          <path d={`M${PIVOT[0] - 7} ${PIVOT[1]} H${PIVOT[0] + ARM - 5}`} />
          <rect x={PIVOT[0] - 9} y={PIVOT[1] - 2} width="6" height="4" rx="0.8" />
          <rect x={PIVOT[0] + ARM - 7} y={PIVOT[1] - 1.5} width="7.4" height="3" rx="0.7" />
        </g>
        <circle cx={PIVOT[0]} cy={PIVOT[1]} r="4.2" />
        <circle cx={PIVOT[0]} cy={PIVOT[1]} r="1.6" className={styles.pin} />
      </svg>
    </div>
  )
}

/** The same thing seen from further off: what shows beside a sleeve. Drawn by the stylesheet alone, so that there can be many. */
export const Slipped = ({ children }: { children?: ReactNode }) => <span className={styles.slipped} aria-hidden="true"><i>{children}</i></span>
