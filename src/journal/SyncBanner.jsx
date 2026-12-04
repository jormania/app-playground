import { formatMedium } from './dates.js'

// What the outbox holds, said plainly, with a way out for each write Notion refused.
// Before this the outbox could stick on one refused write and hold every later one back,
// with nothing on screen to say so (JOURNAL.md, P0-3).
//
// Shown only when there is something to act on: writes waiting while online (the offline
// banner already covers "waiting because offline"), or writes Notion refused. Every action
// changes this device's outbox only; nothing here deletes anything in Notion.
const label = (op) => `${formatMedium(op.entry?.date)} · “${op.entry?.title || op.entry?.entry?.slice(0, 40) || 'untitled'}”`

function Item({ op, actions }) {
  if (op.reason === 'conflict') {
    return (
      <div className="sync-item">
        <span className="sync-what">{label(op)}<span className="sync-why">changed elsewhere since you edited it here</span></span>
        <button type="button" onClick={() => actions.keepMine(op)}>Keep mine</button>
        <button type="button" onClick={() => {
          if (window.confirm('Let Notion’s version stand? Your edit on this device will be dropped.')) actions.useTheirs(op)
        }}>Use Notion’s</button>
      </div>
    )
  }
  if (op.reason === 'date-taken') {
    return (
      <div className="sync-item">
        <span className="sync-what">{label(op)}<span className="sync-why">another delight was saved for that day first</span></span>
        <button type="button" onClick={() => actions.mergeInto(op)}>Add to that day’s delight</button>
        <button type="button" onClick={() => {
          if (window.confirm('Discard the delight written on this device? It won’t be kept.')) actions.discard(op)
        }}>Discard mine</button>
      </div>
    )
  }
  return (
    <div className="sync-item">
      <span className="sync-what">{label(op)}<span className="sync-why">Notion refused it: {op.message || 'no reason given'}</span></span>
      {op.kind === 'create'
        ? <button type="button" onClick={() => actions.keepAsDraft(op)}>Keep as draft</button>
        : <button type="button" onClick={() => {
            if (window.confirm('Drop this change? Notion’s copy stays as it is.')) actions.discard(op)
          }}>Drop change</button>}
    </div>
  )
}

export default function SyncBanner({ status, offline, actions }) {
  if (!status) return null
  const blocked = status.blocked || []
  const waiting = status.pending - blocked.length
  if (!blocked.length && (offline || waiting <= 0)) return null
  return (
    <div className="banner sync" role="status">
      <div className="sync-head">
        <span>
          {waiting > 0 && <><b>{waiting} {waiting === 1 ? 'change waits' : 'changes wait'} to sync.</b>{status.lastError ? ` ${status.lastError}` : ''} </>}
          {blocked.length > 0 && <><b>{blocked.length} {blocked.length === 1 ? 'change' : 'changes'} didn’t reach Notion.</b> {blocked.length === 1 ? 'It is' : 'They are'} kept on this device until you choose.</>}
        </span>
        <span className="banner-actions">
          <button type="button" onClick={actions.retry}>Try again</button>
        </span>
      </div>
      {blocked.map(op => <Item key={op.tempId} op={op} actions={actions} />)}
    </div>
  )
}
