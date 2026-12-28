import { useSyncExternalStore } from 'react'
import type { KeyValueStore } from '../../shared/kvStore'
import type { Album } from '../domain'
import { DARKNESS, lightFrom, type Light } from '../lib/light'
import { inksOf } from '../components/drawn'
import { lightOfInks } from '../lib/light'

/**
 * Which light each cover gives. Found once from the picture, then kept beside it on this device: it is
 * neither part of the library nor of a backup, since the pictures give it again.
 */
export const LIGHTS = 'lights'
const known = new Map<string, Light>()
const drawn = new Map<string, Light>()
const listeners = new Set<() => void>()
let turn = 0
let keeping: ReturnType<typeof setTimeout> | undefined
let store: KeyValueStore | null = null
const tell = () => { turn += 1; listeners.forEach((f) => f()) }

/** For whoever draws with many lights at once: a number that changes when another is found. */
export const useLights = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f) } }, () => turn, () => 0)

export function lightOf(a: Pick<Album, 'id' | 'artist' | 'title' | 'hasCover'>): Light {
  const l = known.get(a.id)
  if (l) return l
  // Until its picture is here (on a phone, until you first come by), the sleeve drawn for it lends its light.
  const key = `${a.artist}\n${a.title}`
  if (!drawn.has(key)) { const { paper, spot } = inksOf(a.artist, a.title); drawn.set(key, lightOfInks(paper, spot)) }
  return drawn.get(key)!
}
function learn(id: string, l: Light) {
  const was = known.get(id)
  if (was && was.h === l.h && was.c === l.c && was.h2 === l.h2) return
  known.set(id, l)
  tell()
  clearTimeout(keeping)
  const to = store
  keeping = setTimeout(() => { void to?.set(LIGHTS, [...known]).catch(() => {}) }, 1500)
}
const SMALL = 24
function look(source: CanvasImageSource): Light | null {
  try {
    const c = document.createElement('canvas')
    c.width = SMALL; c.height = SMALL
    const g = c.getContext('2d', { willReadFrequently: true })
    if (!g) return null
    g.drawImage(source, 0, 0, SMALL, SMALL)
    return lightFrom(g.getImageData(0, 0, SMALL, SMALL).data)
  } catch { return null }
}
/** A cover has just been drawn on the page. */
export function seen(id: string, img: HTMLImageElement) { const l = look(img); if (l) learn(id, l) }

/** What is remembered; then, in the pauses, the covers on this device that haven't been looked at. `mine` is null in the demo, which has no covers. */
export async function lightUp(mine: KeyValueStore | null, albums: Album[], coverKey: (id: string) => string, alive: () => boolean): Promise<void> {
  if (store !== mine) { store = mine; known.clear() }
  if (!mine) { tell(); return }
  for (const [id, l] of (await mine.get<[string, Light][]>(LIGHTS).catch(() => undefined)) ?? []) if (!known.has(id)) known.set(id, l)
  tell()
  if (typeof createImageBitmap !== 'function') return
  for (const a of albums) {
    if (!a.hasCover || known.has(a.id)) continue
    const blob = await mine.get<Blob>(coverKey(a.id)).catch(() => undefined)
    if (!alive()) return
    if (!blob) continue
    try { const b = await createImageBitmap(blob, { resizeWidth: SMALL, resizeHeight: SMALL }); const l = look(b); b.close(); if (l) learn(a.id, l) } catch { /* not a picture after all */ }
    await new Promise((r) => setTimeout(r, 12))
    if (!alive()) return
  }
}

/* ── the lamp: the one record the room is lit by just now ─────────────────── */
let lamp: Light = DARKNESS
const watchers = new Set<() => void>()
export const useLamp = () => useSyncExternalStore((f) => { watchers.add(f); return () => { watchers.delete(f) } }, () => lamp, () => lamp)
export const asVars = (l: Light) => ({ '--h': l.h.toFixed(1), '--c': l.c.toFixed(3), '--h2': l.h2.toFixed(1), '--c2': l.c2.toFixed(3) }) as Record<string, string>
export function light(l: Light) {
  if (l === lamp || (l.h === lamp.h && l.c === lamp.c && l.h2 === lamp.h2 && l.c2 === lamp.c2)) return
  lamp = l
  // On the page itself: a dialog is drawn outside the app's own root.
  for (const [k, v] of Object.entries(asVars(l))) document.documentElement.style.setProperty(k, v)
  watchers.forEach((f) => f())
}
