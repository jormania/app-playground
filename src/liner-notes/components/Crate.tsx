import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Fader, type Bar } from '../../collection/Fader'
import { useFlick } from '../../collection/flick'
import type { Album } from '../domain'
import { light, lightOf, useLights } from '../app/lights'
import { keepFor, recall } from '../app/nav'
import { openTroubles } from '../lib/checks'
import { byArtist } from '../lib/find'
import { formatOf, meanKbps } from '../lib/quality'
import { list, plural } from '../lib/words'
import { level } from './Groove'
import { Slipped } from './Record'
import { Sleeve } from './Sleeve'
import { useWidth } from './useWidth'
import look from '../styles'
import styles from '../styles/stage.module.css'

const EACH_SIDE = 6

/** Where a sleeve stands, by how far it is from the front. */
export function stand(d: number, size: number): { transform: string; opacity: number; zIndex: number } {
  const a = Math.abs(d)
  const near = Math.min(a, 1)
  const s = Math.sign(d)
  const x = s * (near * size * 0.98 + Math.max(0, a - 1) * size * 0.3)
  const z = -near * size * 0.42 - Math.max(0, a - 1) * size * 0.07
  return { transform: `translate3d(${x.toFixed(1)}px,0,${z.toFixed(1)}px) rotateY(${(-s * near * 56).toFixed(2)}deg)`, opacity: Math.max(0, Math.min(1, EACH_SIDE + 0.4 - a)), zIndex: 100 - Math.round(a * 10) }
}

/**
 * The whole player as a crate to flick through. Drag it, press a sleeve, or pull the fader under it: a bar an album,
 * by artist, as tall as the copy is good and in its cover's own colour. The one in front lights the room.
 */
export function Crate({ albums, twice, today, open }: { albums: Album[]; twice: Set<string>; today: string; open: (id: string) => void }) {
  const [box, width] = useWidth<HTMLDivElement>(360)
  const sorted = useMemo(() => [...albums].sort(byArtist), [albums])
  // The one you left it at; on a new visit another each day, so that the crate isn't always open at the letter A.
  const [first] = useState(() => { const i = sorted.findIndex((a) => a.id === recall('front')); return i >= 0 ? i : [...today].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % Math.max(1, sorted.length) })
  const [roll] = useState(() => !recall('front'))
  const cards = useRef(new Map<number, HTMLElement>())
  // A phone on its side is low: the sleeve, its name and the menu should all be in view. Asked with the width, not as the address bar comes and goes.
  const size = useMemo(() => Math.round(Math.max(150, Math.min(width * 0.54, 340, window.innerHeight < 520 ? window.innerHeight * 0.42 : 340), Math.min(172, window.innerHeight * 0.42))), [width])
  const place = useCallback((pos: number) => { for (const [i, el] of cards.current) { const s = stand(i - pos, size); Object.assign(el.style, s, { zIndex: String(s.zIndex) }) } }, [size])
  const ids = useMemo(() => sorted.map((a) => a.id), [sorted])
  const { at, settled, to, stage, hand, wasDragged } = useFlick({ ids, first, each: size * 0.42, place, roll })

  const now = sorted[at]
  const lights = useLights()
  useEffect(() => {
    if (!now) return undefined
    // Not every sleeve that flies past.
    const t = setTimeout(() => { light(lightOf(now)); keepFor('front', now.id) }, 130)
    return () => clearTimeout(t)
  }, [now, lights])

  const troubles = useMemo(() => new Map(sorted.map((a) => [a.id, openTroubles(a, twice)])), [sorted, twice])
  const bars = useMemo(() => sorted.map((a, i): Bar => {
    const [l, before] = [lightOf(a), sorted[i - 1]]
    return { id: a.id, tall: level(meanKbps(a.tracks)), colour: `oklch(var(--bar-l) ${l.c.toFixed(3)} ${l.h.toFixed(0)})`, mark: troubles.get(a.id)!.length ? 'var(--sticker)' : undefined, gap: !before ? 0 : a.category !== before.category ? 2 : a.artist !== before.artist ? 0.7 : 0 }
  }), [sorted, troubles, lights]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!now) return null
  const wrong = troubles.get(now.id)!
  const shown = sorted.slice(Math.max(0, at - EACH_SIDE), at + EACH_SIDE + 1)
  return (
    <div className={styles.crate} style={{ '--size': `${size}px` } as React.CSSProperties}>
      <div ref={box} className={styles.stage}>
        <div ref={stage} className={styles.floor} aria-hidden="true" {...hand}>
          {shown.map((a) => {
            const i = sorted.indexOf(a)
            return (
              <div key={a.id} ref={(el) => { if (el) cards.current.set(i, el); else cards.current.delete(i) }} className={styles.card} data-front={(i === at && settled) || undefined}
                onClick={() => { if (wasDragged()) return; if (i === at) open(a.id); else to(i) }}>
                {i === at && <Slipped><Sleeve album={a} /></Slipped>}
                <Sleeve album={a} />
              </div>
            )
          })}
        </div>
      </div>
      <button type="button" className={look.caption} onClick={() => open(now.id)}>
        <b>{now.title}</b>
        <span>{[now.artist, now.year].filter(Boolean).join(', ')}</span>
        <span>{formatOf(now.tracks)}{'\u00a0'}<ArrowRight size={16} aria-hidden /></span>
        {wrong.length > 0 && <em>{list(wrong.map((c) => c.detail))}</em>}
      </button>
      <Fader bars={bars} at={at} to={to} open={() => open(now.id)} label="Every album on the player"
        says={`${[now.artist, now.title].filter(Boolean).join(', ')}. ${formatOf(now.tracks)}, ${plural(now.tracks.length, 'track')}${wrong.length ? `. ${wrong.map((c) => c.detail).join('. ')}` : ''}`} />
    </div>
  )
}
