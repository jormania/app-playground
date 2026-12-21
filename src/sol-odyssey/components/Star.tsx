/** The four-pointed star: a day kept, the mark on the course, the break between journeys. Drawn from
 *  the compass in the brand mark, so the two read as one hand. */
export function Star({ size = 12, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M12 0 14 10 24 12 14 14 12 24 10 14 0 12 10 10Z" />
    </svg>
  )
}
