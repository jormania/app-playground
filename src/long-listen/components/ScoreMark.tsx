import { useLook } from '../app/look'
import type { ListeningState } from '../domain/types'
import s from '../styles/editorial.module.css'

/**
 * The stage look's drawing of a work (25 December 2026): one cluster of hairlines per movement, its width the
 * movement's length, its outline the movement's pace as its title says it (Adagio swells and falls, Allegro
 * keeps moving, a crescendo builds). Drawn from the work's own facts and the same every time: the same work
 * always makes the same figure. Decoration that also tells the shape of a work, never a waveform of the
 * recording (the app holds none). Only in the stage look; aria-hidden, since the movements are listed as text.
 */
export interface ScorePart { title?: string; ms?: number | null }

type Pace = 'slow' | 'mid' | 'fast' | 'build'

export function paceOf(title = ''): Pace {
  const t = title.toLowerCase()
  if (/crescendo|build|rising|growing|finale|apotheos/.test(t)) return 'build'
  if (/presto|vivace|allegro(?! moderato| ma non)|vivo|scherzo|toccata|molto allegro|rondo/.test(t)) return 'fast'
  if (/adagio|largo|lento|grave|andante sostenuto|elegy|élégie|nocturne|lament|requiem|lullaby|berceuse/.test(t)) return 'slow'
  return 'mid'
}

const SHAPE: Record<Pace, (x: number) => number> = {
  slow: (x) => 0.22 + 0.62 * Math.sin(Math.PI * x) ** 2,
  mid: (x) => 0.34 + 0.34 * Math.sin(Math.PI * x) + 0.18 * Math.sin(6 * x),
  fast: (x) => 0.52 + 0.36 * Math.abs(Math.sin(9 * x)),
  build: (x) => 0.14 + 0.8 * x ** 1.6,
}

function rng(seed: string): () => number {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  return () => ((h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 2 ** 32)
}

export interface ScoreLayout { bars: { x: number; h: number; at: number; part: number; t: number }[]; starts: number[]; width: number }

/** The figure's geometry, apart from drawing, so it can be tested. `at` is each line's place in the whole, 0 to 1. */
export function scoreLayout(seed: string, parts: readonly ScorePart[], width = 320, step = 3.2, gap = 10): ScoreLayout {
  const known = parts.every((p) => p.ms != null && p.ms > 0)
  const lengths = parts.map((p) => (known ? (p.ms as number) : 1))
  const total = lengths.reduce((a, b) => a + b, 0) || 1
  const usable = Math.max(40, width - gap * Math.max(0, parts.length - 1))
  const r = rng(seed || 'work')
  const bars: ScoreLayout['bars'] = []
  const starts: number[] = []
  let x = 0
  let elapsed = 0
  parts.forEach((p, i) => {
    const w = usable * (lengths[i] / total)
    starts.push(x)
    const n = Math.max(3, Math.floor(w / step))
    const shape = SHAPE[paceOf(p.title)]
    for (let k = 0; k < n; k++) {
      const t = n === 1 ? 0 : k / (n - 1)
      const h = Math.max(0.06, Math.min(1, shape(t) * (0.75 + 0.5 * r())))
      bars.push({ x: x + k * step, h, at: (elapsed + t * lengths[i]) / total, part: i, t })
    }
    x += w + gap
    elapsed += lengths[i]
  })
  return { bars, starts, width }
}

/** How a part is drawn by its own state (the week's plate): heard in full, begun dimmer, skipped faint, not reached plain. */
const STATE_CLASS: Record<ListeningState, string> = { heard: s.scoreOn, listening: s.scoreBegun, skipped: s.scoreSkipped, 'not-started': s.scoreOff }

/**
 * The drawing. `progress` (0 to 1) fills what has been heard and sets a fine playhead there (a work's movements,
 * where the music is); `states` instead colours each part by its own state, with no playhead (the week's works,
 * 26 December 2026: a share drawn as a playhead read as a place in the week, and hid a work heard after a skipped
 * one). `labels` puts each movement's numeral under its cluster. Renders nothing in the classic look, or with no parts.
 */
export function ScoreMark({ seed, parts, progress, states, labels, height = 56, className, tone = 'ink' }: {
  seed: string
  parts: readonly ScorePart[]
  progress?: number | null
  states?: readonly ListeningState[]
  labels?: readonly string[]
  height?: number
  className?: string
  tone?: 'ink' | 'plate'
}) {
  const look = useLook()
  if (look !== 'stage' || parts.length === 0) return null
  const width = 320
  const { bars, starts } = scoreLayout(seed, parts, width)
  const p = states || progress == null ? null : Math.max(0, Math.min(1, progress))
  const head = p == null ? null : (() => {
    // The playhead's x: between the two lines either side of where the music is.
    let prev = bars[0]
    for (const b of bars) { if (b.at >= p) return prev.at === b.at ? b.x : prev.x + ((p - prev.at) / (b.at - prev.at)) * (b.x - prev.x); prev = b }
    return prev.x
  })()
  // Stretched to the column's width; the numerals are set as text beside it, so they never stretch with it.
  return (
    <div className={`${s.scoreMark} ${tone === 'plate' ? s.scoreOnPlate : ''} ${className ?? ''}`} aria-hidden="true" data-score="">
      <svg viewBox={`0 -4 ${width} ${height + 8}`} preserveAspectRatio="none" focusable="false" style={{ height: `${height + 8}px` }}>
        {bars.map((b, i) => (
          <rect key={i} x={b.x} y={((1 - b.h) * height) / 2} width={1.4} height={b.h * height}
            className={states ? STATE_CLASS[states[b.part] ?? 'not-started'] : p != null && (b.at < p || (b.at === p && b.t === 1)) ? s.scoreOn : s.scoreOff} />
        ))}
        {head != null && <line x1={head} x2={head} y1={-4} y2={height + 4} className={s.scoreHead} vectorEffect="non-scaling-stroke" />}
      </svg>
      {labels?.length ? (
        <div className={s.scoreLabels}>
          {shownLabels(labels, starts).map((i) => <span key={i} style={{ left: `${(starts[i]! / width) * 100}%` }}>{labels[i]}</span>)}
        </div>
      ) : null}
    </div>
  )
}

/**
 * The numerals that fit: one too close to the last shown is left out, so two never run together ("VIIIX" for VIII
 * and IX on a phone, 26 December 2026). Measured on the narrowest column, about a pixel a unit, a numeral's letter
 * about 7.5 px; the first and the last always show.
 */
export function shownLabels(labels: readonly string[], starts: readonly (number | null | undefined)[]): number[] {
  const out: number[] = []
  const room = (l: string) => l.length * 7.5 + 8
  for (let i = 0; i < labels.length; i++) {
    const at = starts[i]
    if (at == null) continue
    const prev = out[out.length - 1]
    if (prev === undefined || at - starts[prev]! >= room(labels[prev])) { out.push(i); continue }
    // The last numeral says how many there are: it takes the place of the one before it.
    if (i === labels.length - 1 && out.length > 1) { out.pop(); const before = out[out.length - 1]; if (at - starts[before]! >= room(labels[before])) out.push(i) }
  }
  return out
}
