/**
 * The side room's mark, beside the title in its masthead (app/room.ts): one wave, dying away — a held
 * sound in a quiet room. Drawn in the accent, so it takes the room's colour; the journal has none, and its
 * masthead reads as it always did.
 */
export function RoomMark({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M2 12c1.8-7 3.6-7 5.4 0s3.4 6.2 5 0 2.8-4.6 4.2 0 2.2 3 3.4 0 1-1.6 2 0" />
    </svg>
  )
}
