import { SyncBanner as Banner } from '../shared/SyncBanner'

const STORAGE = {
  outbox: 'This device couldn’t store your last change, so it wasn’t saved here. Free up space (or leave private browsing) before editing offline.',
  corrupt: 'The queue of unsynced changes on this device was unreadable. A copy was kept (wanderlist_outbox_corrupt:…), nothing was deleted; new changes queue normally.',
  unavailable: 'This browser isn’t letting Wanderlist store anything, so offline changes can’t be kept on this device.',
}

// What the outbox is doing (offlineClient.js keeps the state; App.jsx asks it after every
// load/sync), said by the shared line. A change waits in silence while its first try is
// still ahead; "synced" is a toast in App.
export default function SyncBanner({ sync, offline, onRetry, onDiscard }) {
  if (!sync) return null
  const { phase, pending = 0, blocked = 0, error, blockedOps = [], storageProblem } = sync
  const waiting = pending - blocked
  return (
    <Banner
      offline={offline}
      offlineNote={waiting > 0 ? undefined : 'This is your last synced list. What you add now is kept here and goes to Notion when you’re back.'}
      pending={offline || phase === 'syncing' || phase === 'failed' ? waiting : 0}
      syncing={phase === 'syncing'}
      failed={phase === 'failed' && (error?.message || 'Couldn’t reach Notion.')}
      onRetry={onRetry}
      warning={STORAGE[storageProblem]}
      stuckCount={blocked}
      stuck={blockedOps.map((op) => ({
        id: op.tempId,
        name: `${op.kind === 'create' ? 'New' : 'Edit'}: ${op.name}`,
        why: op.error?.message || error?.message || 'Notion refused it.',
        actions: [{ label: 'Discard', ask: 'It exists only on this device, so it will be lost.', onClick: () => onDiscard(op.tempId) }],
      }))}
    />
  )
}
