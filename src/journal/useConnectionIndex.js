import { useEffect, useMemo, useState } from 'react'
import { buildIndex } from './connections.js'

// The connections index (Related, Rediscover's echoes), built when the entries change.
// A journal of up to SYNC_LIMIT delights builds it during render: a few tens of ms, and
// Related is there on the first paint of an open delight. Above that, the build waits
// for an idle moment after the list has painted, so a very long journal opens as fast
// as a short one; until it is ready the index is null and Related and echoes simply
// don't show yet. The previous index is never used for a new entry list.
export const SYNC_LIMIT = 1500

const idle = (fn) => (typeof requestIdleCallback === 'function'
  ? { cancel: cancelIdleCallback, id: requestIdleCallback(fn, { timeout: 1500 }) }
  : { cancel: clearTimeout, id: setTimeout(fn, 30) })

export function useConnectionIndex(entries, { syncLimit = SYNC_LIMIT } = {}) {
  const small = (entries || []).length <= syncLimit
  const syncIndex = useMemo(() => (small ? buildIndex(entries) : null), [entries, small])
  const [deferred, setDeferred] = useState(null) // { entries, index }
  useEffect(() => {
    if (small) return undefined
    const job = idle(() => setDeferred({ entries, index: buildIndex(entries) }))
    return () => job.cancel(job.id)
  }, [entries, small])
  if (small) return syncIndex
  return deferred && deferred.entries === entries ? deferred.index : null
}
