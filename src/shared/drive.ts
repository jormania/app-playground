/**
 * A folder or a drive the person gave the browser to read, and may be asked for again (Chrome and Edge).
 * Reading only: nothing here asks to write, so nothing built on it can change what is on the drive.
 * Liner Notes reads a music player with it (its lib/source.ts), Marginalia a Kobo.
 */
export type Walkable = FileSystemDirectoryHandle & { values(): AsyncIterable<FileSystemDirectoryHandle | FileSystemFileHandle> }
type Permitted = FileSystemDirectoryHandle & {
  queryPermission?(o: { mode: 'read' }): Promise<PermissionState>
  requestPermission?(o: { mode: 'read' }): Promise<PermissionState>
}
type Picker = (o: { id: string; mode: 'read'; startIn?: string }) => Promise<FileSystemDirectoryHandle>
const picker = (): Picker | undefined => (globalThis as { showDirectoryPicker?: Picker }).showDirectoryPicker
/** Can this browser give a folder, and give it again next time? */
export const canRemember = () => typeof picker() === 'function'

/** Null when the person closed the picker. `id` is what the browser remembers the last place under. */
export async function pickDrive(id: string, startIn?: string): Promise<FileSystemDirectoryHandle | null> {
  try { return await picker()!({ id, mode: 'read', ...(startIn ? { startIn } : {}) }) } catch (e) {
    if ((e as Error)?.name === 'AbortError') return null
    throw e
  }
}

const permission = async (h: FileSystemDirectoryHandle) => (await (h as Permitted).queryPermission?.({ mode: 'read' })) ?? 'granted'
/** May it be read? Asks if it has to. */
export async function allowed(handle: FileSystemDirectoryHandle): Promise<boolean> {
  const h = handle as Permitted
  try { return !h.queryPermission || (await h.queryPermission({ mode: 'read' })) === 'granted' || (await h.requestPermission?.({ mode: 'read' })) === 'granted' } catch { return false }
}
export const listed = async (dir: FileSystemDirectoryHandle): Promise<boolean> => { try { for await (const _ of (dir as Walkable).values()) return true; return false } catch { return false } }
/** The remembered folder, only when no question would be asked: allowed already, and there. */
export async function atHand(handle: FileSystemDirectoryHandle): Promise<boolean> {
  try { return (await (handle as Permitted).queryPermission?.({ mode: 'read' })) === 'granted' && (await listed(handle)) } catch { return false }
}
/** `unsure`: the browser would have to ask first. */
export type There = 'here' | 'away' | 'unsure'
/** Is it connected now? `isIt` looks for something only the right one has: another stick can sit under the same letter. */
export async function thereNow(handle: FileSystemDirectoryHandle, isIt: (h: Walkable) => Promise<boolean>): Promise<There> {
  try {
    if ((await permission(handle)) !== 'granted') return 'unsure'
    if (await isIt(handle as Walkable)) return 'here'
  } catch { /* gone */ }
  return 'away'
}
