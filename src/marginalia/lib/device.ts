/**
 * The Kobo as a drive: a folder the browser remembers, or files from an ordinary picker. Reading only; the app
 * never asks to write (src/shared/drive.ts). It opens four things there: the database in the hidden `.kobo`
 * folder, the list Calibre leaves at the top, the pictures the Kobo made of the covers, and the books themselves.
 */
import { pickDrive, thereNow, type There } from '../../shared/drive'
import { coverPaths, deviceOf, readCalibre, readKobo, type FromCalibre, type KoboLibrary } from './kobo'

export const DATABASE = '.kobo/KoboReader.sqlite'
export interface Device { name: string; handle?: FileSystemDirectoryHandle; /** A file by its path from the top, or null. */ file: (path: string) => Promise<File | null>; /** Can its books be opened, or was only the database given? */ whole: boolean; alive: () => Promise<boolean> }

export function fromHandle(handle: FileSystemDirectoryHandle): Device {
  const folders = new Map<string, Promise<FileSystemDirectoryHandle>>([['', Promise.resolve(handle)]])
  const folder = (path: string): Promise<FileSystemDirectoryHandle> => {
    const had = folders.get(path)
    if (had) return had
    const cut = path.lastIndexOf('/')
    const p = folder(path.slice(0, Math.max(0, cut))).then((d) => d.getDirectoryHandle(path.slice(cut + 1)))
    p.catch(() => folders.delete(path))
    folders.set(path, p)
    return p
  }
  const file = async (path: string) => {
    try { const cut = path.lastIndexOf('/'); return await (await (await folder(path.slice(0, Math.max(0, cut)))).getFileHandle(path.slice(cut + 1))).getFile() } catch { return null }
  }
  return { name: handle.name, handle, file, whole: true, alive: async () => { folders.clear(); folders.set('', Promise.resolve(handle)); return !!(await file(DATABASE)) } }
}
/** From an `<input>`: a whole folder, whose paths start with its name, or just the database on its own. */
export function fromFiles(list: Iterable<File>): Device {
  const files = new Map<string, File>()
  let name = ''
  for (const f of list) {
    const parts = (f.webkitRelativePath || f.name).split('/').filter(Boolean)
    if (parts.length > 1 && parts[0] !== '.kobo' && !name) name = parts[0]
    const path = parts.length > 1 && parts[0] === name ? parts.slice(1).join('/') : parts.join('/')
    files.set((/^KoboReader\.sqlite(-wal)?$|^version$/i.test(path) ? `.kobo/${path}` : path).toLowerCase(), f)
  }
  const whole = [...files.keys()].some((p) => p.includes('/') && !p.startsWith('.'))
  return { name, file: async (path) => files.get(path.toLowerCase()) ?? null, whole, alive: async () => { const f = files.get(DATABASE.toLowerCase()); try { return !!f && (await f.slice(0, 1).arrayBuffer()).byteLength > 0 } catch { return false } } }
}
export const pickKobo = async (): Promise<Device | null> => { const h = await pickDrive('marginalia-kobo'); return h && fromHandle(h) }
/** Is a Kobo on that drive now? Another stick under the same letter has no `.kobo`. */
export const isThere = (handle: FileSystemDirectoryHandle): Promise<There> => thereNow(handle, async (h) => { await (await h.getDirectoryHandle('.kobo')).getFileHandle('KoboReader.sqlite'); return true })

export class NotAKobo extends Error {}
export interface FromKobo { device: string; kobo: KoboLibrary; calibre: FromCalibre[] }
const bytes = async (f: File | null) => (f ? new Uint8Array(await f.arrayBuffer()) : null)
const text = async (f: File | null) => (f ? f.text().catch(() => '') : '')
export async function readDevice(d: Device): Promise<FromKobo> {
  const db = await bytes(await d.file(DATABASE))
  if (!db) throw new NotAKobo(d.name === '.kobo' ? 'That is the hidden folder inside it. Choose the Kobo itself, the drive one step up.' : 'That doesn’t look like a Kobo: there is no .kobo folder with its database in it. Nothing was changed.')
  const kobo = await readKobo(db, await bytes(await d.file(`${DATABASE}-wal`)))
  // Calibre has written this list under both names.
  const calibre = readCalibre(await text(await d.file('metadata.calibre')) || await text(await d.file('.metadata.calibre')))
  return { device: deviceOf(await text(await d.file('.kobo/version'))), kobo, calibre }
}
/** The picture the Kobo made for itself, for a book whose own file has none or can't be opened. */
export async function koboCover(d: Device, imageId: string | undefined): Promise<Blob | null> {
  if (imageId) for (const p of coverPaths(imageId)) { const f = await d.file(p); if (f?.size) return new Blob([await f.arrayBuffer()], { type: 'image/jpeg' }) }
  return null
}
