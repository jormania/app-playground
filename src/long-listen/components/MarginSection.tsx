import type { ReactNode } from 'react'
import { useLook } from '../app/look'
import s from '../styles/editorial.module.css'

/**
 * A section of a record page with its mark in the margin (26 December 2026): the Journal's week number, a thread's
 * number, the Notebook's numeral. In the stage look the mark is set large in a narrow column with a line down to the
 * next section; in the classic look the section is drawn as it always was, with `classic` as its class.
 */
export function MarginSection({ word, mark, label, classic, children }: {
  /** A small word over the mark ("Thread"); none for a bare numeral. */
  word?: string
  mark: ReactNode
  label?: string
  classic?: string
  children: ReactNode
}) {
  const look = useLook()
  if (look !== 'stage') return <section className={classic} aria-label={label}>{children}</section>
  return (
    <section className={s.journalWeek} aria-label={label}>
      <div className={s.weekMark} aria-hidden="true">
        {word && <span className={`${s.weekWord} ${word.length > 4 ? s.threadWord : ''}`}>{word}</span>}
        <span className={s.weekNum}>{mark}</span>
      </div>
      <div className={s.weekBody}>{children}</div>
    </section>
  )
}
