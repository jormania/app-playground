import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { ArrowRight } from 'lucide-react'
import { Fader, type Bar } from '../../collection/Fader'
import { useFlick } from '../../collection/flick'
import { useWidth } from '../../shared/useWidth'
import { dayWords, hours } from '../../shared/words'
import { lightBy, lightOf, useLights } from '../app/lights'
import { keepFor, recall } from '../app/nav'
import type { Book } from '../domain'
import { barOf, inARow, JUMPS, lastOf, opensAt, type OnShelf } from '../lib/row'
import { pagesOf, roundTime, secsFor, statusOf, tickedOff } from '../lib/shelf'
import { VERDICT_NAME } from '../store/schema'
import { Cover } from './Cover'
import { pick } from './jacket'
import { dress, spineWidth } from './Shelf'
import look from '../styles'
import styles from '../styles/shelf.module.css'

/** How far a book is still turned when it faces you: enough to see that it has a back. */
const TURN = 24
/** The ones you are reading all show their cover, wherever you are on the shelf: you go from one to another. */
const OUT = 0.86
const FINISHES = ['bands', 'label', 'ribs', 'foot', 'plain', 'double', 'dot'] as const
interface Size { w: number; h: number; d: number; /** It shows its cover also when it isn't in front. */ out?: boolean }

/** How far one is turned out, from 0 (its back to you, as on a shelf) to 1 (its face). */
const turned = (d: number) => { const o = Math.max(0, 1 - Math.abs(d)); return o * o * (3 - 2 * o) }
/** Where each book near the front stands. It takes the room it needs as it turns, and its neighbours make way. */
export function stand(sizes: Size[], pos: number, from: number, to: number): Map<number, string> {
  const it = (i: number) => {
    const { w, d, out } = sizes[i]
    const front = turned(i - pos)
    const o = out ? OUT + (1 - OUT) * front : front
    const angle = 90 - o * (90 - TURN)
    const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)]
    return { room: w * cos + d * sin + (out ? 0.12 + 0.18 * front : 0.3 * front) * w + 1.5, angle, z: -w / 2 + (o * w) / 2 + front * 34 }
  }
  const mid = Math.max(from, Math.min(to, Math.floor(pos)))
  const at = new Map([[mid, { x: 0, ...it(mid) }]])
  for (let i = mid + 1; i <= to; i++) { const me = it(i); const before = at.get(i - 1)!; at.set(i, { x: before.x + (before.room + me.room) / 2, ...me }) }
  for (let i = mid - 1; i >= from; i--) { const me = it(i); const after = at.get(i + 1)!; at.set(i, { x: after.x - (after.room + me.room) / 2, ...me }) }
  const part = pos - mid
  const shift = part ? (at.get(Math.min(to, mid + 1))!.x) * part : 0
  return new Map([...at].map(([i, p]) => [i, `translate3d(${(p.x - shift).toFixed(2)}px,0,${p.z.toFixed(2)}px) rotateY(${p.angle.toFixed(2)}deg)`]))
}

