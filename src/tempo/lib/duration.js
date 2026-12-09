// Nominal duration of a segment list — the sum of what's actually configured,
// not real wall-clock time (which would count pauses). The one thing excluded
// is the Player's own "Get ready" count-in (id 'countin'): it's added at play
// time, not something the user configured, so it shouldn't move the number
// they're looking at on the setup screen or see again on the done screen.
export function sumSeconds(segments) {
  return segments.filter((s) => s.id !== 'countin').reduce((sum, s) => sum + s.seconds, 0)
}

// Coarse, for totals: "45 sec", "4 min", "1h 5min". Under a minute is shown in
// seconds; rounding a single 4-7-8 breath (19s) to "0 min" said nothing.
export function formatDuration(totalSeconds) {
  if (totalSeconds > 0 && totalSeconds < 60) return `${Math.round(totalSeconds)} sec`
  const totalMinutes = Math.round(totalSeconds / 60)
  if (totalMinutes < 60) return `${totalMinutes} min`
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return m === 0 ? `${h}h` : `${h}h ${m}min`
}

// A clock face for the Player: "0:19", "24:59", "1:05:00".
export function formatClock(totalSeconds) {
  const t = Math.max(0, Math.round(totalSeconds))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const s = String(t % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

// A length in words, for summaries and the setup sentence: "20s", "2 min",
// "2 min 30s".
// 4-7-8 at a Quick or Slow pace has fractional steps (5.25 s): one decimal.
export function formatLength(seconds) {
  if (seconds < 60) return `${Math.round(seconds * 10) / 10}s`
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return s === 0 ? `${m} min` : `${m} min ${s}s`
}
