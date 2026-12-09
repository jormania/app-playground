// The engine's time source: performance.now(), corrected for device sleep.
//
// performance.now() is monotonic, which is why the engine uses it, but on
// Android/Linux, macOS and iOS it stops counting while the device sleeps
// (WebKit bug 225610, Mozilla bug 1709767; MDN notes only Windows keeps
// ticking). A session left running with the screen off would silently lose the
// sleep time. Date.now() keeps counting through sleep but can jump when the
// clock is set, so it is only used as a cross-check: when the wall clock has
// moved more than SLEEP_THRESHOLD_MS further than the monotonic clock between
// two reads, that gap is added to every later reading. Gaps beyond MAX_GAP_MS
// are treated as a clock change and ignored. Where performance.now() already
// ticks through sleep the two clocks agree and this is a no-op.
export const SLEEP_THRESHOLD_MS = 2000
export const MAX_GAP_MS = 12 * 60 * 60 * 1000

export function createSessionClock(perf = () => performance.now(), wall = () => Date.now()) {
  let lastPerf = perf()
  let lastWall = wall()
  let offset = 0
  return function now() {
    const p = perf()
    const w = wall()
    const gap = w - lastWall - (p - lastPerf)
    if (gap > SLEEP_THRESHOLD_MS && gap < MAX_GAP_MS) offset += gap
    lastPerf = p
    lastWall = w
    return p + offset
  }
}
