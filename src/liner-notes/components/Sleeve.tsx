import { useEffect, useState, type ReactElement } from 'react'
import { hash } from '../../shared/notionFiles'
import { useNotes } from '../app/state'
import type { Album } from '../domain'
import styles from '../styles/ui.module.css'

const INK = 'var(--sleeve-ink)'
const CARD = 'var(--sleeve-card)'
const HALF = 'var(--sleeve-half)'
const steps = (n: number) => Array.from({ length: n }, (_, i) => i)
type Draw = (r: (n: number) => number, ink: string, card: string) => ReactElement

/** Eight plain designs, printed in black: what a label with no money for a photograph would do. */
const DESIGNS: Draw[] = [
  // Ripples from a point off the middle
  (r, ink) => { const [x, y] = [25 + r(50), 25 + r(50)]; return <g fill="none" stroke={ink}>{steps(11).map((i) => <circle key={i} cx={x} cy={y} r={4 + i * 9} strokeWidth={i % 3 === 0 ? 4 : 1.2} />)}</g> },
  // A horizon, closing up
  (r, ink) => { const from = 14 + r(26); return <g fill={ink}>{steps(12).map((i) => { const y = from + i * i * 0.62; return y < 100 ? <rect key={i} x="0" y={y} width="100" height={0.8 + i * 0.42} /> : null })}<circle cx={24 + r(52)} cy={from - 1} r="9" /></g> },
  // Two discs, one behind the other
  (r, ink, card) => { const [a, big, turn] = [30 + r(40), 18 + r(18), r(360)]; const at = (deg: number, d: number) => [50 + d * Math.cos((deg * Math.PI) / 180), 50 + d * Math.sin((deg * Math.PI) / 180)]; const [[x, y], [u, v]] = [at(turn, 18), at(turn + 180, 16)]; return <g><circle cx={x} cy={y} r={a / 2 + 4} fill={HALF} /><circle cx={u} cy={v} r={big} fill={ink} /><circle cx={u} cy={v} r="2.6" fill={card} /></g> },
  // Dots that swell
  (r, ink) => { const p = r(6); return <g fill={ink}>{steps(81).map((i) => { const [c, q] = [i % 9, Math.floor(i / 9)]; return <circle key={i} cx={10 + c * 10} cy={10 + q * 10} r={(1 + 3.4 * Math.abs(Math.sin((c + p) * 0.45) * Math.cos((q - p) * 0.35))).toFixed(2)} /> })}</g> },
  // Slats, with a window
  (r, ink, card) => { const x = 18 + r(40); return <g><g fill={ink}>{steps(13).map((i) => <rect key={i} x={i * 8} y="0" width={1.5 + ((i * 5 + r(3)) % 5)} height="100" />)}</g><rect x={x} y={20 + r(34)} width="28" height="28" fill={card} stroke={ink} strokeWidth="2" /></g> },
  // A sea
  (r, ink) => { const [f, p] = [0.09 + r(6) / 100, r(6)]; return <g fill="none" stroke={ink} strokeWidth="1.7">{steps(13).map((i) => <path key={i} d={`M0 ${(12 + i * 6.6).toFixed(1)} ${steps(26).map((k) => `L${k * 4} ${(12 + i * 6.6 + Math.sin(k * 4 * f + p + i * 0.5) * (1 + i * 0.42)).toFixed(1)}`).join(' ')}`} />)}</g> },
  // Tiles of quarter circles
  (r, ink) => <g>{steps(16).map((i) => { const [x, y] = [(i % 4) * 25, Math.floor(i / 4) * 25]; const turn = r(4); const fill = r(3) ? ink : HALF; return <path key={i} d="M0 0H25A25 25 0 0 1 0 25Z" fill={fill} transform={`translate(${x} ${y}) rotate(${turn * 90} 12.5 12.5)`} /> })}</g>,
  // Squares, turning
  (r, ink) => { const t = 4 + r(7); return <g fill="none" stroke={ink} strokeWidth="1.5">{steps(9).map((i) => <rect key={i} x={12 + i * 4.4} y={12 + i * 4.4} width={76 - i * 8.8} height={76 - i * 8.8} transform={`rotate(${i * t} 50 50)`} />)}</g> },
]

export function DrawnSleeve({ artist, title }: { artist: string; title: string }) {
  // The artist gives the design and the title its particulars, so a shelf by one name looks like one.
  const seed = parseInt(hash(title), 36)
  const design = parseInt(hash(artist || title), 36) % DESIGNS.length
  // One throw after another, always the same for the same title.
  let h = seed
  const r = (n: number) => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return (h >>> 0) % n }
  const dark = seed % 3 === 0
  const [ink, card] = dark ? [CARD, INK] : [INK, CARD]
  return <svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill={card} />{DESIGNS[design](r, ink, card)}</svg>
}

/** The cover, or a sleeve drawn for it until there is one. */
export function Sleeve({ album }: { album: Album }) {
  const { coverOf } = useNotes()
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let here = true
    setUrl(null)
    void coverOf(album).then((u) => { if (here) setUrl(u) })
    return () => { here = false }
    // A new reading may bring a new picture: the facts change with it.
  }, [album.id, album.lastSeen, album.notionId, album.hasCover, coverOf]) // eslint-disable-line react-hooks/exhaustive-deps
  return <span className={styles.sleeve}>{url ? <img src={url} alt="" onError={() => setUrl(null)} /> : <DrawnSleeve artist={album.artist} title={album.title} />}</span>
}
