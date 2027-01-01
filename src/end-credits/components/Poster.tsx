import { useState, type CSSProperties, type ReactElement } from 'react'
import { seen } from '../app/lights'
import type { Title } from '../domain'
import { inksOf, pick, type Inks } from './inks'
import styles from '../styles/objects.module.css'

const SHAPES: ((r: (n: number) => number, i: Inks) => ReactElement)[] = [
  // A moon over a horizon
  (r, { ink, spot }) => <><circle cx={25 + r(50)} cy={30 + r(18)} r={13 + r(9)} fill={spot} /><rect y="78" width="100" height="22" fill={ink} opacity="0.16" /></>,
  // Light falling from a corner
  (r, { ink, spot }) => { const x = r(2) ? 0 : 100; return <><path d={`M${x} 0 L${20 + r(20)} 100 L${62 + r(20)} 100 Z`} fill={ink} opacity="0.2" /><circle cx={x} cy="0" r="15" fill={spot} /></> },
  // Two who stand apart
  (r, { ink, spot }) => { const [a, b] = [18 + r(18), 62 + r(18)]; return <><rect x={a} y={34 + r(10)} width="9" height="60" rx="4.5" fill={ink} /><rect x={b} y={44 + r(10)} width="9" height="60" rx="4.5" fill={spot} /></> },
  // A window at night
  (r, { ink, spot }) => { const [x, y] = [18 + r(38), 18 + r(24)]; return <><rect x={x} y={y} width="26" height="34" fill={spot} /><path d={`M${x + 13} ${y}v34M${x} ${y + 17}h26`} stroke={ink} strokeWidth="1.6" opacity="0.7" /></> },
  // A road
  (r, { ink, spot }) => { const x = 34 + r(32); return <><path d={`M${x} 34 L8 100 H92 Z`} fill={ink} opacity="0.2" /><path d={`M${x} 42 L50 100`} stroke={spot} strokeWidth="2.6" strokeDasharray="7 6" /></> },
  // Rings in water
  (r, { ink, spot }) => { const [x, y] = [30 + r(40), 30 + r(30)]; return <g fill="none">{[8, 18, 28, 38, 48].map((n, i) => <circle key={n} cx={x} cy={y} r={n} stroke={i === 1 ? spot : ink} strokeWidth={i === 1 ? 4 : 1.2} opacity={i === 1 ? 1 : 0.55} />)}</g> },
]
/** The poster the app draws for a title without a picture, with its name on it. Its words are set by the width of the poster itself. */
export function Drawn({ title }: { title: string }) {
  const inks = inksOf(title)
  let n = 0
  const r = (of: number) => pick(`${title}${n++}`, of)
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length))
  const size = Math.min(title.length > 34 ? 9.5 : title.length > 24 ? 10.5 : title.length > 18 ? 12 : 15, 122 / longest)
  return (
    <span className={styles.drawn} style={{ '--paper': inks.paper, '--ink': inks.ink, '--size': `${size.toFixed(1)}cqw` } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">{SHAPES[pick(title, SHAPES.length)](r, inks)}</svg>
      <b>{title}</b>
    </span>
  )
}
/** Asked with its colours first, which only some hosts allow; once one has refused, no longer. */
let closed = false
/** The poster: the picture Stremio has for it, or a drawn one until there is, or where it won't load. */
export function Poster({ title: t, shared }: { title: Pick<Title, 'id' | 'title' | 'poster'>; /** The one that travels from page to page. */ shared?: boolean }) {
  const [tried, setTried] = useState({ url: t.poster, step: closed ? 1 : 0 })
  const step = tried.url === t.poster ? tried.step : closed ? 1 : 0
  return (
    <span className={styles.poster} data-poster={t.id} data-shared={shared || undefined}>
      <Drawn title={t.title} />
      {t.poster && step < 2 && <img key={step} src={t.poster} alt="" loading="lazy" decoding="async" draggable={false} referrerPolicy="no-referrer" crossOrigin={step === 0 ? 'anonymous' : undefined}
        onLoad={(e) => { e.currentTarget.dataset.here = ''; if (step === 0) seen(t.id, e.currentTarget); else closed = true }} onError={() => setTried({ url: t.poster, step: step + 1 })} />}
    </span>
  )
}