/** A book with a back, two boards and its place on the shelf. Its cover is only fetched once it is about to be turned. */
const Volume = memo(function Volume({ book: b, size, near, cloth, ink, shared }: { book: Book; size: Record<string, string>; near: boolean; cloth: string; ink: string; shared?: boolean }) {
  return (
    <span className={styles.volume} style={{ ...size, '--spine': cloth, '--on-spine': ink } as CSSProperties} data-status={statusOf(b)}>
      <span className={styles.board} />
      <i className={styles.ribbon} />
      <span className={styles.face}>{near && <Cover book={b} shared={shared} />}</span>
      <span className={styles.spine} data-finish={FINISHES[pick(`${b.author}${b.title}`, FINISHES.length)]}><i /></span>
    </span>
  )
}, (a, z) => a.book === z.book && a.near === z.near && a.cloth === z.cloth && a.ink === z.ink && a.size['--h'] === z.size['--h'] && a.size['--d'] === z.size['--d'])
/** The same book taken off the shelf: large, on its own page. As thick as it is long. */
export function Held({ book: b }: { book: Book }) {
  const colours = dress(b)
  return <div className={styles.held} aria-hidden="true"><Volume book={b} size={{ '--d': `calc(var(--w) * ${(spineWidth(pagesOf(b)) / 190).toFixed(3)})` }} near cloth={colours['--spine']} ink={colours['--on-spine']} shared /></div>
}
interface Standing { row: OnShelf[]; sizes: Size[]; /** The place of the first of them in the whole row. */ from?: number; at: number; refs?: RefObject<Map<number, HTMLElement>>; pressed?: (i: number) => void; still?: Map<number, string> }
/** The books themselves. They are moved by hand (`refs`), or stand where `still` says. */
export function Standing({ row, sizes, from = 0, at, refs, pressed, still }: Standing) {
  return row.map(({ book: b }, k) => {
    const [i, colours] = [from + k, dress(b)]
    const { w, h, d } = sizes[i]
    return (
      <div key={b.id} className={styles.place} ref={refs && ((el) => { if (el) refs.current.set(i, el); else refs.current.delete(i) })} style={{ width: w, height: h, marginLeft: -w / 2, transform: still?.get(i) }}
        data-front={i === at || undefined} title={i === at ? undefined : [b.title, b.author].filter(Boolean).join('\n')} onClick={pressed && (() => pressed(i))}>
        <Volume book={b} size={{ '--w': `${w}px`, '--h': `${h}px`, '--d': `${d}px` }} near={sizes[i].out || Math.abs(i - at) <= 2} cloth={colours['--spine']} ink={colours['--on-spine']} />
      </div>
    )
  })
}
export function sizeOf(b: Book, tall: number): Size {
  const h = Math.round(tall * (0.82 + pick(b.author + b.title, 7) * 0.03))
  return { h, w: Math.round((h * 2) / 3), d: Math.round(spineWidth(pagesOf(b)) * (0.3 + tall / 330)) }
}

/** What the one in front is to you, in a line. */
function standing(b: Book, of: OnShelf['of'], wpm: number, today: string, ticked: boolean) {
  const [secs, pages] = [secsFor(b, wpm, true), pagesOf(b)]
  const long = secs ? `about ${hours(roundTime(secs))}` : pages ? `${pages} pages` : ''
  const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1)
  if (of === 'reading') return [b.chapter ? `${b.chapter}, ${b.percent}% in` : `${b.percent}% in`, long && secs && `${cap(long)} left`]
  if (of === 'finished') return [b.finished && !ticked ? `Finished ${dayWords(b.finished, today)}` : 'Finished']
  if (of === 'dropped') return [b.percent ? `You gave up at ${b.percent}%` : 'You gave up on it']
  return [of === 'pile' ? 'On your pile' : 'Not started', cap(long)]
}

/**
 * Every book on the Kobo, standing in a row: what you've read at the left, what you are reading in the middle, what is to
 * come at the right. Drag it, press a book, or pull the knob under it, and the one in front turns to show its cover.
 * Under it a bar a book, as tall as the book is long and filled as far as you've read. Liner Notes' crate, for books.
 */
