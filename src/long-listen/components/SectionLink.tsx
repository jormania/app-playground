import type { ReactNode } from 'react'
import { landOn } from '../app/router'

/**
 * A link to a part of another page (26 December 2026): it opens there, not at the page's top. "Kept at the end of
 * this week's programme" lands on Where next; "Connect Spotify in Settings" on Spotify's card.
 */
export function SectionLink({ to, anchor, className, onClick, children }: {
  to: string
  /** The id of the element to open at (`SECTION` or `workAnchor`). */
  anchor: string
  className?: string
  onClick?: () => void
  children: ReactNode
}) {
  return <a href={to} className={className} onClick={(e) => { onClick?.(); landOn(e, to, anchor) }}>{children}</a>
}

/** The parts of pages a link may open at. */
export const SECTION = {
  whereNext: 'where-next',
  claude: 'settings-claude',
  spotify: 'settings-spotify',
  week: 'settings-week',
} as const
