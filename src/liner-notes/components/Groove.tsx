import type { Album, Track } from '../domain'
import { tierOf } from '../lib/quality'
import { useWidth } from './useWidth'
import styles from '../styles/ui.module.css'

export type Bar = { key: string; track?: Track; secs: number }
/** Tracks in order, with a gap where a number isn't there. */
export function bandsOf(a: Pick<Album, 'tracks' | 'missing'>): Bar[] {
  const typical = a.tracks.length ? a.tracks.reduce((s, t) => s + t.secs, 0) / a.tracks.length : 200
  const place = (disc: number, no: number) => disc * 1000 + no
  const gaps = a.missing.map((m) => { const [d, n] = m.includes('-') ? m.split('-').map(Number) : [a.tracks[0]?.disc ?? 1, Number(m)]; return { at: place(d, n), bar: { key: `gap ${m}`, secs: typical } as Bar } })
  return [...a.tracks.map((t) => ({ at: place(t.disc, t.no ?? 999), bar: { key: t.file, track: t, secs: t.secs } as Bar })), ...gaps].sort((x, y) => x.at - y.at).map((x) => x.bar)
}
/** 96 kbps to 3,000 is a wide range: by its logarithm, or every MP3 would be the same stub beside a FLAC. */
export const level = (kbps: number) => Math.max(0.16, Math.min(1, 0.16 + (0.84 * Math.log(Math.max(kbps, 96) / 96)) / Math.log(3000 / 96)))

/** An album's levels: a bar a track, as long as it lasts and as tall as its bitrate. What isn't there is an empty outline. */
export function Groove({ album, tall = 84, chosen, choose }: { album: Pick<Album, 'tracks' | 'missing'>; tall?: number; chosen?: string | null; choose?: (file: string | null) => void }) {
  const [box, width] = useWidth<HTMLDivElement>(340)
  const bars = bandsOf(album)
  // A 40-minute track would leave the rest as hairlines.
  const share = (s: number) => Math.sqrt(Math.max(s, 20))
  const gap = bars.length > 40 ? 1 : 3
  const total = bars.reduce((s, b) => s + share(b.track?.cutFrom ?? b.secs), 0) || 1
  const room = Math.max(40, width - gap * (bars.length - 1))
  let x = 0
  return (
    <div ref={box} className={styles.groove}>
      <svg width={width} height={tall} aria-hidden="true">
        {bars.map((b) => {
          const w = Math.max(1, (share(b.track?.cutFrom ?? b.secs) / total) * room)
          const at = x
          const rx = Math.min(4, w / 2)
          x += w + gap
          if (!b.track) return <rect key={b.key} x={at + 0.75} y={tall * 0.3} width={Math.max(1, w - 1.5)} height={tall * 0.7 - 0.75} rx={rx} fill="none" stroke="var(--sticker)" strokeWidth="1.5" strokeDasharray="3 3" />
          const t = b.track
          const h = Math.max(6, Math.round(tall * level(t.kbps)))
          const there = t.cutFrom ? w * (t.secs / t.cutFrom) : w
          return (
            <g key={b.key} opacity={!chosen || chosen === t.file ? 1 : 0.35} onClick={() => choose?.(chosen === t.file ? null : t.file)}>
              <rect x={at} y="0" width={w} height={tall} fill="transparent" />
              <rect x={at} y={tall - h} width={there} height={h} rx={Math.min(rx, there / 2)} fill={tierOf(t) === 'low' ? 'var(--sticker)' : 'var(--lamp)'} />
              {t.cutFrom && <rect x={at + there + 0.75} y={tall - h + 0.75} width={Math.max(1, w - there - 1.5)} height={h - 1.5} rx={Math.min(rx, 2)} fill="none" stroke="var(--sticker)" strokeWidth="1.5" strokeDasharray="3 3" />}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
