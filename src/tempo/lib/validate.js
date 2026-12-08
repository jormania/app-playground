// Guards for what comes back out of localStorage. Anything stored can be
// stale, hand-edited or written by an older build; these decide what is safe
// to use and drop the rest, rather than letting a bad value reach the Player.

// A snapshot older than this is a session someone walked away from, not one to
// drop them back into on the next launch.
export const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000

function isSegment(s) {
  return (
    s != null &&
    typeof s === 'object' &&
    typeof s.label === 'string' &&
    Number.isFinite(s.seconds) &&
    s.seconds > 0
  )
}

// `knownModes` is the set of mode ids; passed in so this stays free of the
// registry's JSX imports. Snapshots written before `savedAt` existed have none
// and are accepted as they always were.
export function usableSession(snap, knownModes, now = Date.now()) {
  if (snap == null || typeof snap !== 'object') return null
  if (!knownModes.has(snap.modeId)) return null
  if (!Array.isArray(snap.segments) || snap.segments.length === 0 || !snap.segments.every(isSegment)) return null
  if (!Number.isInteger(snap.currentIndex) || snap.currentIndex < 0 || snap.currentIndex >= snap.segments.length) {
    return null
  }
  if (!Number.isFinite(snap.secondsRemaining)) return null
  if (snap.savedAt != null && (!Number.isFinite(snap.savedAt) || now - snap.savedAt > SESSION_MAX_AGE_MS)) return null
  return snap
}

const KINDS = new Set(['prepare', 'active', 'rest', 'inhale'])

// Custom's saved rows, made safe to edit: drops anything that isn't a row,
// fills a missing id, and coerces label/seconds/kind/unit to valid values.
export function sanitizeCustomRows(saved, makeId) {
  if (!Array.isArray(saved)) return []
  return saved
    .filter((r) => r != null && typeof r === 'object')
    .map((r) => ({
      id: typeof r.id === 'string' && r.id ? r.id : makeId(),
      label: typeof r.label === 'string' ? r.label : '',
      seconds: Number.isFinite(r.seconds) && r.seconds >= 1 ? Math.round(r.seconds) : 30,
      kind: KINDS.has(r.kind) ? r.kind : 'active',
      ...(r.unit === 'min' ? { unit: 'min' } : {}),
    }))
}
