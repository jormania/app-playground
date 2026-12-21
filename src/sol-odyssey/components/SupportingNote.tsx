import { ChevronRight } from 'lucide-react'
import { GUIDANCE, type GuidanceKey } from '../content/guidance'
import { useShowGuidance } from '../lib/guidanceContext'

/** An optional, unintrusive twisty carrying a background note. Renders nothing when the
 *  user has switched companion guidance off — so screens stay calm for experienced users. */
export function SupportingNote({ note }: { note: GuidanceKey }) {
  const show = useShowGuidance()
  if (!show) return null
  const entry = GUIDANCE[note]
  return (
    <details className="so-why">
      <summary>
        <ChevronRight size={14} aria-hidden />
        {entry.summary}
      </summary>
      <p>{entry.body}</p>
    </details>
  )
}
