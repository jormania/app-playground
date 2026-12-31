import { useEffect, useRef, useState } from 'react'

/** How long the app was left alone before coming back to it counts. */
export const AWAY = 30 * 60_000
/**
 * For an app that stays open for days: an installed one on a phone is seldom closed, only put away. When you look at it
 * again after a while, or the day turns while it is open, it draws itself anew, so "today" is today, and `back` runs, to
 * fetch what other devices did meanwhile.
 */
export function useComeBack(now: () => Date, back: () => void): void {
  const [, draw] = useState(0)
  const latest = useRef({ now, back })
  latest.current = { now, back }
  useEffect(() => {
    let last = latest.current.now()
    const look = (away: boolean) => {
      if (document.visibilityState !== 'visible') return
      const t = latest.current.now()
      if (t.toDateString() === last.toDateString() && !(away && t.getTime() - last.getTime() >= AWAY)) return
      last = t
      draw((n) => n + 1)
      latest.current.back()
    }
    const seen = () => look(true)
    const timer = setInterval(() => look(false), 60_000)
    document.addEventListener('visibilitychange', seen)
    window.addEventListener('focus', seen)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', seen); window.removeEventListener('focus', seen) }
  }, [])
}