export function Bookshelf({ books, marked, wpm, today, open, seen, show }: { /** One picked further down the page: the shelf goes there too, also a second time. */ show?: { id: string }; books: Book[]; /** The ones you marked something in. */ marked: Set<string>; wpm: number; today: string; open: (id: string) => void; /** Which one is in front, once it stands still. */ seen?: (id: string) => void }) {
  const [box, width] = useWidth<HTMLDivElement>(360)
  const row = useMemo(() => inARow(books), [books])
  const ids = useMemo(() => row.map((x) => x.book.id), [row])
  const off = useMemo(() => tickedOff(books), [books])
  // The one you opened last on the Kobo. Where you left the shelf holds only until that is another book.
  const latest = ids[opensAt(row)]
  const [left] = useState(() => { const was = recall('front') as { id?: string; latest?: string } | undefined; return was?.latest === latest ? ids.indexOf(was?.id ?? '') : -1 })
  const [first] = useState(() => (left >= 0 ? left : opensAt(row)))
  const [roll] = useState(() => left < 0)
  const cards = useRef(new Map<number, HTMLElement>())
  // Asked with the width, not as the address bar comes and goes.
  const tall = useMemo(() => Math.round(Math.max(150, Math.min(width * 0.62, 330, window.innerHeight * (window.innerHeight < 520 ? 0.44 : 0.36)))), [width])
  const sizes = useMemo(() => row.map((x) => ({ ...sizeOf(x.book, tall), out: x.of === 'reading' })), [row, tall])
  /** From the first to the last that can be seen with this one in front. */
  const seenFrom = (at: number): [number, number] => {
    const far = width / 2 + tall * (settled ? 0.4 : 1.2)
    const room = (i: number) => (sizes[i].out ? sizes[i].w : sizes[i].d) + 1.5
    let [a, b] = [at, at]
    for (let x = 0; a > 0 && x < far; a--) x += room(a - 1)
    for (let x = 0; b < sizes.length - 1 && x < far; b++) x += room(b + 1)
    return [a, b]
  }
  const place = useCallback((pos: number) => {
    if (!sizes.length) return
    const keys = [...cards.current.keys()]
    if (!keys.length) return
    for (const [i, t] of stand(sizes, Math.max(0, Math.min(sizes.length - 1, pos)), Math.min(...keys), Math.max(...keys))) { const el = cards.current.get(i); if (el) el.style.transform = t }
  }, [sizes])
  const { at, settled, to, stage, hand, wasDragged } = useFlick({ ids, first, each: tall * 0.24, place, roll })
  const now = row[at]
  const lights = useLights()
  const id = now?.book.id
  useEffect(() => {
    // Not every book that goes past, however slowly the device lets it.
    if (!now || !settled) return undefined
    const t = setTimeout(() => { lightBy(now.book); keepFor('front', { id: now.book.id, latest }); seen?.(now.book.id) }, 130)
    return () => clearTimeout(t)
  }, [id, settled, lights, latest]) // eslint-disable-line react-hooks/exhaustive-deps
  const known = useRef(latest)
  useEffect(() => { if (known.current !== latest) { known.current = latest; to(ids.indexOf(latest)) } }, [latest]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const i = show ? ids.indexOf(show.id) : -1; if (i >= 0) to(i) }, [show]) // eslint-disable-line react-hooks/exhaustive-deps
  const bars = useMemo(() => row.map(({ book: b, of }, i): Bar => {
    const l = lightOf(b)
    return { id: b.id, tall: barOf(b), part: of === 'finished' ? 1 : b.percent / 100, colour: `oklch(var(--bar-l) ${l.c.toFixed(3)} ${l.h.toFixed(0)})`, mark: marked.has(b.id) ? 'var(--pencil)' : undefined, gap: i && row[i - 1].of !== of ? 2 : 0 }
  }), [row, marked, lights]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!now) return null
  const [from, until] = seenFrom(at)
  const b = now.book
  const lines = standing(b, now.of, wpm, today, off.has(b.id)).filter(Boolean)
  const jumps = JUMPS.filter((j) => row.some((x) => x.of === j.of))
  return (
    <div className={styles.shelf} style={{ '--tall': `${tall}px` } as CSSProperties}>
      <div ref={box} className={styles.stage}>
        <div ref={stage} className={styles.floor} aria-hidden="true" data-settled={settled || undefined} {...hand}>
          <Standing row={row.slice(from, until + 1)} sizes={sizes} from={from} at={at} refs={cards} pressed={(i) => { if (wasDragged()) return; if (i === at) open(b.id); else to(i) }} />
        </div>
      </div>
      <button type="button" className={look.caption} onClick={() => open(b.id)} data-book={b.id}>
        <b>{b.title}</b>
        {b.author && <span>{b.author.split(', ')[0]}</span>}
        <span>{lines.join('. ')}{now.of === 'finished' && b.mine.verdict && <>. <i>{VERDICT_NAME[b.mine.verdict]}</i></>}{'\u00a0'}<ArrowRight size={16} aria-hidden /></span>
      </button>
      <Fader bars={bars} at={at} to={to} open={() => open(b.id)} label="Every book on the Kobo" says={`${[b.title, b.author].filter(Boolean).join(', ')}. ${lines.join('. ')}`} />
      {jumps.length > 1 && <div className={styles.jumps} role="group" aria-label="Go to">{jumps.map((j) => <button key={j.of} type="button" aria-pressed={now.of === j.of} onClick={() => to(j.of === 'finished' ? lastOf(row, j.of) : j.of === 'reading' ? opensAt(row) : row.findIndex((x) => x.of === j.of))}>{j.name}</button>)}</div>}
    </div>
  )
}
