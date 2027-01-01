import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowRight } from 'lucide-react'
import { Fader, type Bar } from '../../collection/Fader'
import { useFlick } from '../../collection/flick'
import { dayWords } from '../../shared/words'
import { useWidth } from '../../shared/useWidth'
import { colourOf, lightBy, useLights } from '../app/lights'
import { keepFor, recall } from '../app/nav'
import { latestFirst, standing, type Item } from '../lib/view'
import { Poster } from './Poster'
import look from '../styles'
import styles from '../styles/stage.module.css'

const EACH_SIDE = 5
/** As far back as the row goes, and how much of what waits stands after it. The rest is under Titles. */
const [BACK, AHEAD] = [60, 20]

/** Where a poster stands, by how far it is from the front: the one in front in the light, the others flat beside it and further off. */
export function stand(d: number, size: number): { transform: string; opacity: string; zIndex: string } {
  const a = Math.abs(d)
  const near = Math.min(a, 1)
  const x = Math.sign(d) * (near * size * 1.02 + Math.max(0, a - 1) * size * 0.74)
  return { transform: `translate3d(${x.toFixed(1)}px,${(near * size * 0.06).toFixed(1)}px,0) scale(${(1 - near * 0.3).toFixed(3)})`, opacity: Math.max(0, Math.min(1, 1 - near * 0.3 - Math.max(0, a - 1) * 0.13)).toFixed(2), zIndex: String(100 - Math.round(a * 10)) }
}
/** What you watched, as it came, the latest in front; after it, what waits in your library at Stremio, the newest first. */
export function inARow(items: Item[]): { row: Item[]; now: number } {
  const seen = items.filter((i) => i.last && i.state !== 'dropped').sort(latestFirst).slice(0, BACK).reverse()
  const waits = items.filter((i) => i.state === 'waiting' && i.t.stremio?.library).sort((a, b) => (b.t.stremio!.added ?? '').localeCompare(a.t.stremio!.added ?? '')).slice(0, AHEAD)
  return { row: [...seen, ...waits], now: Math.max(0, seen.length - 1) }
}
const tall = (i: Item) => (i.viewings.length ? Math.min(1, 0.34 + Math.log2(1 + i.viewings.length) * 0.13) : 0.26)

/** Liner Notes' crate, for films and series: posters to flick through, and under them a bar each, as tall as you spent evenings on it and filled as far as you got. */
export function Reel({ items, today, open }: { items: Item[]; today: string; open: (id: string) => void }) {
  const [box, width] = useWidth<HTMLDivElement>(360)
  const { row, now: latest } = useMemo(() => inARow(items), [items])
  const ids = useMemo(() => row.map((i) => i.t.id), [row])
  const newest = ids[latest]
  // Where you left it, until you have watched something else.
  const [left] = useState(() => { const was = recall('front') as { id?: string; newest?: string } | undefined; return was?.newest === newest ? ids.indexOf(was?.id ?? '') : -1 })
  const cards = useRef(new Map<number, HTMLElement>())
  const size = useMemo(() => Math.round(Math.max(118, Math.min(width * 0.44, 232, window.innerHeight * (window.innerHeight < 520 ? 0.36 : 0.27)))), [width])
  const place = useCallback((pos: number) => { for (const [i, el] of cards.current) Object.assign(el.style, stand(i - pos, size)) }, [size])
  const { at, settled, to, stage, hand, wasDragged } = useFlick({ ids, first: left >= 0 ? left : latest, each: size * 0.6, place, roll: left < 0 })
  const now = row[at]
  const lights = useLights()
  const id = now?.t.id
  useEffect(() => {
    if (!now || !settled) return undefined
    const t = setTimeout(() => { lightBy(now.t); keepFor('front', { id: now.t.id, newest }) }, 130)
    return () => clearTimeout(t)
  }, [id, settled, lights, newest]) // eslint-disable-line react-hooks/exhaustive-deps
  const bars = useMemo(() => row.map((i, n): Bar => ({ id: i.t.id, tall: tall(i), part: i.state === 'waiting' ? 0 : i.part ?? 1, colour: colourOf(i.t), mark: i.missing.length ? 'var(--sticker)' : undefined, gap: n && i.state === 'waiting' && row[n - 1].last ? 2 : 0 })), [row, lights]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!now) return null
  const from = Math.max(0, at - EACH_SIDE)
  const when = now.last ? `${now.t.kind === 'film' ? 'Watched' : 'Last watched'} ${dayWords(now.last, today)}` : 'On your list at Stremio'
  const gone = now.missing.length ? `${now.missing.length === 1 ? 'One episode is' : `${now.missing.length} episodes are`} missing` : ''
  const line = [now.t.kind === 'series' && now.last && standing(now), when].filter(Boolean).join('. ')
  return (
    <div className={styles.reel} style={{ '--size': `${size}px` } as CSSProperties}>
      <div ref={box} className={styles.stage}>
        <div ref={stage} className={styles.floor} aria-hidden="true" {...hand}>
          {row.slice(from, at + EACH_SIDE + 1).map((x, k) => {
            const i = from + k
            return <div key={x.t.id} ref={(el) => { if (el) cards.current.set(i, el); else cards.current.delete(i) }} className={styles.card} data-front={(i === at && settled) || undefined} onClick={() => { if (wasDragged()) return; if (i === at) open(x.t.id); else to(i) }}><Poster title={x.t} /></div>
          })}
        </div>
      </div>
      <button type="button" className={look.caption} onClick={() => open(now.t.id)} data-title={now.t.id}>
        <b>{now.t.title}</b>
        <span>{[now.t.kind === 'film' ? 'Film' : 'Series', now.t.year].filter(Boolean).join(', ')}</span>
        <span>{line}{'\u00a0'}<ArrowRight size={16} aria-hidden /></span>
        {gone && <em>{gone}</em>}
      </button>
      <Fader bars={bars} at={at} to={to} open={() => open(now.t.id)} label="What you watched, and what waits" says={[now.t.title, line, gone].filter(Boolean).join('. ')} />
    </div>
  )
}
