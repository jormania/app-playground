/** How often the tab at work is asked whether it is still there, and how long it has to answer each time. */
const ASKS = 3
export const ANSWER_MS = 2_000

/**
 * Two tabs with one app open would both send what is new, and Notion would have it twice. The second waits, and finds it sent.
 *
 * A phone puts a tab to sleep in the middle of its work, and it keeps its turn for as long as it sleeps: the next one waited for
 * ever, without a word (End Credits, 2 January 2027). So whoever waits asks, and a tab that doesn't answer loses its turn. Its
 * `signal` says so when it wakes: what it was doing is to stop, and here it ends with an `AbortError` (`tookOver`).
 */
export async function oneTab(name: string, fn: (signal: AbortSignal) => Promise<void>): Promise<void> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  if (!locks) { await fn(new AbortController().signal); return }
  const line = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(`one-tab:${name}`)
  const stop = new AbortController()
  let [mine, answered] = [false, false]
  if (line) line.onmessage = ({ data }) => { if (data === 'here') answered = true; else if (data === 'there?' && mine && !stop.signal.aborted) line.postMessage('here') }
  const turn = async () => { mine = true; try { await fn(stop.signal) } finally { mine = false } }
  const lost = (e: unknown) => { stop.abort(e); throw e }
  try {
    if (!line) { await locks.request(name, {}, turn).catch(lost); return }
    const queue = new AbortController()
    let asking: ReturnType<typeof setInterval> | undefined = undefined
    const waiting = locks.request(name, { signal: queue.signal }, () => { clearInterval(asking); return turn() })
    let missed = 0
    let take: (() => void) | undefined
    const silent = new Promise<'silent'>((f) => { take = () => f('silent') })
    const ask = () => { answered = false; line.postMessage('there?') }
    if (!mine) ask()
    asking = mine ? undefined : setInterval(() => {
      if (mine) return
      missed = answered ? 0 : missed + 1
      if (missed >= ASKS) { clearInterval(asking); take!() } else ask()
    }, ANSWER_MS)
    try {
      if ((await Promise.race([waiting, silent])) !== 'silent') return
      // Its turn may have come in this very moment.
      if (mine) { await waiting; return }
      queue.abort()
      await waiting.catch(() => {})
      await locks.request(name, { steal: true }, turn)
    } catch (e) { lost(e) } finally { clearInterval(asking) }
  } finally { line?.close() }
}
/** Another tab went on with it, because this one was asleep. Nothing went wrong. */
export const tookOver = (e: unknown): boolean => (e as { name?: string } | null)?.name === 'AbortError'
