import { useEffect, useRef } from 'react'
import { atHand, canRemember, type There } from './drive'
import type { KeyValueStore } from './kvStore'

/** A reading this fresh isn't made again by itself. */
export const FRESH = 30 * 60_000

/**
 * Reads a drive without being told to: it is there (`useDrive`), the browser needn't ask, and the last reading isn't
 * fresh. Once each time it is connected, so one that stays plugged in is read once. `hold` says at the last moment that
 * now is not the time: another reading, somebody writing to it.
 */
export function useReadsItself({ store, key, on, there, last, now, hold, read }: {
  store: KeyValueStore; key: string; on: boolean; there: There | null
  /** When it was last read, or undefined when it never was: the first reading is always asked for. */
  last: () => string | undefined
  now: () => Date; hold: () => boolean; read: (h: FileSystemDirectoryHandle) => Promise<void>
}): void {
  const done = useRef(false)
  const calls = useRef({ last, now, hold, read })
  calls.current = { last, now, hold, read }
  useEffect(() => { if (there === 'away') done.current = false }, [there])
  useEffect(() => {
    if (!on || there !== 'here' || !canRemember()) return undefined
    let here = true
    const look = async () => {
      const c = () => calls.current
      if (done.current || c().hold() || document.visibilityState !== 'visible') return
      const at = c().last()
      if (!at || c().now().getTime() - Date.parse(at) < FRESH) return
      const h = await store.get<FileSystemDirectoryHandle>(key).catch(() => undefined)
      if (!h || !(await atHand(h)) || !here || done.current || c().hold()) return
      done.current = true
      await c().read(h)
    }
    void look()
    // Back at the page after a while: by then the last reading may be an old one.
    const again = () => void look()
    document.addEventListener('visibilitychange', again)
    return () => { here = false; document.removeEventListener('visibilitychange', again) }
  }, [on, there, store, key])
}
