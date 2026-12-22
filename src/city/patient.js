import { notionProxy } from '../shared/notionClient.ts'

const pause = (ms) => new Promise((r) => setTimeout(r, ms))
/** Notion, asked again when it says to slow down. The relay lets one address through twenty times in ten
 *  seconds, and going quickly from one of these apps to the next (each reads Wanderlist's list) spends
 *  that. A 429 was refused before it did anything, so asking again is safe for a write too. */
export async function patientProxy(...args) {
  for (const wait of [2500, 5000, 10_000]) {
    try { return await notionProxy(...args) } catch (err) {
      if (err?.status !== 429) throw err
      await pause(Math.max(wait, (err.retryAfter ?? 0) * 1000))
    }
  }
  return notionProxy(...args)
}
