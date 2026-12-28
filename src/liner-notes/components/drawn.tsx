import type { ReactElement } from 'react'
import { hash } from '../../shared/notionFiles'

/**
 * Sleeves the app draws for albums that have no picture: ten plain designs in fourteen sets of inks,
 * what a small label would print. The artist gives the design and the title its inks and particulars, so
 * a shelf by one name looks like a series. They are objects, so they look the same by day and by night.
 */
export interface Inks { paper: string; ink: string; spot: string }
const INKS: Inks[] = [
  { paper: '#e23f30', ink: '#17110f', spot: '#f6ead9' }, { paper: '#2342cf', ink: '#f4f0e6', spot: '#ffd23c' },
  { paper: '#0f6d57', ink: '#f1e8d2', spot: '#f4a9ba' }, { paper: '#f3c833', ink: '#1b1a18', spot: '#d93a2c' },
  { paper: '#2b1a4d', ink: '#ff93b4', spot: '#93d5ff' }, { paper: '#f3a8bb', ink: '#252f5e', spot: '#e3452f' },
  { paper: '#0e2033', ink: '#e7eef3', spot: '#3fbccf' }, { paper: '#8ccad9', ink: '#11232f', spot: '#f5f1e6' },
  { paper: '#ebe5d8', ink: '#17364f', spot: '#2f9e8f' }, { paper: '#5e1f3e', ink: '#f7dccb', spot: '#ecb64c' },
  { paper: '#c8d566', ink: '#1d2c22', spot: '#f6f4ea' }, { paper: '#7b5fdc', ink: '#fcf0e2', spot: '#191531' },
  { paper: '#131316', ink: '#f4f4f0', spot: '#7fe3bb' }, { paper: '#d8d6e8', ink: '#2a2550', spot: '#d64b86' },
]
type Draw = (r: (n: number) => number, i: Inks) => ReactElement
const steps = (n: number) => Array.from({ length: n }, (_, i) => i)

const DESIGNS: Draw[] = [
  // Ripples from a point off the middle
  (r, { ink, spot }) => { const [x, y] = [25 + r(50), 25 + r(50)]; return <g fill="none">{steps(11).map((i) => <circle key={i} cx={x} cy={y} r={4 + i * 9} stroke={i === 2 ? spot : ink} strokeWidth={i % 3 === 0 ? 4.5 : i === 2 ? 7 : 1.1} />)}</g> },
  // A horizon, closing up
  (r, { ink, spot }) => { const from = 34 + r(26); return <g><circle cx={24 + r(52)} cy={from - 2} r={15 + r(9)} fill={spot} /><rect x="0" y={from} width="100" height="100" fill={ink} opacity="0.14" /><g fill={ink}>{steps(12).map((i) => { const y = from + i * i * 0.62; return y < 100 ? <rect key={i} x="0" y={y} width="100" height={0.8 + i * 0.42} /> : null })}</g></g> },
  // Two discs, one behind the other
  (r, { ink, spot, paper }) => { const [a, big, turn] = [34 + r(40), 20 + r(16), r(360)]; const at = (deg: number, d: number) => [50 + d * Math.cos((deg * Math.PI) / 180), 50 + d * Math.sin((deg * Math.PI) / 180)]; const [[x, y], [u, v]] = [at(turn, 18), at(turn + 180, 16)]; return <g><circle cx={x} cy={y} r={a / 2 + 6} fill={spot} /><circle cx={u} cy={v} r={big} fill={ink} /><circle cx={u} cy={v} r="2.6" fill={paper} /></g> },
  // Dots that swell
  (r, { ink, spot }) => { const [p, one] = [r(6), r(81)]; return <g>{steps(81).map((i) => { const [c, q] = [i % 9, Math.floor(i / 9)]; return <circle key={i} fill={i === one ? spot : ink} cx={10 + c * 10} cy={10 + q * 10} r={(i === one ? 5.4 : 1 + 3.7 * Math.abs(Math.sin((c + p) * 0.45) * Math.cos((q - p) * 0.35))).toFixed(2)} /> })}</g> },
  // Slats, with a window
  (r, { ink, spot }) => { const [x, y] = [16 + r(40), 18 + r(34)]; return <g><g fill={ink}>{steps(13).map((i) => <rect key={i} x={i * 8} y="0" width={1.5 + ((i * 5 + r(3)) % 5)} height="100" />)}</g><rect x={x} y={y} width="30" height="30" fill={spot} /></g> },
  // A sea
  (r, { ink, spot }) => { const [f, p] = [0.09 + r(6) / 100, r(6)]; return <g fill="none" stroke={ink} strokeWidth="1.8"><circle cx={24 + r(52)} cy="22" r="12" fill={spot} stroke="none" />{steps(12).map((i) => <path key={i} d={`M0 ${(26 + i * 6.2).toFixed(1)} ${steps(26).map((k) => `L${k * 4} ${(26 + i * 6.2 + Math.sin(k * 4 * f + p + i * 0.5) * (1 + i * 0.42)).toFixed(1)}`).join(' ')}`} />)}</g> },
  // Tiles of quarter circles
  (r, { ink, spot }) => <g>{steps(16).map((i) => { const [x, y] = [(i % 4) * 25, Math.floor(i / 4) * 25]; const turn = r(4); const fill = r(3) ? ink : spot; return <path key={i} d="M0 0H25A25 25 0 0 1 0 25Z" fill={fill} transform={`translate(${x} ${y}) rotate(${turn * 90} 12.5 12.5)`} /> })}</g>,
  // Squares, turning
  (r, { ink, spot }) => { const t = 4 + r(7); return <g fill="none" stroke={ink} strokeWidth="1.7">{steps(9).map((i) => <rect key={i} x={12 + i * 4.4} y={12 + i * 4.4} width={76 - i * 8.8} height={76 - i * 8.8} fill={i === 8 ? spot : 'none'} transform={`rotate(${i * t} 50 50)`} />)}</g> },
  // Three bands and a sun between them
  (r, { ink, spot }) => { const y = 20 + r(30); return <g><rect x="0" y={y} width="100" height="14" fill={ink} /><rect x="0" y={y + 20} width="100" height="9" fill={ink} /><rect x="0" y={y + 34} width="100" height="4" fill={ink} /><path d={`M${30 + r(20)} ${y} a22 22 0 0 1 44 0Z`} fill={spot} /></g> },
  // A fan of rays
  (r, { ink, spot }) => { const [x, n] = [r(2) ? 0 : 100, 9 + r(4)]; return <g>{steps(n).map((i) => { const [a, b] = [(i / n) * 90, ((i + 0.52) / n) * 90].map((d) => (d * Math.PI) / 180); const s = x ? -1 : 1; return <path key={i} fill={i === 3 ? spot : ink} d={`M${x} 100 L${x + s * 150 * Math.cos(a)} ${100 - 150 * Math.sin(a)} L${x + s * 150 * Math.cos(b)} ${100 - 150 * Math.sin(b)}Z`} /> })}</g> },
]
const seedOf = (s: string) => parseInt(hash(s), 36)
export const inksOf = (artist: string, title: string): Inks => INKS[seedOf(`${title} ${artist}`) % INKS.length]

export function DrawnSleeve({ artist, title }: { artist: string; title: string }) {
  const design = seedOf(artist || title) % DESIGNS.length
  const inks = inksOf(artist, title)
  // One throw after another, always the same for the same title.
  let h = seedOf(title)
  const r = (n: number) => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return (h >>> 0) % n }
  return <svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill={inks.paper} />{DESIGNS[design](r, inks)}</svg>
}
