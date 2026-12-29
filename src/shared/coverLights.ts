import { useSyncExternalStore } from 'react'
import type { KeyValueStore } from './kvStore'
import { lookAt, lookInto, type Light } from './coverLight'

/**
 * Which light each cover gives. Found once from the picture, then kept beside it on this device under
 * `lights`: it is neither part of the library nor of a backup, since the pictures give it again.
 *
 * `drawn` is the light of the cover the app draws itself, until the picture is here.
 */
export function coverLights<T extends { id: string; hasCover: boolean }>({ drawn, lean }: { drawn: (item: T) => Light; lean?: (h: number) => number }) {
  const KEY = 'lights'
  const known = new Map<string, Light>()
  const listeners = new Set<() => void>()
  let turn = 0
  let keeping: ReturnType<typeof setTimeout> | undefined
  let store: KeyValueStore | null = null
  const tell = () => { turn += 1; listeners.forEach((f) => f()) }

  /** For whoever draws with many lights at once: a number that changes when another is found. */
  const useLights = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f) } }, () => turn, () => 0)
  const lightOf = (x: T): Light => known.get(x.id) ?? drawn(x)
  function learn(id: string, l: Light) {
    const was = known.get(id)
    if (was && was.h === l.h && was.c === l.c && was.h2 === l.h2) return
    known.set(id, l)
    tell()
    clearTimeout(keeping)
    const to = store
    keeping = setTimeout(() => { void to?.set(KEY, [...known]).catch(() => {}) }, 1500)
  }
  /** A cover has just been drawn on the page. */
  const seen = (id: string, img: HTMLImageElement) => { const l = lookAt(img, lean); if (l) learn(id, l) }
  /** What is remembered; then, in the pauses, the covers on this device that haven't been looked at. `mine` is null in the demo, which has no covers. */
  async function lightUp(mine: KeyValueStore | null, items: T[], coverKey: (id: string) => string, alive: () => boolean): Promise<void> {
    if (store !== mine) { store = mine; known.clear() }
    if (!mine) { tell(); return }
    for (const [id, l] of (await mine.get<[string, Light][]>(KEY).catch(() => undefined)) ?? []) if (!known.has(id)) known.set(id, l)
    tell()
    if (typeof createImageBitmap !== 'function') return
    for (const x of items) {
      if (!x.hasCover || known.has(x.id)) continue
      const blob = await mine.get<Blob>(coverKey(x.id)).catch(() => undefined)
      if (!alive()) return
      if (!blob) continue
      const l = await lookInto(blob, lean)
      if (l) learn(x.id, l)
      await new Promise((r) => setTimeout(r, 12))
      if (!alive()) return
    }
  }
  return { useLights, lightOf, seen, lightUp }
}
