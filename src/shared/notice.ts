import { useCallback, useEffect, useRef, useState } from 'react'

/** What the timing looks at; an app adds whatever else it draws. */
export interface NoticeBody {
  /** Puts back what was just done. The app draws the button, calls this and drops the notice. */
  undo?: () => void
  /** Something failed: it is read before it goes, whatever is tapped next. */
  alarm?: boolean
}

/** How long each kind stays, in every app. An Undo has to be read, decided on and reached, often
 *  from the far side of the screen after a swipe; a plain line only has to be read. */
export const NOTICE_MS = { plain: 4000, undo: 8000, alarm: 8000 }

export const noticeMs = (n: NoticeBody): number => (n.alarm ? NOTICE_MS.alarm : n.undo ? NOTICE_MS.undo : NOTICE_MS.plain)

/**
 * The line that says what just happened, with Undo where it can be undone. The rules are shared;
 * the look and the words are each app's, as with useConfirm:
 *
 *   const { notice, say, drop } = useNotice()
 *   say({ text: 'Deleted', undo: () => putBack(entry) })
 *   …
 *   {notice && <p>{notice.text} {notice.undo && <button onClick={() => { drop(notice); notice.undo() }}>Undo</button>}</p>}
 *
 * One at a time: the newest replaces the last, so the line under your thumb always answers the
 * last thing you did. The exception is an alarm, which a later plain line never removes: `notices`
 * holds both, newest last, and `notice` is the newest. Keep the live region (role="status")
 * mounted even when empty, so a screen reader is already listening.
 */
export function useNotice<T extends NoticeBody>() {
  const [notices, setNotices] = useState<T[]>([])
  const timers = useRef(new Map<T, ReturnType<typeof setTimeout>>())

  /** Take one down, or all of those a test picks, or everything. One already gone is no harm. */
  const drop = useCallback((which?: T | ((n: T) => boolean)) => {
    const goes = (n: T) => (typeof which === 'function' ? which(n) : which === undefined || n === which)
    for (const [n, timer] of timers.current) {
      if (goes(n)) { clearTimeout(timer); timers.current.delete(n) }
    }
    setNotices((now) => (now.some(goes) ? now.filter((n) => !goes(n)) : now))
  }, [])

  /** Say something new; `null` only clears the line. */
  const say = useCallback((next: T | null) => {
    drop((n) => Boolean(next?.alarm) || !n.alarm)
    if (!next) return
    setNotices((now) => [...now, next])
    timers.current.set(next, setTimeout(() => drop(next), noticeMs(next)))
  }, [drop])

  useEffect(() => {
    const running = timers.current
    return () => { running.forEach((timer) => clearTimeout(timer)); running.clear() }
  }, [])

  return { notice: notices.at(-1) ?? null, notices, say, drop }
}
