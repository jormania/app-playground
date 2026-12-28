import type { Album, Library } from '../domain'
import { roomOn } from '../store/settings'
import { albumKey } from './merge'
import { albumTier, meanKbps, TIERS } from './quality'

/** What the player holds and what is left, as far as a browser can know: the card's size less the files. */
export function room(lib: Library, cardGb: number): { used: number; free: number; full: boolean } {
  const last = [lib.reading, lib.elsewhere].filter((r) => !!r).sort((a, b) => b!.at.localeCompare(a!.at))[0]
  const here = lib.albums.filter((a) => !a.gone).reduce((s, a) => s + a.bytes, 0)
  const used = last ? Math.max(last.bytes, here) : here
  const all = roomOn(cardGb)
  return { used, free: Math.max(0, all - used), full: all - used < all * 0.1 }
}
/** Below this the estimate itself could be wrong. */
export const NARROW = 0.5e9

/** The copies of albums that are there twice which could go: the best of each stays. */
export function spares(albums: Album[]): { stays: Album; goes: Album }[] {
  const by = new Map<string, Album[]>()
  for (const a of albums) if (!a.gone) by.set(albumKey(a), [...(by.get(albumKey(a)) ?? []), a])
  const worth = (a: Album) => [-(a.missing.length + (a.unread?.length ?? 0) + a.tracks.filter((t) => t.cutFrom).length), a.tracks.length, TIERS.length - TIERS.indexOf(albumTier(a)), Math.max(0, ...a.tracks.map((t) => t.bits ?? 0)), meanKbps(a.tracks)]
  const better = (a: Album, b: Album) => { const [x, y] = [worth(a), worth(b)]; const i = x.findIndex((n, k) => n !== y[k]); return i < 0 ? a.folder.localeCompare(b.folder) : y[i] - x[i] }
  return [...by.values()].filter((xs) => xs.length > 1).flatMap((xs) => { const [stays, ...goes] = [...xs].sort(better); return goes.map((g) => ({ stays, goes: g })) })
}

/** FLAC beyond a CD's 16 bits and 44.1 kHz, and about how large it would be as a CD has it. */
export function hiRes(albums: Album[]): { albums: Album[]; bytes: number; asCd: number } {
  const xs = albums.filter((a) => !a.gone && a.tracks.some((t) => t.codec === 'flac' && ((t.bits ?? 16) > 16 || t.hz > 48000)))
  const bytes = xs.reduce((s, a) => s + a.bytes, 0)
  // A CD's worth of FLAC runs at about 900 kbps.
  return { albums: xs, bytes, asCd: Math.min(bytes, xs.reduce((s, a) => s + a.tracks.reduce((n, t) => n + (Math.min(t.kbps, 900) * 1000 * t.secs) / 8, 0), 0)) }
}
export const largest = (albums: Album[], n = 10) => albums.filter((a) => !a.gone).sort((a, b) => b.bytes - a.bytes).slice(0, n)
