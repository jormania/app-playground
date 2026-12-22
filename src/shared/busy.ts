import { useEffect, useSyncExternalStore } from 'react'

/**
 * Whether something is under way that nothing should talk over: a timer running, a night's
 * sound, a game, a piece at the piano. The screen's wake lock says so by itself
 * (useWakeLock), so most apps need nothing more; `useBusy` is for the ones whose screen
 * stays on for another reason.
 */
let count = 0
const listeners = new Set<() => void>()
const change = (by: number) => { count += by; for (const l of listeners) l() }

export function useBusy(active: boolean): void {
  useEffect(() => {
    if (!active) return undefined
    change(1)
    return () => change(-1)
  }, [active])
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const useAnythingBusy = (): boolean => useSyncExternalStore(subscribe, () => count > 0, () => false)
