import { useCallback, useRef } from 'react'
import { useNotice, type NoticeBody } from '../../shared/notice'
import styles from './Toasts.module.css'

export interface Toast extends NoticeBody {
  id: number
  message: string
  tone: 'quiet' | 'alarm'
  /** An optional single reversal offered alongside the message. Silva only
   *  ever offers one: undoing a Release, which is the one action that takes
   *  something out of view without asking. */
  undo?: () => void
}

export interface ToastControls {
  toasts: Toast[]
  notify: (message: string, options?: { tone?: Toast['tone']; undo?: () => void }) => void
  dismiss: (id: number) => void
}

/**
 * The short toast SILVA.md's local-first paragraph calls for: "A failed live
 * write reverts the optimistic change and surfaces a short toast — nothing is
 * silently lost." Deliberately the app's only interruption besides a
 * provocation, and deliberately not a notification centre — a toast says one
 * thing and leaves.
 */
export function useToasts(): ToastControls {
  // One message at a time, and a quiet one never removes an alarm: a failed
  // write that lands just before your next tap would otherwise be overwritten
  // before anyone could read it (src/shared/notice.ts, whose rule this was first).
  const { notices, say, drop } = useNotice<Toast>()
  const nextId = useRef(0)
  const notify = useCallback<ToastControls['notify']>((message, options) => {
    const tone = options?.tone ?? 'quiet'
    say({ id: (nextId.current += 1), message, tone, alarm: tone === 'alarm', undo: options?.undo })
  }, [say])
  const dismiss = useCallback((id: number) => drop((t) => t.id === id), [drop])
  return { toasts: notices, notify, dismiss }
}

export function Toasts({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: number) => void }) {
  // Always mounted, so a screen reader is already listening when a message lands.
  return (
    <div className={styles.stack} role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={styles.toast} data-tone={toast.tone}>
          <span className={styles.message}>{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              className={styles.action}
              onClick={() => {
                toast.undo?.()
                dismiss(toast.id)
              }}
            >
              Undo
            </button>
          )}
          <button
            type="button"
            className={styles.close}
            aria-label="Dismiss"
            onClick={() => dismiss(toast.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  )
}
