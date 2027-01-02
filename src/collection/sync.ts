import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { oneTab, tookOver } from '../shared/oneTab'
import { useComeBack } from '../shared/useComeBack'
import type { KeyValueStore } from '../shared/kvStore'
import type { Refused } from '../shared/notionTables'
import { message } from './kept'

export interface SyncState { state: 'off' | 'idle' | 'busy' | 'failed'; error?: string; refused: Refused[]; done?: number; total?: number; /** End Credits: rows in Notion tied to no title. */ adrift?: number }

/** So long after a change it is sent, so that a word typed is one change. */
const SYNC_AFTER = 1500
/** And again this long after Notion couldn't be reached. */
const SYNC_AGAIN = 60_000

interface RoundOptions {
  /** One tab at a time, by this name. */ lock: string
  /** Connected to Notion. */ linked: boolean
  /** To which page: another one is gone round to at once. */ link: unknown
  /** Once there and back: what Notion has, then what it hasn't. It says itself how it went, with `setSync`. */
  round: (signal: AbortSignal, setSync: Dispatch<SetStateAction<SyncState>>) => Promise<void>
  /** When the last round is over, whichever way it went. */ over?: () => void
}
export interface Rounds {
  sync: SyncState
  /** True once Notion and this device have the same. Asked for again while it runs, it goes round once more. */
  syncing: () => Promise<boolean>
  running: () => boolean
}
/** How an app goes round to Notion: one at a time, in one tab at a time, and once more for what was asked meanwhile. */
export function useRounds(given: RoundOptions): Rounds {
  const { lock, linked, link } = given
  const [sync, setSync] = useState<SyncState>({ state: 'off', refused: [] })
  const o = useRef(given)
  o.current = given
  const running = useRef<Promise<boolean> | null>(null)
  const again = useRef(false)
  useEffect(() => { if (!linked) setSync({ state: 'off', refused: [] }) }, [linked])
  const syncing = useCallback((): Promise<boolean> => {
    if (!o.current.linked) return Promise.resolve(false)
    if (running.current) { again.current = true; return running.current }
    const run = async (): Promise<boolean> => {
      let fine: boolean
      do {
        again.current = false
        // Said before its turn comes: another tab may be at it.
        setSync((s) => ({ state: 'busy', refused: s.refused, adrift: s.adrift }))
        try { await oneTab(lock, (signal) => o.current.round(signal, setSync)); fine = true } catch (e) {
          // This tab slept, and another one went on. What is left is done when its turn comes again.
          fine = tookOver(e)
          if (fine) again.current = true
          else setSync((s) => ({ state: 'failed', error: message(e), refused: s.refused, adrift: s.adrift }))
        }
      } while (again.current && fine && o.current.linked)
      running.current = null
      o.current.over?.()
      // Disconnected while it ran: what it said last is about a connection that is no more.
      if (!o.current.linked) setSync({ state: 'off', refused: [] })
      return fine
    }
    running.current = run()
    return running.current
  }, [lock, link]) // eslint-disable-line react-hooks/exhaustive-deps -- another page is another thing to go round to
  return { sync, syncing, running: useCallback(() => !!running.current, []) }
}

/** When it goes round: as the app opens or comes back, a moment after a change, and again a minute after Notion couldn't be reached. */
export function useKeepsInStep({ awake, held, changed, unsent, sync, syncNow, now }: {
  /** Open, connected, online, and showing what is yours. */ awake: boolean
  /** Something that will send at its own end, or make many changes in a row, is going on. */ held: boolean
  /** The library: each change of it starts the wait anew. */ changed: unknown
  unsent: number; sync: SyncState; syncNow: () => Promise<void>; now: () => Date
}): void {
  useEffect(() => { if (awake) void syncNow() }, [awake, syncNow])
  // Left open for hours or days, as a phone does: today is another day, and another device may have been at it.
  useComeBack(now, () => { if (awake) void syncNow() })
  const stuck = sync.refused.length
  useEffect(() => {
    // What Notion refused is not sent again by itself.
    if (!awake || held || unsent <= stuck) return undefined
    const t = setTimeout(() => void syncNow(), SYNC_AFTER)
    return () => clearTimeout(t)
  }, [awake, held, unsent, stuck, changed, syncNow])
  const failed = sync.state === 'failed'
  useEffect(() => {
    if (!awake || held || !failed || !unsent) return undefined
    const t = setTimeout(() => void syncNow(), SYNC_AGAIN)
    return () => clearTimeout(t)
  }, [awake, held, failed, unsent, syncNow])
}

/** The Notion page this library was last sent to, and the databases on it. */
const [SENT_TO, SENT_TABLES] = ['sent-to', 'sent-tables']
/**
 * Which of an app's databases have had nothing from here yet: all of them on another page than last time, or one that was made
 * anew in the place of another. What isn't in those wasn't deleted there. Call `noted` once that is known of the library too.
 */
export async function neverSentTo<W extends string>(store: KeyValueStore, page: string, ids: Partial<Record<W, string>>, which: readonly W[]): Promise<{ other: readonly W[]; noted: () => Promise<void> }> {
  const [was, tables] = [await store.get<string>(SENT_TO), await store.get<Partial<Record<W, string>>>(SENT_TABLES)]
  return {
    other: was && was !== page ? which : which.filter((w) => tables?.[w] && tables[w] !== ids[w]),
    noted: async () => { if (was !== page) await store.set(SENT_TO, page); await store.set(SENT_TABLES, ids) },
  }
}
