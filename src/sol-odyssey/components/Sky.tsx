import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

// A fixed scatter, so the sky doesn't change between two renders of the same page.
const FIELD = Array.from({ length: 46 }, (_, i) => {
  const a = (i * 137.508 + 23) % 360
  const b = (i * 89.31 + 11) % 100
  return { x: (a / 360) * 400, y: b * 2, r: i % 9 === 0 ? 0.8 : 0.45 }
})

/** The night sky: the one panel the app draws, in the light palettes too. It holds what matters
 *  most on a page (today's action, the forty-two days, a finished journey) and appears once. */
export function Sky({
  children,
  className,
  bare = false,
}: {
  children: ReactNode
  className?: string
  /** No scattered stars: for the chart, where a stray dot could be read as a day. */
  bare?: boolean
}) {
  return (
    <div className={cn('so-sky', className)}>
      {!bare && <svg className="so-sky-field" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" aria-hidden>
        {FIELD.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="currentColor" />
        ))}
      </svg>}
      {children}
    </div>
  )
}
