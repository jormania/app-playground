import type { ReactNode } from 'react'
import { CYCLE_DAYS } from '../lib/charter'
import { Star } from './Star'

// The pieces every screen is set from (DESIGN.md, "The page"): order comes from type, space and
// hairlines. A box means one of three things only: the sky, the companion, or something private.

/** The top of a page: where you are, then what this is. */
export function PageHead({ label, title, children }: { label?: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <header className="so-head">
      {label && <p className="so-label so-label-accent">{label}</p>}
      <h2>{title}</h2>
      {children && <div className="so-lede">{children}</div>}
    </header>
  )
}

/** The voyage as a graduated scale: forty-two divisions, a long one at each week, inked as far as
 *  you've come, with the star at today. Decorative; the page always says the day in words. */
export function CourseScale({ day }: { day: number }) {
  const at = Math.min(Math.max(day, 0), CYCLE_DAYS)
  const x = (d: number) => 6 + (d / CYCLE_DAYS) * 588
  return (
    <svg className="so-scale" viewBox="0 0 600 40" aria-hidden>
      <line x1={x(0)} x2={x(CYCLE_DAYS)} y1="28" y2="28" className="ahead" />
      <line x1={x(0)} x2={x(at)} y1="28" y2="28" className="behind" />
      {Array.from({ length: CYCLE_DAYS + 1 }, (_, d) => (
        <line key={d} x1={x(d)} x2={x(d)} y1={d % 7 === 0 ? 12 : 20} y2="28" className={d <= at ? 'behind' : 'ahead'} />
      ))}
      <path className="here" transform={`translate(${x(at) - 12} 16) scale(1.333)`} d="M9 0 10.5 7.5 18 9 10.5 10.5 9 18 7.5 10.5 0 9 7.5 7.5Z" />
    </svg>
  )
}

/** A part of a page. Numbered only where the order is real: the five questions, the harvest. */
export function Part({
  title,
  n,
  aside,
  children,
  onTitleClick,
}: {
  title: ReactNode
  n?: number
  aside?: ReactNode
  children: ReactNode
  onTitleClick?: () => void
}) {
  return (
    <section className="so-part">
      <h3 className="so-part-head" onClick={onTitleClick}>
        {n != null && <span className="so-part-n">{n}</span>}
        {title}
        {aside && <span className="so-part-aside">{aside}</span>}
      </h3>
      {children}
    </section>
  )
}

/** A ledger of what was written down: the name of a thing, then the thing. */
export function Ledger({ children }: { children: ReactNode }) {
  return <dl className="so-ledger">{children}</dl>
}

export function Entry({ label, value, always = false }: { label: string; value: string; always?: boolean }) {
  if (!value && !always) return null
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value || '—'}</dd>
    </div>
  )
}

/** The break between one journey and the next. */
export function StarRule() {
  return (
    <div className="so-star-rule" aria-hidden>
      <Star size={13} />
    </div>
  )
}

/** Something to know, with a coloured edge: amber when it needs care, green when it went well. */
export function Callout({
  tone = 'plain',
  role,
  children,
}: {
  tone?: 'plain' | 'caution' | 'success'
  role?: 'alert' | 'status'
  children: ReactNode
}) {
  return (
    <div className="so-callout" data-tone={tone} role={role}>
      {children}
    </div>
  )
}

export function Loading() {
  return (
    <p className="so-wait" role="status">
      Taking a bearing…
    </p>
  )
}

/** A row of choices where one is pressed. */
export function Choices<T extends string | number>({
  options,
  value,
  onChange,
  label,
  even = false,
}: {
  options: readonly { value: T; label: string }[]
  value: T | null
  onChange: (value: T) => void
  label: string
  /** Equal widths in one line, for a scale of numbers. */
  even?: boolean
}) {
  return (
    <div className="so-choices" data-even={even || undefined} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
