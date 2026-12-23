import type { HeldNotice } from '../lib/useHeldDelete.ts'

/** The line a delete leaves behind, with the way back. Styling lives in `index.css` with the rest
 *  of the app's. The status region is always there, so a screen reader is already listening. */
export default function UndoToast({ notice, onUndo }: { notice: HeldNotice | null; onUndo: () => void }) {
  return (
    <div role="status">
      {notice && (
        <div className="fc-undo-toast">
          <span className="fc-undo-message">{notice.text}</span>
          <button type="button" className="fc-undo-action" onClick={onUndo}>Undo</button>
        </div>
      )}
    </div>
  )
}
