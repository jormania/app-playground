import { Sky } from './Sky'
import { WeekFigure } from './WeekFigure'

/** A whole page with one thing to say — empty, not connected, or an error — under the sky, with an
 *  optional way on. */
export function Notice({
  title,
  body,
  actionLabel,
  onAction,
  titleAs: TitleTag = 'h2',
}: {
  title: string
  body: string
  actionLabel?: string
  onAction?: () => void
  /** Use `h3` when the page already has an `h2` header above the notice (keeps one h2 per page). */
  titleAs?: 'h2' | 'h3'
}) {
  return (
    <Sky>
      <div className="so-empty">
        <WeekFigure week={1} />
        <TitleTag>{title}</TitleTag>
        <p>{body}</p>
        {actionLabel && onAction && (
          <button type="button" onClick={onAction} className="so-sky-action">
            {actionLabel}
          </button>
        )}
      </div>
    </Sky>
  )
}
