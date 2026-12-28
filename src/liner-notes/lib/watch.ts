import { hash } from '../../shared/notionFiles'
import { isAudio } from './audio'
import { albumFolder } from './scan'
import type { SourceFile } from './source'

/**
 * Has something arrived in the music folder, and has it finished arriving? A browser is told neither, so the
 * folder is looked at every few seconds and compared with the look before. Nothing is read here: names, sizes
 * and dates are enough, and opening the music comes when a release has stopped changing.
 */
export interface Stamped { file: SourceFile; bytes: number; mtime: number }
/** A release's folder: what its files were, and since when they have been so. */
export interface Standing { sig: string; since: number }

/** So long without a change, and it has been copied. With a browser's half-finished download beside it, longer. */
const STILL = 10_000
const STILL_DOWNLOADING = 90_000
const UNFINISHED = /\.(crdownload|part|partial|download|tmp|!ut|aria2)$/i
export const PACKED = /\.(zip|rar|7z)$/i
/** Music that neither the app nor the skill handles. */
export const OTHER_MUSIC = /\.(m4a|aac|ogg|oga|opus|wma|wav|aiff?|ape|wv|dsf|dff|alac)$/i

/** A file that can't be opened is one still being written, as a rule. */
export async function stampAll(files: SourceFile[]): Promise<Stamped[]> {
  const out: Stamped[] = new Array(files.length)
  let next = 0
  const one = async () => { while (next < files.length) { const i = next++; try { const f = await files[i].open(); out[i] = { file: files[i], bytes: f.size, mtime: f.lastModified } } catch { out[i] = { file: files[i], bytes: -1, mtime: -1 } } } }
  await Promise.all(Array.from({ length: 8 }, one))
  return out
}
export const stampOf = (xs: Stamped[]) => hash(xs.map((x) => [x.file.path, x.bytes, x.mtime]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))))

export interface Look {
  standing: Map<string, Standing>
  /** The files of the releases that have finished arriving. */
  settled: Stamped[]
  /** Changes whenever `settled` does. */
  sig: string
  /** Music files still on their way. */
  arriving: number
}
/** `before`: the last look, or null when there never was one: then what is there has been there. */
export function lookAt(all: Stamped[], before: Map<string, Standing> | null, now: number): Look {
  const by = new Map<string, Stamped[]>()
  for (const x of all) { const k = albumFolder(x.file.path); by.set(k, [...(by.get(k) ?? []), x]) }
  const standing = new Map<string, Standing>()
  const settled: Stamped[] = []
  let arriving = 0
  for (const [folder, xs] of by) {
    const downloading = xs.some((x) => UNFINISHED.test(x.file.path))
    const music = xs.filter((x) => isAudio(x.file.path))
    if (!music.length && !downloading) continue
    const sig = stampOf(xs)
    const was = before?.get(folder)
    const at = !before ? { sig, since: 0 } : was?.sig === sig ? was : { sig, since: now }
    standing.set(folder, at)
    if (now - at.since >= (downloading ? STILL_DOWNLOADING : STILL)) settled.push(...xs)
    else arriving += Math.max(1, music.length)
  }
  return { standing, settled, sig: hash([...standing].filter(([, s]) => now - s.since >= STILL).map(([f, s]) => [f, s.sig]).sort()), arriving }
}
