import { useCallback, useEffect, useRef, useState } from 'react'
import styles from './Toasts.module.css'

export interface Toast {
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

const QUIET_MS = 4000
const UNDO_MS = 7000
const ALARM_MS = 8000

/**
 * The short toast SILVA.md's local-first paragraph calls for: "A failed live
 * write reverts the optimistic change and surfaces a short toast — nothing is
 * silently lost." Deliberately the app's only interruption besides a
 * provocation, and deliberately not a notification centre — a toast says one
 * thing and leaves.
 */
export function useToasts(): ToastControls {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(0)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.current.delete(id)
    }
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  // One message at a time (feedback pass, 2026-12-21): the newest replaces
  // whatever was showing, so the line under your thumb always answers the last
  // thing you did, and a failed write's alarm takes the place of the optimistic
  // confirmation it contradicts. The one exception: a quiet message never
  // removes an alarm. A failure that lands just before your next tap would
  // otherwise be overwritten before anyone could read it, so the alarm stays
  // for its full time with the newest message beside it.
  const notify = useCallback<ToastControls['notify']>((message, options) => {
    const tone = options?.tone ?? 'quiet'
    const id = (nextId.current += 1)
    setToasts((prev) => {
      const kept = tone === 'alarm' ? [] : prev.filter((t) => t.tone === 'alarm')
      for (const t of prev) {
        if (kept.includes(t)) continue
        const timer = timers.current.get(t.id)
        if (timer) clearTimeout(timer)
        timers.current.delete(t.id)
      }
      return [...kept, { id, message, tone, undo: options?.undo }]
    })
    const ms = tone === 'alarm' ? ALARM_MS : options?.undo ? UNDO_MS : QUIET_MS
    timers.current.set(id, setTimeout(() => dismiss(id), ms))
  }, [dismiss])

  // Every pending timer is cleared on unmount — a fired timer would otherwise
  // call setState on a gone component.
  const timersRef = timers
  useEffect(() => () => {
    for (const timer of timersRef.current.values()) clearTimeout(timer)
    timersRef.current.clear()
  }, [timersRef])

  return { toasts, notify, dismiss }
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
