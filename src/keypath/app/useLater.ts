import { useCallback, useEffect, useRef } from 'react'

/**
 * `setTimeout` for a screen's short flashes (a wrong key, a right one): any
 * still waiting when the screen closes are dropped, not run on a closed screen.
 */
export function useLater(): (fn: () => void, ms: number) => void {
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  useEffect(() => {
    const waiting = timers.current
    return () => {
      waiting.forEach(clearTimeout)
      waiting.clear()
    }
  }, [])
  return useCallback((fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id)
      fn()
    }, ms)
    timers.current.add(id)
  }, [])
}
