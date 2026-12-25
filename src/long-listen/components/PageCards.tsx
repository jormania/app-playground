import type { ReactNode } from 'react'
import s from '../styles/editorial.module.css'

/**
 * The cards at the top of the record pages (Journal, Notebook, and any that grows one): what belongs to the page but
 * is not its timeline, each a card of its own rather than a line of links (25 December 2026). The card's link covers
 * it; an action inside sits above that cover.
 */
export function PageCards({ label, children }: { label: string; children: ReactNode }) {
  return <section className={s.journalBeyond} aria-label={label}>{children}</section>
}

export function PageCard({ icon, head, line, href, onOpen, action }: {
  icon?: ReactNode
  head: string
  line: ReactNode
  /** Where the card leads; or `onOpen`, for a card that brings something on the same page into view. */
  href?: string
  onOpen?: () => void
  action?: ReactNode
}) {
  const label = <span className={s.beyondHead}>{icon}{icon && ' '}{head}</span>
  return (
    <div className={s.beyondCard}>
      {href
        ? <a href={href} className={s.beyondLink}>{label}</a>
        : <button type="button" className={`${s.beyondLink} ${s.beyondButton}`} onClick={onOpen}>{label}</button>}
      <span className={s.beyondLine}>{line}</span>
      {action && <span className={s.beyondAdd}>{action}</span>}
    </div>
  )
}
