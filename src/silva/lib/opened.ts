/**
 * When each link was last opened from Silva — the second piece of reading
 * history, beside `seen.ts`, and kept exactly the same way: on this device,
 * in IndexedDB, never in Notion, never shown as a number.
 *
 * "Seen" says a plate was on screen long enough to read. For a link that is
 * only the headline: the thing itself is the page behind it. So a link has
 * a second, more honest signal — whether you ever went there — and it is
 * what "not yet opened" and "opened long ago" in the library read.
 *
 * Same shape as SeenMap (thing id → ISO date) so the helpers are shared.
 */
import { get, set } from 'idb-keyval'
import { withSeen, prunedSeen, type SeenMap } from './seen'

const STORE_KEY = 'silva:opened'

export type OpenedMap = SeenMap

export async function readOpened(): Promise<OpenedMap> {
  try {
    return (await get<OpenedMap>(STORE_KEY)) ?? {}
  } catch {
    return {}
  }
}

export async function writeOpened(opened: OpenedMap): Promise<void> {
  try {
    await set(STORE_KEY, opened)
  } catch {
    // The worst case is that this open is not remembered.
  }
}

/** The map with `id` stamped today — the same object when nothing changed. */
export function withOpened(opened: OpenedMap, id: string, today: Date = new Date()): OpenedMap {
  return withSeen(opened, [id], today)
}

export const prunedOpened = prunedSeen
