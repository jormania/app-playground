import { useState } from 'react'

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

// What the outbox is doing, in one line under the menu bar (offlineClient.js keeps the
// state; App.jsx asks it after every load/sync). States, most urgent first:
//   storage — this device can't store queued changes, so new ones aren't safe here
//   blocked — Notion permanently refused some changes; they wait for you (Retry/Discard)
//   offline — no connection; N changes saved here, syncing later
//   failed  — online, but the last sync couldn't reach Notion; retried automatically
//   syncing — a sync is running
// The quiet states (all synced) render nothing; "synced" is a toast in App.
export default function SyncBanner({ sync, offline, onRetry, onDiscard }) {
  const [reviewing, setReviewing] = useState(false)
  if (!sync) return null
  const { phase, pending = 0, blocked = 0, error, blockedOps = [], storageProblem } = sync

  const storageNote = storageProblem === 'outbox'
    ? 'This device couldn’t store your last change, so it wasn’t saved here. Free up space (or leave private browsing) before editing offline.'
    : storageProblem === 'corrupt'
      ? 'The queue of unsynced changes on this device was unreadable. A copy was kept (wanderlist_outbox_corrupt:…), nothing was deleted; new changes queue normally.'
      : storageProblem === 'unavailable'
        ? 'This browser isn’t letting Wanderlist store anything, so offline changes can’t be kept on this device.'
        : null

  return (
    <>
      {storageNote && <div className="error-note" role="alert">{storageNote}</div>}

      {blocked > 0 && (
        <div className="banner sync-banner blocked" role="alert">
          <div className="sync-text">
            <b>{plural(blocked, 'change', 'changes')} can’t sync.</b> {error?.message || 'Notion refused them.'}
          </div>
          <div className="sync-actions">
            <button type="button" onClick={onRetry} disabled={phase === 'syncing'}>{phase === 'syncing' ? 'Retrying…' : 'Retry'}</button>
            <button type="button" className="linklike" aria-expanded={reviewing} onClick={() => setReviewing(r => !r)}>{reviewing ? 'Hide' : 'Review'}</button>
          </div>
          {reviewing && (
            <ul className="sync-ops">
              {blockedOps.map(op => (
                <li key={op.tempId}>
                  <span className="sync-op-name">{op.kind === 'create' ? 'New: ' : 'Edit: '}{op.name}</span>
                  {op.error?.message && <span className="sync-op-err">{op.error.message}</span>}
                  <button
                    type="button"
                    className="linklike danger"
                    onClick={() => {
                      if (window.confirm(`Discard this unsynced change to “${op.name}”? It exists only on this device, so it will be lost.`)) onDiscard(op.tempId)
                    }}
                  >Discard</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {offline ? (
        <div className="banner offline" role="status">
          <span>
            <b>Offline.</b>{' '}
            {pending > 0
              ? <>{plural(pending, 'change is', 'changes are')} saved on this device and will sync to Notion when you’re back.</>
              : <>Showing your last synced list — anything you add now saves here and syncs to Notion when you’re back.</>}
          </span>
        </div>
      ) : phase === 'syncing' && pending > 0 ? (
        <div className="banner sync-banner" role="status"><span>Syncing {plural(pending, 'change', 'changes')} to Notion…</span></div>
      ) : phase === 'failed' && pending - blocked > 0 ? (
        <div className="banner sync-banner failed" role="status">
          <span><b>Not synced yet.</b> {error?.message || 'Couldn’t reach Notion.'} {plural(pending - blocked, 'change is', 'changes are')} waiting.</span>
          <button type="button" onClick={onRetry}>Retry now</button>
        </div>
      ) : null}
    </>
  )
}
