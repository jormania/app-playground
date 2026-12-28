/**
 * Where files come from: a folder the browser was given to read (Chrome and Edge, which can ask for the
 * same one again), or a list from an ordinary folder picker (every browser). Reading only: the app never
 * asks to write, so nothing it does can change the player.
 */
import { isCategory } from './names'

export interface SourceFile { path: string; open: () => Promise<File>; size: () => Promise<number> }
export interface Picked { name: string; files: SourceFile[]; handle?: FileSystemDirectoryHandle; /** Is the drive still connected? Asked when a file fails, to tell a damaged file from a pulled cable. */ alive: () => Promise<boolean> }

type Walkable = FileSystemDirectoryHandle & { values(): AsyncIterable<FileSystemDirectoryHandle | FileSystemFileHandle> }
type Permitted = FileSystemDirectoryHandle & {
  queryPermission?(o: { mode: 'read' }): Promise<PermissionState>
  requestPermission?(o: { mode: 'read' }): Promise<PermissionState>
}
type Picker = (o: { id: string; mode: 'read'; startIn?: string }) => Promise<FileSystemDirectoryHandle>
const picker = (): Picker | undefined => (globalThis as { showDirectoryPicker?: Picker }).showDirectoryPicker
export const canRemember = () => typeof picker() === 'function'

/** Windows', macOS's and Android's own, never music. Some refuse to be opened at all. */
const SKIP = /^(\.|\$|System Volume Information$|RECYCLER$|LOST\.DIR$|Android$)/i

async function walk(dir: Walkable, at: string, out: SourceFile[], skipTop: (name: string) => boolean): Promise<void> {
  const folders: Walkable[] = []
  for await (const h of dir.values()) {
    if (SKIP.test(h.name) || (!at && skipTop(h.name))) continue
    if (h.kind === 'directory') folders.push(h as Walkable)
    else { const f = h as FileSystemFileHandle; out.push({ path: at + h.name, open: () => f.getFile(), size: async () => (await f.getFile()).size }) }
  }
  for (const f of folders) await walk(f, `${at}${f.name}/`, out, skipTop)
}

const nothing = () => false
const listed = async (dir: FileSystemDirectoryHandle): Promise<boolean> => { try { for await (const _ of (dir as Walkable).values()) return true; return false } catch { return false } }
export async function fromHandle(handle: FileSystemDirectoryHandle, skipTop = nothing as (name: string) => boolean): Promise<Picked> {
  const files: SourceFile[] = []
  await walk(handle as Walkable, '', files, skipTop)
  return { name: handle.name, files, handle, alive: () => listed(handle) }
}

/** Null when the person closed the picker. */
export async function pickFolder(id: 'player' | 'music', skipTop?: (name: string) => boolean): Promise<Picked | null> {
  try {
    const handle = await picker()!({ id: `liner-notes-${id}`, mode: 'read', ...(id === 'music' ? { startIn: 'music' } : {}) })
    return await fromHandle(handle, skipTop)
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return null
    throw e
  }
}

/** The folder used last time, if it is there and still allowed (the browser may ask). Null when it has to be picked again. */
export async function reopen(handle: FileSystemDirectoryHandle, skipTop?: (name: string) => boolean): Promise<Picked | null> {
  const h = handle as Permitted
  try {
    if (!(await allowed(h))) return null
    return await fromHandle(handle, skipTop)
  } catch { return null }
}

/** The files of an `<input webkitdirectory>`. Their paths start with the folder that was picked. */
export function fromList(list: Iterable<File>, skipTop = nothing as (name: string) => boolean): Picked {
  const files: SourceFile[] = []
  let name = ''
  for (const file of list) {
    const parts = (file.webkitRelativePath || file.name).split('/').filter(Boolean)
    // A drive has no name of its own: some browsers start at what is on it.
    if (parts.length > 1 && !isCategory(parts[0])) name = parts.shift()!
    if (parts.some((p) => SKIP.test(p)) || (parts.length > 1 && skipTop(parts[0]))) continue
    files.push({ path: parts.join('/'), open: async () => file, size: async () => file.size })
  }
  // A list keeps its files after the drive has gone, so three of them are tried.
  const alive = async () => { for (const f of [files[0], files[files.length >> 1], files.at(-1)]) { try { if (f && (await (await f.open()).slice(0, 1).arrayBuffer()).byteLength) return true } catch { /* the next */ } } return false }
  return { name, files, alive }
}

/** The remembered folder, only when no question would be asked: allowed already, and there. */
export async function atHand(handle: FileSystemDirectoryHandle): Promise<boolean> {
  try { return (await (handle as Permitted).queryPermission?.({ mode: 'read' })) === 'granted' && (await listed(handle)) } catch { return false }
}
/** `unsure`: the browser would have to ask first. */
export type There = 'here' | 'away' | 'unsure'
/** Is the player on that drive now? Another stick under the same letter is not the player. */
export async function isThere(handle: FileSystemDirectoryHandle): Promise<There> {
  try {
    if (((await (handle as Permitted).queryPermission?.({ mode: 'read' })) ?? 'granted') !== 'granted') return 'unsure'
    for await (const h of (handle as Walkable).values()) if (h.kind === 'directory' && isCategory(h.name)) return 'here'
  } catch { /* gone */ }
  return 'away'
}
/** May it be read? Asks if it has to. */
export async function allowed(handle: FileSystemDirectoryHandle): Promise<boolean> {
  const h = handle as Permitted
  try { return !h.queryPermission || (await h.queryPermission({ mode: 'read' })) === 'granted' || (await h.requestPermission?.({ mode: 'read' })) === 'granted' } catch { return false }
}
/** One folder of the player and what is in it, with paths as a whole reading gives them. Null when it isn't there. */
export async function folderOf(root: FileSystemDirectoryHandle, folder: string): Promise<SourceFile[] | null> {
  let at = root
  try { for (const part of folder.split('/')) at = await at.getDirectoryHandle(part) } catch (e) { if ((e as Error)?.name === 'NotFoundError' || (e as Error)?.name === 'TypeError') return null; throw e }
  const files: SourceFile[] = []
  await walk(at as Walkable, `${folder}/`, files, nothing)
  return files
}

/** One small file at the top of a folder: its text and when it was written. Null when there is none. */
export async function noteIn(root: FileSystemDirectoryHandle, name: string): Promise<{ text: string; mtime: number } | null> {
  try { const f = await (await root.getFileHandle(name)).getFile(); return f.size > 500_000 ? null : { text: await f.text(), mtime: f.lastModified } } catch { return null }
}
/** What a look at the folder needs: allowed without a question, there, or neither. */
export async function peek(handle: FileSystemDirectoryHandle, skipTop: (name: string) => boolean): Promise<SourceFile[] | 'unsure' | 'away'> {
  try {
    if (((await (handle as Permitted).queryPermission?.({ mode: 'read' })) ?? 'granted') !== 'granted') return 'unsure'
    return (await fromHandle(handle, skipTop)).files
  } catch { return 'away' }
}

/** Is this the player? A sentence saying why not, or null. */
export function notThePlayer(p: Picked): string | null {
  if (isCategory(p.name)) return `That is only its ${p.name} folder. Choose the player itself, the drive that has ${p.name} on it.`
  if (p.files.some((f) => isCategory(f.path.split('/')[0]) && f.path.includes('/'))) return null
  return 'That doesn’t look like the player: there is no Album or OST folder at the top of it. Nothing was changed.'
}
