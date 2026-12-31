import { useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { Leds } from './bits'
import { useLook } from './look'

/** `needs`: the colour for what needs you. `second` and `third` are the same light, turned down. */
export type Tone = 'second' | 'third' | 'needs'
export interface Level {
  id: string
  name: string
  n: number
  /** Said aloud after the name, where the number alone isn't enough: "8 books". */
  aloud?: string
  tone?: Tone
  /** How many of them carry your own hand: their lights are in its colour, and `says` stands beside the number. */
  mine?: { n: number; says: string }
  /** A few quiet words beside the number. */
  note?: string
  /** Shown for the number: "12 of 61". */
  shown?: string
  /** How much of its own line is lit, where each line has its own whole. */
  part?: number
  /** What comes after that part, turned down: read, and then what waits. */
  then?: number
  /** A line of its own under the lights. */
  under?: string
}
/**
 * How many there are of each, as lines of lights under a name and a number. The longest line is full and the others are
 * measured against it. A press leads to them (`go`), or opens them right there (`inside`).
 */
export function Levels({ of, most, wide, on, go, inside }: { of: readonly Level[]; /** What a full line stands for, when it isn't the largest here. */ most?: number; /** Two side by side, where there is room. */ wide?: boolean; /** The one that is chosen, where a press chooses. */ on?: string } & ({ go: (id: string) => void; inside?: undefined } | { go?: undefined; inside: (id: string) => ReactNode })) {
  const styles = useLook()
  const full = Math.max(1, most ?? 0, ...of.map((x) => x.n))
  return <ul className={styles.levels} data-wide={wide || undefined}>{of.map((x) => <Line key={x.id} x={x} full={full} on={on === undefined ? undefined : on === x.id} go={go} inside={inside} />)}</ul>
}
function Line({ x, full, on, go, inside }: { x: Level; full: number; on?: boolean; go?: (id: string) => void; inside?: (id: string) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <li data-level={x.id}>
      <button type="button" aria-pressed={on} aria-expanded={inside && open} aria-controls={inside && open ? id : undefined} aria-label={[x.name, x.aloud ?? x.shown ?? x.n, x.note, x.under, x.mine?.n && x.mine.says].filter(Boolean).join(', ')} onClick={() => (inside ? setOpen(!open) : go!(x.id))}>
        <span>{x.name}{inside && <ChevronDown size={16} aria-hidden />}</span>
        <span>{!!x.mine?.n && <em>{x.mine.says}</em>}{x.note && <small>{x.note}</small>}<strong>{x.shown ?? x.n}</strong></span>
        <Leds part={x.part ?? x.n / full} mine={(x.mine?.n ?? 0) / full} then={x.then} tone={x.tone} />
        {x.under && <small data-under="">{x.under}</small>}
      </button>
      {inside && open && <div id={id}>{inside(x.id)}</div>}
    </li>
  )
}
