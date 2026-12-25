import type { ReactNode } from 'react'
import { useLook } from '../app/look'
import { roman } from '../domain/programmeStyle'
import s from '../styles/editorial.module.css'

/**
 * How a record page counts its sections (26 December 2026), one choice per page so none drifts:
 * - `arabic`: a sequence in time, the Journal's weeks and the threads (1, 2, 3).
 * - `roman`: the parts of one portrait, the Notebook's (I, II, III), as a programme's parts are.
 * - `letter`: an index, A to Z, the Library's composers and the words.
 */
export type Numbering = 'arabic' | 'roman' | 'letter'

/** The mark a section carries: a count for arabic and roman, the letter itself for an index. */
export function marginMark(numbering: Numbering, value: number | string): string {
  if (numbering === 'letter') return String(value)
  const n = Number(value)
  return numbering === 'roman' ? roman(n) : String(n)
}

/**
 * A section of a record page with its mark in the margin: set large in a narrow column, a line down to the next
 * section. The one component for the Journal, Library, Threads, Notebook and Words.
 *
 * Pages that had the margin before the stage look (the Journal, Words) pass `always`, and keep it in Classic; the
 * others take it only on the stage, and in Classic are drawn as they always were, with `classic` as their class.
 */
export function MarginSection({ numbering, value, word, label, id, classic, className, always = false, children }: {
  numbering: Numbering
  /** Absent when the section has no place to count (a Journal week before the journey's first). */
  value?: number | string
  /** A small word over the mark ("Week", "Thread"); none for a bare numeral or letter. */
  word?: string
  label?: string
  id?: string
  classic?: string
  className?: string
  always?: boolean
  children: ReactNode
}) {
  const look = useLook()
  if (look !== 'stage' && !always) return <section id={id} className={classic} aria-label={label}>{children}</section>
  return (
    <section id={id} className={`${s.journalWeek} ${className ?? ''}`} aria-label={label} data-numbering={numbering}>
      <div className={s.weekMark} aria-hidden="true">
        {word && value !== undefined && <span className={`${s.weekWord} ${word.length > 4 ? s.threadWord : ''}`}>{word}</span>}
        {value !== undefined && <span className={s.weekNum}>{marginMark(numbering, value)}</span>}
      </div>
      <div className={s.weekBody}>{children}</div>
    </section>
  )
}
