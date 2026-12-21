// The engine's timers, kept in a Web Worker.
//
// Yoru runs most of the night with the screen off. Chrome lets a hidden page
// keep its timers while it is making sound, but "sound" there means above about
// −72 dBFS: the end of the ebb, or a very low Volume, counts as silence, and
// after a few minutes the page's own timers drop to once a minute. Everything
// scheduled a few seconds ahead (droplets, bubbles) then goes missing. A
// worker's timers aren't cut that way, and the message it posts still runs here.
//
// No worker (or one that fails to load) falls back to setInterval: the night
// loses this protection, never its sound.
const SOURCE = `const t = {}
onmessage = ({ data: { id, ms } }) => { t[id] = setInterval(() => postMessage(id), ms) }`

export function createClock() {
  const jobs = new Map() // id → { ms, fn }
  let next = 1
  let worker = null
  let intervals = []

  const fallBack = () => {
    worker?.terminate()
    worker = null
    intervals = [...jobs.values()].map(({ ms, fn }) => setInterval(fn, ms))
  }

  try {
    const url = URL.createObjectURL(new Blob([SOURCE], { type: 'text/javascript' }))
    worker = new Worker(url)
    URL.revokeObjectURL(url)
    worker.onmessage = ({ data }) => jobs.get(data)?.fn()
    worker.onerror = fallBack
  } catch {
    worker = null
  }

  return {
    every(ms, fn) {
      const id = next++
      jobs.set(id, { ms, fn })
      if (worker) worker.postMessage({ id, ms })
      else intervals.push(setInterval(fn, ms))
    },
    stop() {
      jobs.clear()
      worker?.terminate()
      worker = null
      intervals.forEach(clearInterval)
      intervals = []
    },
  }
}
