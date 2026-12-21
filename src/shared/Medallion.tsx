import { useId, type ReactNode } from 'react'
import styles from './medallion.module.css'

export type Ground = readonly [light: string, dark: string]

interface MedallionProps {
  ground: Ground
  /** Set in a line of words, before them (or after): sized and spaced to the text. */
  inline?: boolean | 'after'
  className?: string
  children: ReactNode
  'data-avatar'?: string
  'data-emblem'?: string
}

/** The round ground a drawn picture stands on, lit from the upper left: KeyPath's avatars and emblems, WhereItWent's Nora. Art is drawn on 100 × 100; it is `1em` across. */
export function Medallion({ ground, inline, className, children, ...data }: MedallionProps) {
  const id = useId()
  return (
    <svg className={inline ? `${styles.inline} ${className ?? ''}` : className} data-after={inline === 'after' || undefined} viewBox="0 0 100 100" width="1em" height="1em" aria-hidden focusable="false" {...data}>
      <defs>
        <radialGradient id={`${id}g`} cx="0.35" cy="0.25" r="0.9">
          <stop offset="0" stopColor={ground[0]} />
          <stop offset="1" stopColor={ground[1]} />
        </radialGradient>
        <linearGradient id={`${id}l`} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.2" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#0b0d24" stopOpacity="0.28" />
        </linearGradient>
        <clipPath id={`${id}c`}>
          <circle cx="50" cy="50" r="50" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="100" height="100" fill={`url(#${id}g)`} />
        {children}
        <rect width="100" height="100" fill={`url(#${id}l)`} />
      </g>
      <circle cx="50" cy="50" r="49" fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="2" />
    </svg>
  )
}
