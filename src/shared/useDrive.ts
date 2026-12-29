import { useCallback, useEffect, useState } from 'react'
import { allowed, canRemember, type There } from './drive'
import type { KeyValueStore } from './kvStore'

/** How often to look while the page is in view. It opens one folder and stops at the first name that fits. */
const EVERY = 4000

/**
 * Is the drive an app reads (Liner Notes' player, Marginalia's Kobo) connected? `key` is where its handle is kept.
 * Known only where the browser remembers the drive and may look without asking; `ask` asks. Null when there is
 * nothing to say: the demo, a phone, a browser that can't remember, a drive never chosen.
 */
export function useDrive(store: KeyValueStore, key: string, isThere: (h: FileSystemDirectoryHandle) => Promise<There>, on: boolean, busy: boolean): { there: There | null; ask: () => Promise<There | null> } {
  const [there, setThere] = useState<There | null>(null)
  const drive = useCallback(() => store.get<FileSystemDirectoryHandle>(key).catch(() => undefined), [store, key])
  const look = useCallback(async () => {
    const h = on && canRemember() ? await drive() : undefined
    const is = h ? await isThere(h) : null
    setThere(is)
    return is
  }, [drive, isThere, on])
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
