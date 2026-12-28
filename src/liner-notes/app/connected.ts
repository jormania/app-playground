import { useCallback, useEffect, useState } from 'react'
import type { KeyValueStore } from '../../shared/kvStore'
import { allowed, canRemember, isThere, type There } from '../lib/source'

/** How often to look while the page is in view. It opens one folder and stops at the first name that fits. */
const EVERY = 4000

/**
 * Is the player connected? Known only where the browser remembers the drive and may look without asking; `ask`
 * asks. Null when there is nothing to say: the demo, a phone, a browser that can't remember, a drive never chosen.
 */
export function useConnected(store: KeyValueStore, on: boolean, busy: boolean): { there: There | null; ask: () => Promise<There | null> } {
  const [there, setThere] = useState<There | null>(null)
  const drive = useCallback(() => store.get<FileSystemDirectoryHandle>('handle:player').catch(() => undefined), [store])
  const look = useCallback(async () => {
    const h = on && canRemember() ? await drive() : undefined
    const is = h ? await isThere(h) : null
    setThere(is)
    return is
  }, [drive, on])
  const ask = useCallback(async () => { const h = await drive(); if (h) await allowed(h); return look() }, [drive, look])
  useEffect(() => {
    if (!on) { setThere(null); return undefined }
    // A reading finds out for itself, and wants the drive for its own.
    if (busy) return undefined
    const see = () => { if (document.visibilityState === 'visible') void look() }
    see()
    const timer = setInterval(see, EVERY)
    document.addEventListener('visibilitychange', see)
    window.addEventListener('focus', see)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', see); window.removeEventListener('focus', see) }
  }, [on, busy, look])
  return { there, ask }
}
