import { useCallback, useEffect, useRef } from 'react'
import { allowed, canRemember } from './drive'
import type { KeyValueStore } from './kvStore'

/** `none`: not chosen yet. `unsure`: the browser would have to ask first. */
export type FolderState = 'none' | 'unsure' | 'away' | 'here'

/** Between two looks. Behind another window the browser makes it a minute by itself. A large folder is given rest in proportion. */
export const EVERY = 4000
const REST = 15

/**
 * Looks into a folder every few seconds while the app is open, since a browser isn't told when something changes there.
 * `look` does the looking (`asked`: a person asked for it) and says what state the folder is in; `stopped` is told when
 * the watch ends. One look at a time. Liner Notes watches the music folder with it, Marginalia Calibre's library.
 */
export function useFolderWatch(store: KeyValueStore, key: string, on: boolean, look: (h: FileSystemDirectoryHandle | undefined, asked: boolean) => Promise<FolderState>, stopped: () => void): {
  /** Look at once, and take everything as it is. */ now: () => Promise<FolderState>
  /** Let the browser ask whether the folder may be read. */ ask: () => Promise<void>
} {
  const calls = useRef({ look, stopped })
  calls.current = { look, stopped }
  const busy = useRef<Promise<FolderState> | null>(null)
  const handle = useCallback(() => store.get<FileSystemDirectoryHandle>(key).catch(() => undefined), [store, key])
  /** Asked by a person, it waits for the look that is going on and then takes its own. */
  const run = useCallback(async (asked: boolean): Promise<FolderState> => {
    if (busy.current) { const r = await busy.current.catch(() => 'away' as const); if (!asked) return r }
    const p = handle().then((h) => calls.current.look(h, asked))
    busy.current = p
    try { return await p } finally { if (busy.current === p) busy.current = null }
  }, [handle])
  const ask = useCallback(async () => { const h = await handle(); if (h) await allowed(h); await run(false) }, [handle, run])
  useEffect(() => {
    if (!on || !canRemember()) { calls.current.stopped(); return undefined }
    let here = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const round = async () => {
      clearTimeout(timer)
      const t = Date.now()
      await run(false).catch(() => {})
      clearTimeout(timer)
      if (here) timer = setTimeout(() => void round(), Math.max(EVERY, (Date.now() - t) * REST))
    }
    const back = () => { if (document.visibilityState === 'visible') void round() }
    void round()
    document.addEventListener('visibilitychange', back)
    window.addEventListener('focus', back)
    return () => { here = false; clearTimeout(timer); document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back) }
  }, [on, run])
  return { now: useCallback(() => run(true), [run]), ask }
}
