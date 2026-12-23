import { notionProxy } from './notionClient'

/**
 * Notion, asked again when it says to slow down. The relay lets one address through twenty times in
 * ten seconds (api/_shared.js), and going quickly from one app to the next spends that. A 429 was
 * refused before it did anything, so asking again is safe for a write too; nothing else is retried.
 *
 * For an app that makes a few requests at a time. One that writes in bulk paces itself instead, with
 * `requestQueue`, which retries on its own: don't wrap one in the other.
 */
const WAITS = [2500, 5000, 10_000]
const pause = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms) })
const waitFor = (wait: number, retryAfter: unknown) => pause(Math.max(wait, (Number(retryAfter) || 0) * 1000))

/** `notionProxy`, waiting its turn. */
export async function patientProxy(...args: Parameters<typeof notionProxy>): ReturnType<typeof notionProxy> {
  for (const wait of WAITS) {
    try {
      return await notionProxy(...args)
    } catch (err) {
      const { status, retryAfter } = (err ?? {}) as { status?: number; retryAfter?: number }
      if (status !== 429) throw err
      await waitFor(wait, retryAfter)
    }
  }
  return notionProxy(...args)
}

/** `fetch`, waiting its turn, for a client that reads the relay's answer its own way. The last answer
 *  comes back whatever it is, so the client's own words for a refusal still hold. */
export async function patientFetch(input: string, init: RequestInit, fetchImpl: typeof fetch = fetch): Promise<Response> {
  for (const wait of WAITS) {
    const res = await fetchImpl(input, init)
    if (res.status !== 429) return res
    await waitFor(wait, res.headers?.get?.('retry-after'))
  }
  return fetchImpl(input, init)
}
