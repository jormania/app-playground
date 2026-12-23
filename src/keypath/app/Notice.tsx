import { useCallback, useRef } from 'react'
import { useNotice as useSharedNotice } from '../../shared/notice'
import { useApp } from './context'
import styles from './notice.module.css'

export interface NoticeItem {
  id: number
  message: string
  undo?: () => void
}

/** Say one thing; with `undo`, offer to put it back. A new message replaces the one showing. */
export type Notify = (message: string, undo?: () => void) => void

/** The one status line (KEYPATH_TUTOR.md §9, "Its own face, and it says what it did"). */
export function useNotice() {
  const { notice, say, drop } = useSharedNotice<NoticeItem>()
  const nextId = useRef(0)
  const dismiss = useCallback(() => drop(), [drop])
  /** An Undo belongs to the screen it was offered on, and to what was there: gone once either has changed. */
  const dropUndo = useCallback(() => drop((n) => Boolean(n.undo)), [drop])
  const notify = useCallback<Notify>((message, undo) => say({ id: ++nextId.current, message, undo }), [say])
  return { notice, notify, dismiss, dropUndo }
}

/** `top` on the screens whose foot is the keyboard: nothing may sit on the keys. */
export function Notice({ notice, dismiss, top }: { notice: NoticeItem | null; dismiss: () => void; top?: boolean }) {
  const { t } = useApp()
  // Always there, so a screen reader is already listening when a message lands.
  return (
    <div className={styles.place} data-top={top || undefined} role="status" data-notice>
      {notice && (
        <div key={notice.id} className={styles.notice}>
          <span className={styles.message}>{notice.message}</span>
          {notice.undo && (
            <button
              type="button"
              className={styles.undo}
              onClick={() => {
                dismiss()
                notice.undo?.()
              }}
            >
              {t('undo')}
            </button>
          )}
          <button type="button" className={styles.close} aria-label={t('dismiss')} onClick={dismiss}>
            ×
          </button>
        </div>
      )}
    </div>
  )
}
