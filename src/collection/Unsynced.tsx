import { SyncBanner } from '../shared/SyncBanner'
import type { SyncState } from './sync'

/**
 * At the head of the front page: that there is no connection, or what couldn't get to Notion. Changes go there by themselves, so one
 * that is only on its way isn't spoken of: a line that comes and goes with every word you type would move the page under your hand.
 */
export function Unsynced({ linked, sync, online, unsent, syncNow, still }: { /** Connected to Notion. */ linked: boolean; sync: SyncState; online: boolean; unsent: number; syncNow: () => Promise<void>; /** What you can do all the same. */ still: string }) {
  // Not by `sync.state`: opened without a connection, it has never gone round, and that is when this is needed most.
  if (!linked) return null
  const stuck = sync.state === 'idle' ? sync.refused : []
  return <SyncBanner offline={!online} offlineNote={still} pending={!online || sync.state === 'failed' ? Math.max(0, unsent - stuck.length) : 0} failed={sync.error ?? sync.state === 'failed'} onRetry={() => void syncNow()} stuck={stuck.map((x) => ({ ...x, actions: [] }))} />
}
