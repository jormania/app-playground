import { formatMedium } from './dates.js'
import { SyncBanner as Banner } from '../shared/SyncBanner'

// What the outbox holds, said plainly, with a way out for each write Notion refused.
// Before this the outbox could stick on one refused write and hold every later one back,
// with nothing on screen to say so (JOURNAL.md, P0-3). The line itself is the shared one;
// what each refusal means, and what can be done about it, is the journal's.
//
// Every action changes this device's outbox only; nothing here deletes anything in Notion.
const label = (op) => `${formatMedium(op.entry?.date)} · “${op.entry?.title || op.entry?.entry?.slice(0, 40) || 'untitled'}”`

function stuckChange(op, actions) {
  const name = label(op)
  if (op.reason === 'conflict') {
    return { id: op.tempId, name, why: 'Changed elsewhere since you edited it here', actions: [
      { label: 'Keep mine', onClick: () => actions.keepMine(op) },
      { label: 'Use Notion’s', ask: 'Your edit on this device will be dropped.', onClick: () => actions.useTheirs(op) },
    ] }
  }
  if (op.reason === 'date-taken') {
    return { id: op.tempId, name, why: 'Another delight was saved for that day first', actions: [
      { label: 'Add to that day’s delight', onClick: () => actions.mergeInto(op) },
      { label: 'Discard mine', ask: 'The delight written on this device won’t be kept.', onClick: () => actions.discard(op) },
    ] }
  }
  return { id: op.tempId, name, why: `Notion refused it: ${op.message || 'no reason given'}`, actions: [
    op.kind === 'create'
      ? { label: 'Keep as draft', onClick: () => actions.keepAsDraft(op) }
      : { label: 'Drop change', ask: 'Notion’s copy stays as it is.', onClick: () => actions.discard(op) },
  ] }
}

export default function SyncBanner({ status, offline, actions }) {
  const blocked = status?.blocked || []
  return (
    <Banner
      offline={offline}
      offlineNote="These are your last synced delights. What you write now is kept here and goes to Notion when you’re back."
      pending={(status?.pending || 0) - blocked.length}
      failed={status?.lastError || false}
      onRetry={actions.retry}
      stuck={blocked.map((op) => stuckChange(op, actions))}
    />
  )
}
