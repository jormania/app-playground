import { useEffect, useMemo, useRef, useState } from 'react'
import type { Album } from '../domain'
import { openTroubles } from '../lib/checks'
import { byArtist } from '../lib/find'
import { albumTier, formatOf } from '../lib/quality'
import { list, plural } from '../lib/words'
import styles from '../styles/ui.module.css'

export function useWidth<T extends HTMLElement>(or: number) {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(or)
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const measure = () => { if (el.clientWidth) setWidth(el.clientWidth) }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

const TALL = 118
const FOOT = 20

/**
 * The whole player as one barcode: a bar an album, by artist, as wide as it has tracks and as black as it
 * is good. A bar that needs you runs on below the others, in the sticker's orange, the way a real code's
 * guard bars do. Slide along it to see what each one is.
 */
export function Barcode({ albums, twice, open }: { albums: Album[]; twice: Set<string>; open: (id: string) => void }) {
  const [box, width] = useWidth<HTMLDivElement>(360)
  const [at, setAt] = useState<number | null>(null)
  const sorted = useMemo(() => [...albums].sort(byArtist), [albums])
  const bars = useMemo(() => {
    // Between albums a hairline of card; between artists a wider one.
    const weight = (a: Album) => 1.1 + Math.min(a.tracks.length, 24) / 7
    const gap = (i: number) => (i === 0 ? 0 : sorted[i].category !== sorted[i - 1].category ? 6 : sorted[i].artist !== sorted[i - 1].artist ? 2.4 : 1)
    const total = sorted.reduce((s, a, i) => s + weight(a) + gap(i), 0) || 1
    const unit = Math.min(width / total, 9)
    let x = 0
    return sorted.map((a, i) => { x += gap(i) * unit; const w = weight(a) * unit; const bar = { a, x, w, tier: albumTier(a), open: openTroubles(a, twice) }; x += w; return bar })
  }, [sorted, twice, width])
  const end = bars.length ? bars.at(-1)!.x + bars.at(-1)!.w : 0
  const nearest = (clientX: number) => {
    const x = clientX - box.current!.getBoundingClientRect().left
    let best = 0
    bars.forEach((b, i) => { if (Math.abs(b.x + b.w / 2 - x) < Math.abs(bars[best].x + bars[best].w / 2 - x)) best = i })
    return best
  }
  const now = at === null ? null : bars[Math.min(at, bars.length - 1)]
  const words = (b: (typeof bars)[number]) => `${[b.a.artist, b.a.title].filter(Boolean).join(', ')}. ${formatOf(b.a.tracks)}, ${plural(b.a.tracks.length, 'track')}${b.open.length ? `. ${b.open.map((c) => c.detail).join('. ')}` : ''}`
  if (!bars.length) return null
  return (
    <div className={styles.barcode}>
      <div
        ref={box} className={styles.bars} role="slider" tabIndex={0} aria-label="Every album on the player" aria-valuemin={1} aria-valuemax={bars.length}
        aria-valuenow={(at ?? 0) + 1} aria-valuetext={words(now ?? bars[0])} style={{ height: TALL + FOOT }}
        onPointerDown={(e) => { if (e.pointerType !== 'mouse') setAt(nearest(e.clientX)) }}
        onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) setAt(nearest(e.clientX)) }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null) }}
        // A finger picks, and the line below opens; a mouse has already seen what it points at.
        onClick={(e) => { if ((e.nativeEvent as PointerEvent).pointerType === 'mouse') open(bars[nearest(e.clientX)].a.id) }}
        onKeyDown={(e) => {
          const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]
          if (step) { e.preventDefault(); setAt((i) => Math.max(0, Math.min(bars.length - 1, i === null ? 0 : i + step))) }
          if (e.key === 'Home') { e.preventDefault(); setAt(0) }
          if (e.key === 'End') { e.preventDefault(); setAt(bars.length - 1) }
          if (e.key === 'Enter' && now) open(now.a.id)
        }}
      >
        <svg width={Math.ceil(end)} height={TALL + FOOT} aria-hidden="true">
          {bars.map((b, i) => (
            <g key={b.a.id} opacity={at === null || at === i ? 1 : 0.32}>
              <rect x={b.x} y="0" width={b.w} height={TALL} fill={b.tier === 'low' ? 'var(--sticker)' : `var(--q-${b.tier})`} />
              {b.open.length > 0 && <rect x={b.x} y={TALL} width={b.w} height={FOOT} fill="var(--sticker)" />}
            </g>
          ))}
        </svg>
      </div>
      <div className={styles.under}>
        {now
          ? <button type="button" className={styles.scrubbed} onClick={() => open(now.a.id)}><b>{now.a.title}</b> <span>{now.a.artist}{now.a.year && `, ${now.a.year}`} · {formatOf(now.a.tracks)}</span>{now.open.length > 0 && <em>{list(now.open.map((c) => c.detail))}</em>}</button>
          : <p>Each bar is an album. The stronger its ink, the better the copy; <em>orange needs you</em>.</p>}
      </div>
    </div>
  )
}
